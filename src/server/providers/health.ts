export interface HealthProbeResult {
  domain: string;
  httpCode: number;
  latencyMs: number;
  ok: boolean;
}

async function probeOnce(
  domain: string,
  timeoutMs: number
): Promise<HealthProbeResult> {
  const target =
    domain.startsWith("http://") || domain.startsWith("https://")
      ? domain
      : `https://${domain}`;

  let start = performance.now();
  try {
    let res = await fetch(target, {
      method: "HEAD",
      redirect: "follow",
      headers: { "User-Agent": "DevConsole-HealthCheck/2.0" },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });

    if (res.status === 405 || res.status === 501) {
      start = performance.now();
      res = await fetch(target, {
        method: "GET",
        redirect: "follow",
        headers: { "User-Agent": "DevConsole-HealthCheck/2.0" },
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
    }

    const latencyMs = Math.max(1, Math.round(performance.now() - start));
    return {
      domain,
      httpCode: res.status,
      latencyMs,
      ok: res.status >= 200 && res.status < 400,
    };
  } catch {
    return {
      domain,
      httpCode: 0,
      latencyMs: Math.round(performance.now() - start),
      ok: false,
    };
  }
}

export async function checkDomainsHealth(
  domains: string[],
  timeoutMs = 3000,
  maxInFlight = 10
): Promise<Map<string, HealthProbeResult>> {
  const unique = Array.from(
    new Set(domains.map((d) => d.trim()).filter(Boolean))
  );
  const out = new Map<string, HealthProbeResult>();
  if (unique.length === 0) return out;

  let cursor = 0;
  async function worker() {
    while (cursor < unique.length) {
      const domain = unique[cursor++];
      const res = await probeOnce(domain, timeoutMs);
      out.set(domain, res);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(maxInFlight, unique.length) }, () => worker())
  );
  return out;
}
