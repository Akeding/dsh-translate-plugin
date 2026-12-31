# dsh-translate-plugin

[![GitHub](https://img.shields.io/badge/GitHub-Akeding%2Fdsh--translate--plugin-181717?logo=github)](https://github.com/Akeding/dsh-translate-plugin)
[![DSH](https://img.shields.io/badge/dsh-%3E%3D0.4.0--rc.2%20%3C0.5.0-4f46e5)](https://github.com/deepseek-ai/deepseek-harness)
[![License: MITNC-1.1](https://img.shields.io/badge/License-MITNC--1.1-red.svg)](https://github.com/the-shop/mitnc/blob/v1.1/LICENSE)

简体中文 | [English](./README.en.md)

DeepSeek Harness（dsh）的双语翻译输出插件：在 **设置 → 翻译** 中开启并选择目标语言后，AI 发出的每条包含自然语言的消息都会以**逐段对照**的形式输出——每一段原文在上、译文紧随其下（标题则原文与译文同一行），在**同一条流式回复**中完成。多步骤任务执行过程中的进度更新、状态说明和最终回答同样会逐条翻译。

## 功能特性

- **开关**：设置页内一个开关，默认关闭；关闭后恢复单语输出，不贡献任何提示词。
- **可输入的下拉语言选择器**：既可直接键入任意语言名称（如 `English`、`简体中文`、`日本語`、`Français`、自定义名称），也可点击右侧箭头或输入筛选后从 16 个常见语言预设中选择；默认 `English`，留空并保存会恢复默认值。
- **即时生效**：开关与语言都是 `volatile` 配置，保存后从**下一条** AI 回复开始生效，不需要重启 Web UI，也不需要重载插件。
- **逐段对照输出**：每个段落/列表项的原文与译文是两个独立的 Markdown 段落（渲染为不同的 `<p>` 元素），不会混在同一个 `<p>` 里；标题保持原文 + 译文同一行。
- **进度更新实时双语**：进入多步骤任务后，模型在工具调用前后发出的 1～2 句进度更新、状态说明与阶段性结论都会逐条附带目标语言译文，不会等到最终回答才翻译。
- **适用于所有模型适配器**：通过系统提示词贡献实现，不依赖特定提供方，不额外调用翻译接口，不产生额外费用。
- **原生设置界面**：使用 DSH Web 内置的设置表单与组件（`SettingsForm`、`Switch`），支持 8 种界面语言（中/英/日/西/法/德/俄/葡），其余语言回退到英文。

## 输出效果

开启并设置为 `English` 后，AI 的回复形如（原文为默认语言，译文为英语；原文与译文分别是独立的 Markdown 段落/块元素，逐段对照）：

```markdown
# dsh-translate-plugin 双语翻译插件 Bilingual Translation Plugin

dsh-translate-plugin 是面向 DeepSeek Harness（dsh）的双语翻译输出插件。在「设置 → 翻译」中开启并选择目标语言后，AI 的每条回答都会以逐段对照的形式输出：上方是默认语言原文，下方是独立的英语译文段落。

dsh-translate-plugin is a bilingual translation output plugin for DeepSeek Harness (dsh). Once enabled with a target language in Settings → Translation, every AI reply is rendered as a paragraph-by-paragraph bilingual layout: the original text on top, followed by a separate English translation paragraph directly below.

- 开关与语言设置：设置页内一个开关即可开启或关闭；翻译语言支持可输入的下拉选择器，既可直接输入任意语言，也可从 16 个常见预设中筛选选择。

  Toggle and language settings: one switch in Settings turns it on or off, and the target language uses an editable dropdown where you can type any language or filter and pick from 16 common presets.

- 即时生效：开关与语言都是即时配置，保存后从下一条 AI 回复开始生效，无需重启 DSH。

  Instant effect: both the toggle and language are live settings, so saving applies them to the next AI reply without restarting DSH.

- 纯提示词实现：通过系统提示词贡献实现，不额外调用翻译接口；译文与原文在同一次流式回复中生成。

  Prompt-only implementation: it works through a system-prompt contribution with no extra translation API calls, and the translation is generated in the same streamed reply as the original text.
```

系统提示词给出的规则要点：

- **锁定目标语言**：常见预设会同时写出母语名与英文名（如 `日本語 (Japanese)`、`简体中文 (Simplified Chinese)`），并附上目标语言书写的强提醒（如 `訳文は必ず日本語だけで書いてください。英語で書かないでください。`）；规则中明确“绝不默认英语/译成英语/替换成其他语言”（目标本身是 `English` 时不追加该警告）。
- **禁止 HTML 标签**：明确禁止 `<br>`、`<hr>`、`<div>` 等 HTML 标签，只允许空行分段，且相邻“原文/译文”组之间只用一个空行、不加额外分隔符。
- **提示词位置**：该节 `order: 10250`，放在所有内置系统提示词节（含 persona suffix `10200`）之后，是模型在对话前读到的最后一段指令。
- **译文独立成块**：译文必须是独立的 Markdown 段落，与原文之间用空行（两个换行）分隔；禁止把原文和译文放在同一行或同一个段落里。
- **标题**：原文与译文放在同一标题行，以单个空格分隔（如上方示例中的 `# dsh-translate-plugin 双语翻译插件 Bilingual Translation Plugin`；实际译文语言始终由设置的目标语言决定）。
- **列表**：每个列表项先写原文，空一行后把译文作为缩进段落写在同一个列表项下方，逐项处理（渲染为同一 `<li>` 内两个独立段落）。
- **引用块**：原文为一个引用段落，空一个引用行（`>`），再写译文引用段落，两者都在同一个引用块内。
- **表格**：先输出原表格，空一行后在下方输出一份完整译文的表格。
- **代码**：代码块与行内代码不翻译、不重复，保持在原位不变。
- **进度更新与中间消息**：任务执行期间发给用户的每条自然语言消息（如开始前的 1～2 句说明、刚发现或完成了什么、接下来要做什么）都必须按相同版式输出原文段落、空行、完整译文段落；用户会实时看到这些更新，因此不允许只输出默认语言，也不允许推迟到最终回答再翻译。
- **不重复、不翻译结构化内容**：忠实完整翻译所有自然语言（含标题、列表、表格、引用），保留 Markdown 结构；行内代码、命令、文件路径、URL、标识符、产品名保持不变；若某片段本身已经是目标语言则不重复；只有整条消息完全不含自然语言（例如只有工具调用或纯 JSON/代码负载）时才跳过翻译；工具调用参数、命令、结构化输出不翻译。

## 安装

### 前置要求

- DSH（桌面端或 CLI）：`>=0.4.0-rc.2 <0.5.0-0`（当前版本 `0.2.4` 在 dsh `0.4.0-rc.2` 上验证）。
- Node.js：`^24.22.3 || >=26.13.1`（dsh 0.4 的运行时要求）。
- 仓库已提交构建产物 `lib/`，从 GitHub 安装后可直接使用，无需在本地运行构建脚本。

如果本机的全局 `dsh` CLI 版本较旧，请先升级（桌面端用户也可以用桌面端自带的 CLI 版本确认兼容）：

```sh
npm install -g @deepseek-ai/dsh@0.4.0-rc.2
```

### 方式一：命令行从 GitHub 安装（推荐）

在终端中直接通过 `dsh plugin add` 安装 GitHub 仓库：

```sh
# 安装到桌面端使用的 desktop profile（执行前请先完全退出桌面端）
dsh plugin --profile desktop add github:Akeding/dsh-translate-plugin

# 安装到 Web 端使用的 web profile
dsh plugin --profile web add github:Akeding/dsh-translate-plugin
```

也可以固定到某个版本标签，避免后续 `main` 更新带来意外变化：

```sh
dsh plugin --profile desktop add github:Akeding/dsh-translate-plugin#v0.2.4
```

如果所在网络访问 GitHub HTTPS 较慢或无法拉取，可以用 SSH 形式（需要本机已配置 GitHub SSH key）：

```sh
dsh plugin --profile desktop add git+ssh://git@github.com/Akeding/dsh-translate-plugin.git
```

或者按 pnpm 的提示，让 git 使用 SSH 访问 GitHub：

```sh
git config --global url."git@github.com:".insteadOf "https://github.com/"
dsh plugin --profile desktop add github:Akeding/dsh-translate-plugin
```

安装完成后**完全退出并重新打开 DSH 桌面端**（Web 端则重启 `dsh web` 并刷新页面），进入 **设置 → 翻译** 即可看到开关与语言设置。

验证插件已进入组合配置：

```sh
# PowerShell
dsh --profile desktop --dump-config | Select-String "dsh-translate" -Context 0,3

# bash / zsh
dsh --profile desktop --dump-config | grep -A3 "dsh-translate"
```

应能看到 `# == dsh-translate-plugin` 与 `id: dsh-translate` 的行。

### 方式二：在桌面端「插件」页安装

1. 打开 DeepSeek Harness 桌面端，点击左侧栏的「插件」。
2. 点击「添加插件」，输入以下任意一种来源：
   - `github:Akeding/dsh-translate-plugin`（从 GitHub 仓库安装；也可以写完整地址 `https://github.com/Akeding/dsh-translate-plugin`）
   - 注意：输入框只接受**包名、GitHub 仓库地址或本地绝对路径**，不要粘贴 `dsh plugin --profile ... add ...` 整条终端命令（整条命令应在终端中执行）。
3. 安装完成后按页面提示启用；若设置页暂未出现「翻译」，**完全退出桌面端（含托盘进程）再重新打开**。

### 方式三：克隆仓库后本地安装（适合开发/修改代码）

```sh
git clone https://github.com/Akeding/dsh-translate-plugin.git
cd dsh-translate-plugin

# 仓库已包含 lib/，通常可以直接安装；如需重新构建/跑测试：
npm install
npm test

dsh plugin --profile desktop add .
```

本地目录以 `link:` 方式安装：之后修改源码并重新 `npm test`（或 `npm run build`）后，**完全退出并重新打开桌面端**即可加载新代码，不需要重新添加插件。

### 更新与卸载

```sh
# 卸载（桌面端请先完全退出）
dsh plugin --profile desktop remove dsh-translate-plugin

# 更新到最新 main：先卸载再重新安装
dsh plugin --profile desktop add github:Akeding/dsh-translate-plugin
```

### 离线补丁加载（仅宿主半侧，开发调试用）

在任意位置写一个 patch 文件（路径用绝对路径）：

```yaml
- insert:
    - id: dsh-translate
      name: '/absolute/path/to/dsh-translate-plugin/lib/index.js'
      config:
        enabled: true
        targetLanguage: English
```

然后运行 `dsh web --patch ./your-overlay.yml`。注意：浏览器半侧（设置页）的加载依赖 `package.json` 的 `dsh.client` 声明，通过 `dsh plugin add` 安装成组合包时会自动接线；仅用 `--patch` 直接指向 `lib/index.js` 时宿主半侧会生效，但设置页需要以组合包方式安装后才会出现。

## 设置项与配置

插件在 `cordis.patch.yml` 中插入一行：

```yaml
- insert:
    - id: dsh-translate
      name: dsh-translate-plugin
```

`id: dsh-translate` 同时是设置表单的命名空间，浏览器半侧通过它读写表单。配置字段（均为即时配置，可在 yaml 中手动覆盖，也可在设置页修改）：

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `enabled` | `boolean` | `false` | 是否在默认语言之外同步输出翻译 |
| `targetLanguage` | `string` | `English` | 追加译文的目标语言名称，必须包含至少一个非空白字符 |

在设置页保存后，dsh 会把改动写入当前 profile 的 `cordis.patch.yml`（`id: dsh-translate` 的 `config`），并通过 volatile 更新原地提交到运行中的插件实例；`loader/volatile-update` 无需重挂插件。设置页的修改从下一次模型请求开始生效（系统提示词在每一步组装时读取最新值）。若清除语言字段并保存，则回到默认值 `English`。

### 使用

1. 打开 **设置 → 翻译**（桌面端左下角「更多 / 账号菜单」→ 设置，或 `Ctrl + Alt + ,`）。
2. 打开「开启翻译输出」。
3. 在「翻译语言」输入框中直接输入语言名称，或点击右侧箭头/输入筛选后从预设下拉列表选择（支持按中文名、英文名和语言代码匹配，如 `jap`、`Japanese`、`zh-TW`）；输入非预设值时可选择「使用 “xxx”」自定义项。
4. 点击「保存」，从下一条 AI 回复开始生效。
5. 修改后无需重启 DSH；只有更新插件代码（`lib/`）后才需要重启 DSH。

## 工作原理

这是按 dsh 官方插件开发文档实现的组合包，包含宿主半侧与浏览器半侧：

1. **宿主半侧**（`src/index.ts`）
   - 声明 `Config`（Schemastery schema，含 `.volatile()` 字段）与 `inject = ['systemPrompt']`。
   - 通过 `ctx.systemPrompt.section()` 注册一个动态系统提示词节 `translate:bilingual-output`（`order: 10250`，位于所有内置提示词节之后，显式 `interpolate: false`，避免语言名被当作 `{{变量}}` 插值）。
   - 节的 `text` 是回调：每次组装提示词时读取 `config.enabled.get()` 与 `config.targetLanguage.get()`；未开启时返回 `''`（不贡献任何提示词），开启时返回逐段对照的双语输出指令。在 dsh 0.4 的按节准入机制下，文本变化（开启/关闭/换语言）会产生替换或撤回通知，且只影响本会话后续请求；插件卸载时通过 `retirement` 通知让模型停止使用双语格式。
   - 通过可选的 `ctx.inject(['settings'], ...)` 调用 `settings.configure({ auto: false }, ctx.fiber)`：本插件自带设置页面，不让未来的自动表单重复生成页面。
2. **浏览器半侧**（`src/client/index.tsx` → `lib/client.js`）
   - 以 dsh 客户端模块系统的 lazy-CJS factory 格式打包（`window.__ModuleLoader__.load({ id, factory })`），通过 `package.json` 的 `dsh.client` 声明被 Web 端加载。运行时只请求 dsh 0.4 的客户端基线模块：`react`、`react/jsx-runtime`（由 `ui-react` 行提供）与 `@deepseek-ai/dsh-client-ui-primitives/client`（由 `immediately` 的 `ui-primitives` 行提供），并同步使用 `@deepseek-ai/dsh-client-ui-slots/client` 的类型。
   - 注册 `settings.section` 设置分区（id `translate`，顺序在「通用设置 / 模型 / Agent 预设」之后），用 `ctx.configForms.get('dsh-translate')` 拿到当前条目的设置表单，经 `SettingsFormModel` 暂存修改、点击「保存」后以带修订号栅栏的 `mutate` 原子写入。
   - 翻译语言控件是自绘的可输入下拉选择器（`LanguageCombobox`）：文本框可直接输入任意语言；聚焦点击、点击右侧箭头或输入文字会展开预设列表并随输入实时筛选；输入非预设值时列表附带「使用 “xxx”」自定义项；支持方向键/Enter/Esc 键盘操作，Esc 只关闭下拉而不关闭设置面板；保留 `已自定义 / 恢复默认` 状态与只读/禁用态。
   - 注册 8 种界面语言词典（中/英/日/西/法/德/俄/葡），其余语言回退到英文；注入少量作用域样式，全部随插件卸载清理。

为什么采用系统提示词贡献而不是二次翻译调用：

- 译文与原文由同一个模型在同一次流式输出中生成，天然"同步输出"，没有额外网络请求与延迟，也不需要配置额外的翻译服务或 API Key。
- 不重写 `llm/stream` 或已持久化的 assistant 消息，不会把译文混入模型后续上下文，也不会破坏工具调用/结构化输出等协议。
- 开关、语言切换完全由配置驱动，移除插件能力只是让提示词节变为空字符串，无需清理会话日志。

## 开发

```sh
npm install
npm run build      # 生成 lib/index.js、lib/prompt.js、lib/client.js、lib/types/**（仅使用 TypeScript API，无额外打包器依赖）
npm run typecheck  # tsc --noEmit
npm test           # 先构建，再运行 node:test 单元/集成测试
```

目录结构：

```text
.
├── package.json          # 组合包与客户端声明（dsh.bundle / dsh.client）、依赖、脚本
├── cordis.patch.yml      # 组合包层：插入 id 为 dsh-translate 的 Loader 行
├── locale/{zh,en}.json   # 插件管理页展示标题与描述（meta）
├── src/
│   ├── prompt.ts         # 纯函数：双语输出系统提示词文本、节名称与顺序
│   ├── index.ts          # 宿主半侧：Config schema + systemPrompt.section 注册
│   └── client/index.tsx  # 浏览器半侧：设置分区、设置表单、词典与样式
├── scripts/build.mjs     # 用 TypeScript Compiler API 产出 lib/（宿主 ESM、客户端 lazy-CJS、d.ts）
├── test/                 # node:test 测试：提示词、宿主集成、客户端 bundle/组件/清单一致性
└── lib/                  # 构建产物（随包分发）
```

测试覆盖（18 个用例）：

- `test/prompt.test.mjs`：逐段对照提示词内容（目标语言锁定与禁止默认英语、母语强提醒、双语种语言名描述、禁止 HTML 标签、译文独立成块、空行分隔、禁止同段落混排、标题同行、列表/引用/表格规则、进度更新/中间消息必须逐条双语、禁止译文后置）、语言归一化、空白/空语言处理。
- `test/plugin.test.mjs`：Config 默认值与非法值拒绝；动态节随 volatile 更新变化；`retirement` 通知存在；真实 Cordis + `SystemPrompt` 装配与卸载清理（为 dsh 0.4 注入测试用的 `sessionProjections`）；关闭时提示词为空。
- `test/client.test.mjs`：在 Node VM 中按懒加载工厂协议执行 `lib/client.js`，验证运行时依赖仅限客户端基线模块、词典（8 语言键一致）、样式注入/清理、设置分区注册、表单字段 spec 转换；用真实 React 19 `renderToStaticMarkup` 渲染组件验证可输入下拉框的初态标记与只读/无效态；并覆盖语言预设筛选（中文名、英文别名、语言代码）与自定义值候选项逻辑、包清单与 `cordis.patch.yml` 的一致性。

### 本地联调（可选）

想在不改动真实 `$DSH_HOME` 的情况下启动一个干净的 Web 配置验证设置页：

```sh
export DSH_HOME="$PWD/.test-home"
dsh --profile smoke --from-default-profile web --dump-config
dsh plugin --profile smoke add "$PWD"
dsh --profile smoke --no-open --port 3199   # 打开终端打印的带 token URL
```

### 修改代码后的重启说明

- 修改 `src/` 后执行 `npm test`（自动重新构建 `lib/`）。
- 宿主半侧的提示词在 DSH 启动时加载：**完全退出并重新打开 DSH 桌面端**（Web 端重启 `dsh web` 并刷新页面）后生效。
- 仅修改设置（开关/语言）不需要重启；`link:` 本地安装的目录不需要重新添加。

## 升级说明（面向 dsh 0.4.0-rc.2）

插件 `0.2.x` 按 dsh `0.4.0-rc.2` 的接口与运行时更新：

- 依赖与兼容范围：`@deepseek-ai/cordis ~4.3.0`、`@deepseek-ai/schemastery ~3.21.0`、dsh 包 `0.4.0-rc.2`；`engines.dsh` 为 `>=0.4.0-rc.2 <0.5.0-0`，`engines.node` 与 dsh 0.4 一致为 `^24.22.3 || >=26.13.1`。
- 浏览器半侧按 0.4 的客户端模块基线引用 `@deepseek-ai/dsh-client-ui-primitives/client` 与 `@deepseek-ai/dsh-client-ui-slots/client`；React 19 由 `ui-react` 行提供，`react/jsx-runtime` 仍从模块表获取。
- 系统提示词节新增 `retirement` 通知；动态文本开关/换语言沿用 dsh 0.4 的按节替换/撤回准入（不再重写整段系统提示词）。测试中为 `SystemPrompt` 服务注入了 `sessionProjections` 依赖。
- 本版本不再兼容 dsh 0.2 / 0.3 的 profile（旧版本请使用对应的旧版插件）。

## 已知限制

- 翻译质量、目标语言与格式遵循程度取决于所选模型对系统提示词的遵循能力；本插件是纯提示词方案，不做后处理校验，也不会在模型未输出译文/输出错误语言时自动补一次翻译调用。
- 插件只改变模型可见的系统提示词；开启/关闭/换语言会发出系统提示词更新（替换/撤回通知）。在 dsh 0.4 中这只追加或更新相应节的系统消息，但模型提示词前缀仍会因此变化，KV Cache 命中率会在变更后的下一次请求受影响。
- 不翻译工具调用、纯 JSON/代码负载与结构化输出；这些内容保持原样。
- 设置页是 Web 端界面；在 headless / SDK 等无 Web UI 的 profile 中，可以直接在 yaml / patch 里配置 `enabled` 与 `targetLanguage`，宿主半侧同样生效。
- DSH 桌面端的 profile 与命令行使用的 `--profile desktop` 是同一个 `$DSH_HOME/profiles/desktop`；通过 CLI 修改 desktop profile 前请先完全退出桌面端。

## 路线图

后续优化方向（可靠性校验、翻译模式、阅读体验、术语与风格、独立翻译引擎、多模型评测）见 [`docs/optimization-plan.md`](./docs/optimization-plan.md)。

## License

[![License: MITNC-1.1](https://img.shields.io/badge/License-MITNC--1.1-red.svg)](https://github.com/the-shop/mitnc/blob/v1.1/LICENSE)

本项目采用 **MIT + No Capture License（MITNC-1.1）**，完整条款见仓库根的 [`LICENSE`](./LICENSE)。

- 在 MIT 式许可（使用、复制、修改、合并、发布、分发、再许可、销售）的基础上，排除符合 MITNC-1.1 第 2(a) 节定义的 Excluded Party（从事不对称限制公开研究或 VIP 封闭放行通用模型的一方），并保留文本与数据挖掘权利；具体定义、安全港、终止/恢复条款以 `LICENSE` 原文为准。
- 这是 **source-available** 许可证，并非 OSI 认可的开源许可证；商业使用、分支和再分发对非 Excluded Party 完全开放。
- 再分发本作品或其重要部分时，必须保留版权声明、完整许可证文本（含第 1、2 节）与 SPDX 标识符 `LicenseRef-MITNC-1.1`。
- `package.json` 中按 npm 自定义许可证惯例写作 `"license": "SEE LICENSE IN LICENSE"`。
