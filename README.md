# Indic Token Bench

A full-stack multilingual tokenization analyzer, cost estimator, and model-routing workbench comparing frontier and Indic-optimized tokenizers across **English**, **Hindi (Devanagari)**, and **Odia (ଓଡ଼ିଆ)**.

It wraps six tokenizers—OpenAI `o200k_base`, `Qwen/Qwen2.5-7B-Instruct`, `sarvamai/sarvam-1`, `custom_indic_bpe_32k.json` (raw 32k baseline), `custom_indic_bpe_48k_opt.json` (48k syllable v1), and `custom_indic_bpe_48k_ws_opt.json` (48k NFC + whitespace + explicit akshara/matra-protected BPE)—alongside precomputed metrics in `benchmark_results.json` into a **FastAPI** backend and a **React + Vite + Tailwind CSS + Recharts** dashboard.

---

## Repository Structure

```text
indic-token-bench/
├── 01_train_indic_bpe_48k.py         # Primary tokenizer training script (48k WS-Opt)
├── 02_comparison.py                  # Offline benchmark script -> benchmark_results.json
├── custom_indic_bpe_48k_ws_opt.json  # Trained 48k whitespace + akshara-optimized BPE
├── custom_indic_bpe_48k_opt.json     # Trained 48k syllable v1 BPE
├── custom_indic_bpe_32k.json         # Trained 32k raw ByteLevel BPE baseline
├── benchmark_results.json            # Precomputed multilingual benchmark metrics
├── reference/
│   ├── 01_bpe_32k_raw_baseline.py    # Reference: original 32k raw ByteLevel BPE script
│   └── 02_bpe_48k_syllable_v1.py     # Reference: first 48k NFC + Indic-block BPE script
├── backend/
│   ├── main.py                       # FastAPI app, CORS, /api/health, /api/analyze, /api/benchmarks
│   ├── schemas.py                    # Strict Pydantic v2 request/response schemas
│   ├── tokenizer_service.py          # Singleton tokenizer cache, Unicode detector & smart router
│   └── test_api.py                   # Pytest suite (14 tests)
└── frontend/
    └── src/                          # React + Vite + Tailwind + Recharts dashboard
```

---

## Architecture Flow

```text
+-------------------------------------------------------------------+
|                   React + Vite Frontend (:5173)                   |
|                                                                   |
|  [Tab 1: Live Token & Cost Sandbox]                               |
|   - English / Hindi / Odia presets, custom prompt, model toggles  |
|   - Selectable Main Benchmark baseline (dropdown & card button)   |
|   - Detected Unicode Script badge & Smart Routing banner          |
|   - Side-by-side metric cards + interactive Token Boundary Chips  |
|   - Export JSON comparison                                        |
|                                                                   |
|  [Tab 2: Multilingual Benchmark Explorer]                         |
|   - Selectable Main Benchmark baseline across matrix & KPIs       |
|   - Recharts grouped bar charts (Tokens & Cost in ₹ INR / $ USD)  |
|   - Ablation view: Custom 32k (Raw) -> Custom 48k (Opt)           |
+-----------------------------+-------------------------------------+
                              | HTTP / JSON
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
|            custom_indic_bpe_32k, custom_indic_bpe_48k_opt,        |
|            custom_indic_bpe_48k_ws_opt                            |
|  - Unicode block scanner: Latin / Devanagari / Odia / Mixed       |
|  - Smart router: recommends Custom 48k (WS-Opt/Opt) / Sarvam-1    |
|    when Devanagari + Odia characters exceed 20%, else Qwen 2.5    |
+-------------------------------------------------------------------+
```

---

## Local Setup & Running

### 1. Backend (FastAPI)

Install Python dependencies into `.venv`:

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

Open `http://localhost:5173` in your browser. If your backend is running on a non-default port (e.g. `8001`), set `VITE_API_BASE_URL=http://127.0.0.1:8001` before starting Vite.

To create a production bundle:

```powershell
cd frontend
npm run build
```

---

## Module Walkthrough (Plain English)

### Training, Reference & Offline Benchmark Scripts
- **`01_train_indic_bpe_48k.py`**: Primary tokenizer trainer (`custom_indic_bpe_48k_ws_opt.json`). Streams 150,000 weighted documents (40% Hindi, 40% Odia from `ai4bharat/sangraha`, 20% English from `HuggingFaceFW/fineweb`), normalizes text (`NFC`, CRLF → `\n`, collapses `\u00A0`/tabs/spaces), protects explicit Devanagari & Odia akshara/matra/halant/ZWJ sequences via regex, isolates individual digits, and trains a 48k ByteLevel BPE (`min_frequency=5`).
- **`reference/01_bpe_32k_raw_baseline.py`**: Earlier 32k baseline trainer (`custom_indic_bpe_32k.json`) using default `ByteLevel` pre-tokenization on 60,000 documents (equal 1/3 Hindi/Odia/English split).
- **`reference/02_bpe_48k_syllable_v1.py`**: First 48k Indic-optimized iteration (`custom_indic_bpe_48k_opt.json`) introducing `NFC()` normalization and a broad Indic Unicode block regex before `ByteLevel`.
- **`02_comparison.py`**: Runs tokenizers on representative English, Hindi, and Odia agricultural e-KYC notices, computes fertility (`tokens / word`), percentage token reduction vs OpenAI `o200k_base`, and 100k-query inference costs in USD and INR (`$1 = ₹94`), and writes `benchmark_results.json`.

### Backend (`backend/`)
- **`backend/schemas.py`**: Defines strict Pydantic v2 models (`extra="forbid"`). `AnalyzeRequest` validates that `text` is 1–5000 characters and not whitespace-only, and accepts optional `selected_models` and `baseline_model` (default `"OpenAI (o200k)"`). `ModelMetrics` packages token counts, fertility, % reduction vs OpenAI and vs the chosen baseline, USD/INR costs, and decoded subword `tokens`. `AnalyzeResponse` returns the detected script, `baseline_model`, `recommended_model`, routing explanation, Indic character share, and per-model metrics.
- **`backend/tokenizer_service.py`**: Implements the `TokenizerService` singleton loaded once during FastAPI's `lifespan` startup. It caches all six tokenizers in memory, decodes individual token IDs into human-readable subword chips, inspects Unicode codepoints (`Latin`, `Devanagari`, `Odia`, or `Mixed`), computes relative token reductions against any chosen `baseline_model`, and recommends the lowest-token Indic optimizer (`Custom 48k (WS-Opt)`, `Custom 48k (Opt)`, or `Sarvam-1`) when Indic characters exceed 20%.
- **`backend/main.py`**: Configures the FastAPI app, enables CORS for local Vite origins, wires the startup `lifespan`, and exposes `GET /api/health`, `POST /api/analyze`, and `GET /api/benchmarks`.
- **`backend/test_api.py`**: `pytest` suite (14 tests) using FastAPI's `TestClient` to verify `/api/health`, `/api/benchmarks`, live English/Hindi/Odia/Mixed tokenization, custom `baseline_model` calculations, model filtering, and validation errors (`422` / `400`).

### Frontend (`frontend/src/`)
- **`frontend/src/types.ts`**: Shared TypeScript interfaces matching the backend schemas, the three one-click government scheme notice presets, and per-model chart colors.
- **`frontend/src/api.ts`**: Typed `fetch` wrappers (`fetchHealth`, `analyzeText`, `fetchBenchmarks`) targeting `VITE_API_BASE_URL` (defaulting to `http://localhost:8000`) with clean FastAPI error extraction.
- **`frontend/src/components/TokenBoundaryChips.tsx`**: Renders decoded subword pieces as alternating color-coded chips with a whitespace-marker toggle (`·`), red highlighting for broken UTF-8 byte fragments (`\uFFFD`), and hover inspection showing token index and raw JSON string.
- **`frontend/src/components/LiveSandbox.tsx`**: Implements Tab 1 (**Live Token & Cost Sandbox**) with preset notice buttons, a **Main Benchmark** selector + per-card **`Set baseline`** buttons, tokenizer filter pills, Unicode script badge, Smart Model Routing banner, side-by-side metric cards, and an **Export JSON** download button.
- **`frontend/src/components/BenchmarkExplorer.tsx`**: Implements Tab 2 (**Multilingual Benchmark Explorer**) with a **Main Benchmark** selector, Recharts grouped bar charts comparing Token Count and Cost per 100k Queries (`₹ INR` / `$ USD` toggle) across English, Hindi, and Odia, a `Custom 32k (Raw)` → `Custom 48k (Opt)` ablation chart, and a full benchmark matrix.
- **`frontend/src/App.tsx`**: Top-level shell managing navigation between the two dashboard tabs and displaying live API connection status.
