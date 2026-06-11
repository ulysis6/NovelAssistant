import { fail, ok } from "@/lib/api";
import { generateText } from "@/lib/ai/generate";
import { brainstormPrompt, novelistSystemPrompt } from "@/lib/ai/prompts";
import { getProject, updateIdea } from "@/lib/novel/store";

export async function POST(_request: Request, context: { params: Promise<{ projectId: string }> }) {
  try {
    const { projectId } = await context.params;
    const { project, idea, sources } = await getProject(projectId);
    const result = await generateText({
      system: novelistSystemPrompt,
      prompt: brainstormPrompt(project, idea, sources[0]?.guidance || ""),
    });
    await updateIdea(projectId, result.text);
    return ok({ idea: result.text });
  } catch (error) {
    return fail(error);
  }
}
