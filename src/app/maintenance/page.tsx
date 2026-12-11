import { BrandLogo } from "@/components/shell/BrandLogo";

export const dynamic = "force-dynamic";

export default async function MaintenancePage({
  searchParams,
}: {
  searchParams: Promise<{ site?: string; domain?: string }>;
}) {
  const params = await searchParams;
  const siteName = (params?.site || "").trim() || "เว็บไซต์นี้";
  const domain = (params?.domain || "").trim();
  const retryHref = domain ? `https://${domain}` : "/";

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 bg-[var(--background)] text-[var(--foreground)] safe-top safe-bottom">
      <div className="w-full max-w-md panel-frame rounded-[4px] overflow-hidden">
        {/* Top Bar */}
        <div className="px-4 py-3 panel-header flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BrandLogo />
            <span className="font-mono text-xs font-semibold tracking-tight truncate">
              Console Center
            </span>
          </div>
          <span className="px-1.5 py-0.5 rounded-[2px] font-mono text-[11px] tag-warning shrink-0">
            HTTP 503 · MAINTENANCE
          </span>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          <div className="flex items-end justify-between gap-4 border-b border-[var(--border)] pb-4">
            <div className="space-y-1">
              <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--muted-foreground)]">
                Service Status
              </div>
              <div className="text-5xl sm:text-6xl font-mono font-bold tracking-tight tabular-nums leading-none text-[var(--warning)]">
                503
              </div>
            </div>
            <div className="text-right font-mono text-[11px] text-[var(--muted-foreground)] space-y-0.5">
              <div>TEMPORARILY CLOSED</div>
              {domain && <div className="opacity-80 truncate max-w-[160px]">{domain}</div>}
            </div>
          </div>

          <div className="space-y-1.5">
            <h1 className="text-sm font-semibold text-[var(--foreground)]">
              {siteName} ปิดให้บริการชั่วคราว
            </h1>
            <p className="text-xs text-[var(--muted-foreground)] leading-relaxed">
              ขณะนี้ระบบกำลังปิดปรับปรุงหรือบำรุงรักษาชั่วคราวโดยผู้ดูแลระบบ
              กรุณากลับมาลองใหม่อีกครั้งในภายหลัง
            </p>
          </div>

          <div className="flex items-center gap-2 pt-1 text-xs">
            <a
              href={retryHref}
              className="flex-1 h-9 px-3 rounded-[3px] surface-paper font-semibold hover:opacity-90 inline-flex items-center justify-center"
            >
              ลองเข้าใหม่อีกครั้ง
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
