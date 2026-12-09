"use client";

import { useId, useMemo, useState } from "react";

export interface PerformancePoint {
  timestamp: string;
  latencyMs: number;
  ok: boolean;
  httpCode?: number;
  detail?: string;
}

interface PerformanceLineChartProps {
  points: PerformancePoint[];
  height?: number;
}

function formatClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--:--";
  return d.toLocaleTimeString("th-TH", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function PerformanceLineChart({
  points,
  height = 148,
}: PerformanceLineChartProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const areaGradId = `perf-area-${uid}`;
  const lineGradId = `perf-line-${uid}`;
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 560;
  const padL = 38;
  const padR = 12;
  const padT = 14;
  const padB = 22;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const stats = useMemo(() => {
    if (points.length === 0) {
      return { min: 0, avg: 0, max: 0, peakScale: 100 };
    }
    const vals = points.map((p) => p.latencyMs);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const avg = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
    const peakScale = Math.max(50, Math.ceil((max * 1.18) / 25) * 25);
    return { min, avg, max, peakScale };
  }, [points]);

  const coords = useMemo(() => {
    if (points.length === 0) return [];
    return points.map((p, idx) => {
      const x =
        points.length === 1
          ? padL + plotW / 2
          : padL + (idx / (points.length - 1)) * plotW;
      const ratio = Math.min(1, Math.max(0, p.latencyMs / stats.peakScale));
      const y = padT + plotH - ratio * plotH;
      return { x, y, point: p };
    });
  }, [points, plotW, plotH, stats.peakScale]);

  if (points.length === 0) {
    return (
      <div
        style={{ height }}
        className="w-full flex items-center justify-center text-xs font-mono text-[var(--muted-foreground)] border border-dashed border-[var(--border)] rounded-[3px]"
      >
        ยังไม่มีข้อมูลกราฟ (กด Sync เพื่อเริ่มเก็บสถิติ)
      </div>
    );
  }

  const linePath = coords
    .map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(" ");

  const first = coords[0];
  const last = coords[coords.length - 1];
  const areaPath =
    coords.length > 1
      ? `${linePath} L${last.x.toFixed(1)},${(padT + plotH).toFixed(1)} L${first.x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`
      : "";

  const activeIndex =
    hoverIdx !== null && hoverIdx >= 0 && hoverIdx < coords.length
      ? hoverIdx
      : coords.length - 1;
  const active = coords[activeIndex];
  const midTick = Math.round(stats.peakScale / 2);

  return (
    <div className="space-y-1.5">
      {/* Compact Top Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              active.point.ok ? "bg-[var(--link)]" : "bg-[var(--error)]"
            }`}
          />
          <span className="text-[var(--foreground)] font-semibold tabular-nums">
            {active.point.latencyMs}ms
          </span>
          <span className="text-[var(--muted-foreground)] truncate">
            {formatClock(active.point.timestamp)}
            {active.point.detail ? ` · ${active.point.detail}` : ""}
          </span>
        </div>

        <div className="flex items-center gap-2.5 text-[var(--muted-foreground)] tabular-nums shrink-0">
          <span>min {stats.min}ms</span>
          <span className="text-[var(--foreground)]">avg {stats.avg}ms</span>
          <span>max {stats.max}ms</span>
        </div>
      </div>

      {/* Responsive SVG Line Chart */}
      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto block select-none touch-pan-y"
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.01" />
            </linearGradient>
            <linearGradient id={lineGradId} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#34D399" />
              <stop offset="55%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#818CF8" />
            </linearGradient>
          </defs>

          {/* Horizontal Reference Grid */}
          {[
            { val: stats.peakScale, y: padT },
            { val: midTick, y: padT + plotH / 2 },
            { val: 0, y: padT + plotH },
          ].map((tick) => (
            <g key={tick.val}>
              <line
                x1={padL}
                y1={tick.y}
                x2={width - padR}
                y2={tick.y}
                stroke="var(--border)"
                strokeWidth="1"
                strokeDasharray={tick.val === 0 ? undefined : "2 3"}
              />
              <text
                x={padL - 6}
                y={tick.y + 3}
                textAnchor="end"
                fill="var(--muted-foreground)"
                fontSize="9.5"
                fontFamily="var(--font-jetbrains-mono), monospace"
              >
                {tick.val}
              </text>
            </g>
          ))}

          {/* Area Under Line */}
          {areaPath && <path d={areaPath} fill={`url(#${areaGradId})`} />}

          {/* Performance Line */}
          {coords.length > 1 && (
            <path
              d={linePath}
              fill="none"
              stroke={`url(#${lineGradId})`}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Crosshair Vertical Guide */}
          <line
            x1={active.x}
            y1={padT}
            x2={active.x}
            y2={padT + plotH}
            stroke="var(--muted-foreground)"
            strokeOpacity="0.45"
            strokeWidth="1"
            strokeDasharray="2 2"
          />

          {/* Data Points & Error Spikes */}
          {coords.map((c, idx) => {
            const isSelected = idx === activeIndex;
            const isErr = !c.point.ok;
            if (!isSelected && !isErr && coords.length > 24) return null;
            return (
              <circle
                key={`${c.point.timestamp}-${idx}`}
                cx={c.x}
                cy={c.y}
                r={isSelected ? 4 : isErr ? 3.2 : 2}
                fill={isErr ? "var(--error)" : "#38BDF8"}
                stroke="var(--background)"
                strokeWidth={isSelected ? 1.5 : 1}
              />
            );
          })}

          {/* Invisible Wide Hit Targets for Hover / Tap */}
          {coords.map((c, idx) => {
            const prevX = idx === 0 ? padL : (coords[idx - 1].x + c.x) / 2;
            const nextX =
              idx === coords.length - 1
                ? width - padR
                : (c.x + coords[idx + 1].x) / 2;
            return (
              <rect
                key={`hit-${idx}`}
                x={prevX}
                y={padT}
                width={Math.max(4, nextX - prevX)}
                height={plotH}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setHoverIdx(idx)}
                onClick={() => setHoverIdx(idx)}
                onTouchStart={() => setHoverIdx(idx)}
              />
            );
          })}

          {/* X-Axis Timestamps */}
          <text
            x={padL}
            y={height - 4}
            textAnchor="start"
            fill="var(--muted-foreground)"
            fontSize="9.5"
            fontFamily="var(--font-jetbrains-mono), monospace"
          >
            {formatClock(first.point.timestamp)}
          </text>
          {coords.length > 2 && (
            <text
              x={padL + plotW / 2}
              y={height - 4}
              textAnchor="middle"
              fill="var(--muted-foreground)"
              fontSize="9.5"
              fontFamily="var(--font-jetbrains-mono), monospace"
            >
              {formatClock(coords[Math.floor(coords.length / 2)].point.timestamp)}
            </text>
          )}
          <text
            x={width - padR}
            y={height - 4}
            textAnchor="end"
            fill="var(--muted-foreground)"
            fontSize="9.5"
            fontFamily="var(--font-jetbrains-mono), monospace"
          >
            {formatClock(last.point.timestamp)}
          </text>
        </svg>
      </div>
    </div>
  );
}
