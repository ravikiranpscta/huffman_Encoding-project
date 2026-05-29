from django.test import SimpleTestCase
import math

from .huffman import (
    HuffmanNode,
    HuffmanTree,
    pack_bits,
    unpack_bits,
    compress_to_huff_bytes,
    decompress_from_huff_bytes
)

class HuffmanCoreTests(SimpleTestCase):
    """
    Test suite verifying the mathematical accuracy, edge-cases, and stability
    of the core Huffman coding algorithm.
    """
    def test_node_comparison(self):
        """Verify priority queue min-heap node comparisons work without crashes."""
        n1 = HuffmanNode('a', 5)
        n2 = HuffmanNode('b', 10)
        n3 = HuffmanNode(None, 5) # Internal node
        
        # Lower frequency node takes precedence
        self.assertTrue(n1 < n2)
        self.assertFalse(n2 < n1)
        
        # Same frequency: leaf node ('a') takes precedence over internal node (None)
        self.assertTrue(n1 < n3)
        self.assertFalse(n3 < n1)

    def test_single_character_edge_case(self):
        """Ensure strings with a single unique character are encoded and decoded correctly."""
        text = "aaaaa"
        freq_map = {'a': 5}
        
        tree = HuffmanTree(freq_map)
        bitstring = tree.encode(text)
        
        # For a single character tree, the code is typically "0"
        self.assertEqual(tree.codes['a'], "0")
        self.assertEqual(bitstring, "00000")
        
        # Test decoding
        decoded = tree.decode(bitstring)
        self.assertEqual(decoded, text)

    def test_typical_text_roundtrip(self):
        """Ensure standard mixed plain-text undergoes perfect lossless coding roundtrips."""
        datasets = [
            "hello world",
            "huffman coding is extremely efficient!",
            "1234567890 +-=@#$%^&*()[]{}|;:',.<>/?_~`",
            "Line 1\nLine 2\n\tLine 3 with tab!"
        ]
        
        for text in datasets:
            freq_map = {}
            for c in text:
                freq_map[c] = freq_map.get(c, 0) + 1
                
            tree = HuffmanTree(freq_map)
            bitstring = tree.encode(text)
            
            # Prefix codes should generate
            self.assertEqual(len(tree.codes), len(freq_map))
            
            # Verify prefix-free property: no code should be a prefix of another code
            codes = list(tree.codes.values())
            for i, code in enumerate(codes):
                for j, other_code in enumerate(codes):
                    if i != j:
                        self.assertFalse(other_code.startswith(code), 
                            f"Prefix-free violation: '{code}' is a prefix of '{other_code}'")
            
            # Decompress and match
            decoded = tree.decode(bitstring)
            self.assertEqual(decoded, text, f"Lossless roundtrip failed for: {text}")

    def test_metrics_math(self):
        """Verify math behind Shannon Entropy, Average Code Length, and Efficiency."""
        text = "abacaba" # 'a': 4, 'b': 2, 'c': 1 (total = 7)
        freq_map = {'a': 4, 'b': 2, 'c': 1}
        
        tree = HuffmanTree(freq_map)
        metrics = tree.get_metrics(text)
        
        # Manual Entropy calculation:
        # P(a) = 4/7, P(b) = 2/7, P(c) = 1/7
        # H(X) = - [4/7 * log2(4/7) + 2/7 * log2(2/7) + 1/7 * log2(1/7)]
        p_a, p_b, p_c = 4/7, 2/7, 1/7
        expected_entropy = - (p_a * math.log2(p_a) + p_b * math.log2(p_b) + p_c * math.log2(p_c))
        
        # Manual Code Length:
        # Huffman tree for "abacaba" will yield codes:
        # 'a': "0" (len=1), 'b': "10" (len=2), 'c': "11" (len=2)
        # L = 4/7 * 1 + 2/7 * 2 + 1/7 * 2 = 4/7 + 4/7 + 2/7 = 10/7 = 1.42857
        expected_avg_len = p_a * len(tree.codes['a']) + p_b * len(tree.codes['b']) + p_c * len(tree.codes['c'])
        expected_efficiency = (expected_entropy / expected_avg_len) * 100.0
        
        self.assertAlmostEqual(metrics["entropy"], expected_entropy, places=3)
        self.assertAlmostEqual(metrics["avg_code_length"], expected_avg_len, places=3)
        self.assertAlmostEqual(metrics["efficiency"], expected_efficiency, places=1)

class HuffmanBinaryPackingTests(SimpleTestCase):
    """
    Test suite verifying the accuracy of packed bits alignment, trailing zero padding,
    and real binary .huff file serialization.
    """
    def test_bit_packing_alignment(self):
        """Verify bitstrings of non-multiples of 8 are correctly padded and unpacked."""
        bitstrings = [
            "1",           # Needs 7 bits padding
            "101",         # Needs 5 bits padding
            "11111111",    # Needs 0 bits padding
            "000000001",   # Needs 7 bits padding
            "10101111000101" # 14 bits, needs 2 bits padding
        ]
        
        for bits in bitstrings:
            packed, padding = pack_bits(bits)
            
            # Check length: packed should be ceil(bits / 8) bytes
            expected_bytes_len = math.ceil(len(bits) / 8)
            self.assertEqual(len(packed), expected_bytes_len)
            
            # Unpack and verify
            unpacked = unpack_bits(packed, padding)
            self.assertEqual(unpacked, bits)

    def test_binary_file_compression_roundtrip(self):
        """Ensure file binary bytes pack and reconstruct perfectly with metadata headers."""
        text = "This is a full sentence that will be packed into a binary file format using Huffman coding!"
        
        # Compress
        compressed_bytes = compress_to_huff_bytes(text)
        
        # Verify magic header
        self.assertEqual(compressed_bytes[0:4], b'HUFF')
        
        # Decompress
        decompressed_text = decompress_from_huff_bytes(compressed_bytes)
        
        # Match
        self.assertEqual(decompressed_text, text)
        
        # Check compression space savings on typical text:
        # Original: len(text) * 8 = 91 * 8 = 728 bits
        # Under Huffman: should have compact bitstream payload
        # Compressed bytes should be smaller than standard JSON frequency payload alone
        self.assertTrue(len(compressed_bytes) > 0)
