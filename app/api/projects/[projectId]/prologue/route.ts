import { fail, ok } from "@/lib/api";
import { generateText } from "@/lib/ai/generate";
import { novelistSystemPrompt, prologuePrompt } from "@/lib/ai/prompts";
import { getProject, saveBookPrologue } from "@/lib/novel/store";

export async function POST(_request: Request, context: { params: Promise<{ projectId: string }> }) {
  try {
    const { projectId } = await context.params;
    const files = await getProject(projectId);
    const firstChapter = files.chapters.find((chapter) => chapter.number === 1);
    if (!firstChapter?.content.trim()) {
      return fail(new Error("第一章还没有正文，请先生成第一章正文。"), 400);
    }

    const result = await generateText({
      system: novelistSystemPrompt,
      prompt: prologuePrompt(firstChapter.title, firstChapter.content),
      maxTokens: 2000,
    });
    const prologue = result.text.trim();
    if (prologue.length < 50) {
      return fail(new Error(`序言仅 ${prologue.length} 字，可能因 maxTokens 不足被截断。请提高 num_predict 后重新生成。`), 500);
    }

    await saveBookPrologue(projectId, prologue);
    return ok({ prologue });
  } catch (error) {
    return fail(error);
  }
}
