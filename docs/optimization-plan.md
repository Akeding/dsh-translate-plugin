# dsh-translate-plugin 优化方案

> 基于当前版本 `0.2.4`（DSH `0.4.0-rc.2`）与下列五项优化目标制定。
> 目标：在保持"原文不可变、安装零配置、中文/英文文档完整"的前提下，把插件从**纯提示词原型**升级为**可检测、可恢复、可计量、可切换引擎、阅读体验完整**的生产级插件。

## 目录

- [1. 现状与问题映射](#1-现状与问题映射)
- [2. 设计原则与总体架构](#2-设计原则与总体架构)
- [3. 分项目标设计](#3-分项目标设计)
  - [3.1 漏译、错译、语言与格式异常的检测与纠正](#31-漏译错译语言与格式异常的检测与纠正)
  - [3.2 Token、时延与上下文：模式与成本控制](#32-token时延与上下文模式与成本控制)
  - [3.3 阅读体验：折叠、左右对照、独立复制与快捷切换](#33-阅读体验折叠左右对照独立复制与快捷切换)
  - [3.4 自动语言识别、术语词典与翻译风格](#34-自动语言识别术语词典与翻译风格)
  - [3.5 测试与多模型真实场景评测体系](#35-测试与多模型真实场景评测体系)
  - [3.6 长期架构：提示词同步翻译与独立翻译引擎双模式](#36-长期架构提示词同步翻译与独立翻译引擎双模式)
- [4. 配置模型与兼容迁移](#4-配置模型与兼容迁移)
- [5. 版本路线图](#5-版本路线图)
- [6. 风险与缓解](#6-风险与缓解)
- [7. 需要确认的产品决策](#7-需要确认的产品决策)

---

## 1. 现状与问题映射

当前 `0.2.4` 的能力边界：

| 维度 | 当前实现 | 主要限制 |
| --- | --- | --- |
| 翻译生成 | 宿主侧注册 `translate:bilingual-output` 系统提示词节（`order: 10250`），主模型同一次流式输出中生成原文 + 译文 | 完全依赖模型遵循；会增加输出 Token、时延与历史上下文体积；不能保证不漏译/不译错 |
| 设置 | `enabled`、`targetLanguage` 两个 `volatile` 字段 + 原生风格设置页 | 只有开关和目标语言，没有模式、显示方式、术语、风格 |
| 输出格式 | 提示词约定逐段对照；Markdown 渲染为独立 `<p>` | 模型偶尔输出 `<br>`、同段落混排、把译文放到末尾，插件没有检测和兜底 |
| 阅读体验 | 默认上下排列，消息尾部原生复制按钮复制整条双语文本 | 无折叠、左右对照、仅译文、独立复制、快捷切换 |
| 多语言 | 16 个预设 + 任意输入，常见语言的母语名/英文名映射与母语提醒 | 不支持自动识别源语言/目标语言；非预设语言无任何校验 |
| 翻译引擎 | 无；不发起额外请求 | 无法脱离主模型做后处理、补译或按需翻译 |
| 测试 | 18 个 `node:test` 用例，覆盖提示词、宿主装配、客户端 bundle/组件/清单 | 缺少真实模型质量评测、格式稳定性统计与性能对比 |

五项目标的直接落点：

1. **可靠性**：新增共享的"片段解析 + 校验 + 修复"层，把模型输出从"一次性生成结果"变成"可检查、可补齐的展示层数据"。
2. **成本与模式**：`scope`（全部消息 / 仅最终回答 / 按需）、`display`（双语 / 仅译文 / 仅原文）、独立引擎与后续的流式分段翻译共同控制费用与上下文。
3. **阅读体验**：客户端拿到结构化对照数据后，自定义渲染折叠、左右对照、复制按钮与快捷切换。
4. **语言与术语**：自动语言识别、术语词典、风格预设同时作用于提示词与独立翻译引擎。
5. **质量与评测**：建立可重复的评测矩阵，按模型、场景量化格式稳定性、语言正确性、术语一致性与性能。
6. **长期解耦**：把"回答生成"和"翻译生成"作为两个独立轴，提供 `prompt` 与 `independent` 两种引擎模式，用户自行权衡质量、速度、成本与隐私。

## 2. 设计原则与总体架构

### 2.1 设计原则

1. **向后兼容**：保留 `enabled`、`targetLanguage` 字段与现有配置语义；旧 profile 的 `cordis.patch.yml` 无需修改即可继续工作；新字段全部带默认值。
2. **原文不可变**：主模型生成的原始 assistant 消息始终是唯一事实来源；译文、校验结果、修复结果作为**展示层派生数据**（session plugin record / projection）保存，不回写、不污染主模型后续上下文。
3. **默认低成本、显式高能力**：默认保持现有提示词模式与 `scope: all` 行为；更省 Token 的模式、外部翻译服务、自动修复都需要用户在设置中主动选择或明确授权。
4. **可降级**：任何新能力（校验、引擎、修复、特殊渲染）失败时退化为当前提示词方案或纯 Markdown 展示，绝不阻塞主回答，也不删除原文。
5. **可度量**：每个阶段都有可自动运行的测试与指标，不以"看起来能用"作为验收。
6. **隐私优先**：术语、风格、代码片段默认不离开本机；调用 Bing/Google 等第三方机器翻译前必须明确告知数据外发风险。

### 2.2 双引擎 × 范围 × 显示 的总体模型

```text
                    ┌─────────────────────────────────────────────┐
                    │              dsh-translate-plugin            │
                    └─────────────────────────────────────────────┘
                                      │
          ┌───────────────────────────┴───────────────────────────┐
          │                                                       │
   Engine = prompt（默认）                              Engine = independent（新增）
   主模型直接输出双语                                    主模型只输出原文
   systemPrompt 节注入                                  监听 session/event 或 llm/stream
   零额外请求                                           ├─ 片段解析器（Markdown AST）
   译文进入主上下文                                      ├─ 翻译队列（并发/取消/重试）
                                                        ├─ Provider 适配层
                                                        │    ├─ auxiliary LLM（质量优先）
                                                        │    ├─ DSH translator（Bing/Google）
                                                        │    └─ 自定义适配器
                                                        ├─ 术语/风格/语言识别
                                                        └─ 持久化缓存（plugin records）
          │                                                       │
          └───────────────────────────┬───────────────────────────┘
                                      ▼
                        共享展示层（Client）
                 ├─ 双语文档解析 / 校验结果 / 译文数据
                 ├─ 布局：stacked / collapsed / sideBySide / translation-only
                 ├─ 消息动作：复制原文 / 复制译文 / 复制双语 / 重试翻译
                 └─ 会话级快捷切换与偏好记忆
```

模式合法性矩阵：

| Engine | Scope | 行为 | 成本/时延 | 可靠性 | 适用场景 |
| --- | --- | --- | --- | --- | --- |
| `prompt` | `all`（默认） | 主模型所有含自然语言的消息（进度更新 + 最终回答）都双语输出 | 输出 Token 与历史上下文约增加原文量；时延随主模型输出变长 | 取决于模型遵循 | 离线/无翻译服务、希望同一模型同步翻译 |
| `prompt` | `final` | 仅最终回答双语；进度更新保持默认语言 | 明显低于 `all` | 取决于模型遵循 | 长任务、控制 Token 与进度刷屏 |
| `prompt` | `on-demand` | 不注入提示词；用户在消息上点击"翻译"时走独立引擎 | 平时零额外成本；点击时产生一次翻译 | 引擎质量 | 偶尔阅读外文内容 |
| `independent` | `final` | 主模型单语；完成后自动翻译最终回答 | 主模型输出最短、上下文最干净；增加一次翻译调用 | 引擎质量，稳定可校验 | 默认推荐的长任务模式 |
| `independent` | `all` | 主模型单语；每条进度更新与最终回答都自动翻译 | 调用次数随步骤增加，但可在工具执行期间并行完成 | 引擎质量 | 需要全程实时双语且不希望主模型上下文翻倍 |
| `independent` | `on-demand` | 主模型单语；仅点击按钮时翻译单条消息 | 最低 | 引擎质量 | 按需阅读、成本敏感 |

> 说明：`display`（stacked / collapsed / sideBySide / translation-only）只影响展示，不影响生成成本；"仅显示译文"要在 Token 上真正节省，需要配合 `independent` 或 `scope: final`/`on-demand`。

### 2.3 代码模块重构

将当前集中在 `src/prompt.ts`、`src/index.ts` 的逻辑拆成共享核心 + 宿主 + 客户端三层，便于独立测试与后续替换引擎：

```text
src/
├── shared/                    # 宿主与浏览器共享的纯逻辑（无 DSH/React 依赖）
│   ├── config.ts              # 配置类型、默认值、迁移与校验
│   ├── prompt.ts              # 按 scope/style/glossary 生成提示词
│   ├── segmenter.ts           # Markdown 片段解析、配对（prompt 模式）与切分（引擎模式）
│   ├── language.ts            # 目标语言规范化、脚本/语言识别、置信度
│   ├── glossary.ts            # 术语匹配、占位符替换与还原
│   └── validator.ts           # 漏译/错译/语言/格式检查，输出结构化问题列表
├── host/
│   ├── index.ts               # 插件入口、Config、systemPrompt 节注册
│   ├── translation-coordinator.ts  # 独立引擎调度：队列、并发、取消、重试、缓存
│   ├── providers/
│   │   ├── auxiliary-llm.ts   # 通过 DSH llm/auxiliary-model 做高质量翻译
│   │   ├── dsh-translator.ts  # 复用 @deepseek-ai/dsh-experimental-translator
│   │   └── types.ts           # 统一 TranslateRequest / TranslateResult 接口
│   └── records.ts             # session plugin record / projection 写入与读取
└── client/
    ├── index.tsx              # 设置页、词典、样式
    ├── settings/              # 设置分区组件（模式、显示、术语、风格、高级）
    ├── rendering/             # 双语消息解析渲染、折叠、左右对照、复制动作
    └── store.ts               # 会话级显示偏好与每消息展开状态
```

同时抽出 `src/shared/version.ts`（插件版本、提示词修订号、缓存配方版本），作为评测报告与缓存键的一部分。

## 3. 分项目标设计

### 3.1 漏译、错译、语言与格式异常的检测与纠正

#### 3.1.1 检测流水线

同一套 `shared/segmenter.ts` 与 `shared/validator.ts` 同时服务两种引擎：

- **prompt 模式**：从 assistant 消息的 Markdown 文本中解析相邻的"原文 / 译文"候选配对；
- **independent 模式**：从原文 Markdown AST 直接切分可翻译片段（标题、段落、列表项、引用、表格单元格等），译文与片段按 ID 一一对应，不存在配对歧义。

检查项与判定方式：

| 检查 | 判定方法 | 严重级别 |
| --- | --- | --- |
| 漏译 | 存在原文片段但没有对应译文块；或整条消息只有一种语言 | error |
| 错译语言 | 对译文块做语言识别（脚本范围 + 停用词/n-gram），高置信度判定不是目标语言；目标语言为自定义未知语言时 fail-open | error |
| 译文与原文重复 | 译文块与原文块归一化后相似度/语言相同 | error |
| 翻译不完整/截断 | 译文长度与原文长度比值异常低（按语言对设置阈值），或译文以未闭合代码围栏/表格结束 | warn/error |
| 译文后置/集中 | 整条消息末尾才出现一组译文，而非逐片段紧随 | warn（展示层可重排） |
| 同段混排/硬换行 | 原文与译文在同一段落，或行尾使用两个空格/反斜杠硬换行 | warn |
| HTML 标签 | 出现 `<br>`、`<hr>`、`<div>` 等标签文本 | error（展示层可清理/重排） |
| Markdown 结构破坏 | 改写代码块、行内代码、URL、文件路径、命令、标识符；标题/列表/表格结构丢失 | error（代码/URL 集合做精确 diff） |
| 表格/列表错位 | 表格行列数量不对、列表项译文脱离同一列表项 | warn |
| 已是目标语言仍重复 | 某片段原文本身已全部是目标语言，却仍附带同语言译文 | warn |

校验结果表示为结构化数据（按消息 / 片段 ID 定位）：

```ts
interface ValidationIssue {
  segmentId: string
  code: 'missing-translation' | 'wrong-language' | 'format-html' | 'format-inline' |
        'deferred-translation' | 'code-altered' | 'truncated' | 'duplicate-language'
  severity: 'error' | 'warn' | 'info'
  detectedLanguage?: string
  message: string
}
```

#### 3.1.2 纠正阶梯（逐级兜底）

1. **L0 展示层归一化（不调用任何模型/服务）**
   - 清理 `<br>` 等标签文本并以空行分段；
   - 容忍解析：模型把译文集中到末尾时，按段拆分并在 UI 中重排为逐段对照（仅展示层，不改持久化消息）；
   - 代码块、表格、列表按结构保留；无法配对时退化为普通 Markdown 展示并显示提示角标。
2. **L1 提示词修复（prompt 模式）**
   - 校验连续失败时，在插件系统提示词节中加入"上次回答格式问题"的短提示（仅下一次请求，不持久化进全局 prompt）；
   - 更推荐的做法：不重试主模型，直接把缺失片段交给独立引擎补译（L2）。
3. **L2 独立引擎补译（自动修复）**
   - 仅对校验为 `error` 且置信度高的缺失/错误片段调用翻译 Provider；
   - 按片段缓存（`messageId + segmentId + sourceHash + targetLanguage + glossaryHash + styleVersion + providerRecipe`），同一消息重试不重复计费；
   - 结果作为派生译文叠加显示，并在消息上标记"已自动补译 N 处"；
   - 若 Provider 均不可用，则保留原文 + 重试按钮，不阻塞主回答。
4. **L3 手动重试**
   - 每条消息提供"翻译/重新翻译"操作，只翻译校验失败的片段或整条消息；
   - 错误信息不包含原文内容和凭据，只显示错误码与重试入口。

`autoRepair` 设置项控制 L2 的行为：`off`（默认仅提示）、`missing-only`（只补漏译/语言错误）、`all`（连格式问题也重建）。任何自动修复都写入独立记录，不修改主模型输出，因此不影响会话复制、模型上下文与审计。

### 3.2 Token、时延与上下文：模式与成本控制

#### 3.2.1 `scope` 语义与提示词实现

| `scope` | prompt 模式提示词变化 | independent 模式行为 |
| --- | --- | --- |
| `all` | 保持当前 `0.2.4` 文本：所有进度更新、状态说明与最终回答都双语 | 所有 `assistant/message` 文本片段自动翻译 |
| `final` | 仅要求最终回答（面向用户的问题解答、任务交付总结）双语；明确允许工具调用前后的简短进度说明只用默认语言 | 只翻译每条 Turn 的最终回答（可通过 DSH 的 `turn-tail` / 最终 assistant 消息识别） |
| `on-demand` | 不注入提示词节（`text()` 返回空字符串，已有会话自动收到撤回通知） | 不自动触发翻译，只在用户点击"翻译此消息"时调用 |

> `scope: final` 的判定在 prompt 模式下由模型自行理解"任务是否结束"；在 independent 模式下由宿主根据会话事件确定（一条 Turn 中最后一条无工具调用的最终 assistant 消息，或 `turn-tail.closing.finalNode` 对应消息），不依赖模型自觉。

#### 3.2.2 成本与上下文差异（设计基准）

以原文长度为 N、译文长度约为 N 的文本为例：

- **prompt + all**：主模型输出约 2N，且双语内容写入 assistant 消息，后续每轮请求都携带约 2N 历史上下文；进度更新越多，浪费越大。
- **prompt + final**：仅最终回答约 2N；长任务的进度更新保持单语，是 prompt 模式下最直接的降本手段。
- **independent + final/all**：主模型输出保持 N；额外翻译请求按引擎计费：
  - 辅助 LLM：约 N 输入 + N 输出（费用低于主模型翻倍输出，通常可用更便宜的辅助模型）；
  - DSH translator（Bing/Google）：无模型 Token 成本，但增加网络时延且有数据外发；
  - 辅助模型默认选择最低推理强度，并复用 DSH 服务已提供的持久化翻译缓存。
- **independent 模式上下文优势**：译文作为 plugin record / projection 保存，不进入模型消息投影，因此不会增加后续轮次的输入 Token；工具执行期间即可并行翻译进度更新，用户感知时延更低。

设置页在模式选择旁显示静态说明与预估：例如"当前模式在长任务中约增加 2 倍输出 Token 与上下文；切换到仅最终回答可减少进度说明翻译开销"。后续可选增加本地统计（每会话翻译调用次数、估算 Token 节省、缓存命中率）。

#### 3.2.3 显示模式与生成模式解耦

设置中拆成两块，避免用户混淆：

- **翻译生成**：引擎（提示词 / 独立引擎）、范围（全部消息 / 仅最终回答 / 按需）；
- **显示方式**：原文在上译文在下（默认）、折叠、左右对照、仅显示译文（保留切换回原文的入口）。

"仅显示译文"在 `prompt` 模式下只是隐藏原文，不节省 Token；设置页需要明确提示这一点。真正的"仅显示译文 + 省钱"组合是 `independent + final/all/on-demand + translation-only`。

### 3.3 阅读体验：折叠、左右对照、独立复制与快捷切换

#### 3.3.1 渲染架构与 DSH 扩展点

DSH 0.4 客户端目前提供的相关扩展点：

- `conversation.chat.assistant-actions`（list 槽位）：为已完成的 assistant 消息添加操作按钮，适合"复制原文 / 复制译文 / 复制双语 / 重新翻译"；
- `conversation.chat.node`（keyed 槽位，key 为 `assistant-step`）：可替换 assistant 节点渲染器，获得对 `blocks`、推理、图片、工具调用等全部内容的自定义渲染能力；
- `conversation.chat.aside`、`conversation.chat.turnTail` 等：适合会话级工具条或提示；
- 注意：内置 `AssistantNodeView` 未作为公开组件导出，若要实现自定义双语排版，需要插件自行渲染 `assistant-step` 节点（复用 `@deepseek-ai/dsh-client-ui-primitives` 的 `MarkdownText` 等基础组件），并承担随 DSH 版本升级的适配成本。

建议策略：

1. **先做低风险能力**（v0.3.x）：在 `conversation.chat.assistant-actions` 增加独立复制/翻译操作；通过共享 `segmenter` 在客户端解析消息并缓存结构化片段；会话级快捷切换先控制 UI 状态（如折叠/展开译文段落），必要时使用逐消息自定义渲染。
2. **再做完整受控渲染**（v0.4.x+）：用 `conversation.chat.node` 的 `assistant-step` 覆盖渲染双语消息；对非双语消息或解析失败的消息回退到内置行为（通过结构兼容实现），并添加 DSH 0.4.x 各 rc 的真实浏览器回归测试。
3. **向上游提议一个更小的扩展点**：例如在 `conversation.chat` 增加 `assistant-content` 的 HOC/装饰槽，让第三方插件不必替换整个 assistant 渲染器。在 DSH 提供该槽位前，插件按上述覆盖方案实现，并在检测到槽位不可用时降级为"仅复制操作 + 普通 Markdown 展示"。

#### 3.3.2 交互功能清单

- **折叠**：每对"原文 / 译文"作为一个可折叠单元（默认展开原文 + 译文，或可设置"默认折叠译文 / 默认折叠原文"）；支持展开全部 / 折叠全部；单条消息的折叠状态在会话内保持。
- **左右对照**：两列 CSS Grid 布局（左原文、右译文），窄屏（< 容器阈值）自动降级为上下堆叠；长表格或宽代码块自动跨列/保持原样，避免溢出。
- **独立复制**：
  - 复制原文（未翻译的原始 Markdown）
  - 复制译文（仅目标语言 Markdown）
  - 复制双语（当前格式化结果）
  - 复制单段（段落级，可选）
  使用 DSH 原生剪贴板 hook 与图标按钮，保持与原生消息操作一致的外观与无障碍标签。
- **快捷切换**：
  - 消息级按钮：切换"双语 / 仅译文 / 仅原文"；
  - 会话级工具条：一键切换全局布局与显示语言；
  - 键盘快捷键（例如 `Alt+T` 循环 双语→仅译文→仅原文，可在设置中查看/修改，遵循 DSH shortcuts 约定）；
  - 偏好记忆：按会话或全局保存在设置/本地存储，刷新后保持。
- **长文本性能**：解析结果按消息 ID 与内容 hash 缓存；流式消息按块增量解析，避免每个 delta 重新解析整条消息；对超长消息分块渲染；折叠时跳过隐藏内容的昂贵计算（如语法高亮）。
- **无障碍**：折叠按钮带 `aria-expanded`；左右对照保持 DOM 阅读顺序为原文后译文；颜色对比度与已有主题一致；尊重 `prefers-reduced-motion`。

### 3.4 自动语言识别、术语词典与翻译风格

#### 3.4.1 自动语言识别

- **目标语言 `auto`**：在语言下拉中增加 `自动（跟随界面语言）` 选项；客户端把当前 DSH 语言作为实际目标语言（与 DSH 内置 CoT 翻译的 `targetLanguage: 'auto'` 约定一致），无界面语言时回退到 `English`。
- **源语言自动识别**：
  - 基于 Unicode 脚本范围（Han、Kana、Hangul、Latin、Cyrillic、Arabic、Thai 等）+ 常见语言停用词/n-gram 做本地轻量识别，不发起网络请求、不引入重型模型；
  - 用于：跳过本来已是目标语言的片段、为独立引擎提供 `sourceLanguage`、校验译文语言、按语言对设置长度比例阈值；
  - 置信度低或目标语言为自定义名称时 fail-open（不误判、不误修复）；
  - 识别结果可缓存（按文本 hash）。
- **混合语言片段**：标记为 `mixed`，要求引擎按句子/片段翻译，校验时只检查译文主体语言，不因夹带代码/产品名/英文术语误报。

#### 3.4.2 术语词典

数据模型：

```ts
interface GlossaryEntry {
  source: string          // 源术语/短语
  target: string          // 目标语言固定译法
  caseSensitive?: boolean // 默认 false
  wholeWord?: boolean     // 默认 true（拉丁语言按词边界匹配）
}
```

- **设置页**：可增删改的表格 + 批量粘贴（每行 `source => target`）+ JSON 导入/导出；显示上限与当前条目数；修改后即时生效（volatile 或配置保存）。
- **规模限制**：提示词模式只注入前 N 条/前 M 字符（例如 200 条 / 6,000 字符）并在设置中提示截断；独立引擎模式按片段匹配实际出现的术语，只发送相关条目，不占用提示词预算。
- **prompt 模式应用**：在系统提示词节中附上术语表与"必须使用指定译法"规则；术语表版本 hash 变化时触发该节内容更新（与现有 volatile 替换机制一致，会带来一次 KV Cache 前缀变化）。
- **independent 模式应用**：
  - 辅助 LLM：把命中的术语以"术语表"形式放进翻译系统提示词，要求严格遵守；
  - Bing/Google 等机器翻译：发送前把源术语替换为稳定占位符（如 `⟦TERM_1⟧`，最长匹配优先、按大小写/词边界规则），翻译后还原为目标术语；处理模型改动占位符的容错；
  - 未命中的普通词保持引擎自身翻译。
- **缓存**：缓存键包含 `glossaryHash`；修改术语表后旧译文自动失效或标记需重译。

#### 3.4.3 自定义翻译风格

预设（在提示词/引擎提示词中映射为简短指令）：

| 预设 | 说明 |
| --- | --- |
| `faithful`（默认） | 忠实完整翻译，保留术语与格式 |
| `technical` | 技术文档风格：准确、术语一致、少意译、保留英文缩写首次出现 |
| `concise` | 简洁表达，在不丢失信息前提下压缩冗长表达 |
| `formal` | 正式书面语（邮件、报告、对外文档） |
| `custom` | 用户自定义风格说明（限制长度，例如 ≤ 300 字符） |

- 风格仅对 LLM 类引擎与 prompt 模式生效；Bing/Google 等机器翻译不支持风格指令，设置页需标注并自动降级（忽略风格，不报错）。
- 自定义风格内容只进入本地提示词/翻译请求，不上传额外配置；设置页对 prompt 模式提示其会增加输入 Token。
- 风格版本参与缓存键与评测报告标识；评测集按风格预设分别统计。

### 3.5 测试与多模型真实场景评测体系

#### 3.5.1 测试金字塔

1. **单元测试（`node:test`，已有基础上扩展）**
   - `segmenter`：标题/段落/列表/引用/表格/代码块/混合 Markdown 的切分与配对；流式增量解析；
   - `validator`：每类缺陷的构造样例与误报测试（代码块、URL、术语、混合语言）；
   - `language`：脚本识别、停用词判断、置信度与 fail-open；
   - `glossary`：最长匹配、大小写、词边界、占位符替换/还原与容错；
   - `prompt`：按 `scope`/`style`/`glossary` 组合生成精确文本；
   - `config`：默认值、迁移、非法值拒绝。
2. **宿主集成测试（真实 Cordis + DSH 0.4 服务桩）**
   - `scope` 切换时提示词节的替换/撤回通知；
   - 独立引擎：事件监听、队列并发、取消、超时、重试、缓存命中、plugin record 持久化与重启复用；
   - Provider 适配器契约测试（mock HTTP、mock LLM、错误码映射）；
   - 插件卸载清理全部 effect、队列与服务。
3. **浏览器端测试（headless Chrome + 真实 `dsh web`）**
   - 设置页全部字段、保存/只读/校验状态与持久化；
   - 消息渲染：双语解析、折叠、左右对照、仅译文、复制原文/译文/双语、快捷切换、刷新后偏好保持；
   - 流式消息渲染期间不闪烁、不重复；解析失败时降级为普通 Markdown；
   - 窄屏响应式；控制台零错误。
4. **端到端场景测试（headless DSH + 本地模拟 LLM/翻译服务）**
   - 多步骤工具调用任务（含进度更新、最终回答、代码块、表格）；
   - 长会话（多轮、上下文增长对比 prompt/independent）；
   - 模拟异常：漏译、错语言、HTML 标签、把译文放末尾、翻译超时、Provider 500、取消生成。
5. **真实模型评测（手动/定期运行，不在默认 CI 中消耗额度）**

#### 3.5.2 评测矩阵

| 维度 | 取值 |
| --- | --- |
| 模型 | `deepseek-flash`、`deepseek-v4-pro`（以当前 DSH 可用路由为准），以及至少一个其他适配器（如 OpenAI/Anthropic，可选） |
| 引擎 | `prompt(all)`、`prompt(final)`、`independent(final)`、`independent(all)`、`independent(on-demand)` |
| 目标语言 | `English`、`简体中文`、`日本語` |
| 源语言 | 中文、英文、日文、中英混排 |
| 场景 | 问答（短回答）、多步骤工具任务（含进度更新）、技术文档（标题/列表/表格/代码/URL）、长文（2k–8k 字符）、已有目标语言内容、异常构造样例 |
| 风格/术语 | 默认、technical、带 30 条术语表 |

#### 3.5.3 指标与验收门槛（初版）

| 指标 | 定义 | 目标 |
| --- | --- | --- |
| 格式合法率 | 解析后符合配对/分段/结构规则的片段占比 | prompt 模式 ≥ 95%，经 L0/L2 处理后 ≥ 99%；independent 模式 ≥ 99% |
| 片段覆盖完整率 | 有译文且非空的片段占比 | 处理后 ≥ 99% |
| 目标语言正确率 | 语言识别为目标语言的片段占比 | prompt 模式 ≥ 95%（加固后建议 ≥ 98%）；independent 模式 ≥ 99% |
| 代码/URL/路径保持率 | 与原文 token 集合完全一致的片段占比 | 100%（不允许改动或丢失） |
| 术语遵循率 | 命中的术语译法正确占比 | prompt 模式 ≥ 90%，independent + LLM ≥ 95%，占位符模式 ≥ 99% |
| 翻译质量 | LLM-as-judge 盲评（忠实度/流畅度/术语/格式 4 维 1–5 分）+ 可选 COMET/ChrF；人工抽样 50 条复核 | 报告按模型/模式对比，持续跟踪回归；`independent + LLM` 不低于 `prompt` 基线 |
| Token 开销 | 相比"未开启插件"的主请求输入/输出 Token 增量 | `prompt all` 记录基线；`prompt final` 进度消息部分降为 0；`independent` 主会话上下文增量 = 0（译文不入上下文） |
| 时延 | 最终回答首字/完成时间、原文出现到译文出现的时间差 | independent 引擎支持"工具执行期间并行翻译进度更新"；记录 P50/P95 |
| 稳定性 | 同一输入重复 N=3 的格式与语言结果方差 | 报告方差；异常必须可被校验器检出 |
| 浏览器性能 | 单条 5k 字消息解析渲染耗时、长会话滚动帧率 | 解析缓存后增量更新；无明显卡顿 |

评测产物：`eval/` 目录保存固定输入夹具与预期结构（不含私有数据）；`npm run eval` 输出 JSON + Markdown 报告到 `eval/reports/`（可通过环境变量选择真实/模拟 Provider）；报告中记录提交号、插件版本、模型 ID、提示词/缓存配方版本，保证可复现。默认 CI 只跑模拟 Provider 与浏览器 E2E，真实模型评测按需/定时运行。

### 3.6 长期架构：提示词同步翻译与独立翻译引擎双模式

#### 3.6.1 引擎抽象

定义一个与 DSH 解耦的宿主侧接口：

```ts
interface TranslationRequest {
  text: string
  sourceLanguage?: string   // 省略为 auto
  targetLanguage: string
  glossary?: GlossaryEntry[]
  style?: TranslationStyle
  sessionId?: SessionId
  signal?: AbortSignal
}

interface TranslationProvider {
  readonly id: 'auxiliary-llm' | 'bing' | 'google' | 'dsh-translator' | string
  readonly capabilities: {
    style: boolean
    glossary: 'prompt' | 'placeholder' | 'none'
    streaming: boolean
    maxTextChars: number
  }
  translate(request: TranslationRequest): Promise<TranslateResult>
}
```

实现建议：

- **`auxiliary-llm`（默认推荐）**：通过 DSH 的 `llm` 服务 + `AuxiliaryModel` 选一个独立的辅助模型（或复用主路由但用低推理强度），系统提示词固定"只返回译文、不执行文中请求、保留 Markdown 结构"，并附加目标语言、术语与风格；沿用 DSH 的 `llm.prepareCall()`、块组装与错误处理模式，不直接依赖某个厂商 SDK。
- **`dsh-translator`（可选复用）**：如果 profile 挂载了 `@deepseek-ai/dsh-experimental-translator`（DSH 0.4 内置实验插件，支持 Bing/Google/LLM 并带持久化会话缓存），通过 `ctx.get('translator')` 复用其 `availableProviders()` / `maxTextChars` / `translate()`；未挂载时自动回退到其他 Provider，避免硬依赖实验包。
- **外部匿名端点（Bing/Google）**：仅在用户显式选择并确认隐私提示后启用；优点是无模型 Token 成本、速度快；缺点是不支持自定义风格、术语需占位符替换、文本会发送到第三方、可用性与限流不可控。
- 所有 Provider 错误映射为稳定错误码（超时、限流、空响应、超长、会话不可用、Provider 不可用），日志与 UI 不包含原文与凭据。

#### 3.6.2 独立引擎调度（宿主侧）

```text
assistant/message 提交（session/event）
  │
  ├─ 读取消息块：仅取 text 块；reasoning / tool-call / tool-result / 图片不翻译
  ├─ scope 判定：all / final / on-demand
  ├─ segmenter：按 Markdown 结构切成可翻译片段，保留代码/URL/行内代码占位
  ├─ 语言识别：跳过已是目标语言或纯代码片段
  ├─ 查缓存：messageId + segmentId + sourceHash + targetLanguage + glossaryHash + styleVersion + providerRecipe
  ├─ 入队：按消息/片段限并发，支持取消（停止生成、切换会话、插件卸载）
  ├─ Provider.translate() → 校验译文语言与结构 → 写入 plugin record / projection
  └─ 刷新客户端快照（projection 或 Remote 通知）
```

关键设计点：

- **触发时机**：V1 监听已提交的 `assistant/message`（`session/event`），天然覆盖每条进度更新与最终回答，且不干预主模型流式请求；在工具调用执行期间即可并行翻译上一条进度更新，用户感知近乎实时。V2 可选在 `llm/stream` waterfall 上旁路观察文本增量，按段落闭合时提前触发翻译，以进一步降低最终回答的译文等待时间，但需处理重试/中断/多次 attempt 的幂等与去重。
- **不改主会话上下文**：译文写入插件自有记录或 projection，不进入 assistant 消息内容，不参与下一次模型请求；这同时避免"译文被再次翻译"与上下文膨胀。复用 DSH 的 `appendPluginRecord` / `sessionPersistence` 模式可保证持久化与重启后可复用；记录格式带 schema 版本，失败时降级为内存缓存。
- **流式与分段**：长消息按段落/列表项切分，翻译完成一段显示一段；单段失败只影响该段并显示重试；总超时与单请求超时分别配置。
- **与提示词模式共存**：两种引擎互斥（`prompt` 模式下不启动翻译协调器，`independent` 模式下系统提示词节返回空字符串并通过 DSH 的替换/撤回通知让已有会话停止双语输出）。
- **降级路径**：`independent` 下 Provider 不可用或全部超时时，主回答正常显示原文，消息底部显示"翻译失败 · 重试"；若用户选择 `auto` 回退策略且 prompt 模式可用，可在下一次请求恢复提示词模式（需用户授权，避免静默改变 Token 消耗）。

## 4. 配置模型与兼容迁移

建议的新配置（保留旧字段，新增字段全部可选带默认值）：

```ts
// 兼容保留
enabled: boolean                    // 总开关，默认 false
targetLanguage: string              // 默认 'English'，新增特殊值 'auto'（跟随界面语言）

// 新增
engine: 'prompt' | 'independent'    // 默认 'prompt'
scope: 'all' | 'final' | 'on-demand' // 默认 'all'（保持 0.2.4 行为）
display: {
  layout: 'stacked' | 'collapsed' | 'sideBySide' // 默认 'stacked'
  showOriginal: boolean             // false 即“仅显示译文”，默认 true
  collapseByDefault: boolean        // 默认 false
}
translation: {                      // 仅 engine=independent 生效
  provider: 'auto' | 'auxiliary-llm' | 'dsh-translator' | 'bing' | 'google'
  providerModel?: string            // 辅助模型覆盖（可选）
  maxConcurrency: number            // 默认 2
  timeoutMs: number                 // 默认 30000
}
glossary: {
  entries: GlossaryEntry[]          // 默认 []
}
style: {
  preset: 'faithful' | 'technical' | 'concise' | 'formal' | 'custom' // 默认 'faithful'
  customInstruction: string         // 默认 ''
}
quality: {
  validate: boolean                 // 默认 true（校验只读，无副作用）
  autoRepair: 'off' | 'missing-only' | 'all' // 默认 'off'
}
```

迁移规则：

- 旧配置 `{enabled, targetLanguage}` 自动映射为 `engine: 'prompt'`, `scope: 'all'`, `display: { layout: 'stacked', showOriginal: true, ... }`，行为与 `0.2.4` 完全一致。
- `settings` 服务读写由宿主 `Config` schema 校验；新增设置页分区仍使用 `ctx.configForms` + `SettingsFormModel` 暂存与保存，保持现有按钮与持久化机制。
- `engine`、`scope`、`display` 等字段尽量使用 `volatile()`，保存后下一条消息/下一个翻译任务立即生效，不需要重启插件；只有新增依赖或 Provider 配置需要重启 DSH。
- 配置字段较多时，设置页拆成三个分组：**基础**（开关/语言/引擎/范围）、**显示**（布局/折叠/仅译文/快捷键）、**翻译质量**（术语/风格/校验与自动修复/Provider 与隐私提示）。

## 5. 版本路线图

| 版本 | 主题 | 交付内容 | 验收标准 |
| --- | --- | --- | --- |
| **0.3.0** | 架构与可靠性基础 | `shared/segmenter` + `validator` + `language`；`scope`（all/final/on-demand）提示词生成；新配置 schema 与设置页分组；消息动作（复制原文/译文/双语、重试）通过 `assistant-actions`；`eval/` 脚手架与模拟 Provider 测试 | 旧配置行为不变；新增单元/集成测试全绿；`prompt final` 不再翻译进度更新；校验器覆盖全部缺陷类型且误报受控 |
| **0.4.0** | 独立翻译引擎 MVP | `engine: independent`；`auxiliary-llm` 与 `dsh-translator` Provider；`scope` 与缓存/持久化记录；`on-demand` 手动翻译；自动补译 `autoRepair`；隐私提示与降级 | 独立模式主会话上下文不增长；工具执行期间可完成进度更新翻译；provider 失败不影响主回答；缓存重启复用；真实 DSH 0.4 Web/desktop 验证 |
| **0.5.0** | 术语、风格与语言识别 | `auto` 目标语言与源语言识别；术语词典编辑器/导入导出/占位符替换；风格预设与自定义；缓存键升级 | 术语遵循率与语言正确率达标；中英日评测矩阵通过；术语/风格修改后缓存正确失效 |
| **0.6.0** | 阅读体验 | 自定义双语消息渲染；折叠、左右对照、仅译文/仅原文、会话级切换、快捷键、独立复制完善；窄屏与无障碍；解析失败回退 | 真实浏览器 E2E 全绿；长消息性能达标；DSH 0.4.x 视觉/交互回归通过；槽位不可用时优雅降级 |
| **1.0.0** | 质量与生产就绪 | 多模型真实场景评测报告与回归基线；性能优化；中英文档/迁移指南/兼容矩阵；上游 DSH 建议与可选贡献 | 指标达到 3.5.3 门槛；安装/升级/卸载全流程验证；无已知高优先级缺陷 |

依赖关系与并行建议：

- 0.3.0 的 `shared/` 核心是后续所有能力的基础，应优先完成并冻结接口；
- 0.4.0 的 Provider 适配与 0.5.0 的术语/风格共用引擎接口，可并行设计与 Mock 测试；
- 0.6.0 的自定义渲染是风险最高的部分，建议在 0.3.0 阶段先完成一个"替换 `assistant-step` 槽位"的工程验证（spike），确认可行后再排期，否则先交付"操作按钮 + 折叠状态 + 普通 Markdown 展示"的降级版。

## 6. 风险与缓解

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| 模型仍不遵循提示词（尤其自定义语言、长任务） | prompt 模式覆盖/格式不达标 | 校验器 + L0 展示层归一化 + 自动补译（L2）；把 independent 引擎作为推荐的高可靠路径，并在设置中说明差异 |
| DSH 客户端槽位/内部 API 在 rc 版本间变化 | 自定义渲染或翻译服务失效 | 将 DSH 适配集中在少数文件；对 `assistant-step` 覆盖、translator、session event API 做契约测试；启动时检测能力并降级；限定兼容版本范围并在新 DSH 版本上跑 E2E |
| 独立引擎成本与外部依赖 | 用户费用增加、第三方不可用 | 默认 `prompt`；`auto` 下优先辅助 LLM（可配置便宜模型）；缓存去重；并发/超时/最大长度上限；失败不阻塞主回答；外部服务显式授权与隐私说明 |
| Token/上下文进一步膨胀 | 长任务成本高 | 推荐 `scope: final`；显示模式与生成解耦；在 README 与设置页提供成本对比；independent 模式译文不入上下文 |
| 隐私泄露（术语、代码、文档发送第三方） | 合规风险 | 默认只用 LLM 路由或不启用引擎；Bing/Google 必须显式同意；segmenter 不发送代码块/工具参数；日志不记录原文与凭据；术语表仅本地/所选 Provider 可见 |
| 校验误报导致错误补译 | 覆盖正确译文或增加成本 | 置信度阈值 + fail-open；代码/URL 精确检查只报不改；自动修复只针对缺失/高置信度错误；保留原文与手动重试 |
| 客户端 parser 与渲染性能 | 长会话卡顿 | 按消息 ID + hash 缓存解析结果；流式增量解析；折叠隐藏内容延迟计算；大消息分块 |
| 缓存/记录导致会话日志膨胀 | 存储增长 | 译文记录按片段去重、与 recipe/hash 绑定；提供清理策略；仅保留当前配置/风格/术语版本相关缓存；记录写入失败降级为内存缓存 |
| 许可证与依赖合规 | 发布风险 | 新增依赖（语言识别、Markdown 解析）优先选 MIT/Apache/BSD 等宽松许可，或在仓库内实现轻量模块；更新 LICENSE/NOTICE 与 README 依赖说明 |

## 7. 需要确认的产品决策

在进入 0.3.0 实现前，建议确认以下取舍（括号内为推荐默认值）：

1. **新安装的默认引擎**：继续 `prompt`（零配置、无外部请求）还是 `independent + final`（更省上下文但需要辅助模型/翻译服务）？推荐保持 `prompt`，在设置页引导高级模式。
2. **默认显示布局**：`stacked` 上下排列，还是 `collapsed`（默认折叠译文）？推荐 `stacked` 以保留当前体验。
3. **是否允许内置 Bing/Google 匿名端点**：推荐保留为可选 Provider，但默认不启用，并在首次选择时显示"文本会发送到第三方"的确认提示。
4. **按需翻译触发方式**：仅消息按钮，还是也支持选中文本后翻译选区？推荐先做消息级与片段级按钮。
5. **术语/风格设置是否跨 profile 同步**：推荐保存在当前 profile 配置中（跟随 `cordis.patch.yml`），不额外引入云端同步。
6. **富阅读布局的实现优先级**：如果上游 DSH 短期不提供 assistant 内容装饰槽，是否接受"覆盖 `assistant-step` 渲染器"的维护成本？推荐先做 spike，再决定是否在 0.6.0 交付完整版。

---

*本方案只定义设计与路线，不包含代码改动。评审确认后可按 0.3.0 → 0.4.0 → 0.5.0 → 0.6.0 → 1.0.0 的里程碑逐步实现，每个里程碑均可独立发布并保持向后兼容。*
