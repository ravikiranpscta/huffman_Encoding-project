import base64
import json
from django.shortcuts import render
from django.http import JsonResponse, HttpResponse
from django.views.decorators.csrf import csrf_exempt

from huffman import (
    HuffmanTree, 
    compress_to_huff_bytes, 
    decompress_from_huff_bytes
)

def index(request):
    """Renders the main dashboard page."""
    return render(request, 'index.html')

def serve_css(request):
    """Serves style.css directly from templates as CSS type."""
    return render(request, 'style.css', content_type='text/css')

def serve_js(request):
    """Serves app.js directly from templates as JS type."""
    return render(request, 'app.js', content_type='application/javascript')

@csrf_exempt
def api_compress(request):
    """
    Accepts text input in JSON.
    Generates Huffman tree, code mapping, compressed bitstring, and statistics.
    """
    if request.method != 'POST':
        return JsonResponse({"error": "Only POST requests are allowed."}, status=45)
        
    try:
        data = json.loads(request.body)
        text = data.get("text", "")
        
        if not text:
            return JsonResponse({"error": "Input text cannot be empty."}, status=400)
            
        # 1. Analyze frequencies
        freq_map = {}
        for char in text:
            freq_map[char] = freq_map.get(char, 0) + 1
            
        # Sort frequency map for UI display
        sorted_freqs = sorted(freq_map.items(), key=lambda item: item[1], reverse=True)
        sorted_freq_list = [{"char": char if char != ' ' else '␣', "freq": freq} for char, freq in sorted_freqs]
        
        # 2. Build Tree and generate codes
        tree = HuffmanTree(freq_map)
        bitstring = tree.encode(text)
        serialized_tree = tree.serialize()
        
        # 3. Calculate metrics
        metrics = tree.get_metrics(text)
        
        # Sort code table for UI display
        sorted_codes = sorted(tree.codes.items(), key=lambda item: len(item[1]))
        code_table = [{"char": char if char != ' ' else '␣', "code": code} for char, code in sorted_codes]
        
        # Return complete JSON payload for UI rendering
        return JsonResponse({
            "success": True,
            "text_length": len(text),
            "bitstring": bitstring,
            "bitstring_length": len(bitstring),
            "frequencies": sorted_freq_list,
            "codes": code_table,
            "tree": serialized_tree,
            "metrics": metrics
        })
        
    except Exception as e:
        return JsonResponse({"error": str(e)}, status=500)

@csrf_exempt
def api_decompress(request):
    """
    Accepts a bitstring and frequencies in JSON.
    Reconstructs the Huffman tree and decodes the bitstring.
    """
    if request.method != 'POST':
        return JsonResponse({"error": "Only POST requests are allowed."}, status=405)
        
    try:
        data = json.loads(request.body)
        bitstring = data.get("bitstring", "")
        freq_list = data.get("frequencies", [])
        
        if not bitstring:
            return JsonResponse({"error": "Bitstring cannot be empty."}, status=400)
        if not freq_list:
            return JsonResponse({"error": "Frequencies mapping is required to reconstruct the tree."}, status=400)
            
        # Reconstruct frequency map (mapping '␣' back to ' ')
        freq_map = {}
        for item in freq_list:
            char = item["char"]
            if char == '␣':
                char = ' '
            elif char == '↵':
                char = '\n'
            elif char == '⇥':
                char = '\t'
            freq_map[char] = item["freq"]
            
        # Rebuild tree and decode
        tree = HuffmanTree(freq_map)
        decoded_text = tree.decode(bitstring)
        
        return JsonResponse({
            "success": True,
            "decoded_text": decoded_text
        })
        
    except Exception as e:
        return JsonResponse({"error": str(e)}, status=500)

@csrf_exempt
def api_compress_file(request):
    """
    Accepts an uploaded text file, compresses it into custom binary .huff,
    and returns a base64 encoded string along with size comparison metrics.
    """
    if request.method != 'POST':
        return JsonResponse({"error": "Only POST requests are allowed."}, status=405)
        
    try:
        if 'file' not in request.FILES:
            return JsonResponse({"error": "No file uploaded."}, status=400)
            
        uploaded_file = request.FILES['file']
        if not uploaded_file.name.endswith('.txt'):
            return JsonResponse({"error": "Only standard .txt files are supported for compression."}, status=400)
            
        # Read text content
        text_content = uploaded_file.read().decode('utf-8')
        original_size = len(uploaded_file)
        
        if not text_content:
            return JsonResponse({"error": "Uploaded file is empty."}, status=400)
            
        # Perform real binary compression
        compressed_bytes = compress_to_huff_bytes(text_content)
        compressed_size = len(compressed_bytes)
        
        # Calculate file metrics
        compression_ratio = original_size / compressed_size if compressed_size > 0 else 1.0
        space_saved = ((original_size - compressed_size) / original_size) * 100.0 if original_size > 0 else 0.0
        
        # Base64 encode the compressed binary payload to send via JSON
        b64_payload = base64.b64encode(compressed_bytes).decode('utf-8')
        
        # Construct filename (.txt replaced with .huff)
        original_filename = uploaded_file.name
        huff_filename = original_filename.rsplit('.', 1)[0] + '.huff'
        
        return JsonResponse({
            "success": True,
            "filename": huff_filename,
            "original_size_bytes": original_size,
            "compressed_size_bytes": compressed_size,
            "compression_ratio": round(compression_ratio, 3),
            "space_saved_percent": round(space_saved, 2),
            "payload": b64_payload
        })
        
    except Exception as e:
        return JsonResponse({"error": str(e)}, status=500)

@csrf_exempt
def api_decompress_file(request):
    """
    Accepts an uploaded binary .huff file, decompresses it back to original plain text,
    and returns the decompressed text and filename.
    """
    if request.method != 'POST':
        return JsonResponse({"error": "Only POST requests are allowed."}, status=405)
        
    try:
        if 'file' not in request.FILES:
            return JsonResponse({"error": "No file uploaded."}, status=400)
            
        uploaded_file = request.FILES['file']
        if not uploaded_file.name.endswith('.huff'):
            return JsonResponse({"error": "Only valid .huff files are supported for decompression."}, status=400)
            
        # Read raw compressed bytes
        compressed_bytes = uploaded_file.read()
        
        # Perform real binary decompression
        decompressed_text = decompress_from_huff_bytes(compressed_bytes)
        
        original_filename = uploaded_file.name.rsplit('.', 1)[0] + '_decompressed.txt'
        
        return JsonResponse({
            "success": True,
            "filename": original_filename,
            "decompressed_text": decompressed_text,
            "decompressed_size_bytes": len(decompressed_text.encode('utf-8'))
        })
        
    except Exception as e:
        return JsonResponse({"error": f"Decompression failed: {str(e)}"}, status=500)
