import { fail, ok } from "@/lib/api";
import { generateText } from "@/lib/ai/generate";
import { chapterPrompt, novelistSystemPrompt } from "@/lib/ai/prompts";
import { countWords } from "@/lib/fs-json";
import { getProject, getRecentSummaries, saveChapter, saveChapterSummary, updateState } from "@/lib/novel/store";
import type { ChapterCompletionStatus } from "@/types/novel";
import type { FinishReason } from "@/types/model";

export async function POST(request: Request, context: { params: Promise<{ projectId: string; chapterId: string }> }) {
  try {
    const { projectId, chapterId } = await context.params;
    const body = (await request.json()) as { number?: number; title?: string; outline?: string; targetWordCount?: number };
    const files = await getProject(projectId);
    const chapterNumber = Number(body.number || files.chapters.length + 1);
    const existing = files.chapters.find((chapter) => chapter.id === chapterId || chapter.number === chapterNumber);
    const chapterTitle = body.title?.trim() || existing?.title || `第 ${chapterNumber} 章`;
    const chapterOutline = body.outline?.trim() || existing?.outline || "请根据全书大纲推进主线，并在结尾制造追读钩子。";
    const targetWordCount = normalizeTargetWordCount(body.targetWordCount || existing?.targetWordCount || files.project.defaultChapterWordCount);

    const recentSummaries = await getRecentSummaries(projectId, 3);

    const result = await generateText({
      system: novelistSystemPrompt,
      prompt: chapterPrompt({
        project: files.project,
        outline: files.outline,
        chapters: files.chapters,
        chapterNumber,
        chapterTitle,
        chapterOutline,
        targetWordCount,
        sourceGuidance: files.sources[0]?.guidance || "",
        recentSummaries,
      }),
    });

    const wordCount = countWords(result.text);
    const completion = assessChapterCompletion(result.text, wordCount, targetWordCount, result.finishReason);

    const chapter = await saveChapter(projectId, {
      id: chapterId,
      number: chapterNumber,
      title: chapterTitle,
      outline: chapterOutline,
      content: result.text,
      targetWordCount,
      completionStatus: completion.status,
      completionNotes: completion.notes,
    });

    if (chapter.content.trim()) {
      try { await saveChapterSummary(projectId, chapter); } catch {}
      try { await updateState(projectId, chapter.number); } catch {}
    }

    return ok({ chapter, generation: { finishReason: result.finishReason, rawFinishReason: result.rawFinishReason } });
  } catch (error) {
    return fail(error);
  }
}

function normalizeTargetWordCount(value: unknown) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return 2000;
  return Math.min(10_000, Math.max(500, Math.round(number)));
}

function assessChapterCompletion(
  text: string,
  wordCount: number,
  targetWordCount: number,
  finishReason?: FinishReason
): { status: ChapterCompletionStatus; notes?: string } {
  if (finishReason === "length") {
    return { status: "possibly_truncated", notes: "模型可能因 Max Tokens / num_predict 限制而截断。" };
  }

  if (wordCount < targetWordCount * 0.7) {
    return { status: "too_short", notes: `当前约 ${wordCount} 字，低于目标 ${targetWordCount} 字的 70%。` };
  }

  const trimmed = text.trim();
  const tail = trimmed.slice(-12);
  if (!/[。！？…」”）]$/.test(trimmed) || /[，、：“（]$/.test(trimmed)) {
    return { status: "possibly_truncated", notes: "正文结尾不像完整自然段，可能未完成。" };
  }

  if (/就在这时$|忽然$|他刚要$|她刚要$|正要$|刚想$/.test(tail)) {
    return { status: "possibly_truncated", notes: "正文停在明显悬而未决的动作或转折处。" };
  }

  return { status: "complete" };
}
