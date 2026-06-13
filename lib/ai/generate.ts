import { getModelSettings } from "@/lib/ai/settings";
import { generateWithOllama } from "@/lib/ai/ollama";
import { generateWithOpenAICompatible } from "@/lib/ai/openai-compatible";
import type { GenerateRequest } from "@/types/model";

export async function generateText(request: GenerateRequest) {
  const settings = await getModelSettings();

  if (settings.providerType === "ollama") {
    return generateWithOllama(settings, request);
  }

  // "openai-compatible" and "deepseek" both use the OpenAI-compatible API
  return generateWithOpenAICompatible(settings, request);
}
