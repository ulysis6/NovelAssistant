import { settingsPath } from "@/lib/paths";
import { readJson, writeJson } from "@/lib/fs-json";
import type { ModelSettings } from "@/types/model";

export const defaultModelSettings: ModelSettings = {
  providerType: "ollama",
  baseUrl: process.env.OLLAMA_BASE_URL || "http://localhost:11434",
  apiKey: process.env.OPENAI_COMPATIBLE_API_KEY || "",
  model: process.env.OLLAMA_MODEL || "llama3.1",
  temperature: 0.8,
  maxTokens: 4000,
  numCtx: Number(process.env.OLLAMA_NUM_CTX || 8192),
};

export async function getModelSettings() {
  const saved = await readJson<Partial<ModelSettings>>(settingsPath, {});
  return { ...defaultModelSettings, ...saved } satisfies ModelSettings;
}

export async function saveModelSettings(settings: ModelSettings) {
  await writeJson(settingsPath, settings);
  return settings;
}
