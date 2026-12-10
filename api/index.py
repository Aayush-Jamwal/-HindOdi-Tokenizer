import os
import sys
import traceback
from pathlib import Path

os.environ["HF_HOME"] = "/tmp/huggingface"
os.environ["HF_HUB_CACHE"] = "/tmp/huggingface/hub"
os.environ["TIKTOKEN_CACHE_DIR"] = "/tmp/tiktoken"
os.environ["TMPDIR"] = "/tmp"

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

try:
    from backend.main import app
    # Eagerly trigger tokenizer loading right now so any FileNotFoundError/RuntimeError is caught here
    from backend.tokenizer_service import TokenizerService
    TokenizerService.get_instance().load()
except Exception:
    from fastapi import FastAPI
    from fastapi.responses import PlainTextResponse

    err = traceback.format_exc()
    files_in_root = [p.name for p in ROOT_DIR.iterdir()] if ROOT_DIR.exists() else []
    app = FastAPI()

    @app.api_route("/{path:path}", methods=["GET", "POST"])
    def show_startup_error(path: str):
        return PlainTextResponse(
            f"ROOT_DIR: {ROOT_DIR}\nFILES IN ROOT: {files_in_root}\n\nTRACEBACK:\n{err}",
            status_code=500,
        )