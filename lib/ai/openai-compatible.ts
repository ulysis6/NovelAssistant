import { stripThinkingTraces } from "@/lib/ai/filter";
import type { FinishReason, GenerateRequest, GenerateResult, ModelSettings } from "@/types/model";

export async function generateWithOpenAICompatible(
  settings: ModelSettings,
  request: GenerateRequest
): Promise<GenerateResult> {
  if (!settings.apiKey) {
    throw new Error("请先在模型设置中填写 API Key。");
  }

  const baseUrl = settings.baseUrl.replace(/\/$/, "");
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${settings.apiKey}`,
    },
    body: JSON.stringify({
      model: settings.model,
      temperature: request.temperature ?? settings.temperature,
      max_tokens: request.maxTokens ?? settings.maxTokens,
      messages: [
        { role: "system", content: request.system },
        { role: "user", content: request.prompt },
      ],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`模型调用失败：${response.status} ${errorText}`);
  }

  const data = await response.json();
  const choice = data?.choices?.[0];
  const text = choice?.message?.content;

  if (typeof text !== "string") {
    throw new Error("模型返回格式异常，未找到 choices[0].message.content。");
  }

  const rawFinishReason = typeof choice?.finish_reason === "string" ? choice.finish_reason : undefined;
  const cleaned = stripThinkingTraces(text);
  return { text: cleaned, rawFinishReason, finishReason: mapOpenAIFinishReason(rawFinishReason) };
}

function mapOpenAIFinishReason(reason?: string): FinishReason {
  if (reason === "stop") return "stop";
  if (reason === "length") return "length";
  return "unknown";
}
