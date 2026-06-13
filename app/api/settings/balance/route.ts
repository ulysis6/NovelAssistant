import { fail, ok } from "@/lib/api";
import { getProviderSettings } from "@/lib/ai/settings";

/**
 * GET /api/settings/balance
 * Returns DeepSeek account balance.
 */
export async function GET() {
  try {
    const { presets } = await getProviderSettings();
    const { apiKey } = presets.deepseek;

    if (!apiKey) {
      return fail(new Error("请先配置 DeepSeek API Key"));
    }

    const res = await fetch("https://api.deepseek.com/user/balance", {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      return fail(new Error(`查询余额失败：${res.status} ${await res.text().catch(() => "")}`));
    }

    const data = await res.json();
    return ok(data);
  } catch (error) {
    return fail(error);
  }
}
