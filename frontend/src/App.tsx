import { useEffect, useState } from "react";
import { BarChart3, Cpu, Terminal } from "lucide-react";
import { fetchHealth } from "./api";
import { BenchmarkExplorer } from "./components/BenchmarkExplorer";
import { LiveSandbox } from "./components/LiveSandbox";

type ActiveTab = "sandbox" | "benchmarks";

const FALLBACK_MODELS = [
  "OpenAI (o200k)",
  "Qwen 2.5",
  "Sarvam-1",
  "Custom 32k (Raw)",
  "Custom 48k (Opt)",
  "Custom 48k (WS-Opt)",
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("sandbox");
  const [loadedModels, setLoadedModels] = useState<string[]>(FALLBACK_MODELS);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);

  useEffect(() => {
    fetchHealth()
      .then((health) => {
        setBackendOnline(health.status === "ok");
        if (health.loaded_models.length > 0) {
          setLoadedModels(health.loaded_models);
        }
      })
      .catch(() => {
        setBackendOnline(false);
      });
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-emerald-400 shadow-sm">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                Indic Token Bench
              </h1>
              <p className="text-xs text-slate-500">
                Multilingual BPE Fertility, Token Boundary Inspector & Cost Router
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <nav className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setActiveTab("sandbox")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === "sandbox"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Terminal className="h-3.5 w-3.5" />
                Live Token & Cost Sandbox
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("benchmarks")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === "benchmarks"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Multilingual Benchmark Explorer
              </button>
            </nav>

            <div className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600">
              <span
                className={`h-2 w-2 rounded-full ${
                  backendOnline === true
                    ? "bg-emerald-500"
                    : backendOnline === false
                      ? "bg-rose-500"
                      : "bg-amber-400"
                }`}
              />
              {backendOnline === true
                ? `API Online (${loadedModels.length} models)`
                : backendOnline === false
                  ? "API Offline"
                  : "Connecting..."}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {activeTab === "sandbox" ? (
          <LiveSandbox availableModels={loadedModels} />
        ) : (
          <BenchmarkExplorer />
        )}
      </main>
    </div>
  );
}
