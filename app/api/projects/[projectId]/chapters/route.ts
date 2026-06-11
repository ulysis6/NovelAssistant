import { fail, ok } from "@/lib/api";
import { listChapters, saveChapter } from "@/lib/novel/store";

export async function GET(_request: Request, context: { params: Promise<{ projectId: string }> }) {
  try {
    const { projectId } = await context.params;
    return ok({ chapters: await listChapters(projectId) });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ projectId: string }> }) {
  try {
    const { projectId } = await context.params;
    const body = (await request.json()) as {
      id?: string;
      number?: number;
      title?: string;
      outline?: string;
      content?: string;
      targetWordCount?: number;
    };
    const number = Number(body.number || 1);
    const existingChapters = await listChapters(projectId);
    const existing = existingChapters.find((chapter) => chapter.id === body.id || chapter.number === number);
    const content = body.content ?? existing?.content ?? "";
    const chapter = await saveChapter(projectId, {
      id: body.id || existing?.id,
      number,
      title: body.title ?? existing?.title ?? "",
      outline: body.outline ?? existing?.outline ?? "",
      content,
      targetWordCount: body.targetWordCount ?? existing?.targetWordCount,
      completionStatus: content === existing?.content ? existing?.completionStatus : undefined,
      completionNotes: content === existing?.content ? existing?.completionNotes : undefined,
    });
    return ok({ chapter });
  } catch (error) {
    return fail(error);
  }
}
