import { fail, ok } from "@/lib/api";
import { getProviderSettings, saveProviderSettings } from "@/lib/ai/settings";
import type { ProviderSettingsStore } from "@/lib/ai/settings";

export async function GET() {
  try {
    return ok(await getProviderSettings());
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ProviderSettingsStore;
    return ok(await saveProviderSettings(body));
  } catch (error) {
    return fail(error);
  }
}
