"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Chapter, ChapterCompletionStatus, NovelProject, ProjectFiles, SourceAnalysis, SourceKind } from "@/types/novel";
import type { ModelSettings, ProviderType } from "@/types/model";

type ApiError = { error: string };
type SourceMode = "text" | "url" | "file";
type StandaloneSource = {
  kind: SourceKind;
  title: string;
  sourceUrl?: string;
  originalFileName?: string;
  excerpt: string;
  analysis: string;
  guidance: string;
};
type TaskProgress = {
  name: string;
  stage: string;
  startedAt: number;
  elapsedSeconds: number;
};

type ProviderPreset = {
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
  maxTokens: number;
  numCtx: number;
};

type ProviderSettingsStore = {
  activeProvider: ProviderType;
  presets: Record<ProviderType, ProviderPreset>;
};

type OutlineResponse = {
  outline: string;
  isTruncated?: boolean;
  warning?: string;
  generation?: { finishReason?: string; rawFinishReason?: string };
};

type ChapterPlanBatchResponse = {
  chapters: Chapter[];
  plannedCount: number;
  startChapter: number;
  batchSize: number;
  targetChapterCount: number;
};

type ChapterForm = {
  number: number;
  title: string;
  outline: string;
  targetWordCount: number;
  content?: string;
};

const DEFAULT_TARGET_WORD_COUNT = 120_000;
const DEFAULT_TARGET_CHAPTER_COUNT = 60;
const DEFAULT_CHAPTER_WORD_COUNT = 2_000;

async function requestJson<T>(url: string, init?: RequestInit, timeoutMs?: number): Promise<T> {
  const controller = new AbortController();
  const timeoutId = timeoutMs ? setTimeout(() => controller.abort(), timeoutMs) : undefined;
  const response = await fetch(url, {
    ...init,
    signal: timeoutMs ? controller.signal : init?.signal,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  if (timeoutId) clearTimeout(timeoutId);
  const data = await response.json();
  if (!response.ok) {
    throw new Error((data as ApiError).error || "请求失败");
  }
  return data as T;
}

async function requestFormJson<T>(url: string, formData: FormData): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    body: formData,
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error((data as ApiError).error || "请求失败");
  }
  return data as T;
}

function chapterId(number: number) {
  return `chapter-${String(number).padStart(3, "0")}`;
}

function getNextPlannedChapter(chapters: Chapter[]) {
  return chapters.find((chapter) => !chapter.content.trim()) || null;
}

function getNextChapterNumber(chapters: Chapter[]) {
  return Math.max(0, ...chapters.map((chapter) => chapter.number)) + 1;
}

function chapterFormFromNext(chapters: Chapter[], defaultChapterWordCount: number): ChapterForm {
  const next = getNextPlannedChapter(chapters);
  return {
    number: next?.number ?? getNextChapterNumber(chapters),
    title: next?.title ?? "",
    outline: next?.outline ?? "",
    targetWordCount: next?.targetWordCount ?? defaultChapterWordCount,
  };
}

function upsertChapter(chapters: Chapter[], nextChapter: Chapter) {
  return [...chapters.filter((chapter) => chapter.id !== nextChapter.id), nextChapter].sort((a, b) => a.number - b.number);
}

function stripHeading(text: string) {
  return text.replace(/^#{1,6}\s+/gm, "");
}

function chapterStatusText(chapter: Chapter) {
  if (!chapter.content.trim()) return "待生成";
  if (chapter.status === "accepted") return "已确认";
  return "已生成";
}

function completionText(status: ChapterCompletionStatus) {
  const map: Record<ChapterCompletionStatus, string> = {
    unknown: "未检查",
    complete: "完整",
    too_short: "偏短",
    possibly_truncated: "可能截断",
  };
  return map[status];
}

function completionClass(status: ChapterCompletionStatus) {
  if (status === "complete") return "success";
  if (status === "too_short") return "warning";
  if (status === "possibly_truncated") return "danger";
  return "";
}

function formatPercent(value: number) {
  if (!Number.isFinite(value)) return "0%";
  return `${Math.min(100, Math.max(0, value)).toFixed(1)}%`;
}

export default function Home() {
  const [projects, setProjects] = useState<NovelProject[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [files, setFiles] = useState<ProjectFiles | null>(null);
  const [allProviders, setAllProviders] = useState<ProviderSettingsStore | null>(null);

  // Derive current settings from the active provider's preset
  const settings = useMemo(() => {
    if (!allProviders) return null;
    return { providerType: allProviders.activeProvider, ...allProviders.presets[allProviders.activeProvider] } as ModelSettings;
  }, [allProviders]);

  function updateSetting<K extends keyof ModelSettings>(key: K, value: ModelSettings[K]) {
    if (!allProviders) return;
    setAllProviders(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        presets: { ...prev.presets, [prev.activeProvider]: { ...prev.presets[prev.activeProvider], [key]: value } },
      };
    });
  }

  function switchProvider(newProvider: ProviderType) {
    if (!allProviders) return;
    setAllProviders(prev => ({ ...prev!, activeProvider: newProvider }));
  }

  const [models, setModels] = useState<string[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [balanceInfo, setBalanceInfo] = useState<string | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [testLoading, setTestLoading] = useState(false);

  // Fetch model list when switching to a provider that supports listing
  useEffect(() => {
    if (!allProviders) return;
    if (allProviders.activeProvider === "ollama" || allProviders.activeProvider === "deepseek" || allProviders.activeProvider === "xiaomi") {
      void fetchModels();
    } else {
      setModels([]);
    }
    // reset display states on provider switch
    setBalanceInfo(null);
    setTestResult(null);
  }, [allProviders?.activeProvider]);

  async function fetchModels() {
    if (!allProviders) return;
    setModelsLoading(true);
    try {
      const preset = allProviders.presets[allProviders.activeProvider];
      const data = await requestJson<{ models: string[] }>("/api/settings/models", {
        method: "POST",
        body: JSON.stringify({
          provider: allProviders.activeProvider,
          apiKey: preset.apiKey,
          baseUrl: preset.baseUrl,
        }),
      });
      setModels(data.models || []);
    } catch {
      setModels([]);
    } finally {
      setModelsLoading(false);
    }
  }

  async function fetchBalance() {
    setBalanceLoading(true);
    setBalanceInfo(null);
    try {
      const data = await requestJson<{ balance_infos?: Array<{ total_balance: string; currency?: string }>; is_available?: boolean }>("/api/settings/balance");
      if (data.balance_infos && data.balance_infos.length > 0) {
        const info = data.balance_infos.map((b) => `${b.total_balance} ${b.currency || "CNY"}`).join(" / ");
        setBalanceInfo(`余额：${info}${data.is_available === false ? "（不可用）" : ""}`);
      } else {
        setBalanceInfo("账户正常（余额信息不可用）");
      }
    } catch (error) {
      setBalanceInfo(error instanceof Error ? error.message : "查询失败");
    } finally {
      setBalanceLoading(false);
    }
  }

  async function testConnection() {
    if (!settings) return;
    setTestLoading(true);
    setTestResult(null);
    try {
      const data = await requestJson<{ success: boolean; message: string }>("/api/settings/test", {
        method: "POST",
        body: JSON.stringify({ settings }),
      });
      setTestResult({ success: true, message: data.message });
    } catch (error) {
      setTestResult({ success: false, message: error instanceof Error ? error.message : "测试失败" });
    } finally {
      setTestLoading(false);
    }
  }

  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [taskProgress, setTaskProgress] = useState<TaskProgress | null>(null);
  const [readerOpen, setReaderOpen] = useState(false);
  const [outlineWarning, setOutlineWarning] = useState("");
  const [newProject, setNewProject] = useState({
    title: "",
    genre: "",
    premise: "",
    targetWordCount: DEFAULT_TARGET_WORD_COUNT,
    targetChapterCount: DEFAULT_TARGET_CHAPTER_COUNT,
    defaultChapterWordCount: DEFAULT_CHAPTER_WORD_COUNT,
  });
  const [chapterForm, setChapterForm] = useState<ChapterForm>({
    number: 1,
    title: "",
    outline: "",
    targetWordCount: DEFAULT_CHAPTER_WORD_COUNT,
  });
  const [chapterEdits, setChapterEdits] = useState<Record<string, ChapterForm>>({});
  const [contentEditMode, setContentEditMode] = useState<Record<string, boolean>>({});
  const [refineDirs, setRefineDirs] = useState<Record<string, string>>({});
  const [chatInput, setChatInput] = useState("");
  const [globalIdeaInput, setGlobalIdeaInput] = useState("");
  const [chapterPlanTargetCount, setChapterPlanTargetCount] = useState(5);
  const [projectSettingsEdit, setProjectSettingsEdit] = useState(false);
  const [projectSettingsForm, setProjectSettingsForm] = useState({ targetWordCount: 0, targetChapterCount: 0, defaultChapterWordCount: 0 });
  const [globalIdea, setGlobalIdea] = useState("");
  const [sourceForm, setSourceForm] = useState({
    title: "",
    mode: "text" as SourceMode,
    text: "",
    url: "",
  });
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [globalSource, setGlobalSource] = useState<StandaloneSource | null>(null);
  const [coverPromptText, setCoverPromptText] = useState<string | null>(null);
  const [includeTitles, setIncludeTitles] = useState(true);
  const batchPausedRef = useRef(false);
  const batchModeRef = useRef<"outline" | "content" | null>(null);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number; runCurrent?: number; runTotal?: number } | null>(null);

  const selectedProject = useMemo(
    () => projects.find((project) => project.id === selectedId) || null,
    [projects, selectedId]
  );
  const nextPlannedChapter = files ? getNextPlannedChapter(files.chapters) : null;
  const totalWritten = files?.chapters.reduce((sum, chapter) => sum + chapter.wordCount, 0) ?? 0;
  const draftedCount = files?.chapters.filter((chapter) => chapter.content.trim()).length ?? 0;
  const plannedCount = files?.chapters.length ?? 0;
  const progressPercent = files ? (totalWritten / files.project.targetWordCount) * 100 : 0;
  const fullArticle = useMemo(() => {
    if (!files) return "";
    const chaptersText = files.chapters
      .filter((chapter) => chapter.content.trim())
      .sort((a, b) => a.number - b.number)
      .map((chapter) => {
        const header = includeTitles ? `第 ${chapter.number} 章：${chapter.title}\n\n` : `第 ${chapter.number} 章\n\n`;
        return `${header}${chapter.content.trim()}`;
      })
      .join("\n\n");
    const hasPrologue = files?.bookPrologue?.trim();
    const prologueSection = hasPrologue ? `${hasPrologue}\n\n` : "";
    return `${prologueSection}${chaptersText}`;
  }, [files, includeTitles]);

  useEffect(() => {
    void refreshProjects();
    void loadSettings();
  }, []);

  useEffect(() => {
    if (selectedId) {
      void loadProject(selectedId);
    } else {
      setFiles(null);
      setReaderOpen(false);
    }
  }, [selectedId]);

  async function refreshProjects() {
    const data = await requestJson<{ projects: NovelProject[] }>("/api/projects");
    setProjects(data.projects);
  }

  async function loadProject(projectId: string) {
    const data = await requestJson<ProjectFiles>(`/api/projects/${projectId}`);
    setFiles(data);
    setOutlineWarning("");
    setChapterForm(chapterFormFromNext(data.chapters, data.project.defaultChapterWordCount));
  }

  async function loadSettings() {
    const data = await requestJson<ProviderSettingsStore>("/api/settings");
    setAllProviders(data);
  }

  async function runTask(
    task: (setStage: (stage: string) => void) => Promise<string | void>,
    options: { name: string; initialStage: string; success: string }
  ) {
    setBusy(true);
    setMessage("");
    setTaskProgress({
      name: options.name,
      stage: options.initialStage,
      startedAt: Date.now(),
      elapsedSeconds: 0,
    });

    const timer = window.setInterval(() => {
      setTaskProgress((current) => {
        if (!current) return current;
        return { ...current, elapsedSeconds: Math.floor((Date.now() - current.startedAt) / 1000) };
      });
    }, 1000);

    const setStage = (stage: string) => {
      setTaskProgress((current) => (current ? { ...current, stage } : current));
    };

    try {
      const success = await task(setStage);
      setMessage(success || options.success);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "执行失败");
    } finally {
      window.clearInterval(timer);
      setBusy(false);
      setTaskProgress(null);
    }
  }

  async function copyText(text: string, label: string) {
    if (!text.trim()) {
      setMessage(`${label}为空，无法复制。`);
      return;
    }

    try {
      await navigator.clipboard.writeText(text);
      setMessage(`${label}已复制。`);
    } catch {
      setMessage("复制失败，请手动选择文本复制。");
    }
  }

  function getChapterEdit(chapter: Chapter): ChapterForm {
    return chapterEdits[chapter.id] || {
      number: chapter.number,
      title: chapter.title,
      outline: chapter.outline,
      targetWordCount: chapter.targetWordCount,
      content: chapter.content,
    };
  }

  function updateChapterEdit(chapterId: string, patch: Partial<ChapterForm>) {
    setChapterEdits((current) => ({
      ...current,
      [chapterId]: { ...(current[chapterId] || { number: 1, title: "", outline: "", targetWordCount: DEFAULT_CHAPTER_WORD_COUNT }), ...patch },
    }));
  }

  async function createNovel(options?: { premise?: string; source?: StandaloneSource }) {
    await runTask(
      async (setStage) => {
        setStage("正在创建小说项目...");
        const payload = {
          ...newProject,
          premise: options?.premise || newProject.premise,
          source: options?.source,
        };
        const data = await requestJson<{ project: NovelProject }>("/api/projects", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setStage("正在加载项目工作区...");
        setNewProject({
          title: "",
          genre: "",
          premise: "",
          targetWordCount: DEFAULT_TARGET_WORD_COUNT,
          targetChapterCount: DEFAULT_TARGET_CHAPTER_COUNT,
          defaultChapterWordCount: DEFAULT_CHAPTER_WORD_COUNT,
        });
        await refreshProjects();
        setSelectedId(data.project.id);
      },
      { name: "创建小说项目", initialStage: "正在准备项目资料...", success: "小说项目已创建。" }
    );
  }

  async function saveSettings() {
    if (!allProviders) return;
    await runTask(
      async () => {
        await requestJson<ProviderSettingsStore>("/api/settings", {
          method: "POST",
          body: JSON.stringify(allProviders),
        });
      },
      { name: "保存模型设置", initialStage: "正在保存模型配置...", success: "模型设置已保存。" }
    );
  }

  async function deleteProject(projectId: string, title: string) {
    if (!window.confirm(`确认删除项目「${title}」？所有章节和设定将永久删除，无法恢复。`)) return;
    await runTask(
      async () => {
        await requestJson<{ success: boolean }>(`/api/projects/${projectId}`, { method: "DELETE" });
        if (selectedId === projectId) setSelectedId("");
        await refreshProjects();
      },
      { name: "删除项目", initialStage: "正在删除项目...", success: `项目「${title}」已删除。` }
    );
  }

  async function saveProjectSettings() {
    if (!selectedId) return;
    await runTask(
      async () => {
        const data = await requestJson<{ project: NovelProject }>(`/api/projects/${selectedId}`, {
          method: "PATCH",
          body: JSON.stringify(projectSettingsForm),
        });
        setFiles((current) => (current ? { ...current, project: data.project } : current));
        await refreshProjects();
        setProjectSettingsEdit(false);
      },
      { name: "保存项目设置", initialStage: "正在保存项目篇幅设置...", success: "项目篇幅设置已更新。" }
    );
  }

  async function deleteLastChapter() {
    if (!selectedId || !files || files.chapters.length === 0) return;
    const last = files.chapters[files.chapters.length - 1];
    const maxNum = Math.max(...files.chapters.map((c) => c.number));
    if (last.number !== maxNum) return;
    if (!window.confirm("确认删除第 " + last.number + " 章《" + last.title + "》？此操作不可恢复。")) return;
    await runTask(
      async () => {
        await requestJson("/api/projects/" + selectedId + "/chapters", { method: "DELETE" });
        const data = await requestJson<ProjectFiles>("/api/projects/" + selectedId);
        setFiles(data);
      },
      { name: "删除章节", initialStage: "正在删除...", success: "第 " + last.number + " 章已删除。" }
    );
  }

  async function generateGlobalIdea() {
    if (!globalIdeaInput.trim()) return;
    await runTask(
      async (setStage) => {
        setStage("AI 正在根据一句话需求构思原创方案...");
        const data = await requestJson<{ idea: string }>("/api/intake", {
          method: "POST",
          body: JSON.stringify({ message: globalIdeaInput }),
        });
        setStage("正在整理创意方案...");
        setGlobalIdea(data.idea);
        setNewProject((current) => ({
          ...current,
          premise: data.idea,
        }));
      },
      { name: "AI 创意构思", initialStage: "正在提交创作需求...", success: "AI 创意构思完成，可基于方案创建项目。" }
    );
  }

  async function sendChat() {
    if (!selectedId || !chatInput.trim()) return;
    const input = chatInput;
    await runTask(
      async (setStage) => {
        setStage("AI 正在理解项目上下文并回复...");
        const data = await requestJson<{ chat: ProjectFiles["chat"]; reply: string }>(`/api/projects/${selectedId}/chat`, {
          method: "POST",
          body: JSON.stringify({ message: input }),
        });
        setStage("正在保存对话记录...");
        setChatInput("");
        setFiles((current) => (current ? { ...current, chat: data.chat } : current));
      },
      { name: "项目内创作对话", initialStage: "正在提交创作需求...", success: "创作对话完成。" }
    );
  }

  function buildSourceFormData() {
    const formData = new FormData();
    formData.set("mode", sourceForm.mode);
    formData.set("title", sourceForm.title);

    if (sourceForm.mode === "text") {
      formData.set("text", sourceForm.text);
    }
    if (sourceForm.mode === "url") {
      formData.set("url", sourceForm.url);
    }
    if (sourceForm.mode === "file" && sourceFile) {
      formData.set("file", sourceFile);
    }

    return formData;
  }

  async function deconstructGlobalSource() {
    await runTask(
      async (setStage) => {
        setStage("正在提交参考文本...");
        const data = await requestFormJson<{ source: StandaloneSource }>("/api/sources/deconstruct", buildSourceFormData());
        setStage("正在整理拆解结果...");
        setGlobalSource(data.source);
        setNewProject((current) => ({
          ...current,
          premise: current.premise || data.source.guidance,
        }));
      },
      {
        name: "拆解参考文本",
        initialStage: "AI 正在分块拆解参考文本，这一步可能需要较长时间...",
        success: "参考文本拆解完成，可基于拆解结果创建原创项目。",
      }
    );
  }

  async function deconstructProjectSource() {
    if (!selectedId) return;
    await runTask(
      async (setStage) => {
        setStage("正在提交参考文本...");
        const data = await requestFormJson<{ source: SourceAnalysis }>(`/api/projects/${selectedId}/sources`, buildSourceFormData());
        setStage("正在保存拆解结果到当前项目...");
        setFiles((current) => (current ? { ...current, sources: [data.source, ...current.sources] } : current));
        setSourceForm({ title: "", mode: sourceForm.mode, text: "", url: "" });
        setSourceFile(null);
      },
      {
        name: "项目参考拆解",
        initialStage: "AI 正在分块拆解参考文本，这一步可能需要较长时间...",
        success: "参考文本拆解完成，后续创意/大纲/章节会自动使用最新指南。",
      }
    );
  }

  async function brainstorm() {
    if (!selectedId) return;
    await runTask(
      async (setStage) => {
        setStage("AI 正在扩展创意资料...");
        const data = await requestJson<{ idea: string }>(`/api/projects/${selectedId}/brainstorm`, { method: "POST" });
        setStage("正在保存创意资料...");
        setFiles((current) => (current ? { ...current, idea: data.idea } : current));
      },
      { name: "扩展创意", initialStage: "正在准备项目上下文...", success: "创意扩展完成。" }
    );
  }

  async function generateOutline() {
    if (!selectedId) return;
    await runTask(
      async (setStage) => {
        setStage("AI 正在生成全书结构、分卷和主线...");
        const data = await requestJson<OutlineResponse>(`/api/projects/${selectedId}/outline`, { method: "POST" });
        setStage("正在保存全书大纲...");
        setFiles((current) => (current ? { ...current, outline: data.outline } : current));
        setOutlineWarning(data.warning || "");
        return data.warning ? `全书大纲生成完成，但可能未完成：${data.warning}` : "全书大纲生成完成。下一步请生成章节大纲。";
      },
      { name: "生成全书大纲", initialStage: "正在准备项目资料...", success: "全书大纲生成完成。" }
    );
  }

  async function continueOutline() {
    if (!selectedId) return;
    await runTask(
      async (setStage) => {
        setStage("AI 正在从当前大纲末尾继续补全...");
        const data = await requestJson<OutlineResponse>(`/api/projects/${selectedId}/outline/continue`, { method: "POST" });
        setStage("正在追加保存全书大纲...");
        setFiles((current) => (current ? { ...current, outline: data.outline } : current));
        setOutlineWarning(data.warning || "");
        return data.warning ? `大纲已追加补全，但仍可能未完成：${data.warning}` : "全书大纲已追加补全。";
      },
      { name: "继续补全全书大纲", initialStage: "正在准备大纲末尾上下文...", success: "全书大纲已补全。" }
    );
  }

  async function generateContinuationPlan() {
    if (!selectedId) return;
    await runTask(
      async (setStage) => {
        setStage("AI 正在分析已有章节并生成续写收尾规划...");
        const data = await requestJson<{ outline: string; warning?: string }>(`/api/projects/${selectedId}/outline/continuation-plan`, {
          method: "POST",
        });
        setStage("正在保存续写规划到全书大纲...");
        setFiles((current) => (current ? { ...current, outline: data.outline } : current));
        setOutlineWarning(data.warning || "");
        return "续写收尾规划已追加到全书大纲，可以继续逐章生成章节大纲和正文。";
      },
      { name: "生成续写收尾规划", initialStage: "正在检查已有正文章节...", success: "续写收尾规划已生成。" }
    );
  }

  async function generateCoverPrompt() {
    if (!selectedId) return;
    await runTask(
      async (setStage) => {
        setStage("AI 正在根据大纲生成封面提示词...");
        const data = await requestJson<{ prompt: string }>(`/api/projects/${selectedId}/cover`, { method: "POST" });
        setFiles((current) => (current ? { ...current, coverPrompt: data.prompt } : current));
        setCoverPromptText(data.prompt);
        return "封面提示词已生成。";
      },
      { name: "生成封面提示词", initialStage: "正在准备小说信息...", success: "封面提示词生成完成。" }
    );
  }

  async function generateVideoPrompts() {
    if (!selectedId) return;
    await runTask(
      async (setStage) => {
        setStage("AI 正在根据小说内容生成高燃视频提示词...");
        const data = await requestJson<{ prompts: string }>("/api/projects/" + selectedId + "/video-prompts", { method: "POST" });
        setFiles((current) => (current ? { ...current, videoPrompts: data.prompts } : current));
        return "高燃视频提示词已生成。";
      },
      { name: "生成视频提示词", initialStage: "正在分析章节内容...", success: "视频提示词生成完成。" }
    );
  }

  async function generateChapterPlans() {
    if (!selectedId || !files) return;
    const targetCount = Math.max(1, Number(chapterPlanTargetCount) || 1);
    if (targetCount > 50 && !window.confirm("本次将逐章生成 " + targetCount + " 章章节大纲，可能需要较长时间，确认继续吗？")) return;
    batchPausedRef.current = false;
    batchModeRef.current = "outline";
    setIsBatchRunning(true);
    setBatchProgress({ current: 0, total: files.project.targetChapterCount, runCurrent: 0, runTotal: targetCount });

    let latestChapters = files.chapters;
    let generatedCount = 0;

    for (let index = 0; index < targetCount; index += 1) {
      if (batchPausedRef.current) break;
      const nextNumber = getNextChapterNumber(latestChapters);
      setBatchProgress({ current: nextNumber, total: files.project.targetChapterCount, runCurrent: index + 1, runTotal: targetCount });

      const data = await requestJson<ChapterPlanBatchResponse>("/api/projects/" + selectedId + "/chapters/plan", {
        method: "POST",
        body: JSON.stringify({ startChapter: nextNumber, batchSize: 1 }),
      });

      if (data.plannedCount <= 0) {
        setMessage("第 " + nextNumber + " 章大纲生成失败，可能是模型输出为空。请检查模型设置后重试。");
        break;
      }

      generatedCount += data.plannedCount;
      latestChapters = data.chapters;
      setFiles((current) => (current ? { ...current, chapters: data.chapters } : current));
      setChapterForm(chapterFormFromNext(data.chapters, files.project.defaultChapterWordCount));
    }

    setIsBatchRunning(false);
    setBatchProgress(null);
    if (batchPausedRef.current) {
      setMessage("大纲生成已暂停，可点击继续生成。");
    } else if (generatedCount > 0) {
      setMessage("已逐章生成 " + generatedCount + " 个章节大纲。");
    }
  }

  async function saveChapterOutline(chapter: Chapter, saveContent = false) {
    if (!selectedId) return;
    const edit = getChapterEdit(chapter);
    await runTask(
      async (setStage) => {
        setStage(saveContent ? `正在保存第 ${chapter.number} 章正文...` : `正在保存第 ${chapter.number} 章大纲...`);
        const data = await requestJson<{ chapter: Chapter }>(`/api/projects/${selectedId}/chapters`, {
          method: "POST",
          body: JSON.stringify({
            id: chapter.id,
            number: chapter.number,
            title: edit.title,
            outline: edit.outline,
            targetWordCount: edit.targetWordCount,
            ...(saveContent && edit.content !== undefined ? { content: edit.content } : {}),
          }),
        });
        setFiles((current) => {
          if (!current) return current;
          return { ...current, chapters: upsertChapter(current.chapters, data.chapter) };
        });
        setChapterEdits((current) => {
          const next = { ...current };
          if (!saveContent) delete next[chapter.id];
          return next;
        });
        if (saveContent) {
          setContentEditMode((prev) => ({ ...prev, [chapter.id]: false }));
        }
      },
      { name: `保存第 ${chapter.number} 章`, initialStage: "正在准备...", success: `第 ${chapter.number} 章已保存。` }
    );
  }

  async function regenerateChapterOutline(chapter: Chapter, overwriteDraftContent = false, refineDirection?: string) {
    if (!selectedId) return;
    if (overwriteDraftContent && !window.confirm("这会清空当前章节正文并重生成大纲，确认继续吗？")) return;
    await runTask(
      async (setStage) => {
        setStage(`AI 正在重新生成第 ${chapter.number} 章大纲...`);
        const data = await requestJson<ChapterPlanBatchResponse>(`/api/projects/${selectedId}/chapters/plan`, {
          method: "POST",
          body: JSON.stringify({
            startChapter: chapter.number,
            batchSize: 1,
            regenerate: true,
            overwriteDraftContent,
            refineDirection,
          }),
        });
        setFiles((current) => (current ? { ...current, chapters: data.chapters } : current));
        setChapterEdits((current) => {
          const next = { ...current };
          delete next[chapter.id];
          return next;
        });
      },
      { name: `重新生成第 ${chapter.number} 章大纲`, initialStage: "正在准备章节上下文...", success: `第 ${chapter.number} 章大纲已重新生成。` }
    );
  }

  async function generateBookPrologue() {
    if (!selectedId) return;
    await runTask(
      async (setStage) => {
        setStage("AI 正在从第一章正文中提取全书序言...");
        const data = await requestJson<{ prologue: string }>(`/api/projects/${selectedId}/prologue`, { method: "POST" });
        setFiles((current) => (current ? { ...current, bookPrologue: data.prologue } : current));
      },
      { name: "生成全书序言", initialStage: "正在检查第一章正文...", success: "全书序言已生成。" }
    );
  }

  async function startBatchGeneration() {
    if (!selectedId || !files) return;
    batchPausedRef.current = false;
    batchModeRef.current = "content";
    setIsBatchRunning(true);

    const plannedChapters = files.chapters
      .filter((chapter) => !chapter.content.trim())
      .sort((a, b) => a.number - b.number);

    if (plannedChapters.length === 0) {
      setMessage("所有章节正文已生成，无需继续创作。");
      setIsBatchRunning(false);
      return;
    }

    const totalChapters = files.chapters.length;
    setBatchProgress({ current: 0, total: totalChapters });

    for (let index = 0; index < plannedChapters.length; index += 1) {
      if (batchPausedRef.current) break;

      const chapter = plannedChapters[index];
      setBatchProgress({ current: chapter.number, total: totalChapters });

      const data = await requestJson<{ chapter: Chapter }>(`/api/projects/${selectedId}/chapters/${chapter.id}/draft`, {
        method: "POST",
        body: JSON.stringify({
          number: chapter.number,
          title: chapter.title,
          outline: chapter.outline,
          targetWordCount: chapter.targetWordCount,
        }),
      });

      setFiles((current) => {
        if (!current) return current;
        const chapters = upsertChapter(current.chapters, data.chapter);
        setChapterForm(chapterFormFromNext(chapters, current.project.defaultChapterWordCount));
        return { ...current, chapters };
      });
    }

    setIsBatchRunning(false);
    setBatchProgress(null);
    if (batchPausedRef.current) {
      setMessage("已暂停，可点击继续创作从下一章开始。");
    } else {
      setMessage("全部章节正文生成完成。");
    }
  }

  function togglePause() {
    if (batchPausedRef.current) {
      batchPausedRef.current = false;
      if (isBatchRunning && batchProgress !== null) {
        void generateChapterPlans();
      } else {
        void startBatchGeneration();
      }
    } else {
      batchPausedRef.current = true;
    }
  }

  async function draftSpecificChapter(chapter: Pick<Chapter, "id" | "number" | "title" | "outline" | "targetWordCount">, refineDirection?: string) {
    if (!selectedId) return;
    await runTask(
      async (setStage) => {
        setStage(`AI 正在按约 ${chapter.targetWordCount} 字创作第 ${chapter.number} 章《${chapter.title}》...`);
        const data = await requestJson<{ chapter: Chapter }>(`/api/projects/${selectedId}/chapters/${chapter.id}/draft`, {
          method: "POST",
          body: JSON.stringify({
            number: chapter.number,
            title: chapter.title,
            outline: chapter.outline,
            targetWordCount: chapter.targetWordCount,
            refineDirection,
          }),
        });
        setStage("正在保存章节并定位下一章...");
        setFiles((current) => {
          if (!current) return current;
          const chapters = upsertChapter(current.chapters, data.chapter);
          setChapterForm(chapterFormFromNext(chapters, current.project.defaultChapterWordCount));
          return { ...current, chapters };
        });
      },
      { name: `生成第 ${chapter.number} 章正文`, initialStage: "正在准备章节信息...", success: `第 ${chapter.number} 章正文生成完成。` }
    );
  }

  const sourceInput = (
    <>
      <div className="grid grid-3">
        <label className="label">
          输入方式
          <select value={sourceForm.mode} onChange={(event) => setSourceForm({ ...sourceForm, mode: event.target.value as SourceMode })}>
            <option value="text">粘贴文本</option>
            <option value="url">网页 URL</option>
            <option value="file">上传文件</option>
          </select>
        </label>
        <label className="label">
          参考标题
          <input value={sourceForm.title} onChange={(event) => setSourceForm({ ...sourceForm, title: event.target.value })} />
        </label>
        {sourceForm.mode === "url" ? (
          <label className="label">
            网页 URL
            <input value={sourceForm.url} onChange={(event) => setSourceForm({ ...sourceForm, url: event.target.value })} />
          </label>
        ) : null}
        {sourceForm.mode === "file" ? (
          <label className="label">
            文件（.txt / .docx）
            <input accept=".txt,.docx,.doc,text/plain" type="file" onChange={(event) => setSourceFile(event.target.files?.[0] || null)} />
          </label>
        ) : null}
      </div>
      {sourceForm.mode === "text" ? (
        <label className="label">
          参考文本
          <textarea value={sourceForm.text} onChange={(event) => setSourceForm({ ...sourceForm, text: event.target.value })} />
        </label>
      ) : null}
    </>
  );

  const lengthInputs = (
    <div className="grid grid-3">
      <label className="label">
        全书目标字数
        <input
          type="number"
          value={newProject.targetWordCount}
          onChange={(event) => {
            const newTotal = Math.max(500, Number(event.target.value));
            setNewProject((prev) => ({
              ...prev,
              targetWordCount: newTotal,
              defaultChapterWordCount: prev.targetChapterCount > 0
                ? Math.max(500, Math.round(newTotal / prev.targetChapterCount))
                : prev.defaultChapterWordCount,
            }));
          }}
        />
      </label>
      <label className="label">
        目标章节数
        <input
          type="number"
          value={newProject.targetChapterCount}
          onChange={(event) => {
            const chapters = Math.max(1, Number(event.target.value));
            setNewProject((prev) => ({
              ...prev,
              targetChapterCount: chapters,
              targetWordCount: chapters * prev.defaultChapterWordCount,
            }));
          }}
        />
      </label>
      <label className="label">
        默认单章字数
        <input
          type="number"
          value={newProject.defaultChapterWordCount}
          onChange={(event) => {
            const perChapter = Math.max(500, Number(event.target.value));
            setNewProject((prev) => ({
              ...prev,
              defaultChapterWordCount: perChapter,
              targetWordCount: prev.targetChapterCount * perChapter,
            }));
          }}
        />
      </label>
    </div>
  );

  return (
    <main className="app-shell">
      <aside className="sidebar stack">
        <div>
          <h1>NovelAssistant</h1>
          <p className="muted">AI 小说创作工具</p>
        </div>

        {selectedId ? <button onClick={() => setSelectedId("")}>← 返回创作入口</button> : null}

        <section className="card stack">
          <h2>已有项目</h2>
          {projects.length === 0 ? <p className="muted">暂无项目。</p> : null}
          {projects.map((project) => (
            <div key={project.id} className="project-item">
              <button
                className={`project-button ${project.id === selectedId ? "active" : ""}`}
                onClick={() => setSelectedId(project.id)}
              >
                <strong>{project.title}</strong>
                <br />
                <span className="muted">{project.genre.join("、") || "未分类"}</span>
              </button>
              <button className="button-delete" title="删除项目" onClick={() => deleteProject(project.id, project.title)}>×</button>
            </div>
          ))}
        </section>
      </aside>

      <section className="main stack">
        {taskProgress ? (
          <div className="card progress-panel stack">
            <strong>{taskProgress.name}</strong>
            <p>{taskProgress.stage}</p>
            <p className="muted">已等待 {taskProgress.elapsedSeconds} 秒，请勿关闭页面。</p>
          </div>
        ) : null}
        {message ? <div className={`card ${message.includes("失败") || message.includes("错误") ? "error" : ""}`}>{message}</div> : null}

        {isBatchRunning && batchProgress ? (
          <div className="card progress-panel stack">
            <strong>{batchModeRef.current === "outline" ? "生成章节大纲" : "生成正文"}</strong>
            <p>
              第 {batchProgress.current} / {batchProgress.total} 章
              {batchProgress.runTotal ? `（本次 ${batchProgress.runCurrent}/${batchProgress.runTotal}）` : ""}
              正在生成{batchModeRef.current === "outline" ? "大纲" : "正文"}...
            </p>
            <div className="chapter-actions">
              <button onClick={togglePause}>
                {batchPausedRef.current ? "继续生成" : "暂停"}
              </button>
            </div>
          </div>
        ) : null}

        <details className="card stack">
          <summary><strong>模型设置</strong></summary>
          {settings && allProviders ? (
            <div className="grid grid-3">
              <label className="label">
                Provider
                <select
                  value={allProviders.activeProvider}
                  onChange={(event) => switchProvider(event.target.value as ProviderType)}
                >
                  <option value="ollama">Ollama 本地模型</option>
                  <option value="deepseek">DeepSeek API</option>
                  <option value="xiaomi">小米 MiMo API</option>
                </select>
              </label>
              <label className="label">
                Base URL
                <input value={settings.baseUrl} onChange={(event) => updateSetting("baseUrl", event.target.value)} />
              </label>
              <label className="label">
                Model
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  {models.length > 0 ? (
                    <select
                      value={settings.model}
                      onChange={(event) => updateSetting("model", event.target.value)}
                      style={{ flex: 1 }}
                    >
                      {models.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  ) : (
                    <input
                      value={settings.model}
                      onChange={(event) => updateSetting("model", event.target.value)}
                      style={{ flex: 1 }}
                    />
                  )}
                  <button className="button-ghost" style={{ padding: "6px 10px", fontSize: 12 }} disabled={modelsLoading} onClick={fetchModels}>
                    {modelsLoading ? "加载中..." : "获取列表"}
                  </button>
                </div>
              </label>
              <label className="label">
                API Key{allProviders.activeProvider === "ollama" ? "（Ollama 可留空）" : "（必填）"}
                <input type="password" value={settings.apiKey} onChange={(event) => updateSetting("apiKey", event.target.value)} />
              </label>
              <label className="label">
                Temperature
                <input type="number" step="0.1" value={settings.temperature} onChange={(event) => updateSetting("temperature", Number(event.target.value))} />
              </label>
              <label className="label">
                Max Tokens / num_predict
                <input type="number" value={settings.maxTokens} onChange={(event) => updateSetting("maxTokens", Number(event.target.value))} />
              </label>
              <label className="label">
                Context Tokens / num_ctx
                <input type="number" value={settings.numCtx} onChange={(event) => updateSetting("numCtx", Number(event.target.value))} />
              </label>
              <div className="chapter-actions">
                <span className="muted" style={{ fontSize: 13 }}>快速预设：</span>
                <button className="button-ghost" onClick={() => {
                  updateSetting("baseUrl", "http://localhost:11434");
                  updateSetting("model", "qwen2.5:7b");
                  switchProvider("ollama");
                }}>Ollama</button>
                <button className="button-ghost" onClick={() => {
                  updateSetting("baseUrl", "https://api.deepseek.com");
                  updateSetting("model", "deepseek-v4-flash");
                  switchProvider("deepseek");
                }}>DeepSeek</button>
                <button className="button-ghost" onClick={() => {
                  updateSetting("baseUrl", "https://api.xiaomimimo.com/v1");
                  updateSetting("model", "mimo-v2.5-pro");
                  switchProvider("xiaomi");
                }}>小米 MiMo</button>
              </div>
              <p className="muted">切换 Provider 时各配置独立保存，不会覆盖。DeepSeek / 小米均使用 OpenAI 兼容接口。</p>
              <div className="chapter-actions">
                <button disabled={busy} onClick={saveSettings}>保存模型设置</button>
                <button className="button-secondary" disabled={busy || testLoading} onClick={testConnection}>
                  {testLoading ? "测试中..." : "测试连接"}
                </button>
                {allProviders.activeProvider === "deepseek" ? (
                  <button className="button-secondary" disabled={busy || balanceLoading} onClick={fetchBalance}>
                    {balanceLoading ? "查询中..." : "查询余额"}
                  </button>
                ) : null}
              </div>
              {testResult ? (
                <p className={testResult.success ? "muted" : "error"} style={{ fontSize: 13 }}>
                  {testResult.success ? "✓ " : "✗ "}{testResult.message}
                </p>
              ) : null}
              {balanceInfo ? (
                <p className="muted" style={{ fontSize: 13 }}>{balanceInfo}</p>
              ) : null}
            </div>
          ) : null}
        </details>

        {!selectedProject || !files ? (
          <section className="card stack">
            <h2>篇幅设置</h2>
            {lengthInputs}
          </section>
        ) : null}

        {!selectedProject || !files ? (
          <section className="grid grid-3">
            <div className="card stack">
              <h2>1. 我已经有创意</h2>
              <p className="muted">直接填写标题、类型和初始创意，创建小说项目。</p>
              <label className="label">
                标题
                <input value={newProject.title} onChange={(event) => setNewProject({ ...newProject, title: event.target.value })} />
              </label>
              <label className="label">
                类型标签
                <input placeholder="玄幻, 悬疑, 都市" value={newProject.genre} onChange={(event) => setNewProject({ ...newProject, genre: event.target.value })} />
              </label>
              <label className="label">
                初始创意
                <textarea value={newProject.premise} onChange={(event) => setNewProject({ ...newProject, premise: event.target.value })} />
              </label>
              <button disabled={busy} onClick={() => createNovel()}>创建项目</button>
            </div>

            <div className="card stack">
              <h2>2. 我想先和 AI 构思</h2>
              <p className="muted">还没有完整创意时，可以先用一句话描述方向。</p>
              <textarea
                placeholder="例如：我想写一篇赛博修仙风格的小说，主角是底层维修工。"
                value={globalIdeaInput}
                onChange={(event) => setGlobalIdeaInput(event.target.value)}
              />
              <button disabled={busy || !globalIdeaInput.trim()} onClick={generateGlobalIdea}>生成创意方案</button>
              {globalIdea ? (
                <div className="output stack">
                  <pre>{globalIdea}</pre>
                  <button disabled={busy} onClick={() => createNovel({ premise: globalIdea })}>基于方案创建项目</button>
                </div>
              ) : null}
            </div>

            <div className="card stack">
              <h2>3. 我想拆解参考作品</h2>
              <p className="muted">上传 txt/docx、粘贴文本或输入 URL。系统只提炼结构和风格指南，不复制原文。</p>
              {sourceInput}
              <button disabled={busy} onClick={deconstructGlobalSource}>拆解结构与风格</button>
              {globalSource ? (
                <div className="output stack">
                  <pre>{globalSource.analysis}</pre>
                  <button disabled={busy} onClick={() => createNovel({ premise: globalSource.guidance, source: globalSource })}>
                    基于拆解创建原创项目
                  </button>
                </div>
              ) : null}
            </div>
          </section>
        ) : (
          <>
            <section className="card stack">
              <div className="toolbar">
                <div>
                  <h2>{selectedProject.title}</h2>
                  <p className="muted">{selectedProject.genre.join("、") || "未分类"}</p>
                </div>
                <div className="chapter-actions">
                  <button disabled={busy} onClick={brainstorm}>扩展创意</button>
                  <button disabled={busy} onClick={generateOutline}>生成全书大纲</button>
                  <button disabled={busy || !files.outline.trim()} onClick={continueOutline}>继续补全大纲</button>
                  <button disabled={busy || draftedCount === 0} onClick={generateContinuationPlan}>生成续写收尾规划</button>
                  <button className="button-secondary" disabled={busy || !files.outline.trim()} onClick={generateCoverPrompt}>生成封面提示词</button>
                  <button className="button-secondary" disabled={busy || draftedCount === 0} onClick={generateBookPrologue}>生成全书序言</button>
                  <button className="button-secondary" disabled={busy || draftedCount === 0} onClick={generateVideoPrompts}>生成视频提示词</button>
                  <label className="inline-label">
                    本次生成章节数
                    <input
                      type="number"
                      min={1}
                      value={chapterPlanTargetCount}
                      onChange={(event) => setChapterPlanTargetCount(Number(event.target.value))}
                    />
                  </label>
                  <button disabled={busy || !files.outline.trim()} onClick={generateChapterPlans}>逐章生成章节大纲</button>
                  <button className="button-secondary" disabled={!fullArticle || busy} onClick={() => setReaderOpen((open) => !open)}>
                    {readerOpen ? "关闭全文预览" : "全文预览"}
                  </button>
                  <button className="button-secondary" disabled={!fullArticle || busy} onClick={() => copyText(fullArticle, "全文")}>复制全文</button>
                  <label className="inline-label">
                    <input type="checkbox" checked={includeTitles} onChange={(e) => setIncludeTitles(e.target.checked)} />
                    含章节名称
                  </label>
                  <button className="button-ghost" onClick={() => {
                    if (files) {
                      setProjectSettingsForm({
                        targetWordCount: files.project.targetWordCount,
                        targetChapterCount: files.project.targetChapterCount,
                        defaultChapterWordCount: files.project.defaultChapterWordCount,
                      });
                      setProjectSettingsEdit(true);
                    }
                  }}>编辑篇幅</button>
                </div>
              </div>
              <div className="stats-grid">
                {!projectSettingsEdit ? (
                  <>
                    <div className="stat-card"><strong>{selectedProject.targetWordCount}</strong><span>目标总字数</span></div>
                    <div className="stat-card"><strong>{totalWritten}</strong><span>已写字数（{formatPercent(progressPercent)}）</span></div>
                    <div className="stat-card"><strong>{selectedProject.targetChapterCount}</strong><span>目标章节数</span></div>
                    <div className="stat-card"><strong>{draftedCount}/{plannedCount}</strong><span>已生成 / 已规划</span></div>
                    <div className="stat-card"><strong>{selectedProject.defaultChapterWordCount}</strong><span>默认单章字数</span></div>
                  </>
                ) : (
                  <div className="grid grid-3" style={{ gridColumn: "1 / -1" }}>
                    <label className="label">
                      全书目标字数
                      <input type="number" value={projectSettingsForm.targetWordCount} onChange={(event) => setProjectSettingsForm({ ...projectSettingsForm, targetWordCount: Number(event.target.value) })} />
                    </label>
                    <label className="label">
                      目标章节数
                      <input type="number" value={projectSettingsForm.targetChapterCount} onChange={(event) => setProjectSettingsForm({ ...projectSettingsForm, targetChapterCount: Number(event.target.value) })} />
                    </label>
                    <label className="label">
                      默认单章字数
                      <input type="number" value={projectSettingsForm.defaultChapterWordCount} onChange={(event) => setProjectSettingsForm({ ...projectSettingsForm, defaultChapterWordCount: Number(event.target.value) })} />
                    </label>
                    <div className="chapter-actions">
                      <button disabled={busy} onClick={saveProjectSettings}>保存篇幅设置</button>
                      <button className="button-secondary" onClick={() => setProjectSettingsEdit(false)}>取消</button>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {files.coverPrompt ? (
              <section className="card stack">
                <div className="toolbar">
                  <div>
                    <h2>封面提示词 / Cover Prompt</h2>
                    <p className="muted">英文版用于 Midjourney，中文版用于豆包。比例 3:4，书名在中下部</p>
                  </div>
                  <button className="button-secondary" onClick={() => copyText(files.coverPrompt, "封面提示词（全文）")}>复制全文</button>
                  <button className="button-secondary" onClick={() => {
                    const enMatch = files.coverPrompt.match(/## English[\s\S]*?(?=##|$)/);
                    if (enMatch) void copyText(enMatch[0].trim(), "英文提示词");
                    else void copyText(files.coverPrompt, "封面提示词");
                  }}>复制英文版</button>
                  <button className="button-secondary" onClick={() => {
                    const cnMatch = files.coverPrompt.match(/## 中文[\s\S]*?(?=##|$)/);
                    if (cnMatch) void copyText(cnMatch[0].trim(), "中文提示词");
                    else setMessage("未找到中文版提示词");
                  }}>复制中文版</button>
                </div>
                <pre>{files.coverPrompt}</pre>
              </section>
            ) : null}

            {files.bookPrologue?.trim() ? (
              <section className="card stack">
                <div className="toolbar">
                  <div>
                    <h2>全书序言</h2>
                  </div>
                  <button className="button-secondary" onClick={() => generateBookPrologue()}>重新生成</button>
                </div>
                <div className="prologue">{files.bookPrologue}</div>
              </section>
            ) : null}

            {files.videoPrompts?.trim() ? (
              <section className="card stack">
                <div className="toolbar">
                  <div>
                    <h2>高燃视频提示词</h2>
                    <p className="muted">即梦 Seedance 2.0 格式，16:9，5 个片段</p>
                  </div>
                  <button className="button-secondary" onClick={() => copyText(files.videoPrompts!, "视频提示词")}>复制全文</button>
                </div>
                <pre>{files.videoPrompts}</pre>
              </section>
            ) : null}

            {readerOpen ? (
              <section className="card reader-panel stack">
                <div className="toolbar">
                  <div>
                    <h2>全文预览</h2>
                    <p className="muted">{draftedCount} 章，约 {totalWritten} 字{files.bookPrologue?.trim() ? "（含序言）" : ""}</p>
                  </div>
                  <button className="button-secondary" disabled={!fullArticle || busy} onClick={() => copyText(fullArticle, "全文")}>复制全文</button>
                  <label className="inline-label">
                    <input type="checkbox" checked={includeTitles} onChange={(e) => setIncludeTitles(e.target.checked)} />
                    含章节名称
                  </label>
                </div>
                {files.bookPrologue?.trim() ? <div className="prologue">{files.bookPrologue}</div> : null}
                <article className="reader-content">
                  <pre>{fullArticle || "暂无已生成正文。"}</pre>
                </article>
              </section>
            ) : null}

            <section className="dashboard-grid">
              <div className="main-column stack">
                <section className="grid grid-2">
                  <div className="card stack output">
                    <h2>创意资料</h2>
                    <pre>{files.idea || "暂无创意资料。"}</pre>
                  </div>
                  <div className="card stack output">
                    <h2>全书大纲</h2>
                    {outlineWarning ? <p className="error">{outlineWarning}</p> : null}
                    <pre>{files.outline || "暂无大纲。"}</pre>
                  </div>
                </section>

                {nextPlannedChapter || isBatchRunning ? (
                  <section className="card stack">
                    <h2>继续创作</h2>
                    {batchProgress ? (
                      <p className="muted">正在生成第 {batchProgress.current} / {batchProgress.total} 章...</p>
                    ) : null}
                    <div className="chapter-actions">
                      {!isBatchRunning ? (
                        <button disabled={busy || !nextPlannedChapter} onClick={startBatchGeneration}>
                          继续创作（共 {(files?.chapters.filter((c) => !c.content.trim()).length || 0)} 章）
                        </button>
                      ) : (
                        <button onClick={togglePause}>
                          {batchPausedRef.current ? "继续生成" : "暂停"}
                        </button>
                      )}
                    </div>
                  </section>
                ) : null}

                <section className="card stack chapter-list">
                  <h2>章节计划与正文</h2>
                  <div className="chapter-actions" style={{ marginBottom: 8 }}>
                    <button className="button-secondary" disabled={busy || files.chapters.length === 0} onClick={deleteLastChapter}>删除最后一章</button>
                  </div>
                  {files.chapters.length === 0 ? <p className="muted">暂无章节。请先生成全书大纲，再点击“生成下一批章节大纲”。</p> : null}
                  {files.chapters.map((chapter) => {
                    const edit = getChapterEdit(chapter);
                    return (
                      <details className="chapter-card" key={chapter.id}>
                        <summary>
                          第 {chapter.number} 章：{chapter.title} <span className="status-pill">{chapterStatusText(chapter)}</span>{" "}
                          <span className={`status-pill ${completionClass(chapter.completionStatus)}`}>{completionText(chapter.completionStatus)}</span>
                        </summary>
                        <div className="chapter-meta">
                          <span>字数：{chapter.wordCount} / {chapter.targetWordCount}</span>
                          {chapter.completionNotes ? <span>{chapter.completionNotes}</span> : null}
                        </div>
                        <div className="chapter-actions" style={{ marginBottom: 8 }}>
                          <button className="button-secondary" disabled={busy} onClick={() => saveChapterOutline(chapter)}>保存大纲</button>
                          <button className="button-secondary" disabled={busy} onClick={() => regenerateChapterOutline(chapter, false)}>重新生成大纲（保留正文）</button>
                          {chapter.content.trim() ? (
                            <button className="button-secondary" disabled={busy} onClick={() => regenerateChapterOutline(chapter, true)}>重生成大纲并清空正文</button>
                          ) : null}
                          {!chapter.content.trim() ? (
                            <button disabled={busy} onClick={() => draftSpecificChapter({ ...chapter, ...edit })}>生成本章正文</button>
                          ) : (
                            <button className="button-secondary" disabled={busy} onClick={() => {
                              if (window.confirm("这会覆盖当前正文，确认继续吗？")) {
                                void draftSpecificChapter({ ...chapter, ...edit });
                              }
                            }}>按当前大纲重新生成正文</button>
                          )}
                          <button className="button-secondary" disabled={!chapter.content.trim()} onClick={() => copyText(chapter.content, `第 ${chapter.number} 章`)}>
                            复制本章正文
                          </button>
                        </div>
                        <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 8 }}>
                          <input
                            placeholder="润色方向：如加强悬疑感、增加对话..."
                            value={refineDirs[chapter.id] || ""}
                            onChange={(e) => setRefineDirs((prev) => ({ ...prev, [chapter.id]: e.target.value }))}
                            style={{ flex: 1 }}
                          />
                          <button className="button-ghost" style={{ fontSize: 12, whiteSpace: "nowrap" }} disabled={busy || !refineDirs[chapter.id]?.trim()} onClick={() => {
                            const dir = refineDirs[chapter.id];
                            if (dir?.trim()) void regenerateChapterOutline(chapter, false, dir.trim());
                          }}>按反馈润色大纲</button>
                          {chapter.content.trim() ? (
                            <button className="button-ghost" style={{ fontSize: 12, whiteSpace: "nowrap" }} disabled={busy || !refineDirs[chapter.id]?.trim()} onClick={() => {
                              const dir = refineDirs[chapter.id];
                              if (dir?.trim() && window.confirm("这会覆盖当前正文，确认继续吗？")) {
                                void draftSpecificChapter({ ...chapter, ...edit }, dir.trim());
                              }
                            }}>按反馈重写正文</button>
                          ) : null}
                        </div>
                        <div className="grid grid-2">
                          <label className="label">
                            章节标题
                            <input value={edit.title} onChange={(event) => updateChapterEdit(chapter.id, { ...edit, title: event.target.value })} />
                          </label>
                          <label className="label">
                            目标字数
                            <input type="number" value={edit.targetWordCount} onChange={(event) => updateChapterEdit(chapter.id, { ...edit, targetWordCount: Number(event.target.value) })} />
                          </label>
                        </div>
                        <label className="label">
                          章节大纲
                          <textarea value={edit.outline} onChange={(event) => updateChapterEdit(chapter.id, { ...edit, outline: event.target.value })} />
                        </label>
                        {chapter.content.trim() ? (
                          contentEditMode[chapter.id] ? (
                            <div className="stack" style={{ gap: 8 }}>
                              <textarea
                                value={edit.content || ""}
                                onChange={(event) => updateChapterEdit(chapter.id, { ...edit, content: event.target.value })}
                                style={{ minHeight: 300 }}
                              />
                              <div className="chapter-actions">
                                <button onClick={() => saveChapterOutline(chapter, true)}>保存正文</button>
                                <button className="button-secondary" onClick={() => setContentEditMode((prev) => ({ ...prev, [chapter.id]: false }))}>取消</button>
                              </div>
                            </div>
                          ) : (
                            <div>
                              <button className="button-ghost" style={{ fontSize: 12, marginBottom: 8 }} onClick={() => setContentEditMode((prev) => ({ ...prev, [chapter.id]: true }))}>编辑正文</button>
                              <pre>{chapter.content}</pre>
                            </div>
                          )
                        ) : <pre>{stripHeading(chapter.outline)}</pre>}
                      </details>
                    );
                  })}
                </section>
              </div>

              <aside className="side-column stack">
                <section className="card stack">
                  <h2>项目内创作对话</h2>
                  <textarea
                    placeholder="例如：我希望强化第一卷悬疑感。"
                    value={chatInput}
                    onChange={(event) => setChatInput(event.target.value)}
                  />
                  <button disabled={busy || !chatInput.trim()} onClick={sendChat}>发送创作需求</button>
                  <div className="stack">
                    {files.chat.length === 0 ? <p className="muted">暂无对话。</p> : null}
                    {files.chat.slice(-6).map((chat) => (
                      <div className={`chat-message ${chat.role}`} key={chat.id}>
                        <strong>{chat.role === "user" ? "你" : "AI"}</strong>
                        <pre>{chat.content}</pre>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="card stack">
                  <h2>故事追踪</h2>
                  <div className="stats-grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    <div className="stat-card"><strong>{files.state.currentChapter}</strong><span>当前章节</span></div>
                    <div className="stat-card"><strong>{files.state.importantFacts.length}</strong><span>关键事实</span></div>
                    <div className="stat-card"><strong>{files.state.unresolvedForeshadowing.length}</strong><span>未回收伏笔</span></div>
                    <div className="stat-card"><strong>{files.chapters.filter(c => c.content.trim()).length}</strong><span>已生成</span></div>
                  </div>
                  <details>
                    <summary>关键事实（{files.state.importantFacts.length}）</summary>
                    <div className="stack" style={{ marginTop: 8 }}>
                      {files.state.importantFacts.map((fact, i) => <p key={i} className="muted" style={{ fontSize: 13 }}>{i + 1}. {fact}</p>)}
                      {files.state.importantFacts.length === 0 ? <p className="muted" style={{ fontSize: 13 }}>暂无关键事实。</p> : null}
                    </div>
                  </details>
                  <details>
                    <summary>未回收伏笔（{files.state.unresolvedForeshadowing.length}）</summary>
                    <div className="stack" style={{ marginTop: 8 }}>
                      {files.state.unresolvedForeshadowing.map((v, i) => <p key={i} className="muted" style={{ fontSize: 13 }}>{i + 1}. {v}</p>)}
                      {files.state.unresolvedForeshadowing.length === 0 ? <p className="muted" style={{ fontSize: 13 }}>暂无伏笔。</p> : null}
                    </div>
                  </details>
                </section>

                <section className="card stack">
                  <h2>参考拆解</h2>
                  <p className="muted">拆解结果会保存到当前项目，并自动用于后续创意、大纲和章节生成。</p>
                  {sourceInput}
                  <button disabled={busy} onClick={deconstructProjectSource}>拆解并保存到项目</button>
                </section>

                <section className="card stack">
                  <h2>参考拆解结果</h2>
                  {files.sources.length === 0 ? <p className="muted">暂无参考拆解。</p> : null}
                  {files.sources.map((source) => (
                    <details key={source.id}>
                      <summary>
                        {source.title}（{source.kind}）
                      </summary>
                      <pre>{source.analysis}</pre>
                    </details>
                  ))}
                </section>
              </aside>
            </section>
          </>
        )}
      </section>
    </main>
  );
}
