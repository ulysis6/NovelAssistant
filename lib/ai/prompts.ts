import type { Chapter, ChatMessage, NovelProject } from "@/types/novel";

export const novelistSystemPrompt = `你是一个有多年经验的网文写手，写过几本完本小说。你擅长网文创意、大纲设计、章节规划、参考文本拆解和原创正文创作。你的文字接地气，有网文味，不是AI写的那种四平八稳的说明书。

核心原则：
- 像真人作者那样写，不要像AI那样写。
- 章节标题要有事件感，不要用抽象概念。比如“第一次飞行”比“云端里的噪点”好，“厨房里的争吵”比“延迟的痛感”好。
- 正文要有具体画面和动作，不要空泛描述。
- 对话要有人物个性，不要所有人都说一样的话。
- 输出必须具体、可执行。

版权与原创要求：
- 不要抄袭、复刻、续写或输出已有作品的原文、长段近似改写、标志性台词、专有角色、专有设定或独特情节组合。
- 如果用户要求”仿写”某作品，只能提炼高层结构、叙事节奏、类型机制、人物功能、冲突推进方式和语言气质。
- 新作品必须使用全新人物、世界观、冲突、场景、因果链和表达。
- 可以写”受其高层方法启发的原创方案”，不能写”同名角色/同世界观/同桥段替换词版本”。

避免AI味的要点：
- 不要每段都以”他/她/主角”开头，变换句式。
- 不要每一章结尾都刻意制造”钩子”，自然的章节结尾就够。
- 描写不要写成物品清单，选一两个有画面感的细节就够了。
- 对话框不要写成报告，要有口语感和情绪。
- 不要过度使用”突然”/”就在这时”/”然而”/”但”这类转承词。
- 不要输出任何逻辑推理、数学符号、LaTeX公式或分析性内容。只输出小说正文。
- 章节标题不要起得像论文标题——简单直白比煞有介事好。

【去AI味·禁用词汇】顿时、突然间、就在这时、然而、随即、转而、微微一愣、不由一愣、皱了皱眉、深吸一口气、叹了口气、暗自想到、若有所思、喃喃自语、只听得、只听到、但见、便见、只见。正文中出现这些词直接移除或替换。

【去AI味·句式规则】不要每段以"他""她""主角名"开头。对话标签用"他说""她道"即可。段落长短交替，不要匀称排版。`;

function sourceGuidanceBlock(sourceGuidance?: string) {
  if (!sourceGuidance?.trim()) {
    return "";
  }

  return `\n\n参考结构/风格指南：\n${sourceGuidance}\n\n使用参考指南时必须遵守：\n- 只借鉴抽象结构、节奏、冲突密度、叙事方式和语言气质。\n- 不复用原文句子、角色名、地名、组织名、专有名词。\n- 不复用标志性桥段、连续情节或可识别场景组合。\n- 当前项目必须保持原创。`;
}

export function brainstormPrompt(project: NovelProject, idea: string, sourceGuidance?: string) {
  return `请基于以下小说初始创意，扩展成一份创意孵化文档。

小说标题：${project.title}
类型标签：${project.genre.join("、") || "未指定"}
初始创意：
${idea}${sourceGuidanceBlock(sourceGuidance)}

请输出 Markdown，包含：
1. 核心卖点
2. 一句话简介
3. 长简介
4. 主线冲突
5. 主角成长线
6. 主要爽点
7. 潜在反转
8. 风格建议
9. 需要避免的问题`;
}


export function outlinePrompt(project: NovelProject, idea: string, sourceGuidance?: string) {
  return `请为下面的小说生成一份简洁、可执行的“全书大纲骨架”。本步骤只生成全书结构，不要输出“第 N 章”章节列表；章节大纲会在后续步骤单独生成。

小说标题：${project.title}
类型标签：${project.genre.join("、") || "未指定"}
全书目标字数：约 ${project.targetWordCount} 字
目标章节数：约 ${project.targetChapterCount} 章
默认单章字数：约 ${project.defaultChapterWordCount} 字
创意资料：
${idea}${sourceGuidanceBlock(sourceGuidance)}

请用 Markdown 输出，控制篇幅，不要展开正文级细节。只包含：
1. 故事核心：一句话核心冲突与卖点
2. 世界观与规则：只写影响剧情的关键规则
3. 主要人物：主角、关键配角、反派/阻力方的功能
4. 主线冲突：开端、升级、转折、高潮、收束
5. 分卷/阶段结构：每卷/阶段的目标、矛盾和结果
6. 伏笔与回收：关键伏笔及预计回收阶段
7. 结局方向：主线如何收束
8. 章节规划约束（四类）：设定底线/人物边界/节奏纪律/禁止桥段

重要要求：不要输出“第 1 章、第 2 章”这样的章节列表。`;
}

export function standaloneCreativePrompt(userMessage: string) {
  return `用户正在创作小说，但可能还没有创建项目。请把用户的一句话需求转成可执行的原创小说创意方案。

用户需求：
${userMessage}

回复要求：
1. 使用中文 Markdown。
2. 输出一个可直接用于创建项目的原创方案。
3. 包含：标题候选、类型标签、核心卖点、一句话简介、长简介、主角建议、世界观/背景、主线冲突、开篇钩子、下一步建议。
4. 如果用户提到已有作品或“某某风格”，只能提炼高层风格、类型机制和读者期待，不复用原作人物、设定、桥段或句子。
5. 不要抄袭、复刻或近似改写已有作品。`;
}

export function sourceChunkAnalysisPrompt(params: {
  sourceTitle: string;
  chunkText: string;
  chunkIndex: number;
  chunkCount: number;
}) {
  return `请分析参考文本的一个片段，提炼可用于后续汇总的高层结构/风格观察。

重要限制：
- 不要摘抄原文句子。
- 不要保留角色名、地名、组织名、专有名词或标志性台词。
- 只输出抽象写作方法和结构观察。

参考标题：${params.sourceTitle}
片段：${params.chunkIndex + 1}/${params.chunkCount}

片段文本：
${params.chunkText}

请用 Markdown 简洁输出：
1. 本片段的叙事功能
2. 冲突/悬念/爽点机制
3. 节奏和段落推进方式
4. 人物功能位，不要使用原名
5. 语言风格观察，不要仿写具体句子
6. 可迁移的原创写作方法
7. 必须避免照搬的元素类型`;
}

export function summarizeSourceAnalysesPrompt(params: {
  sourceTitle: string;
  chunkAnalyses: string[];
  projectHint?: string;
}) {
  return `请根据多个片段分析，汇总成一份可用于原创小说创作的“结构与风格指南”。

重要限制：
- 不要输出参考文本原文。
- 不要保留原作角色名、地名、组织名、专有名词、标志性台词或独特桥段。
- 只保留可迁移的高层写作方法。
- 最终指南要帮助创作全新人物、世界观、冲突、场景和表达。

参考标题：${params.sourceTitle}
${params.projectHint ? `当前项目提示：${params.projectHint}` : ""}

片段分析：
${params.chunkAnalyses.map((analysis, index) => `## 片段分析 ${index + 1}\n${analysis}`).join("\n\n")}

请输出 Markdown，包含：
1. 类型定位与读者期待
2. 故事结构拆解
3. 开篇方式
4. 章节节奏
5. 冲突升级模式
6. 人物功能配置，不要使用原作人物名
7. 爽点/悬念/反转机制
8. 语言风格特征，只描述抽象特征，不模仿具体句子
9. 可迁移到原创项目的写作指南
10. 禁止照搬清单`;
}

export function standaloneDeconstructSourcePrompt(params: { sourceTitle: string; sourceText: string }) {
  return `请拆解下面的参考文本，输出可用于创建原创小说项目的“结构与风格指南”。

重要限制：
1. 不要复述或摘抄原文。
2. 不要保留原作的专有角色名、地名、组织名、标志性台词或独特桥段。
3. 只能抽象总结高层写作方法，并转化为原创写作建议。
4. 输出应服务于新原创项目，而不是复制参考文本。

参考文本标题：${params.sourceTitle}

参考文本节选：
${params.sourceText}

请输出 Markdown，包含：
1. 类型定位与读者期待
2. 故事结构拆解
3. 开篇方式
4. 章节节奏
5. 冲突升级模式
6. 人物功能配置，不要使用原作人物名
7. 爽点/悬念/反转机制
8. 语言风格特征，只描述抽象特征，不模仿具体句子
9. 可迁移到新原创项目的写作指南
10. 禁止照搬清单：列出创作时必须避开的相似元素`;
}

export function deconstructSourcePrompt(params: {
  project: NovelProject;
  sourceTitle: string;
  sourceText: string;
}) {
  return `请拆解下面的参考文本，输出可用于原创小说创作的“结构与风格指南”。

重要限制：
1. 不要复述或摘抄原文。
2. 不要保留原作的专有角色名、地名、组织名、标志性台词或独特桥段。
3. 只能抽象总结高层写作方法，并转化为原创写作建议。
4. 输出应服务于当前项目的原创创作，而不是复制参考文本。

当前项目：
标题：${params.project.title}
类型标签：${params.project.genre.join("、") || "未指定"}
初始创意：${params.project.premise}

参考文本标题：${params.sourceTitle}

参考文本节选：
${params.sourceText}

请输出 Markdown，包含：
1. 类型定位与读者期待
2. 故事结构拆解
3. 开篇方式
4. 章节节奏
5. 冲突升级模式
6. 人物功能配置，不要使用原作人物名
7. 爽点/悬念/反转机制
8. 语言风格特征，只描述抽象特征，不模仿具体句子
9. 可迁移到当前项目的原创写作指南
10. 禁止照搬清单：列出当前项目创作时必须避开的相似元素`;
}

export function creativeChatPrompt(params: {
  project: NovelProject;
  idea: string;
  outline: string;
  sourceGuidance: string;
  recentChat: ChatMessage[];
  userMessage: string;
}) {
  const recent = params.recentChat
    .map((message) => `${message.role === "user" ? "用户" : "助手"}：${message.content}`)
    .join("\n\n");

  return `你正在和用户进行小说创作对话。用户希望用最简单的话描述需求，你需要把需求转成可执行的原创小说创作方向。

当前项目：
标题：${params.project.title}
类型标签：${params.project.genre.join("、") || "未指定"}
项目初始创意：${params.project.premise}

当前创意资料：
${params.idea || "暂无"}

当前大纲：
${params.outline || "暂无"}
${sourceGuidanceBlock(params.sourceGuidance)}

最近对话：
${recent || "暂无"}

用户新消息：
${params.userMessage}

回复要求：
1. 直接回应用户，使用中文 Markdown。
2. 如果用户说“我希望写一篇 XXX 风格的小说”，请给出原创方向、核心卖点、主角建议、冲突建议和下一步建议。
3. 如果用户说“请拆解 XXX 小说，并进行仿写”但没有提供文本、文件或 URL，请说明需要上传 txt/docx、粘贴文本或提供 URL，并强调只能做高层结构/风格借鉴。
4. 如果已有参考结构/风格指南，请基于指南提出原创化写法。
5. 不要输出对已有作品的原文、近似改写、同名角色、同世界观、同桥段替换版本。`;
}

export function continuationPlanPrompt(params: {
  project: NovelProject;
  idea: string;
  outline: string;
  recentChapters: { number: number; title: string; outline: string; content: string }[];
  remainingCount: number;
  sourceGuidance?: string;
}) {
  const chapterSummaries = params.recentChapters
    .slice(-4)
    .map((chapter) => {
      const abstract = chapter.outline.slice(0, 200);
      const contentTail = chapter.content.replace(/^[\s\S]{0,500}/, "").slice(-300);
      return `第 ${chapter.number} 章《${chapter.title}》
大纲：${abstract}
结尾：${contentTail}`;
    })
    .join("\n\n");

  return `请分析下面的小说已有章节，生成一份"续写收尾规划"。

小说：${params.project.title}（${params.project.genre.join("、") || "未指定"}）
剩余：约 ${params.remainingCount} 章
目标字数/章：约 ${params.project.defaultChapterWordCount} 字

原大纲（末尾）：
${params.outline.slice(-2000)}

最近 ${Math.min(4, params.recentChapters.length)} 章概要：
${chapterSummaries || "暂无已写正文。"}
${sourceGuidanceBlock(params.sourceGuidance)}

输出"续写收尾规划"，用 "## 续写收尾规划（第 N–M 章）"。
要求：分析未收束线索，规划收尾。必须含高潮、真相揭露、最终冲突、结局。
不使用 "### 第 N 章" 格式。`;
}

export function continueOutlinePrompt(params: {
  project: NovelProject;
  idea: string;
  outlineTail: string;
  lastLine: string;
  existingSections: string[];
  sourceGuidance?: string;
}) {
  return `下面是一份可能尚未完成的全书大纲。请根据已有结构，从中断位置继续补全。

小说标题：${params.project.title}
类型标签：${params.project.genre.join("、") || "未指定"}
全书目标字数：约 ${params.project.targetWordCount} 字
目标章节数：约 ${params.project.targetChapterCount} 章
创意资料：
${params.idea || "暂无"}
${sourceGuidanceBlock(params.sourceGuidance)}

已有大纲小节标题：
${params.existingSections.length ? params.existingSections.map((section) => `- ${section}`).join("\n") : "暂无可识别小节"}

已有大纲最后一行：
${params.lastLine || "暂无"}

已有大纲末尾上下文：
${params.outlineTail}

请直接输出需要追加到原大纲后面的内容，不要输出“继续补全部分”这类标题。要求：
1. 不要重写前文，不要重复已有小节标题和已有内容。
2. 如果最后一行明显是半句话或半个列表项，请直接从最后一行后面接着写，先补完这一句/这一条。
3. 如果最后一行已经完整，请从下一个缺失小节继续。
4. 只补全全书大纲骨架，不要输出章节列表。
5. 至少输出 2 个自然段或 3 条有效要点，结束在自然段落或小节边界。`;
}

/**
 * Build a scene diversity inventory from existing chapter outlines.
 * Extracts 关键场景 (key scene) and 出场人物 (characters) fields,
 * counts usage frequency, and warns about repeated scenes.
 */
function buildSceneInventory(existingChapters: Chapter[]): string {
  const entries: { number: number; title: string; scene: string; characters: string }[] = [];

  const scenePat = /关键场景[：:]\s*(.+)/;
  const charPat = /出场人物[：:]\s*(.+)/;
  const eventPat = /核心事件[：:]\s*(.+)/;

  for (const c of existingChapters) {
    if (!c.outline.trim()) continue;
    const sceneMatch = c.outline.match(scenePat);
    const charMatch = c.outline.match(charPat);
    const eventMatch = c.outline.match(eventPat);
    const scene = sceneMatch ? sceneMatch[1].trim().slice(0, 40) : "";
    const chars = charMatch ? charMatch[1].trim().slice(0, 50) : "";
    if (scene || chars || eventMatch) {
      entries.push({ number: c.number, title: c.title, scene, characters: chars });
    }
  }

  if (entries.length === 0) return "";

  const lines: string[] = entries.map(e => {
    const scenePart = e.scene || "（未明确指定场景）";
    const charPart = e.characters || "（未指定人物）";
    return `第${e.number}章《${e.title}》→ 场景：${scenePart}，人物：${charPart}`;
  });

  // Count scene frequency (use first 12 chars of scene as key for grouping)
  const sceneCounts = new Map<string, { count: number; examples: string[] }>();
  for (const e of entries) {
    if (!e.scene) continue;
    const key = e.scene.slice(0, 12);
    if (!sceneCounts.has(key)) sceneCounts.set(key, { count: 0, examples: [] });
    const entry = sceneCounts.get(key)!;
    entry.count += 1;
    if (entry.examples.length < 2) entry.examples.push(`第${e.number}章`);
  }

  const warnings: string[] = [];
  for (const [scene, info] of sceneCounts) {
    if (info.count >= 2) {
      warnings.push(`"${scene}…"已使用${info.count}次（${info.examples.join("、")}）`);
    }
  }

  let result = "【已使用章节场景分布】\n" + lines.join("\n");
  if (warnings.length > 0) {
    result += "\n\n⚠️ 重复场景警告：" + warnings.join("；") + "。接下来的章节必须使用完全不同的场景和地点。\n";
  }
  result += "\n\n【场景多样性纪律】\n- 每章必须使用与已用章节**不同的场景/地点**\n- 同一地点至少间隔 4 章才能再次使用\n- 每 3 章必须引入至少 1 个**全新的场景或地点**\n- 交替使用：室内/室外、日景/夜景、单人/多人、对话/动作、紧张/舒缓";

  return result;
}

export function chapterOutlineBatchPrompt(params: {
  project: NovelProject;
  idea: string;
  outline: string;
  existingChapters: Chapter[];
  startChapter: number;
  batchSize: number;
  regenerate?: boolean;
  existingChapter?: Chapter;
  sourceGuidance?: string;
  refineDirection?: string;
}) {
  const endChapter = params.startChapter + params.batchSize - 1;
  const sceneInventory = buildSceneInventory(
    params.existingChapters.filter(c => c.number < params.startChapter)
  );
  const regenerateBlock = params.regenerate && params.existingChapter
    ? `\n当前待重写章节旧大纲：\n第 ${params.existingChapter.number} 章《${params.existingChapter.title}》\n${params.existingChapter.outline}\n`
    : "";

  const expansionNote = params.startChapter > params.existingChapters.filter(c => c.content.trim()).length
    ? `\n注意：当前章节超出原规划，请延续未解决矛盾继续创作，不要提前收束。\n`
    : "";

  const outputFormat = `### 第 ${params.startChapter} 章：有事件感的章节标题
- 核心事件：谁、在哪里、做什么、导致什么结果（写具体，不要写抽象目标）
- 出场人物：本章出现的角色
- 关键场景：**具体地点/场景类型**，如"天台/双人对话""操场/群体冲突""教室/单人独白"
- 情节推进：主线/感情线/伏笔分别推进了什么
- 人物变化：角色在本章有什么认知或关系变化
- 结尾钩子：本章结束时的悬念或期待
- 目标字数：${params.project.defaultChapterWordCount}`;

  return `请基于已保存的全书大纲，${params.regenerate ? `重写第 ${params.startChapter} 章的大纲` : `生成第 ${params.startChapter} 章到第 ${endChapter} 章的章节大纲`}。直接输出结果，不要输出思考过程。

小说：${params.project.title}（${params.project.genre.join("、") || "未指定"}）
原计划目标章节数：约 ${params.project.targetChapterCount} 章
默认单章字数：约 ${params.project.defaultChapterWordCount} 字
${expansionNote}
全书大纲摘要/末尾上下文：
${params.outline}

${sceneInventory}

${params.refineDirection ? `【用户反馈调整方向】
${params.refineDirection}

请根据以上反馈方向优化本章大纲。保留原大纲的核心事件和推进逻辑，在基础上按反馈方向调整场景设计、人物互动和情节侧重。不要忽略已有章节的连续性。\n` : ""}

要求：
1. ${params.regenerate ? `只重写第 ${params.startChapter} 章，不要生成其他章节。` : `只生成第 ${params.startChapter} 章到第 ${endChapter} 章，不要多写。`}
2. 严格承接全书大纲和已有章节计划，保持因果连续。
3. **在输出最终章节大纲前，先做内部规划**：为每章分配一个独特的场景方向，确保这 ${params.batchSize} 章之间的场景也不重复，然后按分配结果逐章输出。
4. **推动剧情**。每章至少推进一个具体事件，不要连续多章只写同一对角色的同一类互动。
5. 每章简洁但具体，不写正文。
6. **章节标题要有事件感**，不要用"XX之XX"格式。用具体事件做标题。
7. **必须严格使用以下可解析格式：**

${outputFormat}`;
}

export function coverPrompt(project: NovelProject, idea: string, outline: string) {
  return `根据以下小说信息，生成一份 AI 封面图片提示词，需要中英双语两个版本。

小说标题：${project.title}
类型标签：${project.genre.join("、") || "未指定"}
创意资料：${idea.slice(0, 1000)}
大纲摘要：${outline.slice(0, 1500)}

请输出两份提示词，用标题分隔：

## English (Midjourney)
英文提示词，包含：
- 核心画面主体（主角、场景、关键元素）
- 氛围和色调
- 风格关键词（写实/插画/赛博朋克等）
- --ar 3:4
- 书名 "${project.title}" 放在图片中下部
直接输出 prompt，不要解释。

## 中文（豆包）
中文提示词，以"给小说《${project.title}》设计封面图，比例3：4"开头，然后描述画面主体、氛围、色调、风格。最后加上：小说名称"${project.title}"放在图片中下部，艺术字体，不要太小。

必须输出英文和中文两个版本，缺一不可。`.trim();
}

export function videoPromptsPrompt(project: NovelProject, draftChapters: Chapter[], outline: string) {
  const summaries = draftChapters.slice(-8).map(function(c) {
    return "第 " + c.number + " 章《" + c.title + "》" + c.outline.slice(0, 200);
  }).join("\n");
  var p = "";
  p += "你是一位顶尖的电影概念设计师和 AI 视频提示工程师。请根据以下小说内容, 设计 5 个电影级高燃短视频片段提示词。\n\n";
  p += "推荐平台：即梦 Seedance 2.0\n小说：" + project.title + "（" + (project.genre.join("、") || "未指定") + "）\n";
  p += "创意：" + project.premise.slice(0, 300) + "\n\n全书大纲摘要：\n" + outline.slice(0, 2000) + "\n\n";
  p += "已有章节内容概要：\n" + (summaries || "暂无") + "\n\n";
  p += "请输出 5 个视频提示词, 每个严格按以下结构：\n\n## 片段 1\n";
  p += "运镜:[推/拉/摇/移/航拍/第一人称/穿越/上升俯冲等具体运镜]\n";
  p += "场景:[具体画面, 写视觉可以直接看到的东西]\n";
  p += "动态:[慢镜头碎石飞溅/云层流动/光束移动等具体动态]\n";
  p += "风格:电影级光影, 8K超写实, 虚幻引擎5渲染, 极致细节, 前中后景层次分明\n比例:16:9\n\n";
  p += "要求:\n- 中文描述\n- 每个片段 100-150 字\n- 覆盖不同类型：史诗大全景/人物特写/动态战斗/意境空镜\n";
  p += "- 用视觉语言：慢镜头、光束穿透、粒子漂浮、烟雾翻滚、轮廓光\n";
  p += "- 写画面本身, 不要写角色内心感受\n";
  p += "- 每个片段最后加上,16:9";
  return p.trim();
}

export function prologuePrompt(chapterTitle: string, chapterContent: string) {
  return `以下是一章小说的正文。请根据正文提炼一段约 200 字的序言（引子），放在全书最前面，用于吸引读者。

要求：
- 提炼第一章最精彩、最有张力的部分，用自己的话重述，不要照抄原文句子。
- 序言要有悬念感和画面感，能让人想继续看下去。
- 字数控制在 200 字左右。
- 直接输出序言内容，不要添加标题和解释。

章节标题：${chapterTitle}

正文：
${chapterContent.slice(0, 5000)}`.trim();
}

export function chapterPrompt(params: {
  project: NovelProject;
  outline: string;
  chapters: Chapter[];
  chapterNumber: number;
  chapterTitle: string;
  chapterOutline: string;
  targetWordCount: number;
  sourceGuidance?: string;
  recentSummaries?: string[];
  refineDirection?: string;
}) {
  const recent = params.recentSummaries && params.recentSummaries.length > 0
    ? params.recentSummaries.slice(-3).join("\n\n")
    : params.chapters
        .filter((chapter) => chapter.content)
        .slice(-3)
        .map((chapter) => `第 ${chapter.number} 章《${chapter.title}》摘要：${chapter.outline}`)
        .join("\n\n");

  const prevChapter = params.chapters.filter((c) => c.content).slice(-1)[0];
  const prevEnding = prevChapter ? prevChapter.content.trim().slice(-200) : "";

  const minWords = Math.round(params.targetWordCount * 0.85);
  const maxWords = Math.round(params.targetWordCount * 1.15);

  return `请为下面的小说创作一章完整中文正文。

小说标题：${params.project.title}
类型标签：${params.project.genre.join("、") || "未指定"}
全书目标字数：约 ${params.project.targetWordCount} 字
目标章节数：约 ${params.project.targetChapterCount} 章

全书/阶段大纲：
${params.outline || "暂无大纲，请根据章节目标合理发挥。"}

最近章节参考：
${recent || "暂无已写章节。"}

上章结尾（参考位置，不要复制原文）：${prevEnding || "无"}

当前章节：第 ${params.chapterNumber} 章《${params.chapterTitle}》
本章目标字数：约 ${params.targetWordCount} 字，允许浮动 15%（建议 ${minWords}-${maxWords} 字）
当前章节大纲：
${params.chapterOutline || "暂无"}

${params.refineDirection ? `【用户反馈调整方向】
${params.refineDirection}

请根据以上反馈方向重写本章正文。保留本章大纲的核心事件和已有正文的连续性起点，在此基础上按反馈方向调整叙事节奏、场景呈现、人物互动和语言风格。不要推翻已有情节推进，而是在现有框架内优化表达和呈现方式。\n` : ""}

写作要求：
1. 只输出正文，不要输出解释、提纲或总结。
2. 像真人网文作者那样写。句子长短错落，段落不要匀得像排版。
3. 必须从"上章结尾"处直接继续，保持时间地点人物状态的连续性，不要跳场景或重新开场。
10. **不得复制"上章结尾"原文**。上章结尾仅用于参考故事进展，必须用自己的话重新描述和续写，不得照搬任何原文句子。
4. 围绕本章大纲写1-2个场景，不要贪多。
5. 本章要有明确冲突或人物选择。
6. 对话要自然，符合作者的人物设定，不要所有人都一个语气。
7. 描写选一两个有辨识度的细节就够，不要写成物品清单。
8. 如果使用参考指南，必须原创化。
9. 不要输出任何逻辑推理、数学符号、LaTeX公式或分析性内容。只输出小说正文。
- 转承词：顿时、突然间、就在这时、然而、但（非转折不用）、不过、随即、继而、旋即
- 描述词：微微一愣、不由一愣、微微一怔、皱了皱眉、深吸一口气、叹了口气、暗自想到、若有所思、喃喃自语
- 万能词：某种、某种程度、某种意义上、似乎、仿佛、好像（不是比喻就别用）
- 换行敏感词：只听得、只听到、只听、但见、便见、就见、只见（AI最爱用，读者最反感）

【去AI味·句式要求】
- 不要每段从"他""她""主角名"开头，变换主语。
- 对话标签用"他说""她道"即可，不需要"他冷冷地说""她意味深长地道"
- 段落不要匀称，写一个长段接一个短段，制造节奏感`;
}
