import { fail, ok } from "@/lib/api";
import { generateText } from "@/lib/ai/generate";
import { chapterOutlineBatchPrompt } from "@/lib/ai/prompts";
import { chapterId, parseChapterOutlines } from "@/lib/novel/outline";
import { getProject, listChapters, saveChapter } from "@/lib/novel/store";

const planSystemPrompt = `你是一个专业小说创作助手。直接输出结果，不要输出思考过程。所有回答必须简洁、直接、可执行。`;

const DEFAULT_BATCH_SIZE = 1;
const MAX_BATCH_SIZE = 8;
const OUTLINE_CONTEXT_LIMIT = 2000;

export async function POST(request: Request, context: { params: Promise<{ projectId: string }> }) {
  try {
    const { projectId } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      startChapter?: number;
      batchSize?: number;
      regenerate?: boolean;
      overwriteDraftContent?: boolean;
      refineDirection?: string;
    };
    const files = await getProject(projectId);

    if (!files.outline.trim()) {
      return fail(new Error("请先生成全书大纲，再生成章节大纲。"), 400);
    }

    const maxExistingChapter = Math.max(0, ...files.chapters.map((chapter) => chapter.number));
    const startChapter = normalizePositiveInteger(body.startChapter, maxExistingChapter + 1);
    const remaining = Math.max(0, files.project.targetChapterCount - startChapter + 1);
    const requestedBatchSize = body.regenerate ? 1 : normalizePositiveInteger(body.batchSize, DEFAULT_BATCH_SIZE);
    const batchSize = Math.min(requestedBatchSize, MAX_BATCH_SIZE, remaining || MAX_BATCH_SIZE);
    const existingForRegenerate = files.chapters.find((chapter) => chapter.number === startChapter);

    if (batchSize <= 0) {
      return fail(new Error("章节大纲已达到目标章节数。"), 400);
    }

    const result = await generateText({
      system: planSystemPrompt,
      prompt: chapterOutlineBatchPrompt({
        project: files.project,
        idea: files.idea,
        outline: files.outline.slice(-OUTLINE_CONTEXT_LIMIT),
        existingChapters: files.chapters,
        startChapter,
        batchSize,
        regenerate: body.regenerate,
        existingChapter: existingForRegenerate,
        sourceGuidance: files.sources[0]?.guidance || "",
        refineDirection: body.refineDirection,
      }),
      maxTokens: 2500,
    });

    const parsed = parseChapterOutlines(result.text, batchSize);
    const parsedChapters = parsed
      .filter((chapter) => chapter.number >= startChapter && chapter.number < startChapter + batchSize)
      .map((chapter) => ({ ...chapter, outline: normalizeChapterHeading(chapter.outline, chapter.number, chapter.title) }));

    if (parsedChapters.length === 0 && batchSize === 1 && parsed[0]) {
      parsedChapters.push({
        ...parsed[0],
        number: startChapter,
        outline: normalizeChapterHeading(parsed[0].outline, startChapter, parsed[0].title),
      });
    }

    if (parsedChapters.length === 0 && batchSize === 1) {
      const rawText = result.text.trim();
      if (rawText.length >= 30) {
        parsedChapters.push({
          number: startChapter,
          title: "章节大纲",
          outline: normalizeChapterHeading(rawText, startChapter, "章节大纲"),
        });
      } else {
        return fail(new Error(`模型输出过短（${rawText.length} 字符），可能生成失败。请提高 num_predict/num_ctx 后重试。`), 500);
      }
    }
    const existingChapters = await listChapters(projectId, files.project);
    let plannedCount = 0;

    for (const parsed of parsedChapters) {
      const id = chapterId(parsed.number);
      const existing = existingChapters.find((chapter) => chapter.id === id || chapter.number === parsed.number);

      if (existing?.content.trim() && !body.regenerate) {
        continue;
      }

      const preserveContent = existing?.content && !body.overwriteDraftContent ? existing.content : "";
      await saveChapter(projectId, {
        id,
        number: parsed.number,
        title: parsed.title,
        outline: parsed.outline,
        content: preserveContent,
        targetWordCount: existing?.targetWordCount || files.project.defaultChapterWordCount,
        completionStatus: preserveContent ? existing?.completionStatus : undefined,
        completionNotes: preserveContent ? existing?.completionNotes : undefined,
      });
      plannedCount += 1;
    }

    const chapters = await listChapters(projectId, files.project);
    return ok({ chapters, plannedCount, startChapter, batchSize, targetChapterCount: files.project.targetChapterCount });
  } catch (error) {
    return fail(error);
  }
}

function normalizePositiveInteger(value: unknown, fallback: number) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return fallback;
  return Math.round(number);
}

function normalizeChapterHeading(outline: string, chapterNumber: number, title: string) {
  const lines = outline.split(/\r?\n/);
  const heading = `### 第 ${chapterNumber} 章：${title}`;

  if (lines.length === 0) {
    return heading;
  }

  if (/^#{0,4}\s*第\s*\d+\s*章/.test(lines[0].trim())) {
    return [heading, ...lines.slice(1)].join("\n").trim();
  }

  return [heading, outline].join("\n").trim();
}
