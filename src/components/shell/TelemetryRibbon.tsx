"use client";

import type { Telemetry } from "@/types/console";

interface TelemetryRibbonProps {
  telemetry: Telemetry;
}

export function TelemetryRibbon({ telemetry }: TelemetryRibbonProps) {
  return (
    <section className="panel-frame rounded-[3px] grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 divide-x divide-[var(--border)] text-xs overflow-hidden">
      <div
        className="px-3.5 py-2.5 flex items-center justify-between gap-2"
        style={{ boxShadow: "inset 0 2px 0 var(--link)" }}
      >
        <span className="text-[var(--muted-foreground)]">Prod Online</span>
        <span className="font-mono tabular-nums font-semibold">
          <span className="text-[var(--foreground)]">
            {telemetry.prod_online}/{telemetry.prod_total}
          </span>{" "}
          ·{" "}
          <span className="text-[var(--link)]">
            {telemetry.avg_latency_ms}ms
          </span>
        </span>
      </div>

      <div
        className="px-3.5 py-2.5 flex items-center justify-between gap-2"
        style={{ boxShadow: "inset 0 2px 0 var(--error)" }}
      >
        <span className="text-[var(--muted-foreground)]">Build Error</span>
        <span
          className={`font-mono tabular-nums font-semibold flex items-center gap-1.5 ${
            telemetry.build_errors > 0
              ? "text-[var(--error)]"
              : "text-[var(--muted-foreground)]"
          }`}
        >
          {telemetry.build_errors > 0 && (
            <span className="w-1.5 h-1.5 rounded-[1px] bg-[var(--error)]" />
          )}
          {telemetry.build_errors}
        </span>
      </div>

      <div
        className="px-3.5 py-2.5 flex items-center justify-between gap-2"
        style={{ boxShadow: "inset 0 2px 0 var(--warning)" }}
      >
        <span className="text-[var(--muted-foreground)]">SHA Drift</span>
        <span
          className={`font-mono tabular-nums font-semibold ${
            telemetry.sha_drift_count > 0
              ? "text-[var(--warning)]"
              : "text-[var(--muted-foreground)]"
          }`}
        >
          {telemetry.sha_drift_count}
        </span>
      </div>

      <div
        className="px-3.5 py-2.5 flex items-center justify-between gap-2"
        style={{ boxShadow: "inset 0 2px 0 var(--success)" }}
      >
        <span className="text-[var(--muted-foreground)]">Neon Compute</span>
        <span className="font-mono tabular-nums">
          <span className="text-[var(--success)] font-medium">
            {telemetry.neon_active}/{telemetry.neon_total}
          </span>{" "}
          · {telemetry.neon_storage_gb.toFixed(2)} GB
        </span>
      </div>

      <div
        className="px-3.5 py-2.5 flex items-center justify-between gap-2 col-span-2 lg:col-span-1"
        style={{ boxShadow: "inset 0 2px 0 var(--chart-4)" }}
      >
        <span className="text-[var(--muted-foreground)]">Unlinked</span>
        <span className="font-mono tabular-nums text-[var(--chart-4)]">
          {telemetry.unlinked_repos_count} repos · {telemetry.unlinked_dbs_count}{" "}
          db
        </span>
      </div>
    </section>
  );
}
