# NovelAssistant 🖋️

**在本地运行的 AI 长篇小说创作工具 —— 完全免费**  
**8GB 显存也能用的网文写作助手**

一键完成从创意构思、结构拆解、章节规划到正文生成的全流程创作。支持本地 Ollama 模型和云端 DeepSeek / 小米 MiMo API。

---

## 功能一览

### ✅ 已实现

- **AI 创意构思** — 一句话描述需求，AI 给出完整原创方案，一键创建项目
- **参考小说拆解** — 上传 txt/docx/粘贴文本/输入 URL，提炼结构风格指南，生成原创仿写方向
- **全书大纲生成** — 根据目标字数/章节数自动规划全书结构、分卷、主线、伏笔，支持继续补全和续写收尾规划
- **章节大纲规划** — 基于全书大纲分批生成章节大纲，支持逐章或批量生成，可暂停/继续，不限量连续生成
- **场景多样性保障** — 自动追踪已用场景分布，强制切换场景/地点，每 3 章必须引入新地点
- **按反馈润色** — 用户可输入方向（如"加强悬疑感""增加情感细节"），保留核心事件按方向优化重写大纲或正文
- **正文创作** — 按章节大纲逐章生成正文，支持暂停/继续和批量创作，自动注入最近章节上下文保持连贯
- **去 AI 味生成** — 内置禁用词表和句式规则，自动过滤 AI 高频词、LaTeX、拼音缩写、思考痕迹
- **正文手动编辑 + 保存** — 支持对已生成正文直接编辑修改，保存后自动检查完成状态
- **章节自动摘要** — 每章生成后自动保存摘要到 summaries 目录，后续章节自动参考前文
- **故事追踪面板** — 自动追踪当前章节进度、关键事实、未回收伏笔
- **封面提示词生成** — 根据小说内容自动生成 Midjourney / Stable Diffusion / 豆包封面提示词（中英双语）
- **视频提示词生成** — 根据小说内容生成电影级高燃短视频提示词，支持即梦 Seedance 2.0，16:9
- **全书序言** — 从第一章提炼精彩片段作为全书序言
- **全文预览与复制** — 按章节拼接全文，支持含/不含章节名称复制
- **项目多开管理** — 创建多个小说项目，独立管理，支持项目删除
- **项目篇幅编辑** — 创建后可随时修改目标字数、目标章节数、默认单章字数；修改任一字段自动重算其他字段
- **连接测试** — 一键测试当前模型配置是否畅通
- **API 余额查询** — DeepSeek 账户余额一键查询

### 模型配置

| 支持 Provider | 类型 | 特性 |
|---|---|---|
| **Ollama** | 本地 | 自动获取本地模型列表，num_ctx 可调 |
| **DeepSeek API** | 云端 | 自动列出可用模型，余额查询，1M 上下文 |
| **小米 MiMo API** | 云端 | 自动列出可用模型，OpenAI 兼容 |

每个 Provider 的配置（Base URL、Model、API Key、Temperature 等）**独立保存**，切换互不覆盖。

### 🔄 创作流程

```text
一句话创意 / 参考文本拆解
  → 全书大纲骨架
  → 分批章节大纲（可输入方向优化）
  → 逐章/批量正文生成（可编辑+润色）
  → 阅读、复制、导出
```

---

## 快速开始

### 环境要求

- Node.js 18+
- Ollama（本地模式）或 DeepSeek / 小米 API Key（云端模式）

### 安装与运行

```powershell
cd NovelAssistant
npm install
npm run dev
```

打开 `http://localhost:3000`

### 模型配置

在页面顶部「模型设置」中选择 Provider：

| Provider | 默认 Base URL | 默认模型 | 说明 |
|---|---|---|---|
| Ollama | `http://localhost:11434` | `llama3.1` | 本地，无需 API Key |
| DeepSeek | `https://api.deepseek.com` | `deepseek-v4-flash` | 需 API Key，1M 上下文 |
| 小米 MiMo | `https://api.xiaomimimo.com/v1` | `mimo-v2.5-pro` | 需 API Key |

切换 Provider 时配置独立保存，不会覆盖。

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
│   │   ├── projects/      # 项目 CRUD、章节、大纲
│   │   └── settings/      # 模型配置、模型列表、余额、测试
│   └── page.tsx           # 主界面
├── lib/                   # 核心逻辑
│   ├── ai/                # AI 调用和提示词
│   │   ├── filter.ts      #  输出后处理（去 AI 味）
│   │   ├── generate.ts    # Provider 分发
│   │   ├── ollama.ts      # Ollama 适配器
│   │   ├── openai-compatible.ts  # OpenAI 兼容适配器
│   │   ├── prompts.ts     # 所有提示词模板
│   │   └── settings.ts    # 模型配置管理
│   └── novel/             # 项目存储和工具
│       ├── assessment.ts  # 章节完成状态检查
│       ├── store.ts       # 本地文件存储
│       ├── deconstruct.ts # 文本拆解
│       └── outline.ts     # 大纲解析
├── types/                 # TypeScript 类型定义
└── data/                  # 本地数据存储（已 gitignore）
    ├── config/            # 模型配置
    └── projects/          # 小说项目数据
```

---

## 免费声明

- **完全免费** — 无需任何 API Key 也可使用（Ollama 本地模式）
- **本地运行** — Ollama 模式所有 AI 请求走本地推理引擎，不联网不泄露
- **不限量使用** — 字数不限、项目数不限、生成次数不限
- **硬件灵活** — 8GB 显存可用 7B 模型，纯 CPU 也能跑小模型

---

## 技术栈

- Next.js 16 (App Router) + TypeScript
- 纯 CSS 自研界面（无外部 UI 依赖）
- 本地文件系统存储（JSON + Markdown）
- Ollama / OpenAI-compatible API 协议

---

## 许可

MIT
