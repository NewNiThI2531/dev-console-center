export default function Loading() {
  return (
    <div className="min-h-screen w-full flex bg-[var(--background)]">
      {/* Desktop Sidebar Skeleton */}
      <aside className="hidden lg:flex w-[224px] shrink-0 border-r border-[var(--border)] bg-[var(--surface)] flex-col p-3.5 gap-3">
        <div className="flex items-center gap-2 py-1">
          <span className="w-5 h-5 rounded-[2px] surface-paper flex items-center justify-center font-mono text-xs font-bold">
            C
          </span>
          <span className="font-mono text-xs font-semibold tracking-tight">
            Console Center
          </span>
        </div>
        <div className="space-y-1.5 pt-2">
          {Array.from({ length: 7 }).map((_, idx) => (
            <div
              key={idx}
              className="h-7 rounded-[2px] bg-[var(--surface-hover)] animate-pulse"
            />
          ))}
        </div>
      </aside>

      {/* Main Content Skeleton */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-12 border-b border-[var(--border)] bg-[var(--surface)] px-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[var(--accent)] animate-pulse" />
            <span className="font-mono text-xs text-[var(--muted-foreground)]">
              กำลังเปิด Console Center...
            </span>
          </div>
          <div className="h-6 w-24 rounded-[2px] bg-[var(--surface-hover)] animate-pulse" />
        </header>

        <main className="flex-1 p-4 sm:p-5 space-y-4 max-w-[1360px] w-full mx-auto">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div
                key={idx}
                className="h-16 panel-frame rounded-[3px] p-3 animate-pulse bg-[var(--surface)]"
              />
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-36 panel-frame rounded-[3px] p-4 animate-pulse bg-[var(--surface)]"
              />
            ))}
          </div>
        </main>
      </div>
    </div>
  );
}
