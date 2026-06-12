import { readdir, readFile, rm, writeFile } from "fs/promises";
import path from "path";
import { projectsDir } from "@/lib/paths";
import { countWords, ensureDir, readJson, slugify, writeJson } from "@/lib/fs-json";
import type {
  Chapter,
  ChapterCompletionStatus,
  ChatMessage,
  ChatRole,
  NovelProject,
  ProjectFiles,
  SourceAnalysis,
  SourceKind,
  StoryState,
} from "@/types/novel";

export const DEFAULT_TARGET_WORD_COUNT = 120_000;
export const DEFAULT_TARGET_CHAPTER_COUNT = 60;
export const DEFAULT_CHAPTER_WORD_COUNT = 2_000;

const defaultState: StoryState = {
  currentChapter: 0,
  importantFacts: [],
  unresolvedForeshadowing: [],
};

export function projectPath(projectId: string) {
  return path.join(projectsDir, projectId);
}

export async function listProjects(): Promise<NovelProject[]> {
  await ensureDir(projectsDir);
  const entries = await readdir(projectsDir, { withFileTypes: true });
  const projects = await Promise.all(
    entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => readJson<Partial<NovelProject> | null>(path.join(projectsDir, entry.name, "project.json"), null))
  );

  return projects
    .filter((project): project is Partial<NovelProject> => Boolean(project))
    .map(normalizeProject)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function createProject(input: {
  title: string;
  premise: string;
  genre: string[];
  targetWordCount?: number;
  targetChapterCount?: number;
  defaultChapterWordCount?: number;
}) {
  const now = new Date().toISOString();
  const id = `${slugify(input.title)}-${Date.now().toString(36)}`;
  const dir = projectPath(id);
  const lengthSettings = normalizeLengthSettings(input);

  const project: NovelProject = {
    id,
    title: input.title.trim(),
    premise: input.premise.trim(),
    genre: input.genre,
    status: "planning",
    ...lengthSettings,
    createdAt: now,
    updatedAt: now,
  };

  await ensureDir(path.join(dir, "chapters"));
  await ensureDir(path.join(dir, "bible"));
  await ensureDir(path.join(dir, "summaries"));
  await ensureDir(path.join(dir, "commits"));
  await ensureDir(path.join(dir, "sources"));
  await writeJson(path.join(dir, "project.json"), project);
  await writeFile(path.join(dir, "idea.md"), input.premise.trim(), "utf8");
  await writeFile(path.join(dir, "outline.md"), "", "utf8");
  await writeJson(path.join(dir, "state.json"), defaultState);
  await writeJson(path.join(dir, "chat.json"), []);

  return project;
}

export async function getProject(projectId: string): Promise<ProjectFiles> {
  const dir = projectPath(projectId);
  const projectJson = await readJson<Partial<NovelProject> | null>(path.join(dir, "project.json"), null);

  if (!projectJson) {
    throw new Error("Project not found");
  }

  const project = normalizeProject(projectJson);
  const idea = await readText(path.join(dir, "idea.md"));
  const outline = await readText(path.join(dir, "outline.md"));
  const state = await readJson<StoryState>(path.join(dir, "state.json"), defaultState);
  const chapters = await listChapters(projectId, project);
  const sources = await listSources(projectId);
  const chat = await getChat(projectId);
  const coverPrompt = await readCoverPrompt(projectId);
  const bookPrologue = await readBookPrologue(projectId);
  const videoPrompts = await readVideoPrompts(projectId);

  return { project, idea, outline, chapters, state, sources, chat, coverPrompt, bookPrologue, videoPrompts };
}

export async function updateProjectSettings(
  projectId: string,
  input: { targetWordCount?: number; targetChapterCount?: number; defaultChapterWordCount?: number }
) {
  const dir = projectPath(projectId);
  const old = await readJson<Partial<NovelProject> | null>(path.join(dir, "project.json"), null);
  if (!old) throw new Error("Project not found");

  const updated = normalizeProject({
    ...old,
    targetWordCount: input.targetWordCount != null ? Number(input.targetWordCount) : old.targetWordCount,
    targetChapterCount: input.targetChapterCount != null ? Number(input.targetChapterCount) : old.targetChapterCount,
    defaultChapterWordCount: input.defaultChapterWordCount != null ? Number(input.defaultChapterWordCount) : old.defaultChapterWordCount,
  });
  updated.updatedAt = new Date().toISOString();

  await writeJson(path.join(dir, "project.json"), updated);
  return updated;
}

export async function updateIdea(projectId: string, idea: string) {
  await writeFile(path.join(projectPath(projectId), "idea.md"), idea, "utf8");
  await touchProject(projectId);
}

export async function updateOutline(projectId: string, outline: string) {
  await writeFile(path.join(projectPath(projectId), "outline.md"), outline, "utf8");
  await touchProject(projectId);
}

export async function saveCoverPrompt(projectId: string, prompt: string) {
  await writeFile(path.join(projectPath(projectId), "cover-prompt.md"), prompt, "utf8");
}

async function readCoverPrompt(projectId: string) {
  return readText(path.join(projectPath(projectId), "cover-prompt.md"));
}

export async function saveBookPrologue(projectId: string, prologue: string) {
  await writeFile(path.join(projectPath(projectId), "prologue.md"), prologue, "utf8");
}

async function readBookPrologue(projectId: string) {
  return readText(path.join(projectPath(projectId), "prologue.md"));
}

export async function saveVideoPrompts(projectId: string, prompts: string) {
  await writeFile(path.join(projectPath(projectId), "video-prompts.md"), prompts, "utf8");
}

async function readVideoPrompts(projectId: string) {
  return readText(path.join(projectPath(projectId), "video-prompts.md"));
}

export async function appendOutline(projectId: string, addition: string) {
  const text = addition.trim();
  const outlinePath = path.join(projectPath(projectId), "outline.md");
  const current = await readText(outlinePath);
  const merged = [current.trim(), text].filter(Boolean).join("\n\n");
  await writeFile(outlinePath, `${merged}\n`, "utf8");
  await touchProject(projectId);
  return merged;
}

export async function listChapters(projectId: string, project?: NovelProject): Promise<Chapter[]> {
  const chapterDir = path.join(projectPath(projectId), "chapters");
  await ensureDir(chapterDir);
  const entries = await readdir(chapterDir, { withFileTypes: true });
  const normalizedProject = project || (await getProjectForDefaults(projectId));
  const chapters = await Promise.all(
    entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
      .map((entry) => readJson<Partial<Chapter> | null>(path.join(chapterDir, entry.name), null))
  );

  return chapters
    .filter((chapter): chapter is Partial<Chapter> => Boolean(chapter))
    .map((chapter) => normalizeChapter(chapter, normalizedProject))
    .sort((a, b) => a.number - b.number);
}

export async function saveChapter(
  projectId: string,
  input: {
    id?: string;
    number: number;
    title: string;
    outline: string;
    content: string;
    targetWordCount?: number;
    completionStatus?: ChapterCompletionStatus;
    completionNotes?: string;
  }
) {
  const now = new Date().toISOString();
  const id = input.id || `chapter-${String(input.number).padStart(3, "0")}`;
  const filePath = path.join(projectPath(projectId), "chapters", `${id}.json`);
  const project = await getProjectForDefaults(projectId);
  const existing = normalizeChapter(await readJson<Partial<Chapter> | null>(filePath, null), project);
  const content = input.content.trim();
  const chapter: Chapter = {
    id,
    projectId,
    number: input.number,
    title: input.title.trim() || `第 ${input.number} 章`,
    outline: input.outline.trim(),
    content,
    status: content ? "drafted" : "planned",
    wordCount: countWords(content),
    targetWordCount: normalizePositiveNumber(input.targetWordCount, existing.targetWordCount || project.defaultChapterWordCount),
    completionStatus: input.completionStatus || (content ? "unknown" : "unknown"),
    completionNotes: input.completionNotes,
    createdAt: existing.createdAt || now,
    updatedAt: now,
  };

  await writeJson(filePath, chapter);
  await touchProject(projectId);
  return chapter;
}

export async function deleteChapter(projectId: string, chapterId: string) {
  const filePath = path.join(projectPath(projectId), "chapters", chapterId + ".json");
  try {
    await rm(filePath, { force: true });
    await touchProject(projectId);
  } catch {
    // file already doesn't exist
  }
}

export async function saveChapterSummary(projectId: string, chapter: { number: number; title: string; outline: string; content: string; wordCount: number }) {
  const summary = [
    "# 第 " + chapter.number + " 章：" + chapter.title,
    "字数：" + chapter.wordCount,
    "",
    "## 大纲",
    chapter.outline,
    "",
    "## 概要",
    chapter.content.slice(0, 200),
    "...",
    chapter.content.slice(-100),
  ].join("\n");
  await writeFile(path.join(projectPath(projectId), "summaries", "chapter-" + String(chapter.number).padStart(3, "0") + ".md"), summary, "utf8");
}

export async function updateState(projectId: string, chapterNumber: number) {
  const dir = projectPath(projectId);
  const state = await readJson<StoryState>(path.join(dir, "state.json"), {
    currentChapter: 0,
    importantFacts: [],
    unresolvedForeshadowing: [],
  });
  state.currentChapter = chapterNumber;
  await writeJson(path.join(dir, "state.json"), state);
}

export async function saveState(statePath: string, state: StoryState) {
  await writeJson(statePath, state);
}

export async function getRecentSummaries(projectId: string, count = 3): Promise<string[]> {
  const dir = path.join(projectPath(projectId), "summaries");
  await ensureDir(dir);
  const entries = await readdir(dir, { withFileTypes: true });
  const files = entries
    .filter((e) => e.isFile() && e.name.endsWith(".md"))
    .sort()
    .slice(-count);
  const summaries = await Promise.all(
    files.map((f) => readText(path.join(dir, f.name)))
  );
  return summaries;
}

export async function listSources(projectId: string): Promise<SourceAnalysis[]> {
  const sourceDir = path.join(projectPath(projectId), "sources");
  await ensureDir(sourceDir);
  const entries = await readdir(sourceDir, { withFileTypes: true });
  const sources = await Promise.all(
    entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
      .map((entry) => readJson<SourceAnalysis | null>(path.join(sourceDir, entry.name), null))
  );

  return sources
    .filter((source): source is SourceAnalysis => Boolean(source))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveSourceAnalysis(
  projectId: string,
  input: {
    kind: SourceKind;
    title: string;
    sourceUrl?: string;
    originalFileName?: string;
    excerpt: string;
    analysis: string;
    guidance: string;
  }
) {
  const now = new Date().toISOString();
  const id = `source-${Date.now().toString(36)}`;
  const source: SourceAnalysis = {
    id,
    projectId,
    kind: input.kind,
    title: input.title.trim() || "未命名参考文本",
    sourceUrl: input.sourceUrl,
    originalFileName: input.originalFileName,
    excerpt: input.excerpt,
    analysis: input.analysis,
    guidance: input.guidance,
    createdAt: now,
    updatedAt: now,
  };

  await writeJson(path.join(projectPath(projectId), "sources", `${id}.json`), source);
  await touchProject(projectId);
  return source;
}

export async function getLatestSourceGuidance(projectId: string) {
  const sources = await listSources(projectId);
  return sources[0]?.guidance || "";
}

export async function getChat(projectId: string): Promise<ChatMessage[]> {
  return readJson<ChatMessage[]>(path.join(projectPath(projectId), "chat.json"), []);
}

export async function appendChatMessages(projectId: string, messages: Array<{ role: ChatRole; content: string }>) {
  const now = new Date().toISOString();
  const current = await getChat(projectId);
  const next: ChatMessage[] = [
    ...current,
    ...messages.map((message, index) => ({
      id: `msg-${Date.now().toString(36)}-${index}`,
      role: message.role,
      content: message.content,
      createdAt: now,
    })),
  ];

  await writeJson(path.join(projectPath(projectId), "chat.json"), next);
  await touchProject(projectId);
  return next;
}

export function normalizeLengthSettings(input: {
  targetWordCount?: number;
  targetChapterCount?: number;
  defaultChapterWordCount?: number;
}) {
  const targetWordCount = clampNumber(input.targetWordCount, DEFAULT_TARGET_WORD_COUNT, 10_000, 2_000_000);
  const targetChapterCount = clampNumber(input.targetChapterCount, DEFAULT_TARGET_CHAPTER_COUNT, 1, 500);
  const inferredChapterWordCount = Math.round(targetWordCount / targetChapterCount);
  const defaultChapterWordCount = clampNumber(
    input.defaultChapterWordCount,
    inferredChapterWordCount || DEFAULT_CHAPTER_WORD_COUNT,
    500,
    10_000
  );

  return { targetWordCount, targetChapterCount, defaultChapterWordCount };
}

function normalizeProject(project: Partial<NovelProject>): NovelProject {
  const lengthSettings = normalizeLengthSettings(project);
  return {
    id: project.id || "",
    title: project.title || "未命名小说",
    genre: project.genre || [],
    premise: project.premise || "",
    status: project.status || "planning",
    ...lengthSettings,
    createdAt: project.createdAt || new Date().toISOString(),
    updatedAt: project.updatedAt || new Date().toISOString(),
  };
}

function normalizeChapter(chapter: Partial<Chapter> | null, project: NovelProject): Chapter {
  return {
    id: chapter?.id || "",
    projectId: chapter?.projectId || project.id,
    number: normalizePositiveNumber(chapter?.number, 1),
    title: chapter?.title || `第 ${chapter?.number || 1} 章`,
    outline: chapter?.outline || "",
    content: chapter?.content || "",
    status: chapter?.status || (chapter?.content ? "drafted" : "planned"),
    wordCount: normalizePositiveNumber(chapter?.wordCount, countWords(chapter?.content || "")),
    targetWordCount: normalizePositiveNumber(chapter?.targetWordCount, project.defaultChapterWordCount),
    completionStatus: chapter?.completionStatus || "unknown",
    completionNotes: chapter?.completionNotes,
    createdAt: chapter?.createdAt || new Date().toISOString(),
    updatedAt: chapter?.updatedAt || new Date().toISOString(),
  };
}

async function getProjectForDefaults(projectId: string) {
  const project = await readJson<Partial<NovelProject> | null>(path.join(projectPath(projectId), "project.json"), null);
  return normalizeProject(project || { id: projectId });
}

async function touchProject(projectId: string) {
  const dir = projectPath(projectId);
  const project = await readJson<Partial<NovelProject> | null>(path.join(dir, "project.json"), null);
  if (!project) return;
  const normalized = normalizeProject(project);
  normalized.updatedAt = new Date().toISOString();
  await writeJson(path.join(dir, "project.json"), normalized);
}

async function readText(filePath: string) {
  try {
    return await readFile(filePath, "utf8");
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return "";
    throw error;
  }
}

function clampNumber(value: unknown, fallback: number, min: number, max: number) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
}

function normalizePositiveNumber(value: unknown, fallback: number) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return fallback;
  return Math.round(number);
}
