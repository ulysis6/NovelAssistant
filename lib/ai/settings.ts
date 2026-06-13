import { settingsPath } from "@/lib/paths";
import { readJson, writeJson } from "@/lib/fs-json";
import type { ModelSettings, ProviderType } from "@/types/model";

export type ProviderPreset = Omit<ModelSettings, "providerType">;

export type ProviderSettingsStore = {
  activeProvider: ProviderType;
  presets: Record<ProviderType, ProviderPreset>;
};

const defaultPresets: Record<ProviderType, ProviderPreset> = {
  ollama: {
    baseUrl: process.env.OLLAMA_BASE_URL || "http://localhost:11434",
    apiKey: "",
    model: process.env.OLLAMA_MODEL || "llama3.1",
    temperature: 0.8,
    maxTokens: 4000,
    numCtx: Number(process.env.OLLAMA_NUM_CTX || 8192),
  },
  deepseek: {
    baseUrl: "https://api.deepseek.com",
    apiKey: process.env.DEEPSEEK_API_KEY || "",
    model: "deepseek-v4-flash",
    temperature: 0.7,
    maxTokens: 8000,
    numCtx: 1000000,
  },
  xiaomi: {
    baseUrl: "https://api.xiaomimimo.com/v1",
    apiKey: process.env.XIAOMI_API_KEY || "",
    model: "mimo-v2.5-pro",
    temperature: 0.7,
    maxTokens: 8000,
    numCtx: 16384,
  },
};

export async function getProviderSettings(): Promise<ProviderSettingsStore> {
  const saved = await readJson<Partial<ProviderSettingsStore>>(settingsPath, {});
  const activeProvider = (["ollama", "deepseek", "xiaomi"].includes(saved.activeProvider as string)
    ? saved.activeProvider
    : "ollama") as ProviderType;
  const presets: Record<ProviderType, ProviderPreset> = {
    ollama: { ...defaultPresets.ollama, ...saved.presets?.ollama },
    deepseek: { ...defaultPresets.deepseek, ...saved.presets?.deepseek },
    xiaomi: { ...defaultPresets.xiaomi, ...saved.presets?.xiaomi },
  };
  return { activeProvider, presets };
}

/** Returns the active provider's full ModelSettings (backward compat). */
export async function getModelSettings(): Promise<ModelSettings> {
  const { activeProvider, presets } = await getProviderSettings();
  return { providerType: activeProvider, ...presets[activeProvider] };
}

export async function saveProviderSettings(store: ProviderSettingsStore): Promise<ProviderSettingsStore> {
  await writeJson(settingsPath, store);
  return store;
}

/** Legacy: save single ModelSettings (writes under its providerType key). */
export async function saveModelSettings(settings: ModelSettings): Promise<ModelSettings> {
  const { presets } = await getProviderSettings();
  const { providerType, ...rest } = settings;
  const updated: ProviderSettingsStore = {
    activeProvider: providerType,
    presets: { ...presets, [providerType]: rest },
  };
  await writeJson(settingsPath, updated);
  return settings;
}
