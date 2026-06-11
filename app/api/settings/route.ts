import { fail, ok } from "@/lib/api";
import { getModelSettings, saveModelSettings } from "@/lib/ai/settings";
import type { ModelSettings } from "@/types/model";

export async function GET() {
  try {
    return ok(await getModelSettings());
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ModelSettings;
    return ok(await saveModelSettings(body));
  } catch (error) {
    return fail(error);
  }
}
