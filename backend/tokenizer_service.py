"""Singleton tokenizer service with caching, Unicode script detection, and smart routing."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, Callable

import tiktoken
from tokenizers import Tokenizer

from backend.schemas import AnalyzeResponse, ModelMetrics, ScriptType

ROOT_DIR = Path(__file__).resolve().parent.parent

USD_PER_1M_TOKENS: dict[str, float] = {
    "OpenAI (o200k)": 2.50,
    "Qwen 2.5": 0.15,
    "Sarvam-1": 0.11,
    "Custom 32k (Raw)": 0.11,
    "Custom 48k (Opt)": 0.11,
    "Custom 48k (WS-Opt)": 0.11,
}

USD_TO_INR: float = 94.0

MODEL_ORDER: list[str] = [
    "OpenAI (o200k)",
    "Qwen 2.5",
    "Sarvam-1",
    "Custom 32k (Raw)",
    "Custom 48k (Opt)",
    "Custom 48k (WS-Opt)",
]


def _load_hf_tokenizer(repo_id: str) -> Any:
    """Load a HuggingFace tokenizer preferring the local cache to avoid offline timeouts."""
    try:
        return Tokenizer.from_pretrained(repo_id, local_files_only=True)
    except OSError:
        return Tokenizer.from_pretrained(repo_id)


def _decode_tiktoken_pieces(enc: tiktoken.Encoding, token_ids: list[int]) -> list[str]:
    pieces: list[str] = []
    for tid in token_ids:
        raw_bytes = enc.decode_single_token_bytes(tid)
        pieces.append(raw_bytes.decode("utf-8", errors="replace"))
    return pieces


def _decode_hf_pieces(enc: Any, token_ids: list[int], sentencepiece_space: bool = False) -> list[str]:
    pieces: list[str] = []
    for tid in token_ids:
        raw_tok = enc.id_to_token(tid)
        decoded = enc.decode([tid], skip_special_tokens=False)
        if sentencepiece_space and isinstance(raw_tok, str) and raw_tok.startswith("\u2581"):
            if not decoded.startswith(" "):
                decoded = " " + decoded
        pieces.append(decoded if decoded else str(raw_tok or tid))
    return pieces


def _decode_custom_bpe_pieces(enc: Tokenizer, token_ids: list[int]) -> list[str]:
    return [enc.decode([tid], skip_special_tokens=False) for tid in token_ids]


def detect_script_profile(text: str) -> tuple[ScriptType, float, dict[str, float]]:
    """Inspect Unicode blocks to classify text into Latin, Devanagari, Odia, or Mixed."""
    latin_count = 0
    devanagari_count = 0
    odia_count = 0

    for ch in text:
        cp = ord(ch)
        if (0x0041 <= cp <= 0x005A) or (0x0061 <= cp <= 0x007A) or (0x00C0 <= cp <= 0x024F):
            latin_count += 1
        elif (0x0900 <= cp <= 0x097F) or (0xA8E0 <= cp <= 0xA8FF):
            devanagari_count += 1
        elif 0x0B00 <= cp <= 0x0B7F:
            odia_count += 1

    total = latin_count + devanagari_count + odia_count
    if total == 0:
        return "Latin", 0.0, {"Latin": 1.0, "Devanagari": 0.0, "Odia": 0.0}

    shares = {
        "Latin": latin_count / total,
        "Devanagari": devanagari_count / total,
        "Odia": odia_count / total,
    }
    indic_share = (devanagari_count + odia_count) / total

    active_scripts = [name for name, ratio in shares.items() if ratio >= 0.15]
    if len(active_scripts) >= 2:
        detected: ScriptType = "Mixed"
    else:
        dominant = max(shares, key=lambda k: shares[k])
        detected = dominant  # type: ignore[assignment]

    return detected, round(indic_share * 100, 1), shares


class TokenizerService:
    """Singleton service holding loaded tokenizers and running live analysis."""

    _instance: TokenizerService | None = None

    def __init__(self, root_dir: Path | None = None) -> None:
        self.root_dir = root_dir or ROOT_DIR
        self._encoders: dict[str, Callable[[str], tuple[int, list[str]]]] = {}
        self._loaded: bool = False

    @classmethod
    def get_instance(cls) -> TokenizerService:
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance

    def load(self) -> None:
        """Load and cache all configured tokenizers once without crashing on optional Hub failures."""
        if self._loaded:
            return

        os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

        # 1. OpenAI o200k_base (tiktoken)
        try:
            openai_enc = tiktoken.get_encoding("o200k_base")
            self._encoders["OpenAI (o200k)"] = lambda t: (
                lambda ids: (len(ids), _decode_tiktoken_pieces(openai_enc, ids))
            )(openai_enc.encode(t))
        except Exception as e:
            print(f"[WARN] Failed to load OpenAI o200k: {e}")

        # 2. Qwen 2.5 (via tokenizers Rust library — uses .ids)
        try:
            qwen_enc = _load_hf_tokenizer("Qwen/Qwen2.5-7B-Instruct")
            self._encoders["Qwen 2.5"] = lambda t: (
                lambda ids: (len(ids), _decode_hf_pieces(qwen_enc, ids))
            )(qwen_enc.encode(t).ids)
        except Exception as e:
            print(f"[WARN] Failed to load Qwen 2.5: {e}")

        # 3. Sarvam-1 (optional fallback in case Hub blocks/lacks tokenizer.json)
        try:
            sarvam_enc = _load_hf_tokenizer("sarvamai/sarvam-1")
            self._encoders["Sarvam-1"] = lambda t: (
                lambda ids: (len(ids), _decode_hf_pieces(sarvam_enc, ids, sentencepiece_space=True))
            )(sarvam_enc.encode(t).ids)
        except Exception as e:
            print(f"[WARN] Failed to load Sarvam-1: {e}")

        # 4. Local Custom Tokenizers
        local_models = [
            ("Custom 32k (Raw)", "custom_indic_bpe_32k.json"),
            ("Custom 48k (Opt)", "custom_indic_bpe_48k_opt.json"),
            ("Custom 48k (WS-Opt)", "custom_indic_bpe_48k_ws_opt.json"),
        ]
        for label, filename in local_models:
            path = self.root_dir / filename
            if path.exists():
                enc = Tokenizer.from_file(str(path))
                self._encoders[label] = (
                    lambda e=enc: lambda t: (
                        lambda ids: (len(ids), _decode_custom_bpe_pieces(e, ids))
                    )(e.encode(t).ids)
                )()
            else:
                print(f"[WARN] Local tokenizer file not found: {path}")

        if not self._encoders:
            raise RuntimeError(f"No tokenizers could be loaded! Checked root_dir={self.root_dir}")

        self._loaded = True

    @property
    def loaded_models(self) -> list[str]:
        return [m for m in MODEL_ORDER if m in self._encoders]

    def _recommend_model(
        self,
        detected_script: ScriptType,
        indic_share_pct: float,
        shares: dict[str, float],
        metrics_by_model: dict[str, ModelMetrics],
        baseline_model: str,
    ) -> tuple[str, str]:
        if indic_share_pct > 20.0:
            candidates = [
                m
                for m in ("Custom 48k (WS-Opt)", "Custom 48k (Opt)", "Sarvam-1")
                if m in metrics_by_model
            ]
            if candidates:
                best = min(candidates, key=lambda m: metrics_by_model[m].token_count)
                best_m = metrics_by_model[best]
                script_label = "Odia" if shares["Odia"] >= shares["Devanagari"] else "Devanagari"
                if best == baseline_model:
                    comparison_note = f"matches selected baseline {baseline_model}"
                elif best_m.reduction_vs_baseline_pct >= 0:
                    comparison_note = f"saves {best_m.reduction_vs_baseline_pct}% tokens vs {baseline_model}"
                else:
                    comparison_note = (
                        f"uses {abs(best_m.reduction_vs_baseline_pct)}% more tokens than {baseline_model}"
                    )
                return (
                    best,
                    f"{indic_share_pct}% Indic script detected ({detected_script}; primary {script_label}). "
                    f"Routing to {best} ({comparison_note}; ₹{best_m.cost_per_100k_inr}/100k queries).",
                )
            fallback = next(iter(metrics_by_model))
            return fallback, f"{indic_share_pct}% Indic script detected; routing to {fallback}."

        if "Qwen 2.5" in metrics_by_model:
            qwen_m = metrics_by_model["Qwen 2.5"]
            return (
                "Qwen 2.5",
                f"Latin-dominant text ({100.0 - indic_share_pct:.1f}% Latin). "
                f"Routing to Qwen 2.5 preserves low fertility ({qwen_m.fertility}) at ₹{qwen_m.cost_per_100k_inr}/100k queries.",
            )
        if "OpenAI (o200k)" in metrics_by_model:
            return "OpenAI (o200k)", "Latin-dominant text; routing to OpenAI (o200k) baseline."
        fallback = next(iter(metrics_by_model))
        return fallback, f"Latin-dominant text; routing to {fallback}."

    def analyze(
        self,
        text: str,
        selected_models: list[str] | None = None,
        baseline_model: str = "OpenAI (o200k)",
    ) -> AnalyzeResponse:
        if not self._loaded:
            self.load()

        if baseline_model not in self._encoders:
            if baseline_model == "OpenAI (o200k)" and self._encoders:
                baseline_model = self.loaded_models[0]
            else:
                raise ValueError(f"Unknown or unloaded baseline model: {baseline_model}")

        available = self.loaded_models
        if selected_models is None or len(selected_models) == 0:
            target_models = available
        else:
            unknown = [m for m in selected_models if m not in self._encoders]
            if unknown:
                raise ValueError(f"Unknown or unloaded model(s): {', '.join(unknown)}")
            selected_set = set(selected_models)
            target_models = [m for m in available if m in selected_set]

        detected_script, indic_share_pct, shares = detect_script_profile(text)
        word_count = max(len(text.split()), 1)

        baseline_count, _ = self._encoders[baseline_model](text)
        oa_count, _ = (
            self._encoders["OpenAI (o200k)"](text)
            if "OpenAI (o200k)" in self._encoders
            else (baseline_count, [])
        )

        results: list[ModelMetrics] = []
        metrics_by_model: dict[str, ModelMetrics] = {}

        for name in target_models:
            tok_count, pieces = self._encoders[name](text)
            fertility = round(tok_count / word_count, 2)
            reduction_pct = (
                round(((oa_count - tok_count) / oa_count) * 100, 1) if oa_count > 0 else 0.0
            )
            reduction_vs_baseline_pct = (
                round(((baseline_count - tok_count) / baseline_count) * 100, 1)
                if baseline_count > 0
                else 0.0
            )
            cost_usd = (tok_count * 100_000 / 1_000_000) * USD_PER_1M_TOKENS[name]
            cost_inr = cost_usd * USD_TO_INR

            metric = ModelMetrics(
                model_name=name,
                token_count=tok_count,
                word_count=word_count,
                fertility=fertility,
                reduction_vs_openai_pct=reduction_pct,
                reduction_vs_baseline_pct=reduction_vs_baseline_pct,
                cost_per_100k_usd=round(cost_usd, 2),
                cost_per_100k_inr=round(cost_inr, 2),
                tokens=pieces,
            )
            results.append(metric)
            metrics_by_model[name] = metric

        recommended_model, routing_reason = self._recommend_model(
            detected_script=detected_script,
            indic_share_pct=indic_share_pct,
            shares=shares,
            metrics_by_model=metrics_by_model,
            baseline_model=baseline_model,
        )

        return AnalyzeResponse(
            detected_script=detected_script,
            baseline_model=baseline_model,
            recommended_model=recommended_model,
            routing_reason=routing_reason,
            indic_share_pct=indic_share_pct,
            results=results,
        )

    def load_benchmarks(self) -> dict[str, Any]:
        benchmarks_path = self.root_dir / "benchmark_results.json"
        if not benchmarks_path.exists():
            raise FileNotFoundError(f"Benchmark file not found: {benchmarks_path}")
        with benchmarks_path.open("r", encoding="utf-8") as f:
            return json.load(f)