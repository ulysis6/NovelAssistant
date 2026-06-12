import { fail, ok } from "@/lib/api";
import { projectPath } from "@/lib/novel/store";
import { readJson, writeJson } from "@/lib/fs-json";
import type { StoryState } from "@/types/novel";

export async function GET(_request: Request, context: { params: Promise<{ projectId: string }> }) {
  try {
    const { projectId } = await context.params;
    const state = await readJson<StoryState>(path(projectId), { currentChapter: 0, importantFacts: [], unresolvedForeshadowing: [] });
    return ok({ state });
  } catch (error) {
    return fail(error);
  }
}

export async function PUT(request: Request, context: { params: Promise<{ projectId: string }> }) {
  try {
    const { projectId } = await context.params;
    const body = (await request.json()) as { state: StoryState };
    if (!body.state) return fail(new Error("缺少 state 参数。"), 400);
    await writeJson(path(projectId), body.state);
    return ok({ state: body.state });
  } catch (error) {
    return fail(error);
  }
}

function path(projectId: string) {
  return projectPath(projectId) + "/state.json";
}
