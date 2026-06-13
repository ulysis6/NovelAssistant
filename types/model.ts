export type ProviderType = "ollama" | "deepseek" | "xiaomi";
export type FinishReason = "stop" | "length" | "unknown";

export type ModelSettings = {
  providerType: ProviderType;
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
  maxTokens: number;
  numCtx: number;
};

export type GenerateRequest = {
  system: string;
  prompt: string;
  temperature?: number;
  maxTokens?: number;
};

export type GenerateResult = {
  text: string;
  finishReason?: FinishReason;
  rawFinishReason?: string;
};
