"use client";

import type { CloudinaryInfo, ProviderStatus } from "@/types/console";

interface CloudinaryViewProps {
  cloudinary?: CloudinaryInfo | null;
  status?: ProviderStatus;
}

export function CloudinaryView({ cloudinary, status }: CloudinaryViewProps) {
  if (!cloudinary) {
    return (
      <div className="panel-frame rounded-[4px] p-8 text-center space-y-2 text-xs font-mono">
        <div className="text-[var(--foreground)] font-semibold">
          {status?.status === "degraded"
            ? "ไม่สามารถเชื่อมต่อ Cloudinary API ได้"
            : "ยังไม่ได้ตั้งค่า Cloudinary"}
        </div>
        <div className="text-[var(--muted-foreground)]">
          {status?.message ||
            "เพิ่ม CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET ใน .env.local"}
        </div>
      </div>
    );
  }

  const creditPct = Math.min(100, Math.max(0, cloudinary.credits_pct));
  const creditBarColor =
    creditPct >= 85
      ? "bg-[var(--error)]"
      : creditPct >= 65
        ? "bg-[var(--warning)]"
        : "bg-[var(--link)]";

  return (
    <div className="space-y-4">
      {/* Main Cloud Card */}
      <div className="panel-frame rounded-[4px] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-2 h-2 rounded-[1px] bg-[var(--link)] shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-semibold font-mono text-[var(--foreground)]">
                  {cloudinary.cloud_name}
                </h2>
                <span className="px-1.5 py-0.5 rounded-[2px] tag-web font-mono text-[11px]">
                  {cloudinary.plan}
                </span>
              </div>
              <div className="text-xs font-mono text-[var(--muted-foreground)]">
                อัปเดตล่าสุด {cloudinary.last_updated}
              </div>
            </div>
          </div>

          <a
            href={cloudinary.url}
            target="_blank"
            rel="noopener noreferrer"
            className="h-8 px-3 rounded-[3px] surface-paper text-xs font-semibold hover:opacity-90 inline-flex items-center gap-1.5 shrink-0"
          >
            <span>Open Media Library</span>
            <span>↗</span>
          </a>
        </div>

        {/* Credits Usage Bar */}
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-[var(--muted-foreground)]">
              Monthly Credits Usage
            </span>
            <span className="tabular-nums text-[var(--foreground)] font-semibold">
              {cloudinary.credits_used} / {cloudinary.credits_limit} credits (
              {cloudinary.credits_pct}%)
            </span>
          </div>
          <div className="w-full h-2 rounded-[2px] surface-subtle overflow-hidden">
            <div
              className={`h-full transition-all ${creditBarColor}`}
              style={{ width: `${Math.max(2, creditPct)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Resource & Usage Metrics Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
        <div className="panel-frame rounded-[4px] p-3.5 space-y-1">
          <div className="font-mono text-[var(--muted-foreground)]">
            Storage Used
          </div>
          <div className="text-base font-mono font-semibold tabular-nums text-[var(--foreground)]">
            {cloudinary.storage_mb >= 1024
              ? `${(cloudinary.storage_mb / 1024).toFixed(2)} GB`
              : `${cloudinary.storage_mb} MB`}
          </div>
        </div>

        <div className="panel-frame rounded-[4px] p-3.5 space-y-1">
          <div className="font-mono text-[var(--muted-foreground)]">
            Bandwidth Used
          </div>
          <div className="text-base font-mono font-semibold tabular-nums text-[var(--link)]">
            {cloudinary.bandwidth_mb >= 1024
              ? `${(cloudinary.bandwidth_mb / 1024).toFixed(2)} GB`
              : `${cloudinary.bandwidth_mb} MB`}
          </div>
        </div>

        <div className="panel-frame rounded-[4px] p-3.5 space-y-1">
          <div className="font-mono text-[var(--muted-foreground)]">
            Total Assets
          </div>
          <div className="text-base font-mono font-semibold tabular-nums text-[var(--success)]">
            {cloudinary.resources.toLocaleString()} files
          </div>
        </div>

        <div className="panel-frame rounded-[4px] p-3.5 space-y-1">
          <div className="font-mono text-[var(--muted-foreground)]">
            Derived Assets
          </div>
          <div className="text-base font-mono font-semibold tabular-nums text-[var(--foreground)]">
            {cloudinary.derived_resources.toLocaleString()}
          </div>
        </div>

        <div className="panel-frame rounded-[4px] p-3.5 space-y-1">
          <div className="font-mono text-[var(--muted-foreground)]">
            Transformations
          </div>
          <div className="text-base font-mono font-semibold tabular-nums text-[var(--chart-4)]">
            {cloudinary.transformations.toLocaleString()}
          </div>
        </div>

        <div className="panel-frame rounded-[4px] p-3.5 space-y-1">
          <div className="font-mono text-[var(--muted-foreground)]">
            Delivery Requests
          </div>
          <div className="text-base font-mono font-semibold tabular-nums text-[var(--foreground)]">
            {cloudinary.requests.toLocaleString()}
          </div>
        </div>
      </div>
    </div>
  );
}
