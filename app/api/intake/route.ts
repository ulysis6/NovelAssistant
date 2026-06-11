import { fail, ok } from "@/lib/api";
import { generateText } from "@/lib/ai/generate";
import { novelistSystemPrompt, standaloneCreativePrompt } from "@/lib/ai/prompts";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { message?: string };
    const message = body.message?.trim();

    if (!message) {
      return fail(new Error("请输入创作需求。"), 400);
    }

    const result = await generateText({
      system: novelistSystemPrompt,
      prompt: standaloneCreativePrompt(message),
      maxTokens: 3500,
    });

    return ok({ idea: result.text });
  } catch (error) {
    return fail(error);
  }
}
