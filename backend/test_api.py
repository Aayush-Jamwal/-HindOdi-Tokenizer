"""Pytest suite for the Indic Token Bench FastAPI backend."""

import pytest
from fastapi.testclient import TestClient

from backend.main import app


ENGLISH_SAMPLE = (
    "Farmers must complete e-KYC verification before Friday to receive "
    "the direct benefit transfer under the crop insurance scheme."
)
HINDI_SAMPLE = (
    "फसल बीमा योजना के तहत प्रत्यक्ष लाभ अंतरण प्राप्त करने के लिए "
    "किसानों को शुक्रवार से पहले ई-केवाईसी सत्यापन पूरा करना होगा।"
)
ODIA_SAMPLE = (
    "ଫସଲ ବୀମା ଯୋଜନା ଅଧୀନରେ ପ୍ରତ୍ୟକ୍ଷ ଲାଭ ହସ୍ତାନ୍ତର ପାଇବା ପାଇଁ "
    "କୃଷକମାନଙ୍କୁ ଶୁକ୍ରବାର ପୂର୍ବରୁ ଇ-କେୱାଇସି ଯାଞ୍ଚ ସମ୍ପୂର୍ଣ୍ଣ କରିବାକୁ ପଡିବ।"
)


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client


def test_health_endpoint(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "ok"
    assert data["benchmarks_available"] is True
    for expected in ("OpenAI (o200k)", "Qwen 2.5", "Sarvam-1", "Custom 48k (Opt)"):
        assert expected in data["loaded_models"]
    from pathlib import Path

    if (Path(__file__).resolve().parent.parent / "custom_indic_bpe_48k_ws_opt.json").exists():
        assert "Custom 48k (WS-Opt)" in data["loaded_models"]


def test_benchmarks_endpoint(client: TestClient):
    res = client.get("/api/benchmarks")
    assert res.status_code == 200
    data = res.json()
    assert set(data.keys()) >= {"English", "Hindi", "Odia"}
    assert data["Odia"]["Custom 48k (Opt)"]["tokens"] == 23


def test_analyze_english(client: TestClient):
    res = client.post("/api/analyze", json={"text": ENGLISH_SAMPLE})
    assert res.status_code == 200
    data = res.json()
    assert data["detected_script"] == "Latin"
    assert data["indic_share_pct"] == 0.0
    assert data["recommended_model"] == "Qwen 2.5"

    by_model = {item["model_name"]: item for item in data["results"]}
    assert by_model["OpenAI (o200k)"]["token_count"] == 22
    assert by_model["Qwen 2.5"]["token_count"] == 22
    assert by_model["Custom 48k (Opt)"]["token_count"] == 26
    for item in data["results"]:
        assert len(item["tokens"]) == item["token_count"]
        assert item["cost_per_100k_inr"] == round(item["cost_per_100k_usd"] * 94.0, 2) or abs(
            item["cost_per_100k_inr"] - item["cost_per_100k_usd"] * 94.0
        ) < 1.0


def test_analyze_hindi(client: TestClient):
    res = client.post("/api/analyze", json={"text": HINDI_SAMPLE})
    assert res.status_code == 200
    data = res.json()
    assert data["detected_script"] == "Devanagari"
    assert data["indic_share_pct"] == 100.0
    assert data["recommended_model"] in {"Custom 48k (WS-Opt)", "Custom 48k (Opt)", "Sarvam-1"}

    by_model = {item["model_name"]: item for item in data["results"]}
    assert by_model["OpenAI (o200k)"]["token_count"] == 32
    assert by_model["Qwen 2.5"]["token_count"] == 108
    assert by_model["Sarvam-1"]["token_count"] == 30
    assert by_model["Custom 48k (Opt)"]["token_count"] == 28
    assert by_model["Custom 48k (Opt)"]["reduction_vs_openai_pct"] == 12.5


def test_analyze_odia(client: TestClient):
    res = client.post("/api/analyze", json={"text": ODIA_SAMPLE})
    assert res.status_code == 200
    data = res.json()
    assert data["detected_script"] == "Odia"
    assert data["indic_share_pct"] == 100.0
    assert data["recommended_model"] in {"Custom 48k (WS-Opt)", "Custom 48k (Opt)"}

    by_model = {item["model_name"]: item for item in data["results"]}
    assert by_model["OpenAI (o200k)"]["token_count"] == 125
    assert by_model["Qwen 2.5"]["token_count"] == 258
    assert by_model["Sarvam-1"]["token_count"] == 39
    assert by_model["Custom 48k (Opt)"]["token_count"] == 23
    assert by_model["Custom 48k (Opt)"]["reduction_vs_openai_pct"] == 81.6


def test_analyze_mixed_script_detection(client: TestClient):
    mixed_text = "Please verify your फसल बीमा योजना and କୃଷକ ପଞ୍ଜୀକରଣ before Friday."
    res = client.post("/api/analyze", json={"text": mixed_text})
    assert res.status_code == 200
    data = res.json()
    assert data["detected_script"] == "Mixed"
    assert data["indic_share_pct"] > 20.0
    assert data["recommended_model"] in {"Custom 48k (WS-Opt)", "Custom 48k (Opt)", "Sarvam-1"}


def test_analyze_selected_models_filter(client: TestClient):
    res = client.post(
        "/api/analyze",
        json={"text": ODIA_SAMPLE, "selected_models": ["Custom 48k (Opt)"]},
    )
    assert res.status_code == 200
    data = res.json()
    assert len(data["results"]) == 1
    assert data["results"][0]["model_name"] == "Custom 48k (Opt)"
    assert data["results"][0]["reduction_vs_openai_pct"] == 81.6


@pytest.mark.parametrize("bad_text", ["", "   ", "\n\t  ", "a" * 5001])
def test_analyze_validation_errors(client: TestClient, bad_text: str):
    res = client.post("/api/analyze", json={"text": bad_text})
    assert res.status_code == 422


def test_analyze_unknown_model_error(client: TestClient):
    res = client.post(
        "/api/analyze",
        json={"text": "Hello world", "selected_models": ["NonExistentTokenizer"]},
    )
    assert res.status_code == 400


def test_analyze_custom_baseline_model(client: TestClient):
    res = client.post(
        "/api/analyze",
        json={"text": ODIA_SAMPLE, "baseline_model": "Qwen 2.5"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["baseline_model"] == "Qwen 2.5"
    by_model = {item["model_name"]: item for item in data["results"]}
    assert by_model["Qwen 2.5"]["reduction_vs_baseline_pct"] == 0.0
    # 258 -> 23 is 91.1% reduction vs Qwen 2.5
    assert by_model["Custom 48k (Opt)"]["reduction_vs_baseline_pct"] == 91.1
    assert by_model["Custom 48k (Opt)"]["reduction_vs_openai_pct"] == 81.6


def test_analyze_unknown_baseline_error(client: TestClient):
    res = client.post(
        "/api/analyze",
        json={"text": "Hello world", "baseline_model": "NonExistentBaseline"},
    )
    assert res.status_code == 400
