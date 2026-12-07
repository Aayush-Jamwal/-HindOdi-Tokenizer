# Indic Token Bench

A full-stack multilingual tokenization analyzer, cost estimator, and model-routing workbench comparing frontier and Indic-optimized tokenizers across **English**, **Hindi (Devanagari)**, and **Odia (ଓଡ଼ିଆ)**.

It wraps five tokenizers—OpenAI `o200k_base`, `Qwen/Qwen2.5-7B-Instruct`, `sarvamai/sarvam-1`, `custom_indic_bpe_32k.json` (raw 32k baseline), and `custom_indic_bpe_48k_opt.json` (NFC + Indic syllable-preserving 48k BPE)—alongside precomputed metrics in `benchmark_results.json` into a **FastAPI** backend and a **React + Vite + Tailwind CSS + Recharts** dashboard.

---

## Architecture Flow

```text
+-------------------------------------------------------------------+
|                   React + Vite Frontend (:5173)                   |
|                                                                   |
|  [Tab 1: Live Token & Cost Sandbox]                               |
|   - English / Hindi / Odia presets, custom prompt, model toggles  |
|   - Detected Unicode Script badge & Smart Routing banner          |
|   - Side-by-side metric cards + interactive Token Boundary Chips  |
|   - Export JSON comparison                                        |
|                                                                   |
|  [Tab 2: Multilingual Benchmark Explorer]                         |
|   - Recharts grouped bar charts (Tokens & Cost in ₹ INR / $ USD)  |
|   - Ablation view: Custom 32k (Raw) -> Custom 48k (Opt)           |
+-----------------------------+-------------------------------------+
                              | HTTP / JSON (CORS: localhost:5173)
                              v
+-------------------------------------------------------------------+
|                      FastAPI Backend (:8000)                      |
|                                                                   |
|  GET  /api/health      -> loaded models & benchmark availability  |
|  POST /api/analyze     -> Pydantic v2 validation -> live metrics  |
|  GET  /api/benchmarks  -> serves benchmark_results.json           |
+-----------------------------+-------------------------------------+
                              |
                              v
+-------------------------------------------------------------------+
|               TokenizerService Singleton (lifespan)               |
|                                                                   |
|  - Caches: o200k_base, Qwen2.5-7B-Instruct, sarvamai/sarvam-1,    |
|            custom_indic_bpe_48k_opt.json, custom_indic_bpe_32k    |
|  - Unicode block scanner: Latin / Devanagari / Odia / Mixed       |
|  - Smart router: recommends Custom 48k (Opt) / Sarvam-1 when      |
|    Devanagari + Odia characters exceed 20%, else Qwen 2.5         |
+-------------------------------------------------------------------+
```

---

## Local Setup & Running

### 1. Backend (FastAPI)

Create/activate the virtual environment and install Python dependencies:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Start the FastAPI server on port `8000`:

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --port 8000
```

> **Note:** On startup (`lifespan`), `TokenizerService` loads HuggingFace tokenizers from the local cache (`local_files_only=True`) before falling back to the Hub, keeping startup fast even offline. Ensure you have run `02_comparison.py` or cached `Qwen/Qwen2.5-7B-Instruct` and `sarvamai/sarvam-1` locally once.

Run the backend test suite:

```powershell
.\.venv\Scripts\python.exe -m pytest backend/test_api.py -v
```

### 2. Frontend (React + Vite)

Install Node dependencies and start the Vite dev server on port `5173`:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

To create a production bundle:

```powershell
cd frontend
npm run build
```

---

## Module Walkthrough (Plain English)

### Training & Offline Benchmark Scripts (Root)
- **`01_train_tokenizer.py`**: Streams a weighted corpus (40% Hindi, 40% Odia from `ai4bharat/sangraha`, 20% English from `HuggingFaceFW/fineweb`) and trains the optimized 48k BPE tokenizer (`custom_indic_bpe_48k_opt.json`) using canonical `NFC` Unicode normalization, an Indic orthographic syllable pre-tokenizer regex (`\u0900-\u097F`, `\u0B00-\u0B7F`), and `min_frequency=5` to filter OCR noise.
- **`02_comparison.py`**: Runs all loaded tokenizers on representative English, Hindi, and Odia agricultural e-KYC notices, computes fertility (`tokens / word`), percentage token reduction vs OpenAI `o200k_base`, and 100k-query inference costs in USD and INR (`$1 = ₹94`), and writes `benchmark_results.json`.

### Backend (`backend/`)
- **`backend/schemas.py`**: Defines strict Pydantic v2 models (`extra="forbid"`). `AnalyzeRequest` validates that `text` is 1–5000 characters and not whitespace-only, and accepts an optional `selected_models` filter. `ModelMetrics` packages token counts, fertility, % reduction vs OpenAI, USD/INR costs, and decoded subword `tokens` strings. `AnalyzeResponse` returns the detected Unicode script, recommended model, routing explanation, Indic character share, and per-model metrics. `HealthResponse` reports readiness.
- **`backend/tokenizer_service.py`**: Implements the `TokenizerService` singleton loaded once during FastAPI's `lifespan` startup. It caches all five tokenizers in memory, decodes individual token IDs into human-readable subword chips (preserving leading spaces and surfacing UTF-8 byte fragments), inspects Unicode codepoints (`Latin`, `Devanagari`, `Odia`, or `Mixed`), and recommends `Custom 48k (Opt)` or `Sarvam-1` whenever Indic characters exceed 20% (or `Qwen 2.5` for cost-efficient Latin text).
- **`backend/main.py`**: Configures the FastAPI app, enables CORS for `http://localhost:5173`, wires the startup `lifespan`, and exposes `GET /api/health`, `POST /api/analyze`, and `GET /api/benchmarks`.
- **`backend/test_api.py`**: `pytest` suite using FastAPI's `TestClient` to verify `/api/health`, `/api/benchmarks`, live English/Hindi/Odia/Mixed tokenization and exact token-count parity with `benchmark_results.json`, model filtering, and validation errors (`422` for empty/whitespace/oversized inputs, `400` for unknown models).

### Frontend (`frontend/src/`)
- **`frontend/src/types.ts`**: Shared TypeScript interfaces matching the backend schemas, the three one-click government scheme notice presets, and consistent per-model chart colors.
- **`frontend/src/api.ts`**: Typed `fetch` wrappers (`fetchHealth`, `analyzeText`, `fetchBenchmarks`) targeting `http://localhost:8000` (configurable via `VITE_API_BASE_URL`) with clean FastAPI error extraction.
- **`frontend/src/components/TokenBoundaryChips.tsx`**: Renders decoded subword pieces as alternating color-coded chips with a whitespace-marker toggle (`·`), red highlighting for broken UTF-8 byte fragments (`\uFFFD`), and hover inspection showing token index and raw JSON string.
- **`frontend/src/components/LiveSandbox.tsx`**: Implements Tab 1 (**Live Token & Cost Sandbox**) with preset notice buttons, character/word counter, tokenizer toggle pills, Unicode script badge, Smart Model Routing recommendation banner, side-by-side metric cards, and an **Export JSON** download button.
- **`frontend/src/components/BenchmarkExplorer.tsx`**: Implements Tab 2 (**Multilingual Benchmark Explorer**) using Recharts grouped bar charts to compare Token Count and Cost per 100k Queries (`₹ INR` / `$ USD` toggle) across English, Hindi, and Odia, alongside a dedicated `Custom 32k (Raw)` → `Custom 48k (Opt)` ablation chart and full data matrix.
- **`frontend/src/App.tsx`**: Top-level shell managing navigation between the two dashboard tabs and displaying live API connection status.
