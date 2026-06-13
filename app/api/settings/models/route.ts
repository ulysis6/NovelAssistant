import { ok } from "@/lib/api";

type FetchAttempt = { url: string; headers: Record<string, string> };

/**
 * POST /api/settings/models
 * Body: { provider: string; apiKey?: string; baseUrl?: string }
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      provider?: string;
      apiKey?: string;
      baseUrl?: string;
    };
    const provider = body.provider || "";
    const apiKey = body.apiKey || "";
    const baseUrl = (body.baseUrl || "").replace(/\/+$/, "");

    if (!baseUrl) return ok({ models: [] });

    if (provider === "ollama") {
      try {
        const res = await fetch(`${baseUrl}/api/tags`, { signal: AbortSignal.timeout(8000) });
        if (res.ok) {
          const data = await res.json();
          return ok({ models: (data.models || []).map((m: { name: string }) => m.name) });
        }
      } catch { /* fall through */ }
      return ok({ models: [] });
    }

    // Build all (URL, headers) combinations to try
    const attempts = buildAttempts(provider, baseUrl, apiKey);

    for (const { url, headers } of attempts) {
      try {
        const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
        if (!res.ok) continue;
        const data = await res.json();
        const list = (data.data || [])
          .map((m: { id?: string; name?: string }) => m.id || m.name || "")
          .filter(Boolean);
        if (list.length > 0) return ok({ models: list });
      } catch { continue; }
    }

    return ok({ models: [] });
  } catch {
    return ok({ models: [] });
  }
}

function buildAttempts(provider: string, baseUrl: string, apiKey: string): FetchAttempt[] {
  const urls = buildModelUrlCandidates(provider, baseUrl);
  const authHeaders: Record<string, string>[] = [];

  // Always try without auth first (some providers allow public model listing)
  authHeaders.push({});

  // Standard Bearer auth
  if (apiKey) {
    authHeaders.push({ Authorization: `Bearer ${apiKey}` });
    // Xiaomi also accepts api-key header
    if (provider === "xiaomi") {
      authHeaders.push({ "api-key": apiKey });
    }
  }

  // Generate all combinations: iterate auth headers first (fewer combinations at top)
  const attempts: FetchAttempt[] = [];
  for (const url of urls) {
    for (const headers of authHeaders) {
      // Only push the first auth variant per URL, skip duplicate no-auth for same URL
      const isDup = attempts.some(a => a.url === url && JSON.stringify(a.headers) === JSON.stringify(headers));
      if (!isDup) attempts.push({ url, headers });
    }
  }

  return attempts;
}

function buildModelUrlCandidates(provider: string, baseUrl: string): string[] {
  const candidates: string[] = [];

  // DeepSeek: /models is on the root
  if (provider === "deepseek") {
    candidates.push(`${baseUrl}/models`);
    return candidates;
  }

  // For any baseUrl ending with /v{N}, try with and without version prefix
  if (/\/v\d+$/.test(baseUrl)) {
    candidates.push(`${baseUrl}/models`);
    const stripped = baseUrl.replace(/\/v\d+$/, "");
    if (stripped.length > 8) {
      candidates.push(`${stripped}/models`);
      candidates.push(`${stripped}/v1/models`);
    }
  } else {
    candidates.push(`${baseUrl}/v1/models`);
    candidates.push(`${baseUrl}/models`);
  }

  return candidates;
}
