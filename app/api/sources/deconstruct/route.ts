import { fail, ok } from "@/lib/api";
import { deconstructLongSource } from "@/lib/novel/deconstruct";
import { extractSourceFromFormData } from "@/lib/novel/sources";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const source = await extractSourceFromFormData(formData);
    const analysis = await deconstructLongSource({
      sourceTitle: source.title,
      sourceText: source.text,
    });

    return ok({
      source: {
        kind: source.kind,
        title: source.title,
        sourceUrl: source.sourceUrl,
        originalFileName: source.originalFileName,
        excerpt: source.excerpt,
        analysis,
        guidance: analysis,
      },
    });
  } catch (error) {
    return fail(error);
  }
}
