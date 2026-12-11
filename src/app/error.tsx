"use client";

import { useEffect } from "react";
import { ErrorScreen } from "@/components/ui/ErrorScreen";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Console Center route error:", error);
  }, [error]);

  const msg = error?.message || "";
  const isNetwork =
    msg.includes("ENOTFOUND") ||
    msg.includes("ECONNREFUSED") ||
    msg.includes("fetch failed");

  return (
    <ErrorScreen
      code={isNetwork ? 503 : 500}
      detail={msg ? msg.slice(0, 220) : undefined}
      digest={error?.digest}
      onRetry={reset}
    />
  );
}
