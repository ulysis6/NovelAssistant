import { stripThinkingTraces } from "@/lib/ai/filter";
import type { FinishReason, GenerateRequest, GenerateResult, ModelSettings } from "@/types/model";

export async function generateWithOllama(
  settings: ModelSettings,
  request: GenerateRequest
): Promise<GenerateResult> {
  const baseUrl = settings.baseUrl.replace(/\/$/, "");
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: settings.model,
      stream: false,
      options: {
        temperature: request.temperature ?? settings.temperature,
        num_predict: request.maxTokens ?? settings.maxTokens,
        ...(settings.numCtx > 0 ? { num_ctx: settings.numCtx } : {}),
      },
      messages: [
        { role: "system", content: request.system },
        { role: "user", content: request.prompt },
      ],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Ollama 调用失败：${response.status} ${errorText}`);
  }

  const data = await response.json();
  const text = data?.message?.content;
  const rawFinishReason = typeof data?.done_reason === "string" ? data.done_reason : undefined;

  if (typeof text !== "string") {
    const context = JSON.stringify(data).slice(0, 500);
    throw new Error(`Ollama 返回格式异常：${context}`);
  }

  if (!text.trim() && rawFinishReason === "stop") {
    throw new Error(`Ollama 返回了空内容（done_reason: ${rawFinishReason}），模型可能无法处理当前请求。请尝试降低 num_ctx，或使用更小的 prompt。`);
  }

  const cleaned = stripThinkingTraces(text);
  return { text: cleaned, rawFinishReason, finishReason: mapOllamaFinishReason(rawFinishReason) };
}

function mapOllamaFinishReason(reason?: string): FinishReason {
  if (!reason) return "unknown";
  if (reason === "stop") return "stop";
  if (reason.includes("length") || reason.includes("num_predict")) return "length";
  return "unknown";
}
