# NovelAssistant 🖋️

**在本地运行的 AI 长篇小说创作工具 —— 完全免费**  
**8GB 显存也能用的网文写作助手**

一键完成从创意构思、结构拆解、章节规划到正文生成的全流程创作。所有 AI 推理在本地运行，无需联网，隐私安全，**零费用**。

---

## 功能一览

### ✅ 已实现

- **AI 创意构思** — 一句话描述需求，AI 给出完整原创方案，一键创建项目
- **参考小说拆解** — 上传 txt/docx/粘贴文本/输入 URL，提炼结构风格指南，生成原创仿写方向
- **全书大纲生成** — 根据目标字数/章节数自动规划全书结构、分卷、主线、伏笔
- **章节大纲规划** — 基于全书大纲分批生成章节大纲，支持逐章或批量生成
- **正文创作** — 按章节大纲逐章生成正文，支持暂停/继续和批量创作
- **续写收尾规划** — 分析已有章节内容，自动生成收尾计划，避免故事烂尾
- **章节管理** — 章节大纲可编辑、可重新生成，正文可重新生成
- **封面提示词生成** — 根据小说内容自动生成 Midjourney / Stable Diffusion / 豆包封面提示词
- **全书序言** — 从第一章提炼精彩片段作为全书序言
- **全文预览与复制** — 按章节拼接全文，支持复制/阅读
- **项目多开管理** — 创建多个小说项目，独立管理
- **模型配置** — 支持 Ollama、LM Studio、llama.cpp 等多种本地推理引擎

### 🔄 创作流程

```text
一句话创意 / 参考文本拆解
  → 全书大纲骨架
  → 分批章节大纲
  → 逐章/批量正文生成
  → 阅读、复制、导出
```

---

## 快速开始

### 环境要求

- Node.js 18+
- 任意 Ollama / LM Studio / llama.cpp 本地推理服务
- **推荐配置**：8GB+ 显存（可用 7B 模型），16GB+ 内存
- **低配可用**：CPU 模式 + 4B 小模型也能跑

### 安装与运行

```powershell
# 解压或克隆项目到本地
cd NovelAssistant
npm install
npm run dev
```

打开 `http://localhost:3000`

### 模型配置

在页面右上角「模型设置」中选择你的本地推理引擎：

| 引擎 | 预设按钮 | 默认地址 | 备注 |
|---|---|---|---|
| Ollama | 一键设置 | `localhost:11434` | 推荐，支持 num_ctx 调节 |
| LM Studio | 一键设置 | `localhost:1234/v1` | OpenAI 兼容模式 |
| llama.cpp | 一键设置 | `localhost:8080/v1` | OpenAI 兼容模式 |

支持任意 OpenAI-compatible API，填写 Base URL 即可。

---

## 常用命令

```powershell
npm run dev       # 启动开发服务器
npm run build     # 生产构建
npm run start     # 启动生产版本
npm run typecheck # TypeScript 类型检查
```

---

## 项目结构

```text
NovelAssistant/
├── app/                    # Next.js 页面和 API 路由
│   ├── api/               # 后端 API 接口
│   └── page.tsx           # 主界面
├── lib/                   # 核心逻辑
│   ├── ai/                # AI 调用和提示词
│   │   ├── ollama.ts      # Ollama 适配器
│   │   ├── openai-compatible.ts  # OpenAI 兼容适配器
│   │   └── prompts.ts     # 所有提示词模板
│   └── novel/             # 项目存储和工具
│       ├── store.ts       # 本地文件存储
│       ├── deconstruct.ts # 文本拆解
│       └── outline.ts     # 大纲解析
├── types/                 # TypeScript 类型定义
└── data/                  # 本地数据存储
    ├── config/            # 模型配置
    └── projects/          # 小说项目数据
```

---

## 免费声明

- **完全免费** — 无需任何 API Key，不调用付费接口，没有隐藏收费
- **本地运行** — 所有 AI 请求走本地推理引擎，不联网，不泄露数据
- **不限量使用** — 字数不限、项目数不限、生成次数不限
- **硬件灵活** — 8GB 显存可用 7B 模型，纯 CPU 也能跑小模型

封面提示词支持 **Midjourney / Stable Diffusion / 豆包** 等主流绘图工具，生成后复制到对应工具使用即可。

---

## 技术栈

- Next.js 16 (App Router) + TypeScript
- 纯 CSS 自研界面（无外部 UI 依赖）
- 本地文件系统存储（JSON + Markdown）
- Ollama / OpenAI-compatible API 协议

---

## 许可

MIT
