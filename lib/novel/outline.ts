import type { FinishReason } from "@/types/model";

export type ParsedChapterOutline = {
  number: number;
  title: string;
  outline: string;
};

const chapterHeadingPattern = /^#{0,4}\s*第\s*(\d+)\s*章[：:、.\-\s]*(.*)$/;

export function parseChapterOutlines(markdown: string, limit = 12): ParsedChapterOutline[] {
  const lines = markdown.split(/\r?\n/);
  const chapters: ParsedChapterOutline[] = [];
  let current: ParsedChapterOutline | null = null;
  let currentLines: string[] = [];

  for (const line of lines) {
    const match = line.trim().match(chapterHeadingPattern);

    if (match) {
      if (current) {
        chapters.push({ ...current, outline: currentLines.join("\n").trim() });
        if (chapters.length >= limit) break;
      }

      const number = Number(match[1]);
      const title = match[2]?.trim() || `第 ${number} 章`;
      current = { number, title, outline: "" };
      currentLines = [line.trim()];
      continue;
    }

    if (current) {
      currentLines.push(line);
    }
  }

  if (current && chapters.length < limit) {
    chapters.push({ ...current, outline: currentLines.join("\n").trim() });
  }

  return chapters.slice(0, limit);
}

export function chapterId(number: number) {
  return `chapter-${String(number).padStart(3, "0")}`;
}

export function assessOutlineCompletion(text: string, finishReason?: FinishReason) {
  if (finishReason === "length") {
    return { isTruncated: true, warning: "全书大纲可能因 Max Tokens / num_predict 限制被截断，可尝试提高 num_ctx/num_predict 或点击“继续补全大纲”。" };
  }

  const trimmed = text.trim();
  if (!trimmed) {
    return { isTruncated: true, warning: "全书大纲为空，请重新生成。" };
  }

  const lastLine = trimmed.split(/\r?\n/).filter(Boolean).at(-1)?.trim() || "";
  if (/[，、：“（(《【]$/.test(lastLine)) {
    return { isTruncated: true, warning: "全书大纲结尾像是停在半句或半个列表项，可点击“继续补全大纲”。" };
  }

  if (lastLine.length < 8 && !/[。！？…」”）)】》.!?]$/.test(lastLine)) {
    return { isTruncated: true, warning: "全书大纲结尾较短且不完整，可点击“继续补全大纲”。" };
  }

  return { isTruncated: false, warning: "" };
}
