import mammoth from "mammoth";
import type { SourceKind } from "@/types/novel";

export const SOURCE_TEXT_LIMIT = 60_000;
const SOURCE_EXCERPT_LIMIT = 2_000;
const MIN_SOURCE_LENGTH = 300;
const MAX_URL_BYTES = 2_000_000;

type ExtractedSource = {
  kind: SourceKind;
  title: string;
  text: string;
  excerpt: string;
  sourceUrl?: string;
  originalFileName?: string;
};

export async function extractSourceFromFormData(formData: FormData): Promise<ExtractedSource> {
  const mode = String(formData.get("mode") || "text");
  const title = String(formData.get("title") || "").trim();

  if (mode === "text") {
    const text = normalizeSourceText(String(formData.get("text") || ""));
    return buildSource({ kind: "pasted", title: title || "粘贴文本", text });
  }

  if (mode === "url") {
    const url = String(formData.get("url") || "").trim();
    const text = await fetchUrlText(url);
    return buildSource({ kind: "url", title: title || url, text, sourceUrl: url });
  }

  if (mode === "file") {
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new Error("请上传 .txt 或 .docx 文件。");
    }

    const originalFileName = file.name;
    const lowerName = originalFileName.toLowerCase();

    if (lowerName.endsWith(".doc")) {
      throw new Error("暂不支持 .doc，请转换为 .docx 或 .txt 后上传。");
    }

    if (lowerName.endsWith(".txt") || file.type === "text/plain") {
      const buffer = Buffer.from(await file.arrayBuffer());
      const text = normalizeSourceText(buffer.toString("utf8"));
      return buildSource({ kind: "txt", title: title || originalFileName, text, originalFileName });
    }

    if (lowerName.endsWith(".docx")) {
      const buffer = Buffer.from(await file.arrayBuffer());
      const result = await mammoth.extractRawText({ buffer });
      const text = normalizeSourceText(result.value);
      return buildSource({ kind: "docx", title: title || originalFileName, text, originalFileName });
    }

    throw new Error("暂只支持 .txt 和 .docx 文件；.doc 请先转换为 .docx 或 .txt。");
  }

  throw new Error("未知的参考文本输入方式。");
}

export function normalizeSourceText(text: string) {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[\t ]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function htmlToText(html: string) {
  return normalizeSourceText(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n")
      .replace(/<\/div>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&amp;/gi, "&")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
  );
}

async function fetchUrlText(urlText: string) {
  let url: URL;
  try {
    url = new URL(urlText);
  } catch {
    throw new Error("请输入有效的网页 URL。");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("仅支持 http 或 https 网页链接。");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "NovelAssistant/0.1",
      },
    });

    if (!response.ok) {
      throw new Error(`网页获取失败：${response.status}`);
    }

    const length = Number(response.headers.get("content-length") || 0);
    if (length > MAX_URL_BYTES) {
      throw new Error("网页内容过大，请复制需要拆解的正文片段后粘贴。");
    }

    const html = await response.text();
    if (html.length > MAX_URL_BYTES) {
      throw new Error("网页内容过大，请复制需要拆解的正文片段后粘贴。");
    }

    return htmlToText(html);
  } finally {
    clearTimeout(timeout);
  }
}

function buildSource(input: {
  kind: SourceKind;
  title: string;
  text: string;
  sourceUrl?: string;
  originalFileName?: string;
}): ExtractedSource {
  if (!input.text) {
    throw new Error("参考文本为空，请提供需要拆解的内容。");
  }

  if (input.text.length < MIN_SOURCE_LENGTH) {
    throw new Error("参考文本太短，无法稳定拆解结构和风格。请至少提供几百字以上的内容。");
  }

  const text = input.text.slice(0, SOURCE_TEXT_LIMIT);
  return {
    kind: input.kind,
    title: input.title,
    text,
    excerpt: text.slice(0, SOURCE_EXCERPT_LIMIT),
    sourceUrl: input.sourceUrl,
    originalFileName: input.originalFileName,
  };
}
