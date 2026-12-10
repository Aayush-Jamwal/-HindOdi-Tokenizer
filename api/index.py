import os
import sys
from pathlib import Path

# Ensure repo root is on Python path so `backend.*` imports cleanly
ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

# Vercel's filesystem is read-only except /tmp — point caches to /tmp
os.environ["HF_HOME"] = "/tmp/huggingface"
os.environ["TIKTOKEN_CACHE_DIR"] = "/tmp/tiktoken"

from backend.main import app  # Vercel natively detects and serves the FastAPI `app` instance