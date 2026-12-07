"""Strict Pydantic v2 request and response schemas for Indic Token Bench API."""

from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator


ScriptType = Literal["Latin", "Devanagari", "Odia", "Mixed"]


class AnalyzeRequest(BaseModel):
    """Request payload for live multi-tokenizer analysis."""

    model_config = ConfigDict(extra="forbid")

    text: str = Field(
        ...,
        min_length=1,
        max_length=5000,
        description="Input text to tokenize and benchmark (1 to 5000 characters).",
    )
    selected_models: list[str] | None = Field(
        default=None,
        description="Optional list of tokenizer names to run. Defaults to all loaded tokenizers.",
    )
    baseline_model: str = Field(
        default="OpenAI (o200k)",
        description="Reference tokenizer used as the main benchmark baseline for % reduction.",
    )

    @field_validator("text")
    @classmethod
    def validate_non_whitespace_text(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("text must contain at least one non-whitespace character.")
        return value


class ModelMetrics(BaseModel):
    """Tokenization, fertility, and cost metrics for a single tokenizer."""

    model_config = ConfigDict(extra="forbid")

    model_name: str
    token_count: int = Field(..., ge=0)
    word_count: int = Field(..., ge=1)
    fertility: float = Field(..., ge=0.0)
    reduction_vs_openai_pct: float
    reduction_vs_baseline_pct: float
    cost_per_100k_usd: float = Field(..., ge=0.0)
    cost_per_100k_inr: float = Field(..., ge=0.0)
    tokens: list[str] = Field(
        default_factory=list,
        description="Decoded subword pieces for rendering token boundary chips.",
    )


class AnalyzeResponse(BaseModel):
    """Response payload containing detected Unicode script, routing recommendation, and model metrics."""

    model_config = ConfigDict(extra="forbid")

    detected_script: ScriptType
    baseline_model: str
    recommended_model: str
    routing_reason: str
    indic_share_pct: float = Field(..., ge=0.0, le=100.0)
    results: list[ModelMetrics]


class HealthResponse(BaseModel):
    """Health check response reporting loaded tokenizers and benchmark status."""

    model_config = ConfigDict(extra="forbid")

    status: Literal["ok"]
    loaded_models: list[str]
    benchmarks_available: bool
