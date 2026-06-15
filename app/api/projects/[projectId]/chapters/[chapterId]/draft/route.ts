import { fail, ok } from "@/lib/api";
import { generateText } from "@/lib/ai/generate";
import { chapterPrompt, novelistSystemPrompt } from "@/lib/ai/prompts";
import { countWords } from "@/lib/fs-json";
import { assessChapterCompletion, normalizeTargetWordCount } from "@/lib/novel/assessment";
import { getProject, getRecentSummaries, saveChapter, saveChapterSummary, updateState } from "@/lib/novel/store";
import type { Chapter } from "@/types/novel";

export async function POST(request: Request, context: { params: Promise<{ projectId: string; chapterId: string }> }) {
  try {
    const { projectId, chapterId } = await context.params;
    const body = (await request.json()) as { number?: number; title?: string; outline?: string; targetWordCount?: number; refineDirection?: string };
    const files = await getProject(projectId);
    const chapterNumber = Number(body.number || files.chapters.length + 1);
    const existing = files.chapters.find((chapter) => chapter.id === chapterId || chapter.number === chapterNumber);
    const chapterTitle = body.title?.trim() || existing?.title || `第 ${chapterNumber} 章`;
    const chapterOutline = body.outline?.trim() || existing?.outline || "请根据全书大纲推进主线，并在结尾制造追读钩子。";
    const targetWordCount = normalizeTargetWordCount(body.targetWordCount || existing?.targetWordCount || files.project.defaultChapterWordCount);

    const recentSummaries = await getRecentSummaries(projectId, 3);
    const MAX_RETRIES = 3;
    let lastResult = await generateText({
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
        refineDirection: body.refineDirection,
      }),
      maxTokens: 6000,
    });
    let lastCompletion = assessChapterCompletion(lastResult.text, countWords(lastResult.text), targetWordCount, lastResult.finishReason);

    for (let attempt = 1; attempt < MAX_RETRIES && lastCompletion.status !== "complete"; attempt += 1) {
      lastResult = await generateText({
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
          refineDirection: body.refineDirection,
        }),
        maxTokens: 6000 + attempt * 2000,
      });

      const wordCount = countWords(lastResult.text);
      lastCompletion = assessChapterCompletion(lastResult.text, wordCount, targetWordCount, lastResult.finishReason);

      if (lastCompletion.status === "complete") break;
    }

    const deduped = deduplicateContent(lastResult.text, files.chapters);
    const dedupNote = deduped.removed > 0 ? "发现 " + deduped.removed + " 处重复段落，已自动去重。" : "";

    const chapter = await saveChapter(projectId, {
      id: chapterId,
      number: chapterNumber,
      title: chapterTitle,
      outline: chapterOutline,
      content: deduped.text,
      targetWordCount,
      completionStatus: deduped.removed > 0 ? "too_short" : lastCompletion.status,
      completionNotes: [lastCompletion.notes, dedupNote].filter(Boolean).join("；"),
    });

    if (chapter.content.trim()) {
      try { await saveChapterSummary(projectId, chapter); } catch {}
      try { await updateState(projectId, chapter.number); } catch {}
    }

    return ok({ chapter, generation: { finishReason: lastResult.finishReason, rawFinishReason: lastResult.rawFinishReason } });
  } catch (error) {
    return fail(error);
  }
}

function deduplicateContent(content: string, existingChapters: Chapter[]): { text: string; removed: number } {
  if (!content.trim() || existingChapters.length === 0) return { text: content, removed: 0 };

  const newParas = content.split(/\n\n+/).filter((p) => p.trim().length > 30);
  const existingFingerprints = new Set<string>();

  for (const chapter of existingChapters) {
    if (!chapter.content) continue;
    const existingParas = chapter.content.split(/\n\n+/);
    for (const p of existingParas) {
      const trimmed = p.trim();
      if (trimmed.length > 30) {
        existingFingerprints.add(trimmed.slice(0, 30));
      }
    }
  }

  const result: string[] = [];
  let removed = 0;

  for (const para of newParas) {
    const trimmed = para.trim();
    const fingerprint = trimmed.slice(0, 30);
    if (existingFingerprints.has(fingerprint)) {
      removed += 1;
    } else {
      result.push(trimmed);
    }
  }

  return { text: result.join("\n\n"), removed };
}
