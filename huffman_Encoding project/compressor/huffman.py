import heapq
import json
import math
import struct

class HuffmanNode:
    """
    Represents a node in the Huffman Tree.
    Supports comparison for Python's heapq priority queue.
    """
    def __init__(self, char, freq):
        self.char = char
        self.freq = freq
        self.left = None
        self.right = None

    def __lt__(self, other):
        # Primary sort key: frequency
        if self.freq != other.freq:
            return self.freq < other.freq
        # Secondary sort key: leaf nodes before internal nodes, then alphabetical order
        if self.char is None and other.char is not None:
            return False
        if self.char is not None and other.char is None:
            return True
        if self.char is not None and other.char is not None:
            return self.char < other.char
        return False

class HuffmanTree:
    """
    Core class responsible for building the Huffman Tree, generating codes,
    encoding text, decoding bitstrings, and calculating efficiency metrics.
    """
    def __init__(self, freq_map):
        self.freq_map = {str(k): int(v) for k, v in freq_map.items()} if freq_map else {}
        self.root = None
        self.codes = {}
        self.reverse_codes = {}
        
        if self.freq_map:
            self._build_tree()
            self._generate_codes()

    def _build_tree(self):
        # Create a priority queue (min-heap) of leaf nodes
        heap = [HuffmanNode(char, freq) for char, freq in self.freq_map.items()]
        heapq.heapify(heap)

        # Handle edge case: only one unique character
        if len(heap) == 1:
            node = heapq.heappop(heap)
            parent = HuffmanNode(None, node.freq)
            parent.left = node
            self.root = parent
            return

        # Greedily combine two nodes with the lowest frequencies until 1 remains
        while len(heap) > 1:
            node1 = heapq.heappop(heap)
            node2 = heapq.heappop(heap)
            
            parent = HuffmanNode(None, node1.freq + node2.freq)
            parent.left = node1
            parent.right = node2
            
            heapq.heappush(heap, parent)
            
        self.root = heap[0] if heap else None

    def _generate_codes(self):
        if not self.root:
            return
        self._generate_codes_recursive(self.root, "")

    def _generate_codes_recursive(self, node, current_code):
        if node is None:
            return
        
        # If it's a leaf node, assign code
        if node.char is not None:
            self.codes[node.char] = current_code or "0" # "0" is default for single-node tree
            self.reverse_codes[current_code or "0"] = node.char
            return
            
        self._generate_codes_recursive(node.left, current_code + "0")
        self._generate_codes_recursive(node.right, current_code + "1")

    def encode(self, text):
        """Encodes plain text into a binary bitstring."""
        if not text:
            return ""
        return "".join(self.codes.get(char, "") for char in text)

    def decode(self, bitstring):
        """Decodes a binary bitstring back into the original plain text."""
        if not bitstring or not self.root:
            return ""
            
        decoded_chars = []
        current_node = self.root
        
        for bit in bitstring:
            if bit == '0':
                current_node = current_node.left
            elif bit == '1':
                current_node = current_node.right
                
            if current_node is None:
                raise ValueError("Corrupted bitstring or tree mapping mismatch during decoding.")
                
            if current_node.char is not None:
                decoded_chars.append(current_node.char)
                current_node = self.root
                
        return "".join(decoded_chars)

    def serialize(self):
        """Serializes the tree into a nested dictionary structure for frontend visualization."""
        return self._serialize_node(self.root)

    def _serialize_node(self, node):
        if node is None:
            return None
            
        # Format label for visualization
        if node.char is not None:
            # Handle control/whitespaces nicely
            label = node.char
            if label == ' ':
                label = '␣'
            elif label == '\n':
                label = '↵'
            elif label == '\t':
                label = '⇥'
            label = f"'{label}'"
        else:
            label = f"Σ: {node.freq}"
            
        data = {
            "name": label,
            "freq": node.freq,
            "char": node.char
        }
        
        if node.left or node.right:
            data["children"] = []
            if node.left:
                data["children"].append(self._serialize_node(node.left))
            if node.right:
                data["children"].append(self._serialize_node(node.right))
                
        return data

    def get_metrics(self, text):
        """Calculates advanced entropy, code length, and coding efficiency metrics."""
        if not text or not self.freq_map:
            return {
                "original_bits": 0,
                "compressed_bits": 0,
                "compression_ratio": 1.0,
                "space_saved_percent": 0.0,
                "entropy": 0.0,
                "avg_code_length": 0.0,
                "efficiency": 0.0
            }
            
        total_chars = len(text)
        
        # 1. Calculate Shannon Entropy H(X)
        entropy = 0.0
        for char, freq in self.freq_map.items():
            prob = freq / total_chars
            entropy -= prob * math.log2(prob)
            
        # 2. Calculate Average Code Length L
        avg_code_length = 0.0
        for char, freq in self.freq_map.items():
            prob = freq / total_chars
            code_len = len(self.codes.get(char, "0"))
            avg_code_length += prob * code_len
            
        # 3. Calculate Coding Efficiency (Shannon Entropy / Avg Code Length)
        efficiency = (entropy / avg_code_length) * 100.0 if avg_code_length > 0 else 0.0
        
        # 4. Sizes and ratios
        original_bits = total_chars * 8
        compressed_bits = len(self.encode(text))
        
        compression_ratio = original_bits / compressed_bits if compressed_bits > 0 else 0.0
        space_saved_percent = ((original_bits - compressed_bits) / original_bits) * 100.0 if original_bits > 0 else 0.0
        
        return {
            "original_bits": original_bits,
            "compressed_bits": compressed_bits,
            "compression_ratio": round(compression_ratio, 3),
            "space_saved_percent": round(space_saved_percent, 2),
            "entropy": round(entropy, 4),
            "avg_code_length": round(avg_code_length, 4),
            "efficiency": round(efficiency, 2)
        }

# --- REAL BINARY PACKING SYSTEM ---

def pack_bits(bitstring):
    """
    Packs a string of binary character representation (e.g. '10101100...')
    into actual bytes. Appends padding to make it a multiple of 8 bits.
    Returns: (packed_bytes, padding_count)
    """
    padding = (8 - len(bitstring) % 8) % 8
    bitstring += '0' * padding
    
    byte_arr = bytearray()
    for i in range(0, len(bitstring), 8):
        byte = bitstring[i:i+8]
        byte_arr.append(int(byte, 2))
        
    return bytes(byte_arr), padding

def unpack_bits(byte_data, padding):
    """
    Unpacks packed binary bytes into a string of 0s and 1s,
    stripping the trailing padding bits.
    """
    bitstring = ""
    for byte in byte_data:
        bitstring += f"{byte:08b}"
        
    if padding > 0:
        bitstring = bitstring[:-padding]
        
    return bitstring

def compress_to_huff_bytes(text):
    """
    Compresses text into a custom real-binary .huff file bytes payload.
    Format:
    [4 Bytes: Magic 'HUFF']
    [4 Bytes: Big-endian unsigned int: JSON Header Length]
    [header_length Bytes: JSON Header containing {padding_bits, freq_map}]
    [remaining Bytes: packed bitstream payload]
    """
    if not text:
        return b""
        
    # 1. Frequency Map
    freq_map = {}
    for char in text:
        freq_map[char] = freq_map.get(char, 0) + 1
        
    # 2. Build Huffman structures
    tree = HuffmanTree(freq_map)
    bitstring = tree.encode(text)
    
    # 3. Pack bits to bytes
    payload, padding = pack_bits(bitstring)
    
    # 4. Construct Header
    header_data = {
        "padding": padding,
        "freq": freq_map
    }
    header_bytes = json.dumps(header_data, ensure_ascii=False).encode('utf-8')
    header_length = len(header_bytes)
    
    # 5. Assemble bytes: Magic (4B) + Header Length (4B) + Header + Payload
    compressed = b'HUFF' + struct.pack('>I', header_length) + header_bytes + payload
    return compressed

def decompress_from_huff_bytes(file_bytes):
    """
    Decompresses a .huff file bytes payload back to the original text.
    """
    if len(file_bytes) < 8:
        raise ValueError("Invalid compressed file: File is too small.")
        
    # Read Magic
    magic = file_bytes[0:4]
    if magic != b'HUFF':
        raise ValueError("Invalid file format: Magic number 'HUFF' not found.")
        
    # Read Header Length
    header_length = struct.unpack('>I', file_bytes[4:8])[0]
    
    if len(file_bytes) < 8 + header_length:
        raise ValueError("Corrupted compressed file: Header overflow.")
        
    # Extract & decode Header JSON
    header_bytes = file_bytes[8:8+header_length]
    header_data = json.loads(header_bytes.decode('utf-8'))
    
    padding = header_data["padding"]
    freq_map = header_data["freq"]
    
    # Extract Payload
    payload = file_bytes[8+header_length:]
    
    # Unpack binary string
    bitstring = unpack_bits(payload, padding)
    
    # Rebuild Tree & Decode
    tree = HuffmanTree(freq_map)
    original_text = tree.decode(bitstring)
    
    return original_text
