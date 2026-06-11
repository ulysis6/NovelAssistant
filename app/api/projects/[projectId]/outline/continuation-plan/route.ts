import { fail, ok } from "@/lib/api";
import { generateText } from "@/lib/ai/generate";
import { continuationPlanPrompt, novelistSystemPrompt } from "@/lib/ai/prompts";
import { appendOutline, getProject } from "@/lib/novel/store";

const RECENT_CHAPTER_COUNT = 6;

export async function POST(_request: Request, context: { params: Promise<{ projectId: string }> }) {
  try {
    const { projectId } = await context.params;
    const files = await getProject(projectId);
    const draftedChapters = files.chapters
      .filter((chapter) => chapter.content.trim())
      .sort((a, b) => b.number - a.number);

    if (draftedChapters.length === 0) {
      return fail(new Error("还没有已生成正文的章节，无法规划续写收尾。"), 400);
    }

    const maxChapterNumber = draftedChapters[0].number;
    const remainingCount = Math.max(1, files.project.targetChapterCount - maxChapterNumber);

    const recentChapters = draftedChapters
      .slice(0, RECENT_CHAPTER_COUNT)
      .map((chapter) => ({
        number: chapter.number,
        title: chapter.title,
        outline: chapter.outline,
        content: chapter.content,
      }))
      .reverse();

    const result = await generateText({
      system: novelistSystemPrompt,
      prompt: continuationPlanPrompt({
        project: files.project,
        idea: files.idea,
        outline: files.outline,
        recentChapters,
        remainingCount,
        sourceGuidance: files.sources[0]?.guidance || "",
      }),
      maxTokens: 3500,
    });
    const assessment = result.text.trim().length < 100
      ? { isTruncated: true, warning: "续写规划内容较短，可能需要提高 num_predict 后重试。" }
      : { isTruncated: false, warning: "" };

    await appendOutline(projectId, result.text.trim());
    const outline = await getProject(projectId);
    return ok({
      outline: outline.outline,
      addition: result.text.trim(),
      ...assessment,
    });
  } catch (error) {
    return fail(error);
  }
}
