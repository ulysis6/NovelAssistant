import { fail, ok } from "@/lib/api";
import { assessContentAfterEdit } from "@/lib/novel/assessment";
import { deleteChapter, listChapters, saveChapter } from "@/lib/novel/store";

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
    const targetWordCount = body.targetWordCount ?? existing?.targetWordCount;
    const contentChanged = content !== existing?.content;

    const assessment = contentChanged && body.content !== undefined
      ? assessContentAfterEdit(content, targetWordCount ?? 2000)
      : undefined;

    const chapter = await saveChapter(projectId, {
      id: body.id || existing?.id,
      number,
      title: body.title ?? existing?.title ?? "",
      outline: body.outline ?? existing?.outline ?? "",
      content,
      targetWordCount: targetWordCount ?? existing?.targetWordCount,
      completionStatus: assessment?.status ?? (contentChanged ? undefined : existing?.completionStatus),
      completionNotes: assessment?.notes ?? (contentChanged ? undefined : existing?.completionNotes),
    });
    return ok({ chapter });
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ projectId: string }> }) {
  try {
    const { projectId } = await context.params;
    const chapters = await listChapters(projectId);
    const lastChapter = chapters[chapters.length - 1];
    if (!lastChapter) {
      return fail(new Error("没有可删除的章节。"), 400);
    }
    const maxNumber = Math.max(...chapters.map((c) => c.number));
    if (lastChapter.number !== maxNumber) {
      return fail(new Error("只能从最后一章开始删除。"), 400);
    }
    await deleteChapter(projectId, lastChapter.id);
    return ok({ deleted: lastChapter.id, number: lastChapter.number });
  } catch (error) {
    return fail(error);
  }
}
