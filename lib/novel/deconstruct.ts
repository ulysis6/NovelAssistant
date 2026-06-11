import { generateText } from "@/lib/ai/generate";
import { novelistSystemPrompt, sourceChunkAnalysisPrompt, summarizeSourceAnalysesPrompt } from "@/lib/ai/prompts";

const CHUNK_SIZE = 4_000;
const MAX_CHUNKS = 8;

type DeconstructInput = {
  sourceTitle: string;
  sourceText: string;
  projectHint?: string;
};

export async function deconstructLongSource(input: DeconstructInput) {
  const chunks = splitSourceText(input.sourceText);

  if (chunks.length === 1) {
    const single = await generateText({
      system: novelistSystemPrompt,
      prompt: sourceChunkAnalysisPrompt({
        sourceTitle: input.sourceTitle,
        chunkText: chunks[0],
        chunkIndex: 0,
        chunkCount: 1,
      }),
      maxTokens: 1800,
    });

    const summary = await summarizeSourceAnalyses(input.sourceTitle, [single.text], input.projectHint);
    return withChunkNote(summary.text, chunks.length, input.sourceText.length);
  }

  const analyses: string[] = [];
  for (let index = 0; index < chunks.length; index += 1) {
    const result = await generateText({
      system: novelistSystemPrompt,
      prompt: sourceChunkAnalysisPrompt({
        sourceTitle: input.sourceTitle,
        chunkText: chunks[index],
        chunkIndex: index,
        chunkCount: chunks.length,
      }),
      maxTokens: 1400,
    });
    analyses.push(result.text);
  }

  const summary = await summarizeSourceAnalyses(input.sourceTitle, analyses, input.projectHint);
  return withChunkNote(summary.text, chunks.length, input.sourceText.length);
}

function splitSourceText(text: string) {
  const normalized = text.trim();
  if (normalized.length <= CHUNK_SIZE) {
    return [normalized];
  }

  const chunks: string[] = [];
  for (let start = 0; start < normalized.length && chunks.length < MAX_CHUNKS; start += CHUNK_SIZE) {
    chunks.push(normalized.slice(start, start + CHUNK_SIZE));
  }
  return chunks;
}

async function summarizeSourceAnalyses(sourceTitle: string, chunkAnalyses: string[], projectHint?: string) {
  return generateText({
    system: novelistSystemPrompt,
    prompt: summarizeSourceAnalysesPrompt({
      sourceTitle,
      chunkAnalyses,
      projectHint,
    }),
    maxTokens: 3000,
  });
}

function withChunkNote(analysis: string, chunkCount: number, sourceLength: number) {
  return `> 拆解说明：已按小上下文模型分块处理，共分析 ${chunkCount} 个片段；原始提取文本约 ${sourceLength} 字符。当前版本最多抽取前 ${MAX_CHUNKS} 个片段进行 MVP 拆解。\n\n${analysis}`;
}
