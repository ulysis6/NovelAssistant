import { fail, ok } from "@/lib/api";
import { generateText } from "@/lib/ai/generate";
import { novelistSystemPrompt, outlinePrompt } from "@/lib/ai/prompts";
import { assessOutlineCompletion } from "@/lib/novel/outline";
import { getProject, updateOutline } from "@/lib/novel/store";

export async function POST(_request: Request, context: { params: Promise<{ projectId: string }> }) {
  try {
    const { projectId } = await context.params;
    const { project, idea, sources } = await getProject(projectId);
    const result = await generateText({
      system: novelistSystemPrompt,
      prompt: outlinePrompt(project, idea, sources[0]?.guidance || ""),
      maxTokens: 3500,
    });
    const assessment = assessOutlineCompletion(result.text, result.finishReason);

    await updateOutline(projectId, result.text);
    return ok({
      outline: result.text,
      generation: { finishReason: result.finishReason, rawFinishReason: result.rawFinishReason },
      ...assessment,
    });
  } catch (error) {
    return fail(error);
  }
}
