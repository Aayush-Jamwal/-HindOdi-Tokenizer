import { useState } from "react";

const CHIP_PALETTE = [
  "bg-sky-100/90 text-sky-900 border-sky-200",
  "bg-emerald-100/90 text-emerald-900 border-emerald-200",
  "bg-amber-100/90 text-amber-900 border-amber-200",
  "bg-violet-100/90 text-violet-900 border-violet-200",
  "bg-rose-100/90 text-rose-900 border-rose-200",
  "bg-teal-100/90 text-teal-900 border-teal-200",
];

interface TokenBoundaryChipsProps {
  tokens: string[];
}

export function TokenBoundaryChips({ tokens }: TokenBoundaryChipsProps) {
  const [showSpaces, setShowSpaces] = useState(true);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const formatToken = (piece: string): string => {
    if (!showSpaces) return piece;
    return piece.replace(/ /g, "·").replace(/\n/g, "↵\n").replace(/\t/g, "→");
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>Token Boundaries ({tokens.length} pieces)</span>
        <button
          type="button"
          onClick={() => setShowSpaces((prev) => !prev)}
          className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:bg-slate-100"
        >
          {showSpaces ? "Spaces: ·" : "Spaces: raw"}
        </button>
      </div>

      <div className="flex max-h-52 flex-wrap gap-1 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 font-mono text-xs leading-relaxed">
        {tokens.map((piece, idx) => {
          const isByteFrag = piece.includes("\uFFFD");
          const paletteClass = isByteFrag
            ? "bg-red-100 text-red-900 border-red-300"
            : CHIP_PALETTE[idx % CHIP_PALETTE.length];

          return (
            <span
              key={`${idx}-${piece}`}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              title={`Token #${idx + 1} | ${JSON.stringify(piece)}`}
              className={`inline-flex cursor-default items-center rounded border px-1.5 py-0.5 transition ${paletteClass} ${
                hoveredIdx === idx ? "ring-2 ring-slate-400 ring-offset-1" : ""
              }`}
            >
              {formatToken(piece) || "∅"}
            </span>
          );
        })}
      </div>

      {hoveredIdx !== null && tokens[hoveredIdx] !== undefined && (
        <p className="truncate font-mono text-[11px] text-slate-500">
          Token #{hoveredIdx + 1}: {JSON.stringify(tokens[hoveredIdx])}
          {tokens[hoveredIdx].includes("\uFFFD") && " (UTF-8 byte fragment)"}
        </p>
      )}
    </div>
  );
}
