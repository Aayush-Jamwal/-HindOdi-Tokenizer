import { useEffect, useMemo, useState } from "react";
import { AlertCircle, ArrowRight, Loader2, TrendingDown } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchBenchmarks } from "../api";
import { MODEL_COLORS, type BenchmarkData } from "../types";

const ORDERED_MODELS = [
  "OpenAI (o200k)",
  "Qwen 2.5",
  "Sarvam-1",
  "Custom 32k (Raw)",
  "Custom 48k (Opt)",
];

const LANGUAGES = ["English", "Hindi", "Odia"];

export function BenchmarkExplorer() {
  const [data, setData] = useState<BenchmarkData | null>(null);
  const [currency, setCurrency] = useState<"INR" | "USD">("INR");
  const [baselineModel, setBaselineModel] = useState<string>("OpenAI (o200k)");
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchBenchmarks()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load benchmarks.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const tokenChartData = useMemo(() => {
    if (!data) return [];
    return LANGUAGES.filter((lang) => data[lang]).map((lang) => {
      const row: Record<string, string | number> = { language: lang };
      for (const model of ORDERED_MODELS) {
        if (data[lang][model]) {
          row[model] = data[lang][model].tokens;
        }
      }
      return row;
    });
  }, [data]);

  const costChartData = useMemo(() => {
    if (!data) return [];
    return LANGUAGES.filter((lang) => data[lang]).map((lang) => {
      const row: Record<string, string | number> = { language: lang };
      for (const model of ORDERED_MODELS) {
        if (data[lang][model]) {
          row[model] =
            currency === "INR"
              ? data[lang][model].cost_per_100k_inr
              : data[lang][model].cost_per_100k_usd;
        }
      }
      return row;
    });
  }, [data, currency]);

  const ablationChartData = useMemo(() => {
    if (!data) return [];
    return LANGUAGES.filter((lang) => data[lang]).map((lang) => ({
      language: lang,
      "Custom 32k (Raw)": data[lang]["Custom 32k (Raw)"]?.tokens ?? 0,
      "Custom 48k (Opt)": data[lang]["Custom 48k (Opt)"]?.tokens ?? 0,
    }));
  }, [data]);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white p-12 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading precomputed multilingual benchmarks...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span>{error ?? "Benchmark dataset unavailable."}</span>
      </div>
    );
  }

  const odiaBaseline = data["Odia"]?.[baselineModel];
  const odiaOpt = data["Odia"]?.["Custom 48k (Opt)"];
  const odiaRaw = data["Odia"]?.["Custom 32k (Raw)"];
  const hindiRaw = data["Hindi"]?.["Custom 32k (Raw)"];
  const hindiOpt = data["Hindi"]?.["Custom 48k (Opt)"];

  const calcReductionPct = (baseTokens?: number, modelTokens?: number): number => {
    if (!baseTokens || modelTokens === undefined) return 0;
    return Math.round(((baseTokens - modelTokens) / baseTokens) * 1000) / 10;
  };

  const odiaCompressionPct = calcReductionPct(odiaBaseline?.tokens, odiaOpt?.tokens);

  return (
    <div className="space-y-6">
      {/* Baseline Selector Bar */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3 shadow-sm">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Benchmark Baseline Comparison
          </h2>
          <p className="text-xs text-slate-500">
            Select any tokenizer as the reference baseline for % token savings across the matrix.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
          <label
            htmlFor="explorer-baseline-select"
            className="text-xs font-semibold text-slate-600"
          >
            Main Benchmark:
          </label>
          <select
            id="explorer-baseline-select"
            value={baselineModel}
            onChange={(e) => setBaselineModel(e.target.value)}
            className="bg-transparent text-xs font-bold text-slate-900 outline-none"
          >
            {ORDERED_MODELS.map((model) => (
              <option key={model} value={model}>
                {model}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Executive KPI Cards */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
            Odia Token Compression
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-emerald-900">
              {odiaCompressionPct}%
            </span>
            <span className="text-xs text-emerald-700">vs {baselineModel}</span>
          </div>
          <p className="mt-1 text-xs text-emerald-800/80">
            {odiaBaseline?.tokens ?? 125} tokens → {odiaOpt?.tokens ?? 23} tokens (fertility{" "}
            {odiaBaseline?.fertility ?? 7.35} → {odiaOpt?.fertility ?? 1.35})
          </p>
        </div>

        <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-sky-800">
            Odia Cost per 100k Queries
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-sky-900">
              ₹{odiaOpt?.cost_per_100k_inr.toFixed(2) ?? "23.78"}
            </span>
            <span className="text-xs text-sky-700">
              vs ₹{odiaBaseline?.cost_per_100k_inr.toFixed(2) ?? "2937.50"} ({baselineModel})
            </span>
          </div>
          <p className="mt-1 text-xs text-sky-800/80">
            {odiaBaseline && odiaOpt
              ? `${(odiaBaseline.cost_per_100k_inr / odiaOpt.cost_per_100k_inr).toFixed(1)}× cheaper vs ${baselineModel} ($1 = ₹94).`
              : "Computed at Token Factory vs GPT-4o rates ($1 = ₹94)."}
          </p>
        </div>

        <div className="rounded-xl border border-purple-200 bg-purple-50/60 p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-purple-800">
            Ablation Gain (32k Raw → 48k Opt)
          </div>
          <div className="mt-1 flex items-center gap-2 font-mono text-xl font-bold text-purple-900">
            <span>Odia: {odiaRaw?.tokens ?? 91}</span>
            <ArrowRight className="h-4 w-4" />
            <span>{odiaOpt?.tokens ?? 23}</span>
          </div>
          <p className="mt-1 text-xs text-purple-800/80">
            Hindi: {hindiRaw?.tokens ?? 82} → {hindiOpt?.tokens ?? 28} tokens via NFC + syllable
            regex + 48k vocab.
          </p>
        </div>
      </section>

      {/* Main Grouped Bar Charts */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4">
            <h3 className="text-base font-semibold text-slate-900">
              Token Count Across Languages & Tokenizers
            </h3>
            <p className="text-xs text-slate-500">
              Lower is better. Notice UTF-8 byte bloat on Odia for Qwen 2.5 (258) and OpenAI (125).
            </p>
          </div>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={tokenChartData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="language" tick={{ fontSize: 12, fill: "#334155" }} />
                <YAxis tick={{ fontSize: 12, fill: "#334155" }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: "0.5rem",
                    borderColor: "#cbd5e1",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                {ORDERED_MODELS.map((model) => (
                  <Bar
                    key={model}
                    dataKey={model}
                    fill={MODEL_COLORS[model]}
                    radius={[4, 4, 0, 0]}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Cost per 100k Queries ({currency === "INR" ? "₹ INR" : "$ USD"})
              </h3>
              <p className="text-xs text-slate-500">
                Computed at Token Factory vs OpenAI GPT-4o rates ($1 = ₹94).
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setCurrency("INR")}
                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                  currency === "INR" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"
                }`}
              >
                ₹ INR
              </button>
              <button
                type="button"
                onClick={() => setCurrency("USD")}
                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                  currency === "USD" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"
                }`}
              >
                $ USD
              </button>
            </div>
          </div>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={costChartData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="language" tick={{ fontSize: 12, fill: "#334155" }} />
                <YAxis tick={{ fontSize: 12, fill: "#334155" }} />
                <Tooltip
                  formatter={(value: number) =>
                    currency === "INR" ? `₹${value.toFixed(2)}` : `$${value.toFixed(2)}`
                  }
                  contentStyle={{
                    borderRadius: "0.5rem",
                    borderColor: "#cbd5e1",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                {ORDERED_MODELS.map((model) => (
                  <Bar
                    key={model}
                    dataKey={model}
                    fill={MODEL_COLORS[model]}
                    radius={[4, 4, 0, 0]}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Ablation Spotlight + Full Data Table */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">
          <div className="mb-3 flex items-center gap-2">
            <TrendingDown className="h-4 w-4 text-emerald-600" />
            <h3 className="text-base font-semibold text-slate-900">
              Ablation: Custom 32k (Raw) → Custom 48k (Opt)
            </h3>
          </div>
          <p className="mb-4 text-xs text-slate-600">
            Adding canonical NFC Unicode normalization, an Indic orthographic syllable pre-tokenizer
            regex, and scaling vocabulary from 32k to 48k (min_freq=5) sharply reduces Indic
            fertility.
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ablationChartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="language" tick={{ fontSize: 12, fill: "#334155" }} />
                <YAxis tick={{ fontSize: 12, fill: "#334155" }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: "0.5rem",
                    borderColor: "#cbd5e1",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar dataKey="Custom 32k (Raw)" fill="#a855f7" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Custom 48k (Opt)" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm xl:col-span-3">
          <div className="border-b border-slate-200 px-5 py-4">
            <h3 className="text-base font-semibold text-slate-900">
              Complete Benchmark Matrix (`benchmark_results.json`)
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Language</th>
                  <th className="px-4 py-3 font-semibold">Tokenizer</th>
                  <th className="px-4 py-3 text-right font-semibold">Tokens</th>
                  <th className="px-4 py-3 text-right font-semibold">Fertility</th>
                  <th className="px-4 py-3 text-right font-semibold">vs {baselineModel}</th>
                  <th className="px-4 py-3 text-right font-semibold">Cost / 100k</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {LANGUAGES.filter((lang) => data[lang]).flatMap((lang) =>
                  ORDERED_MODELS.filter((m) => data[lang][m]).map((model, idx) => {
                    const entry = data[lang][model];
                    const isOpt = model === "Custom 48k (Opt)";
                    const isBase = model === baselineModel;
                    const diffPct = calcReductionPct(data[lang][baselineModel]?.tokens, entry.tokens);
                    return (
                      <tr
                        key={`${lang}-${model}`}
                        className={
                          isBase
                            ? "bg-slate-100/80"
                            : isOpt
                              ? "bg-emerald-50/40"
                              : "hover:bg-slate-50/80"
                        }
                      >
                        <td className="px-4 py-2.5 font-medium text-slate-800">
                          {idx === 0 ? lang : ""}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-slate-700">
                          <span>{model}</span>
                          {isBase && (
                            <span className="ml-1.5 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                              Baseline
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900">
                          {entry.tokens}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-slate-700">
                          {entry.fertility.toFixed(2)}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-mono font-semibold ${
                            isBase
                              ? "text-slate-500"
                              : diffPct > 0
                                ? "text-emerald-700"
                                : diffPct < 0
                                  ? "text-rose-600"
                                  : "text-slate-500"
                          }`}
                        >
                          {isBase
                            ? "0.0% (ref)"
                            : diffPct > 0
                              ? `+${diffPct}%`
                              : `${diffPct}%`}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-slate-800">
                          ₹{entry.cost_per_100k_inr.toFixed(2)}{" "}
                          <span className="text-slate-400">
                            (${entry.cost_per_100k_usd.toFixed(2)})
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
