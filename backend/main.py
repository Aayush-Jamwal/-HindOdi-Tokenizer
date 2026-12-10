"""FastAPI application entrypoint for Indic Token Bench."""

from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from backend.schemas import AnalyzeRequest, AnalyzeResponse, HealthResponse
from backend.tokenizer_service import ROOT_DIR, TokenizerService


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Preload and cache all tokenizers once at application startup."""
    service = TokenizerService.get_instance()
    service.load()
    yield


app = FastAPI(
    title="Indic Token Bench API",
    description="Live multilingual tokenizer comparison, fertility analysis, and cost routing API.",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    openapi_url="/openapi.json"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://indic-tokenizer.vercel.app/"
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5175",
        "http://127.0.0.1:5175",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health", response_model=HealthResponse)
def health_check() -> HealthResponse:
    """Return service health and currently loaded tokenizer models."""
    service = TokenizerService.get_instance()
    return HealthResponse(
        status="ok",
        loaded_models=service.loaded_models,
        benchmarks_available=(ROOT_DIR / "benchmark_results.json").exists(),
    )


@app.post("/api/analyze", response_model=AnalyzeResponse)
def analyze_text(payload: AnalyzeRequest) -> AnalyzeResponse:
    """Analyze input text across selected or all loaded tokenizers."""
    service = TokenizerService.get_instance()
    try:
        return service.analyze(
            text=payload.text,
            selected_models=payload.selected_models,
            baseline_model=payload.baseline_model,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/benchmarks")
def get_benchmarks() -> dict[str, Any]:
    """Serve precomputed multilingual benchmark metrics from benchmark_results.json."""
    service = TokenizerService.get_instance()
    try:
        return service.load_benchmarks()
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
