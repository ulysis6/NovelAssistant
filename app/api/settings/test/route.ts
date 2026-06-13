import { fail, ok } from "@/lib/api";
import type { ModelSettings } from "@/types/model";

/**
 * POST /api/settings/test
 * Tests the connection with given settings.
 * Body: { settings: ModelSettings }
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { settings: ModelSettings };
    const { settings } = body;
    const baseUrl = settings.baseUrl.replace(/\/$/, "");

    if (settings.providerType === "ollama") {
      const res = await fetch(`${baseUrl}/api/tags`, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) return fail(new Error(`Ollama 响应异常：${res.status}`));
      const data = await res.json();
      const count = (data.models || []).length;
      return ok({ success: true, message: `Ollama 连接正常，已加载 ${count} 个模型` });
    }

    // OpenAI-compatible: minimal chat completion
    if (!settings.apiKey) {
      return fail(new Error("API Key 未填写"));
    }

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${settings.apiKey}`,
      },
      body: JSON.stringify({
        model: settings.model,
        messages: [{ role: "user", content: "Hi" }],
        max_tokens: 1,
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      const errorText = await res.text().catch(() => "");
      return fail(new Error(`API 响应异常：${res.status}\n${errorText.slice(0, 300)}`));
    }

    return ok({ success: true, message: `连接正常，模型 "${settings.model}" 可用` });
  } catch (error) {
    return fail(error);
  }
}
