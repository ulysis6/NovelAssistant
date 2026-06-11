import { fail, ok } from "@/lib/api";
import { generateText } from "@/lib/ai/generate";
import { coverPrompt, novelistSystemPrompt } from "@/lib/ai/prompts";
import { getProject, saveCoverPrompt } from "@/lib/novel/store";

export async function POST(_request: Request, context: { params: Promise<{ projectId: string }> }) {
  try {
    const { projectId } = await context.params;
    const { project, idea, outline } = await getProject(projectId);
    const result = await generateText({
      system: novelistSystemPrompt,
      prompt: coverPrompt(project, idea, outline),
      maxTokens: 2500,
    });
    await saveCoverPrompt(projectId, result.text);
    return ok({ prompt: result.text });
  } catch (error) {
    return fail(error);
  }
}
