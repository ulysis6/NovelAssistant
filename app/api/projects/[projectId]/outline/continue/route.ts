import { fail, ok } from "@/lib/api";
import { generateText } from "@/lib/ai/generate";
import { continueOutlinePrompt, novelistSystemPrompt } from "@/lib/ai/prompts";
import { assessOutlineCompletion } from "@/lib/novel/outline";
import { appendOutline, getProject } from "@/lib/novel/store";

const OUTLINE_TAIL_LENGTH = 3000;
const MIN_ADDITION_LENGTH = 100;

export async function POST(_request: Request, context: { params: Promise<{ projectId: string }> }) {
  try {
    const { projectId } = await context.params;
    const files = await getProject(projectId);

    if (!files.outline.trim()) {
      return fail(new Error("请先生成全书大纲，再继续补全。"), 400);
    }

    const outlineTail = files.outline.slice(-OUTLINE_TAIL_LENGTH);
    const lastLine = getLastNonEmptyLine(files.outline);
    const existingSections = extractMarkdownSections(files.outline);
    const result = await generateText({
      system: novelistSystemPrompt,
      prompt: continueOutlinePrompt({
        project: files.project,
        idea: files.idea,
        outlineTail,
        lastLine,
        existingSections,
        sourceGuidance: files.sources[0]?.guidance || "",
      }),
      maxTokens: 3000,
    });
    const addition = result.text.trim();

    if (addition.length < MIN_ADDITION_LENGTH) {
      return fail(
        new Error("补全内容过短，可能是模型输出失败。请提高 num_predict/num_ctx 后重试，或重新生成全书大纲。"),
        500
      );
    }

    const assessment = assessOutlineCompletion(addition, result.finishReason);
    const outline = await appendOutline(projectId, addition);

    return ok({
      outline,
      addition,
      generation: { finishReason: result.finishReason, rawFinishReason: result.rawFinishReason },
      ...assessment,
    });
  } catch (error) {
    return fail(error);
  }
}

function getLastNonEmptyLine(text: string) {
  return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).at(-1) || "";
}

function extractMarkdownSections(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^#{1,3}\s+/.test(line))
    .map((line) => line.replace(/^#{1,3}\s+/, ""))
    .slice(-12);
}
