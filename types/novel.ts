export type ProjectStatus = "planning" | "writing" | "completed";
export type ChapterStatus = "planned" | "drafted" | "accepted";
export type ChapterCompletionStatus = "unknown" | "complete" | "too_short" | "possibly_truncated";
export type SourceKind = "pasted" | "txt" | "docx" | "url";
export type ChatRole = "user" | "assistant";

export type NovelProject = {
  id: string;
  title: string;
  genre: string[];
  premise: string;
  status: ProjectStatus;
  targetWordCount: number;
  targetChapterCount: number;
  defaultChapterWordCount: number;
  createdAt: string;
  updatedAt: string;
};

export type Chapter = {
  id: string;
  projectId: string;
  number: number;
  title: string;
  outline: string;
  content: string;
  status: ChapterStatus;
  wordCount: number;
  targetWordCount: number;
  completionStatus: ChapterCompletionStatus;
  completionNotes?: string;
  createdAt: string;
  updatedAt: string;
};

export type SourceAnalysis = {
  id: string;
  projectId: string;
  kind: SourceKind;
  title: string;
  sourceUrl?: string;
  originalFileName?: string;
  excerpt: string;
  analysis: string;
  guidance: string;
  createdAt: string;
  updatedAt: string;
};

export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
  createdAt: string;
};

export type StoryState = {
  currentChapter: number;
  importantFacts: string[];
  unresolvedForeshadowing: string[];
};

export type ProjectFiles = {
  project: NovelProject;
  idea: string;
  outline: string;
  chapters: Chapter[];
  state: StoryState;
  sources: SourceAnalysis[];
  chat: ChatMessage[];
  coverPrompt: string;
  bookPrologue: string;
  videoPrompts: string;
};
