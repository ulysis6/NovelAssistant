import { fail, ok } from "@/lib/api";
import { createProject, listProjects, saveSourceAnalysis } from "@/lib/novel/store";

export async function GET() {
  try {
    return ok({ projects: await listProjects() });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      title?: string;
      premise?: string;
      genre?: string;
      targetWordCount?: number;
      targetChapterCount?: number;
      defaultChapterWordCount?: number;
      source?: {
        kind?: "pasted" | "txt" | "docx" | "url";
        title?: string;
        sourceUrl?: string;
        originalFileName?: string;
        excerpt?: string;
        analysis?: string;
        guidance?: string;
      };
    };

    if (!body.title?.trim()) {
      return fail(new Error("请填写小说标题。"), 400);
    }

    if (!body.premise?.trim()) {
      return fail(new Error("请填写初始创意。"), 400);
    }

    const genre = body.genre
      ? body.genre
          .split(/[，,]/)
          .map((item) => item.trim())
          .filter(Boolean)
      : [];

    const project = await createProject({
      title: body.title,
      premise: body.premise,
      genre,
      targetWordCount: body.targetWordCount,
      targetChapterCount: body.targetChapterCount,
      defaultChapterWordCount: body.defaultChapterWordCount,
    });

    if (body.source?.analysis || body.source?.guidance) {
      await saveSourceAnalysis(project.id, {
        kind: body.source.kind || "pasted",
        title: body.source.title || "创建前参考拆解",
        sourceUrl: body.source.sourceUrl,
        originalFileName: body.source.originalFileName,
        excerpt: body.source.excerpt || "",
        analysis: body.source.analysis || body.source.guidance || "",
        guidance: body.source.guidance || body.source.analysis || "",
      });
    }

    return ok({ project });
  } catch (error) {
    return fail(error);
  }
}
