import { fail, ok } from "@/lib/api";
import { generateText } from "@/lib/ai/generate";
import { novelistSystemPrompt, videoPromptsPrompt } from "@/lib/ai/prompts";
import { getProject, saveVideoPrompts } from "@/lib/novel/store";

export async function POST(_request: Request, context: { params: Promise<{ projectId: string }> }) {
  try {
    const { projectId } = await context.params;
    const files = await getProject(projectId);
    const draftChapters = files.chapters.filter((chapter) => chapter.content.trim()).sort((a, b) => a.number - b.number);

    if (draftChapters.length === 0) {
      return fail(new Error("还没有已生成正文的章节，无法生成视频提示词。"), 400);
    }

    const result = await generateText({
      system: novelistSystemPrompt,
      prompt: videoPromptsPrompt(files.project, draftChapters, files.outline),
      maxTokens: 3500,
    });

    await saveVideoPrompts(projectId, result.text);
    return ok({ prompts: result.text });
  } catch (error) {
    return fail(error);
  }
}
