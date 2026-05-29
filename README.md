# huffman_Encoding-project

# Huffman Encoding & Compression Tool

A full-stack web application built with **Django** that implements Huffman Encoding from scratch. It allows users to compress and decompress text interactively in the browser, visualize the Huffman tree, inspect code tables, and work with real binary `.huff` files.

---

## Features

- **Text Compression** — Enter any text and get the Huffman-encoded bitstring with a full code table
- **Text Decompression** — Paste a bitstring to decode it back to the original text
- **File Compression** — Upload a `.txt` file and download it as a real binary `.huff` file
- **File Decompression** — Upload a `.huff` file and recover the original plain text
- **Tree Visualization** — Interactive view of the Huffman tree built from character frequencies
- **Metrics Dashboard** — Shannon entropy, average code length, coding efficiency, compression ratio, and space saved

---

## Project Structure

```
huffman_Encoding project/
└── compressor/                         # Django project root (working directory)
    ├── manage.py                       # Django management CLI
    ├── db.sqlite3                      # SQLite database (default Django setup)
    ├── huffman.py                      # Core Huffman logic (pure Python, no dependencies)
    ├── views.py                        # Django views — page render + REST API endpoints
    ├── urls.py                         # App-level URL routing
    ├── tests.py                        # App-level tests
    │
    ├── huffman_project/                # Django settings package
    │   ├── __init__.py
    │   ├── settings.py                 # Project settings (DEBUG, TEMPLATES, DB, etc.)
    │   ├── urls.py                     # Root URL configuration (includes app urls)
    │   ├── wsgi.py                     # WSGI entry point
    │   ├── asgi.py                     # ASGI entry point
    │   └── tests.py                    # Project-level tests
    │
    └── templates/                      # Frontend (served directly via Django views)
        ├── index.html                  # Main single-page application shell
        ├── style.css                   # Full UI stylesheet
        └── app.js                      # Frontend logic — API calls, tree rendering, UI state
```

---

## Tech Stack

| Layer     | Technology                        |
|-----------|-----------------------------------|
| Backend   | Python 3, Django 5.2              |
| Frontend  | Vanilla HTML / CSS / JavaScript   |
| Database  | SQLite3 (default Django)          |
| Algorithm | Custom Huffman implementation     |

---

## Core Module: `huffman.py`

All compression logic lives in a single self-contained file with no third-party dependencies.

| Class / Function            | Purpose                                                                 |
|-----------------------------|-------------------------------------------------------------------------|
| `HuffmanNode`               | Min-heap node with char, frequency, and left/right children             |
| `HuffmanTree`               | Builds the tree, generates codes, encodes/decodes text, computes metrics|
| `pack_bits(bitstring)`      | Converts a binary string into real bytes with padding                   |
| `unpack_bits(bytes, pad)`   | Reverses `pack_bits` — strips padding and returns a bitstring           |
| `compress_to_huff_bytes()`  | Produces a `.huff` binary payload: `HUFF` magic + header JSON + payload |
| `decompress_from_huff_bytes()` | Reads a `.huff` payload and reconstructs the original text           |

### `.huff` File Format

```
[ 4 bytes ] Magic bytes: "HUFF"
[ 4 bytes ] Header length (big-endian unsigned int)
[ N bytes ] JSON header: { "padding": int, "freq": { char: count, ... } }
[ M bytes ] Packed binary bitstream payload
```

---

## API Endpoints

| Method | URL                   | Description                                              |
|--------|-----------------------|----------------------------------------------------------|
| GET    | `/`                   | Renders the main dashboard (`index.html`)                |
| GET    | `/style.css`          | Serves the stylesheet                                    |
| GET    | `/app.js`             | Serves the frontend script                               |
| POST   | `/api/compress`       | Compresses text → returns bitstring, codes, tree, metrics|
| POST   | `/api/decompress`     | Decodes a bitstring using a frequency map               |
| POST   | `/api/compress-file`  | Uploads `.txt`, returns base64-encoded `.huff` payload   |
| POST   | `/api/decompress-file`| Uploads `.huff`, returns decompressed plain text         |

---

## Getting Started

### Prerequisites

- Python 3.10+
- Django 5.2

### Installation

```bash
# Clone the repository
git clone <your-repo-url>
cd "huffman_Encoding project/compressor"

# Install dependencies
pip install django

# Run migrations
python manage.py migrate

# Start the development server
python manage.py runserver
```

Then open your browser at **http://127.0.0.1:8000**.

---

## Running Tests

```bash
cd "huffman_Encoding project/compressor"
python manage.py test
```

Test files are located at:
- `compressor/tests.py` — app-level unit tests
- `compressor/huffman_project/tests.py` — project/integration tests

---

## Notes

- The `SECRET_KEY` in `settings.py` is a development key — replace it before deploying to production.
- `DEBUG = True` and `ALLOWED_HOSTS = ['*']` are set for development only.
- Templates (HTML, CSS, JS) are served directly through Django views rather than as static files.
