import { rm } from "fs/promises";
import { fail, ok } from "@/lib/api";
import { getProject, projectPath, updateProjectSettings } from "@/lib/novel/store";

export async function GET(_request: Request, context: { params: Promise<{ projectId: string }> }) {
  try {
    const { projectId } = await context.params;
    return ok(await getProject(projectId));
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ projectId: string }> }) {
  try {
    const { projectId } = await context.params;
    const body = (await request.json()) as { targetWordCount?: number; targetChapterCount?: number; defaultChapterWordCount?: number };
    const project = await updateProjectSettings(projectId, {
      targetWordCount: body.targetWordCount,
      targetChapterCount: body.targetChapterCount,
      defaultChapterWordCount: body.defaultChapterWordCount,
    });
    return ok({ project });
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ projectId: string }> }) {
  try {
    const { projectId } = await context.params;
    await rm(projectPath(projectId), { recursive: true, force: true });
    return ok({ success: true });
  } catch (error) {
    return fail(error);
  }
}
