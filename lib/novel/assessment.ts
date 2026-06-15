import type { ChapterCompletionStatus } from "@/types/novel";
import type { FinishReason } from "@/types/model";
import { countWords } from "@/lib/fs-json";

export function normalizeTargetWordCount(value: unknown) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return 2000;
  return Math.min(10_000, Math.max(500, Math.round(number)));
}

export function assessChapterCompletion(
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

export function assessContentAfterEdit(content: string, targetWordCount: number) {
  if (!content.trim()) return { status: "unknown" as ChapterCompletionStatus };
  const wordCount = countWords(content);
  return assessChapterCompletion(content, wordCount, targetWordCount);
}
