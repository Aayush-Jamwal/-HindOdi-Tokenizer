export type ScriptType = "Latin" | "Devanagari" | "Odia" | "Mixed";

export interface AnalyzeRequest {
  text: string;
  selected_models?: string[];
  baseline_model?: string;
}

export interface ModelMetrics {
  model_name: string;
  token_count: number;
  word_count: number;
  fertility: number;
  reduction_vs_openai_pct: number;
  reduction_vs_baseline_pct: number;
  cost_per_100k_usd: number;
  cost_per_100k_inr: number;
  tokens: string[];
}

export interface AnalyzeResponse {
  detected_script: ScriptType;
  baseline_model: string;
  recommended_model: string;
  routing_reason: string;
  indic_share_pct: number;
  results: ModelMetrics[];
}

export interface HealthResponse {
  status: "ok";
  loaded_models: string[];
  benchmarks_available: boolean;
}

export interface BenchmarkMetricEntry {
  tokens: number;
  words: number;
  fertility: number;
  token_reduction_vs_openai_pct: number;
  cost_per_100k_usd: number;
  cost_per_100k_inr: number;
}

export type BenchmarkData = Record<string, Record<string, BenchmarkMetricEntry>>;

export interface PresetSample {
  id: "en" | "hi" | "or";
  label: string;
  scriptHint: string;
  text: string;
}

export const PRESET_SAMPLES: PresetSample[] = [
  {
    id: "en",
    label: "English Notice",
    scriptHint: "Latin",
    text: "Farmers must complete e-KYC verification before Friday to receive the direct benefit transfer under the crop insurance scheme.",
  },
  {
    id: "hi",
    label: "Hindi Notice",
    scriptHint: "Devanagari",
    text: "फसल बीमा योजना के तहत प्रत्यक्ष लाभ अंतरण प्राप्त करने के लिए किसानों को शुक्रवार से पहले ई-केवाईसी सत्यापन पूरा करना होगा।",
  },
  {
    id: "or",
    label: "Odia Notice",
    scriptHint: "Odia",
    text: "ଫସଲ ବୀମା ଯୋଜନା ଅଧୀନରେ ପ୍ରତ୍ୟକ୍ଷ ଲାଭ ହସ୍ତାନ୍ତର ପାଇବା ପାଇଁ କୃଷକମାନଙ୍କୁ ଶୁକ୍ରବାର ପୂର୍ବରୁ ଇ-କେୱାଇସି ଯାଞ୍ଚ ସମ୍ପୂର୍ଣ୍ଣ କରିବାକୁ ପଡିବ।",
  },
];

export const MODEL_COLORS: Record<string, string> = {
  "OpenAI (o200k)": "#64748b",
  "Qwen 2.5": "#f59e0b",
  "Sarvam-1": "#3b82f6",
  "Custom 32k (Raw)": "#a855f7",
  "Custom 48k (Opt)": "#10b981",
  "Custom 48k (WS-Opt)": "#06b6d4",
};
