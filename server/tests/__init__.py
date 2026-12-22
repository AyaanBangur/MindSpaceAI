"""Test package for the MindSpace chat backend.

Importing this package forces the server into mock mode (no API keys), so
no test can ever call a real model by accident — the live spot check is a
separate, explicit command (tests/run_corpus.py --mode live). It has to run
before any server module is imported, because the server reads its keys at
import time and python-dotenv never overrides variables that already exist.
"""
import os
import sys
from pathlib import Path

os.environ["GEMINI_API_KEY"] = ""
os.environ["ANTHROPIC_API_KEY"] = ""

SERVER_DIR = Path(__file__).resolve().parents[1]
if str(SERVER_DIR) not in sys.path:
    sys.path.insert(0, str(SERVER_DIR))
