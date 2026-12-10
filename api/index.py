import os
import sys
from pathlib import Path

# Must be set BEFORE importing backend/tokenizer libraries
os.environ["HF_HOME"] = "/tmp/huggingface"
os.environ["HF_HUB_CACHE"] = "/tmp/huggingface/hub"
os.environ["TIKTOKEN_CACHE_DIR"] = "/tmp/tiktoken"
os.environ["TMPDIR"] = "/tmp"

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.main import app