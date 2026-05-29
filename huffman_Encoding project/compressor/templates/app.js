// Global Variables to track UI and SVG states
let currentTreeData = null;
let currentCodes = {};
let currentFrequencies = [];
let selectedFiles = { compress: null, decompress: null };
let zoomScale = 1.0;
let panX = 0;
let panY = 0;
let isPanning = false;
let startX, startY;

// Initialize events on page load
document.addEventListener("DOMContentLoaded", () => {
    // Add live character counting for playground textarea
    const textarea = document.getElementById("playground-textarea");
    if (textarea) {
        textarea.addEventListener("input", (e) => {
            const count = e.target.value.length;
            document.getElementById("char-count").innerText = count;
        });
    }

    // Set up Drag & Drop events
    setupDragAndDrop("compress");
    setupDragAndDrop("decompress");
    
    // Setup mouse pan for SVG viewport
    const svgViewport = document.getElementById("huffman-svg-viewport");
    if (svgViewport) {
        svgViewport.addEventListener("mousedown", startPan);
        window.addEventListener("mousemove", pan);
        window.addEventListener("mouseup", endPan);
    }
});

// --- TABS CONTROLLER ---
function switchTab(tabId) {
    // Deactivate all tabs & buttons
    document.querySelectorAll(".tab-btn").forEach(btn => btn.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach(content => content.classList.remove("active"));
    
    // Activate target
    document.getElementById(`tab-btn-${tabId}`).classList.add("active");
    document.getElementById(`tab-content-${tabId}`).classList.add("active");
}

// --- TRY WITH SAMPLE BUTTON ---
function loadSampleText() {
    const sampleText = "huffman coding is a data compression algorithm. the most frequent characters get the shortest codes, while the least frequent characters get longer codes, minimizing the total number of bits required.";
    const textarea = document.getElementById("playground-textarea");
    textarea.value = sampleText;
    // Trigger input event to update char counter
    const event = new Event('input', { bubbles: true });
    textarea.dispatchEvent(event);
}

// --- COPY BITSTRING ---
function copyBitstring() {
    const bitstring = document.getElementById("bitstring-view").innerText;
    if (!bitstring) return;
    
    navigator.clipboard.writeText(bitstring).then(() => {
        const btn = document.getElementById("btn-copy-bits");
        const originalHtml = btn.innerHTML;
        btn.innerHTML = `<i class="fa-solid fa-check" style="color: var(--accent-green);"></i> Copied!`;
        setTimeout(() => {
            btn.innerHTML = originalHtml;
        }, 2000);
    });
}

// --- DYNAMIC COUNTERS ANIMATION ---
function animateValue(id, start, end, duration, formatFn = (v) => v) {
    if (isNaN(end)) return;
    const obj = document.getElementById(id);
    if (!obj) return;
    
    const range = end - start;
    let current = start;
    const increment = end > start ? 1 : -1;
    const stepTime = Math.abs(Math.floor(duration / (range || 1)));
    
    // Cap step time to avoid freezing
    const actualStepTime = Math.max(stepTime, 10); 
    const steps = duration / actualStepTime;
    const stepVal = range / steps;
    
    let timer = setInterval(() => {
        current += stepVal;
        if ((stepVal > 0 && current >= end) || (stepVal < 0 && current <= end)) {
            clearInterval(timer);
            obj.innerText = formatFn(end);
        } else {
            obj.innerText = formatFn(current);
        }
    }, actualStepTime);
}

// Format helpers
const formatSize = (bytes) => {
    if (bytes === 0) return "0 B";
    if (bytes < 1024) return `${Math.round(bytes)} B`;
    return `${(bytes / 1024).toFixed(2)} KB`;
};
const formatPercent = (p) => `${p.toFixed(2)}%`;
const formatBits = (b) => `${Math.round(b)} bits`;

// --- AJAX INTERACTIVE PLAYGROUND COMPRESSION ---
async function compressPlaygroundText() {
    const text = document.getElementById("playground-textarea").value;
    if (!text) {
        alert("Please enter some text to compress.");
        return;
    }
    
    // Change button state
    const btn = document.getElementById("btn-compress-playground");
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span> Processing...`;
    
    try {
        const response = await fetch("/api/compress", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ text: text })
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error || "Failed to compress text.");
        }
        
        // Update stats with smooth counting animation
        const m = data.metrics;
        
        const prevOrig = parseFloat(document.getElementById("val-original-size").innerText) || 0;
        const prevComp = parseFloat(document.getElementById("val-compressed-size").innerText) || 0;
        const prevSaved = parseFloat(document.getElementById("val-space-saved").innerText) || 0;
        const prevEff = parseFloat(document.getElementById("val-efficiency").innerText) || 0;
        
        animateValue("val-original-size", prevOrig, m.original_bits / 8, 500, formatSize);
        document.getElementById("sub-original-bits").innerText = formatBits(m.original_bits);
        
        animateValue("val-compressed-size", prevComp, m.compressed_bits / 8, 500, formatSize);
        document.getElementById("sub-compressed-bits").innerText = formatBits(m.compressed_bits);
        
        animateValue("val-space-saved", prevSaved, m.space_saved_percent, 500, formatPercent);
        document.getElementById("sub-space-ratio").innerText = `Ratio: ${m.compression_ratio}x`;
        
        animateValue("val-efficiency", prevEff, m.efficiency, 500, formatPercent);
        document.getElementById("sub-entropy").innerText = `Entropy: ${m.entropy} bits/char`;
        
        // Save globally
        currentTreeData = data.tree;
        currentCodes = {};
        data.codes.forEach(item => {
            currentCodes[item.char === '␣' ? ' ' : item.char] = item.code;
        });
        
        // Populates tables
        populateTables(data.frequencies, data.codes);
        
        // Display bitstring
        document.getElementById("bitstring-view").innerText = data.bitstring;
        document.getElementById("bitstream-header-info").innerText = `${data.bitstring_length} bits`;
        
        // Render tree
        drawHuffmanTree(data.tree);
        
        // Show sections
        document.getElementById("data-tables-section").style.display = "grid";
        document.getElementById("bitstring-output-panel").style.display = "block";
        
    } catch (error) {
        alert(error.message);
    } finally {
        btn.disabled = false;
        btn.innerHTML = `<i class="fa-solid fa-bolt"></i> Construct Huffman Codes`;
    }
}

// --- POPULATE DATA TABLES ---
function populateTables(frequencies, codes) {
    // 1. Frequencies table
    const freqBody = document.querySelector("#table-frequencies tbody");
    freqBody.innerHTML = "";
    
    // Calculate total chars to show probability
    const totalFreq = frequencies.reduce((acc, curr) => acc + curr.freq, 0);
    
    frequencies.forEach(item => {
        const prob = item.freq / totalFreq;
        const row = document.createElement("tr");
        row.setAttribute("data-char", item.char);
        row.innerHTML = `
            <td><span class="char-badge">${escapeChar(item.char)}</span></td>
            <td><b>${item.freq}</b></td>
            <td><code style="color: var(--text-secondary);">${(prob * 100).toFixed(2)}%</code></td>
        `;
        row.addEventListener("mouseenter", () => highlightPathForChar(item.char));
        row.addEventListener("mouseleave", () => resetPathHighlights());
        freqBody.appendChild(row);
    });

    // 2. Codes table
    const codeBody = document.querySelector("#table-codes tbody");
    codeBody.innerHTML = "";
    
    codes.forEach(item => {
        const charRaw = item.char === '␣' ? ' ' : item.char;
        const origBits = 8;
        const compBits = item.code.length;
        const saved = origBits - compBits;
        
        const row = document.createElement("tr");
        row.setAttribute("data-char-code", item.char);
        row.innerHTML = `
            <td><span class="char-badge">${escapeChar(item.char)}</span></td>
            <td><span class="code-text">${item.code}</span></td>
            <td><span style="color: ${saved >= 0 ? 'var(--accent-green)' : '#ef4444'}; font-weight: 600;">
                ${saved >= 0 ? '+' : ''}${saved} bits
            </span></td>
        `;
        row.addEventListener("mouseenter", () => highlightPathForChar(item.char));
        row.addEventListener("mouseleave", () => resetPathHighlights());
        codeBody.appendChild(row);
    });
}

function escapeChar(char) {
    if (char === ' ') return '␣';
    if (char === '\n') return '↵';
    if (char === '\t') return '⇥';
    return char;
}

// --- TREE RENDER ENGINE (SVG) ---

function drawHuffmanTree(treeRoot) {
    const container = document.getElementById("tree-canvas-container");
    const emptyState = document.getElementById("visualization-empty-state");
    const svgViewport = document.getElementById("huffman-svg-viewport");
    const svgGroup = document.getElementById("huffman-svg-group");
    
    emptyState.style.display = "none";
    svgViewport.style.display = "block";
    svgGroup.innerHTML = "";
    
    resetTreeZoom();
    
    // Calculate layout recursively
    const svgWidth = 1000;
    const layoutRoot = calculateTreeCoordinates(treeRoot, 0, 50, 950);
    
    // Traverse and draw paths first (so nodes draw on top of lines)
    drawTreeLinks(svgGroup, layoutRoot);
    // Traverse and draw nodes next
    drawTreeNodes(svgGroup, layoutRoot);
}

// Simple Coordinate engine
function calculateTreeCoordinates(node, depth = 0, left = 0, right = 1000) {
    if (!node) return null;
    
    const x = (left + right) / 2;
    const y = 60 + depth * 90;
    
    const layoutNode = {
        name: node.name,
        freq: node.freq,
        char: node.char,
        x: x,
        y: y,
        depth: depth,
        children: []
    };
    
    if (node.children) {
        if (node.children[0]) {
            layoutNode.children.push(calculateTreeCoordinates(node.children[0], depth + 1, left, x));
        }
        if (node.children[1]) {
            layoutNode.children.push(calculateTreeCoordinates(node.children[1], depth + 1, x, right));
        }
    }
    
    return layoutNode;
}

// Draw connection lines
function drawTreeLinks(group, node) {
    if (!node || !node.children || node.children.length === 0) return;
    
    node.children.forEach((child, index) => {
        if (!child) return;
        
        // Edge binary label
        const bit = index === 0 ? "0" : "1";
        
        // Draw elegant diagonal Bezier curves for smooth visual flow
        const pathData = `M ${node.x} ${node.y} C ${node.x} ${(node.y + child.y)/2}, ${child.x} ${(node.y + child.y)/2}, ${child.x} ${child.y}`;
        
        const pathEl = document.createElementNS("http://www.w3.org/2000/svg", "path");
        pathEl.setAttribute("d", pathData);
        pathEl.setAttribute("class", "svg-link");
        pathEl.setAttribute("id", `link-${node.x}-${node.y}-to-${child.x}-${child.y}`);
        
        // Collect leaf descendants of this branch to associate hover paths
        const leaves = [];
        getLeafCharacters(child, leaves);
        pathEl.setAttribute("data-leaves", JSON.stringify(leaves));
        pathEl.setAttribute("data-bit", bit);
        
        group.appendChild(pathEl);
        
        // Draw text label '0' or '1' along the edge
        const labelX = (node.x + child.x) / 2;
        const labelY = (node.y + child.y) / 2;
        
        const textEl = document.createElementNS("http://www.w3.org/2000/svg", "text");
        textEl.setAttribute("x", labelX);
        textEl.setAttribute("y", labelY - 4);
        textEl.setAttribute("class", "svg-edge-label");
        textEl.setAttribute("data-leaves", JSON.stringify(leaves));
        textEl.textContent = bit;
        
        group.appendChild(textEl);
        
        // Continue down children
        drawTreeLinks(group, child);
    });
}

// Draw Node circles and text badges
function drawTreeNodes(group, node) {
    if (!node) return;
    
    const nodeG = document.createElementNS("http://www.w3.org/2000/svg", "g");
    const isLeaf = node.char !== null;
    
    nodeG.setAttribute("class", `svg-node ${isLeaf ? 'leaf' : 'internal'}`);
    nodeG.setAttribute("transform", `translate(${node.x}, ${node.y})`);
    
    // Associate characters for hovering
    const leaves = [];
    getLeafCharacters(node, leaves);
    nodeG.setAttribute("data-leaves", JSON.stringify(leaves));
    if (isLeaf) {
        nodeG.setAttribute("data-char", node.char);
    }
    
    // Circle base
    const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    circle.setAttribute("r", isLeaf ? "22" : "18");
    nodeG.appendChild(circle);
    
    // Labels
    if (isLeaf) {
        // Character display badge
        const charText = document.createElementNS("http://www.w3.org/2000/svg", "text");
        charText.setAttribute("y", "-3");
        charText.setAttribute("class", "svg-node-text");
        charText.textContent = escapeChar(node.char);
        nodeG.appendChild(charText);
        
        // Frequency subtext
        const freqText = document.createElementNS("http://www.w3.org/2000/svg", "text");
        freqText.setAttribute("y", "12");
        freqText.setAttribute("class", "svg-node-freq");
        freqText.textContent = node.freq;
        nodeG.appendChild(freqText);
    } else {
        // Frequency sum text inside node
        const freqSum = document.createElementNS("http://www.w3.org/2000/svg", "text");
        freqSum.setAttribute("y", "4");
        freqSum.setAttribute("class", "svg-node-text");
        freqSum.textContent = node.freq;
        nodeG.appendChild(freqSum);
    }
    
    // Hover tooltips or interactions
    nodeG.addEventListener("mouseenter", () => highlightPathForLeaves(leaves));
    nodeG.addEventListener("mouseleave", () => resetPathHighlights());
    
    group.appendChild(nodeG);
    
    // Recursively draw child nodes
    if (node.children) {
        node.children.forEach(child => drawTreeNodes(group, child));
    }
}

// Find all leaf characters recursively down a subtree branch
function getLeafCharacters(node, leaves) {
    if (!node) return;
    if (node.char !== null) {
        leaves.push(node.char);
        return;
    }
    if (node.children) {
        node.children.forEach(c => getLeafCharacters(c, leaves));
    }
}

// --- INTERACTIVE HOVER HIGHLIGHTING ---

function highlightPathForChar(char) {
    // Normalise whitespace character maps
    const searchChar = char === '␣' ? ' ' : (char === '↵' ? '\n' : (char === '⇥' ? '\t' : char));
    
    // Highlight table rows
    document.querySelectorAll("#table-frequencies tbody tr").forEach(row => {
        if (row.getAttribute("data-char") === char) row.classList.add("highlighted");
    });
    document.querySelectorAll("#table-codes tbody tr").forEach(row => {
        if (row.getAttribute("data-char-code") === char) row.classList.add("highlighted");
    });
    
    // Highlight SVG tree nodes and paths
    highlightPathForLeaves([searchChar]);
}

function highlightPathForLeaves(leaves) {
    // 1. Highlight links that guide to any of these leaf characters
    document.querySelectorAll(".svg-link").forEach(link => {
        const linkLeaves = JSON.parse(link.getAttribute("data-leaves") || "[]");
        // Check if any leaf is within our targets
        const match = linkLeaves.some(l => leaves.includes(l));
        if (match) {
            link.classList.add("highlighted");
        }
    });

    // 2. Highlight edge labels
    document.querySelectorAll(".svg-edge-label").forEach(lbl => {
        const lblLeaves = JSON.parse(lbl.getAttribute("data-leaves") || "[]");
        const match = lblLeaves.some(l => leaves.includes(l));
        if (match) {
            lbl.classList.add("highlighted");
        }
    });

    // 3. Highlight nodes containing leaves
    document.querySelectorAll(".svg-node").forEach(node => {
        const nodeLeaves = JSON.parse(node.getAttribute("data-leaves") || "[]");
        const match = nodeLeaves.some(l => leaves.includes(l));
        if (match) {
            node.classList.add("highlighted");
        }
    });
}

function resetPathHighlights() {
    // Remove all highlights
    document.querySelectorAll("#table-frequencies tbody tr").forEach(row => row.classList.remove("highlighted"));
    document.querySelectorAll("#table-codes tbody tr").forEach(row => row.classList.remove("highlighted"));
    document.querySelectorAll(".svg-link").forEach(link => link.classList.remove("highlighted"));
    document.querySelectorAll(".svg-edge-label").forEach(lbl => lbl.classList.remove("highlighted"));
    document.querySelectorAll(".svg-node").forEach(node => node.classList.remove("highlighted"));
}

// --- SVG PAN & ZOOM MECHANICAL ---

function zoomTree(factor) {
    zoomScale *= factor;
    zoomScale = Math.min(Math.max(zoomScale, 0.4), 4.0); // limits
    applyTransform();
}

function resetTreeZoom() {
    zoomScale = 1.0;
    panX = 0;
    panY = 0;
    applyTransform();
}

function applyTransform() {
    const svgGroup = document.getElementById("huffman-svg-group");
    if (svgGroup) {
        svgGroup.setAttribute("transform", `translate(${panX}, ${panY}) scale(${zoomScale})`);
    }
}

function startPan(e) {
    if (e.target.closest('.svg-node')) return; // ignore nodes
    isPanning = true;
    startX = e.clientX - panX;
    startY = e.clientY - panY;
    document.getElementById("huffman-svg-viewport").style.cursor = "grabbing";
}

function pan(e) {
    if (!isPanning) return;
    panX = e.clientX - startX;
    panY = e.clientY - startY;
    applyTransform();
}

function endPan() {
    isPanning = false;
    const viewport = document.getElementById("huffman-svg-viewport");
    if (viewport) viewport.style.cursor = "grab";
}

// --- FILE COMPRESSOR TAB ACTIONS ---

function triggerFileInput(inputId) {
    document.getElementById(inputId).click();
}

function setupDragAndDrop(mode) {
    const zone = document.getElementById(`drop-zone-${mode}`);
    
    // Prevent defaults for drag events
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        zone.addEventListener(eventName, preventDefault, false);
    });
    
    function preventDefault(e) {
        e.preventDefault();
        e.stopPropagation();
    }
    
    // Highlight drop zone
    ['dragenter', 'dragover'].forEach(eventName => {
        zone.addEventListener(eventName, () => zone.classList.add('dragover'), false);
    });
    ['dragleave', 'drop'].forEach(eventName => {
        zone.addEventListener(eventName, () => zone.classList.remove('dragover'), false);
    });
    
    // Handle dropped files
    zone.addEventListener('drop', (e) => {
        const dt = e.dataTransfer;
        const files = dt.files;
        if (files.length > 0) {
            const input = document.getElementById(`input-file-${mode}`);
            input.files = files;
            handleFileSelected(input, mode);
        }
    });
}

function handleFileSelected(input, mode) {
    const file = input.files[0];
    if (!file) return;
    
    // Verify file extensions
    if (mode === "compress" && !file.name.endsWith(".txt")) {
        alert("Please upload a standard text file (.txt) for compression.");
        clearFile(mode);
        return;
    }
    if (mode === "decompress" && !file.name.endsWith(".huff")) {
        alert("Please upload a valid Huffman file (.huff) for extraction.");
        clearFile(mode);
        return;
    }
    
    selectedFiles[mode] = file;
    
    // Populate card details
    document.getElementById(`file-name-${mode}`).innerText = file.name;
    document.getElementById(`file-size-${mode}`).innerText = formatSize(file.size);
    
    // Toggle card visibility
    document.getElementById(`drop-zone-${mode}`).style.display = "none";
    document.getElementById(`file-card-${mode}`).style.display = "flex";
    document.getElementById(`btn-run-file-${mode}`).style.display = "flex";
    
    // Hide previous results
    document.getElementById(`file-results-${mode}`).style.display = "none";
}

function clearFile(mode) {
    selectedFiles[mode] = null;
    document.getElementById(`input-file-${mode}`).value = "";
    
    // Toggle panels
    document.getElementById(`drop-zone-${mode}`).style.display = "flex";
    document.getElementById(`file-card-${mode}`).style.display = "none";
    document.getElementById(`btn-run-file-${mode}`).style.display = "none";
    document.getElementById(`file-results-${mode}`).style.display = "none";
}

// API: Perform file compression (.txt -> .huff)
async function runFileCompression() {
    const file = selectedFiles.compress;
    if (!file) return;
    
    const btn = document.getElementById("btn-run-file-compress");
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span> Compressing...`;
    
    const formData = new FormData();
    formData.append("file", file);
    
    try {
        const response = await fetch("/api/compress-file", {
            method: "POST",
            body: formData
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error || "File compression failed.");
        }
        
        // Show result details
        document.getElementById("lbl-file-orig-size").innerText = formatSize(data.original_size_bytes);
        document.getElementById("lbl-file-comp-size").innerText = formatSize(data.compressed_size_bytes);
        
        const saved = 100 - (data.compressed_size_bytes / data.original_size_bytes * 100);
        document.getElementById("lbl-file-savings-percent").innerText = `File size reduced by ${saved.toFixed(2)}% (Ratio: ${data.compression_ratio}x)`;
        
        // Draw comparison bar: set width of the compressed segment
        const barRatio = document.getElementById("bar-file-ratio");
        const ratioPercent = Math.max(Math.min((data.compressed_size_bytes / data.original_size_bytes) * 100, 100), 5);
        barRatio.style.width = `${ratioPercent}%`;
        
        // Bind download action
        const downloadBtn = document.getElementById("btn-download-huff");
        downloadBtn.onclick = () => {
            triggerFileDownload(data.payload, data.filename, "application/octet-stream");
        };
        
        // Populate stats row dynamically as a nice bonus
        document.getElementById("val-original-size").innerText = formatSize(data.original_size_bytes);
        document.getElementById("sub-original-bits").innerText = `${data.original_size_bytes * 8} bits`;
        document.getElementById("val-compressed-size").innerText = formatSize(data.compressed_size_bytes);
        document.getElementById("sub-compressed-bits").innerText = `${data.compressed_size_bytes * 8} bits`;
        document.getElementById("val-space-saved").innerText = `${saved.toFixed(2)}%`;
        document.getElementById("sub-space-ratio").innerText = `Ratio: ${data.compression_ratio}x`;
        document.getElementById("val-efficiency").innerText = "100.00%";
        document.getElementById("sub-entropy").innerText = "Static File Encoded";
        
        document.getElementById("file-results-compress").style.display = "block";
        btn.style.display = "none"; // Hide compress trigger
        
    } catch (e) {
        alert(e.message);
    } finally {
        btn.disabled = false;
        btn.innerHTML = `<i class="fa-solid fa-file-zipper"></i> Compress to Binary (.huff)`;
    }
}

// API: Perform file decompression (.huff -> .txt)
async function runFileDecompression() {
    const file = selectedFiles.decompress;
    if (!file) return;
    
    const btn = document.getElementById("btn-run-file-decompress");
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span> Extracting...`;
    
    const formData = new FormData();
    formData.append("file", file);
    
    try {
        const response = await fetch("/api/decompress-file", {
            method: "POST",
            body: formData
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error || "File decompression failed.");
        }
        
        // Bind text previews and character limits
        const textPreview = document.getElementById("text-decompress-preview");
        textPreview.innerText = data.decompressed_text;
        document.getElementById("lbl-decompress-preview-len").innerText = `${data.decompressed_text.length} characters`;
        
        // Bind download action
        const downloadBtn = document.getElementById("btn-download-txt");
        downloadBtn.onclick = () => {
            // Encode plain text base64 for download helper
            const b64 = btoa(unescape(encodeURIComponent(data.decompressed_text)));
            triggerFileDownload(b64, data.filename, "text/plain;charset=utf-8");
        };
        
        document.getElementById("file-results-decompress").style.display = "block";
        btn.style.display = "none"; // Hide decompress trigger
        
    } catch (e) {
        alert(e.message);
    } finally {
        btn.disabled = false;
        btn.innerHTML = `<i class="fa-solid fa-unlock-keyhole"></i> Extract Plain Text`;
    }
}

// JavaScript file download launcher (handles base64 payloads perfectly in browser)
function triggerFileDownload(b64Data, filename, contentType) {
    const sliceSize = 512;
    const byteCharacters = atob(b64Data);
    const byteArrays = [];
    
    for (let offset = 0; offset < byteCharacters.length; offset += sliceSize) {
        const slice = byteCharacters.slice(offset, offset + sliceSize);
        const byteNumbers = new Array(slice.length);
        for (let i = 0; i < slice.length; i++) {
            byteNumbers[i] = slice.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        byteArrays.push(byteArray);
    }
    
    const blob = new Blob(byteArrays, { type: contentType });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}
