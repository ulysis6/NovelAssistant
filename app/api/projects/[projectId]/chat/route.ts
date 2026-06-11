import { fail, ok } from "@/lib/api";
import { generateText } from "@/lib/ai/generate";
import { creativeChatPrompt, novelistSystemPrompt } from "@/lib/ai/prompts";
import { appendChatMessages, getChat, getProject } from "@/lib/novel/store";

export async function GET(_request: Request, context: { params: Promise<{ projectId: string }> }) {
  try {
    const { projectId } = await context.params;
    return ok({ chat: await getChat(projectId) });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ projectId: string }> }) {
  try {
    const { projectId } = await context.params;
    const body = (await request.json()) as { message?: string };
    const message = body.message?.trim();

    if (!message) {
      return fail(new Error("请输入创作需求。"), 400);
    }

    const files = await getProject(projectId);
    const sourceGuidance = files.sources[0]?.guidance || "";
    const result = await generateText({
      system: novelistSystemPrompt,
      prompt: creativeChatPrompt({
        project: files.project,
        idea: files.idea,
        outline: files.outline,
        sourceGuidance,
        recentChat: files.chat.slice(-8),
        userMessage: message,
      }),
      maxTokens: 3000,
    });

    const chat = await appendChatMessages(projectId, [
      { role: "user", content: message },
      { role: "assistant", content: result.text },
    ]);

    return ok({ chat, reply: result.text });
  } catch (error) {
    return fail(error);
  }
}
