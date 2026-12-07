import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
  Play,
  Route,
  Sparkles,
} from "lucide-react";
import { analyzeText } from "../api";
import { PRESET_SAMPLES, type AnalyzeResponse, type ScriptType } from "../types";
import { TokenBoundaryChips } from "./TokenBoundaryChips";

interface LiveSandboxProps {
  availableModels: string[];
}

const SCRIPT_BADGE_STYLES: Record<ScriptType, string> = {
  Latin: "border-slate-300 bg-slate-100 text-slate-800",
  Devanagari: "border-indigo-300 bg-indigo-50 text-indigo-800",
  Odia: "border-emerald-300 bg-emerald-50 text-emerald-800",
  Mixed: "border-amber-300 bg-amber-50 text-amber-800",
};

export function LiveSandbox({ availableModels }: LiveSandboxProps) {
  const [text, setText] = useState<string>(PRESET_SAMPLES[2].text);
  const [selectedModels, setSelectedModels] = useState<string[]>([]);
  const [baselineModel, setBaselineModel] = useState<string>("OpenAI (o200k)");
  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (availableModels.length > 0 && selectedModels.length === 0) {
      setSelectedModels(availableModels);
    }
    if (availableModels.length > 0 && !availableModels.includes(baselineModel)) {
      setBaselineModel(availableModels[0]);
    }
  }, [availableModels, selectedModels.length, baselineModel]);

  const runAnalysis = async (
    inputText: string,
    modelsToRun?: string[],
    baselineOverride?: string
  ) => {
    const trimmed = inputText.trim();
    if (!trimmed) {
      setError("Please enter non-empty text (1 to 5000 characters).");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const models =
        modelsToRun && modelsToRun.length > 0
          ? modelsToRun
          : selectedModels.length > 0
            ? selectedModels
            : undefined;
      const activeBaseline = baselineOverride ?? baselineModel;
      const res = await analyzeText({
        text: inputText,
        selected_models: models,
        baseline_model: activeBaseline,
      });
      setAnalysis(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to analyze text.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void runAnalysis(PRESET_SAMPLES[2].text);
    // Run initial analysis once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePresetClick = (presetText: string) => {
    setText(presetText);
    void runAnalysis(presetText);
  };

  const handleBaselineChange = (newBaseline: string) => {
    setBaselineModel(newBaseline);
    void runAnalysis(text, selectedModels, newBaseline);
  };

  const toggleModel = (modelName: string) => {
    setSelectedModels((prev) => {
      if (prev.includes(modelName)) {
        if (prev.length === 1) return prev; // keep at least 1 selected
        return prev.filter((m) => m !== modelName);
      }
      return [...prev, modelName];
    });
  };

  const handleExportJson = () => {
    if (!analysis) return;
    const exportPayload = {
      exported_at: new Date().toISOString(),
      input_text: text,
      ...analysis,
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `indic-token-bench-${analysis.detected_script.toLowerCase()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;

  return (
    <div className="space-y-6">
      {/* Input & Presets Panel */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Government Notice / Prompt Input
            </h2>
            <p className="text-xs text-slate-500">
              Test English, Hindi, Odia, or mixed-script text up to 5,000 characters.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {PRESET_SAMPLES.map((preset) => {
              const isActive = text === preset.text;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handlePresetClick(preset.text)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    isActive
                      ? "border-emerald-600 bg-emerald-50 text-emerald-800 shadow-sm"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {preset.label}
                  <span className="ml-1.5 text-[10px] text-slate-500">({preset.scriptHint})</span>
                </button>
              );
            })}
          </div>
        </div>

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              void runAnalysis(text);
            }
          }}
          maxLength={5000}
          rows={3}
          placeholder="Paste English, Hindi (Devanagari), Odia (ଓଡ଼ିଆ), or mixed text..."
          className="w-full rounded-lg border border-slate-300 bg-slate-50/50 p-3 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20"
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
              <label
                htmlFor="sandbox-baseline-select"
                className="text-xs font-semibold text-slate-600"
              >
                Main Benchmark:
              </label>
              <select
                id="sandbox-baseline-select"
                value={baselineModel}
                onChange={(e) => handleBaselineChange(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-900 outline-none"
              >
                {availableModels.map((model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-slate-500">Show:</span>
              {availableModels.map((model) => {
                const checked = selectedModels.includes(model);
                return (
                  <button
                    key={model}
                    type="button"
                    onClick={() => toggleModel(model)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                      checked
                        ? "border-slate-800 bg-slate-800 text-white"
                        : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                    }`}
                  >
                    {model}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-xs text-slate-500">
              {wordCount} words · {text.length}/5000 chars
            </span>

            <button
              type="button"
              onClick={handleExportJson}
              disabled={!analysis}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </button>

            <button
              type="button"
              onClick={() => void runAnalysis(text)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              Analyze Tokens
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {/* Script Detection & Smart Routing Banner */}
      {analysis && (
        <section className="flex flex-col justify-between gap-4 rounded-xl border border-emerald-200 bg-gradient-to-r from-emerald-50/90 via-white to-sky-50/80 p-4 shadow-sm sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 rounded-lg bg-emerald-600 p-2 text-white shadow-sm">
              <Route className="h-4 w-4" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
                  Smart Model Routing Recommendation
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-semibold text-white">
                  <Sparkles className="h-3 w-3" />
                  {analysis.recommended_model}
                </span>
              </div>
              <p className="text-sm text-slate-700">{analysis.routing_reason}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 self-start sm:self-center">
            <div
              className={`rounded-lg border px-3 py-1.5 text-right ${
                SCRIPT_BADGE_STYLES[analysis.detected_script]
              }`}
            >
              <div className="text-[10px] font-semibold uppercase tracking-wider opacity-75">
                Detected Script
              </div>
              <div className="text-sm font-bold">
                {analysis.detected_script}
                <span className="ml-1.5 font-mono text-xs font-normal opacity-80">
                  ({analysis.indic_share_pct}% Indic)
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Side-by-Side Model Comparison Cards */}
      {analysis && (
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {analysis.results.map((item) => {
            const isRecommended = item.model_name === analysis.recommended_model;
            const isBaseline = item.model_name === analysis.baseline_model;
            const savedPositive = item.reduction_vs_baseline_pct > 0;
            const fertilityColor =
              item.fertility <= 1.6
                ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                : item.fertility <= 3.5
                  ? "text-amber-700 bg-amber-50 border-amber-200"
                  : "text-rose-700 bg-rose-50 border-rose-200";

            return (
              <article
                key={item.model_name}
                className={`flex flex-col justify-between rounded-xl border bg-white p-5 shadow-sm transition ${
                  isRecommended
                    ? "border-emerald-500 ring-1 ring-emerald-500/30"
                    : isBaseline
                      ? "border-slate-400 ring-1 ring-slate-300/60"
                      : "border-slate-200"
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-900">{item.model_name}</h3>
                    <div className="flex items-center gap-1.5">
                      {isRecommended && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" />
                          Routed
                        </span>
                      )}
                      {isBaseline ? (
                        <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                          Baseline
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleBaselineChange(item.model_name)}
                          className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-100"
                        >
                          Set baseline
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Key Metrics Grid */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg border border-slate-100 bg-slate-50/80 p-3">
                      <div className="text-[11px] font-medium text-slate-500">Token Count</div>
                      <div className="mt-0.5 font-mono text-2xl font-bold text-slate-900">
                        {item.token_count}
                      </div>
                      <div className="text-[11px] text-slate-500">{item.word_count} words</div>
                    </div>

                    <div className="rounded-lg border border-slate-100 bg-slate-50/80 p-3">
                      <div className="text-[11px] font-medium text-slate-500">
                        Fertility (tok/word)
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <span
                          className={`rounded-md border px-2 py-0.5 font-mono text-lg font-bold ${fertilityColor}`}
                        >
                          {item.fertility.toFixed(2)}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-100 bg-slate-50/80 p-3">
                      <div className="truncate text-[11px] font-medium text-slate-500">
                        vs {analysis.baseline_model}
                      </div>
                      <div
                        className={`mt-0.5 font-mono text-base font-bold ${
                          isBaseline
                            ? "text-slate-600"
                            : savedPositive
                              ? "text-emerald-700"
                              : item.reduction_vs_baseline_pct < 0
                                ? "text-rose-600"
                                : "text-slate-600"
                        }`}
                      >
                        {isBaseline
                          ? "0.0% (ref)"
                          : savedPositive
                            ? `${item.reduction_vs_baseline_pct}% saved`
                            : item.reduction_vs_baseline_pct < 0
                              ? `${Math.abs(item.reduction_vs_baseline_pct)}% bloat`
                              : "0.0% (tie)"}
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-100 bg-slate-50/80 p-3">
                      <div className="text-[11px] font-medium text-slate-500">
                        Cost / 100k Queries
                      </div>
                      <div className="mt-0.5 font-mono text-base font-bold text-slate-900">
                        ₹{item.cost_per_100k_inr.toFixed(2)}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        ${item.cost_per_100k_usd.toFixed(2)} USD ($1 = ₹94)
                      </div>
                    </div>
                  </div>

                  {/* Interactive Token Boundary Chips */}
                  <TokenBoundaryChips tokens={item.tokens} />
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
