"use client";

import { ErrorScreen } from "@/components/ui/ErrorScreen";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="th">
      <body className="workspace-ambient text-[var(--foreground)] antialiased min-h-screen">
        <ErrorScreen
          code={500}
          detail={error?.message ? error.message.slice(0, 220) : undefined}
          digest={error?.digest}
          onRetry={reset}
        />
      </body>
    </html>
  );
}
