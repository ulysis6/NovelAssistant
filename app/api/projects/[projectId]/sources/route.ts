import { fail, ok } from "@/lib/api";
import { deconstructLongSource } from "@/lib/novel/deconstruct";
import { extractSourceFromFormData } from "@/lib/novel/sources";
import { getProject, listSources, saveSourceAnalysis } from "@/lib/novel/store";

export async function GET(_request: Request, context: { params: Promise<{ projectId: string }> }) {
  try {
    const { projectId } = await context.params;
    return ok({ sources: await listSources(projectId) });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ projectId: string }> }) {
  try {
    const { projectId } = await context.params;
    const formData = await request.formData();
    const source = await extractSourceFromFormData(formData);
    const { project } = await getProject(projectId);
    const analysis = await deconstructLongSource({
      sourceTitle: source.title,
      sourceText: source.text,
      projectHint: `标题：${project.title}；类型：${project.genre.join("、") || "未指定"}；创意：${project.premise}`,
    });

    const saved = await saveSourceAnalysis(projectId, {
      kind: source.kind,
      title: source.title,
      sourceUrl: source.sourceUrl,
      originalFileName: source.originalFileName,
      excerpt: source.excerpt,
      analysis,
      guidance: analysis,
    });

    return ok({ source: saved });
  } catch (error) {
    return fail(error);
  }
}
