# dsh-translate-plugin

[![GitHub](https://img.shields.io/badge/GitHub-Akeding%2Fdsh--translate--plugin-181717?logo=github)](https://github.com/Akeding/dsh-translate-plugin)
[![DSH](https://img.shields.io/badge/dsh-%3E%3D0.4.0--rc.2%20%3C0.5.0-4f46e5)](https://github.com/deepseek-ai/deepseek-harness)
[![License: MITNC-1.1](https://img.shields.io/badge/License-MITNC--1.1-red.svg)](https://github.com/the-shop/mitnc/blob/v1.1/LICENSE)

English | [简体中文](./README.md)

A bilingual translation output plugin for DeepSeek Harness (dsh): once you enable it and choose a target language in **Settings → Translation**, every AI message containing natural language is rendered in a **paragraph-by-paragraph** bilingual layout — each original paragraph on top, followed immediately by its translation (headings keep the original and translation on the same line), all inside the **same streamed reply**. Progress updates, status notes, and final answers produced during multi-step tasks are translated message by message as well.

## Features

- **Toggle**: one switch in the Settings page, off by default; when disabled, replies return to single-language output and the plugin contributes no prompt text.
- **Editable language dropdown**: either type any language name directly (for example `English`, `简体中文`, `日本語`, `Français`, or a custom name), or click the arrow on the right or type to filter the 16 common presets; the default is `English`, and clearing the field and saving restores the default.
- **Instant effect**: both the toggle and language are `volatile` configuration fields, so saving takes effect from the **next** AI reply without restarting the Web UI or remounting the plugin.
- **Paragraph-by-paragraph layout**: each original paragraph or list item and its translation are separate Markdown paragraphs (rendered as distinct `<p>` elements) and never share one `<p>`; headings keep original + translation on the same line.
- **Real-time bilingual progress updates**: once a multi-step task starts, the 1–2 sentence progress updates, status notes, and milestone conclusions emitted before and after tool calls each carry a translation in the target language instead of waiting until the final answer.
- **Works with every model adapter**: implemented as a system-prompt contribution, independent of the model provider, with no extra translation API calls or extra fees.
- **Native settings UI**: built on the DSH Web built-in settings form and components (`SettingsForm`, `Switch`), with dictionaries for 8 UI languages (Chinese, English, Japanese, Spanish, French, German, Russian, Portuguese) and English fallback for the rest.

## Output example

With the plugin enabled and set to `English`, AI replies look like this (the original is in the default language and the translation is in English; original and translation are separate Markdown paragraphs/blocks, interleaved piece by piece):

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

Key points of the system-prompt rules:

- **Target language locking**: common presets include both the native name and the English name (such as `日本語 (Japanese)` and `简体中文 (Simplified Chinese)`), plus a strong reminder written in the target language (for example `訳文は必ず日本語だけで書いてください。英語で書かないでください。`). The rules explicitly forbid defaulting to English, translating into English, or substituting another language (the warning is omitted when the target itself is `English`).
- **No HTML tags**: HTML tags such as `<br>`, `<hr>`, and `<div>` are explicitly forbidden; only blank lines separate blocks, with a single blank line between adjacent original/translation groups and no extra separators.
- **Prompt placement**: this section uses `order: 10250`, after every built-in system-prompt section (including the persona suffix at `10200`), making it the last instruction the model reads before the conversation.
- **Translations in separate blocks**: every translation must be its own Markdown paragraph, separated from the original by a blank line (two newlines); putting the original and translation on the same line or inside the same paragraph is forbidden.
- **Headings**: the original and translated heading text share one heading line, separated by a single space (as in `# dsh-translate-plugin 双语翻译插件 Bilingual Translation Plugin` above; the actual translation language is always the configured target language).
- **Lists**: keep each item's original text first, leave a blank line, then write that item's translation as an indented paragraph under it inside the same list item (rendered as two separate paragraphs in one `<li>`).
- **Blockquotes**: write the original as one quoted paragraph, a blank quoted line (`>`), then the translated quoted paragraph inside the same blockquote.
- **Tables**: output the original table, leave a blank line, then a complete translated copy of the table beneath it.
- **Code**: code blocks and inline code are neither translated nor duplicated; they stay unchanged in place.
- **Progress updates and intermediate messages**: every natural-language message sent to the user while a task runs (such as a 1–2 sentence note before starting, what was just found or finished, or what happens next) must use the same layout: original paragraph, blank line, complete translated paragraph. Users see these updates in real time, so default-language-only updates are forbidden, and translation may not be deferred to the final answer.
- **No duplication; structured content is not translated**: translate all natural language faithfully and completely (including headings, lists, tables, and blockquotes) while preserving Markdown structure. Inline code, commands, file paths, URLs, identifiers, and product names stay unchanged. If a fragment is already entirely in the target language, do not duplicate it. Skip translation only when a message contains no natural language at all (for example only tool calls or a bare JSON/code payload); tool-call arguments, commands, and structured output are never translated.

## Installation

### Prerequisites

- DSH (desktop or CLI): `>=0.4.0-rc.2 <0.5.0-0` (version `0.2.4` is verified on dsh `0.4.0-rc.2`).
- Node.js: `^24.22.3 || >=26.13.1` (required by the dsh 0.4 runtime).
- Build artifacts under `lib/` are committed to the repository, so installing from GitHub works immediately without running a local build script.

If the global `dsh` CLI on your machine is older, upgrade it first (desktop users can also check the CLI version bundled with the desktop app for compatibility):

```sh
npm install -g @deepseek-ai/dsh@0.4.0-rc.2
```

### Option 1: Install from GitHub via CLI (recommended)

Install the GitHub repository directly with `dsh plugin add` in a terminal:

```sh
# Install into the desktop profile used by the desktop app (quit the desktop app completely first)
dsh plugin --profile desktop add github:Akeding/dsh-translate-plugin

# Install into the web profile used by the web UI
dsh plugin --profile web add github:Akeding/dsh-translate-plugin
```

You can also pin a version tag to avoid unexpected changes from later `main` updates:

```sh
dsh plugin --profile desktop add github:Akeding/dsh-translate-plugin#v0.2.4
```

If GitHub HTTPS access is slow or fails on your network, use the SSH form (requires a configured GitHub SSH key):

```sh
dsh plugin --profile desktop add git+ssh://git@github.com/Akeding/dsh-translate-plugin.git
```

Or follow pnpm's hint and make git use SSH for GitHub:

```sh
git config --global url."git@github.com:".insteadOf "https://github.com/"
dsh plugin --profile desktop add github:Akeding/dsh-translate-plugin
```

After installation, **quit the DSH desktop app completely and reopen it** (for the Web UI, restart `dsh web` and refresh the page), then open **Settings → Translation** to see the switch and language settings.

Verify that the plugin is present in the composed config:

```sh
# PowerShell
dsh --profile desktop --dump-config | Select-String "dsh-translate" -Context 0,3

# bash / zsh
dsh --profile desktop --dump-config | grep -A3 "dsh-translate"
```

You should see the `# == dsh-translate-plugin` and `id: dsh-translate` lines.

### Option 2: Install from the desktop Plugins page

1. Open the DeepSeek Harness desktop app and click **Plugins** in the left sidebar.
2. Click **Add Plugin** and enter any of the following sources:
   - `github:Akeding/dsh-translate-plugin` (install from the GitHub repository; the full URL `https://github.com/Akeding/dsh-translate-plugin` also works)
   - Note: the field only accepts **a package name, a GitHub repository URL, or an absolute local path**. Do not paste a full terminal command such as `dsh plugin --profile ... add ...`; run the full command in a terminal instead.
3. Enable the plugin as prompted after installation. If the **Translation** section does not appear in Settings, **quit the desktop app completely (including the tray process) and reopen it**.

### Option 3: Clone the repository and install locally (for development or modifying code)

```sh
git clone https://github.com/Akeding/dsh-translate-plugin.git
cd dsh-translate-plugin

# lib/ is already committed and is usually ready to install; rebuild/rerun tests if needed:
npm install
npm test

dsh plugin --profile desktop add .
```

A local directory is installed as `link:`. After editing the source and rerunning `npm test` (or `npm run build`), **quit the desktop app completely and reopen it** to load the new code; there is no need to add the plugin again.

### Update and uninstall

```sh
# Uninstall (quit the desktop app completely first)
dsh plugin --profile desktop remove dsh-translate-plugin

# Update to the latest main: uninstall, then install again
dsh plugin --profile desktop add github:Akeding/dsh-translate-plugin
```

### Offline patch loading (host half only, for development and debugging)

Write a patch file anywhere (use an absolute path):

```yaml
- insert:
    - id: dsh-translate
      name: '/absolute/path/to/dsh-translate-plugin/lib/index.js'
      config:
        enabled: true
        targetLanguage: English
```

Then run `dsh web --patch ./your-overlay.yml`. Note: loading the browser half (the settings page) depends on the `dsh.client` declaration in `package.json`, which is wired automatically when the bundle is installed with `dsh plugin add`. When `--patch` points directly at `lib/index.js`, only the host half takes effect; the settings page appears only after installing the bundle as a plugin.

## Settings and configuration

The plugin inserts one row in `cordis.patch.yml`:

```yaml
- insert:
    - id: dsh-translate
      name: dsh-translate-plugin
```

`id: dsh-translate` is also the settings form namespace used by the browser half to read and write the form. Configuration fields (all live settings; they can be overridden manually in YAML or edited in the Settings page):

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | `boolean` | `false` | Whether to output the translation alongside the default-language text |
| `targetLanguage` | `string` | `English` | Target language name for the appended translation; must contain at least one non-whitespace character |

When you save in the Settings page, dsh writes the change to `cordis.patch.yml` in the current profile (the `config` of `id: dsh-translate`) and commits it in place to the running plugin instance through a volatile update; `loader/volatile-update` does not need to remount the plugin. Changes from the Settings page take effect on the next model request (the system prompt reads the latest values at every step assembly). If the language field is cleared and saved, it returns to the default `English`.

### Usage

1. Open **Settings → Translation** (in the desktop app: bottom-left More/account menu → Settings, or `Ctrl + Alt + ,`).
2. Turn on **Enable translated output**.
3. In the **Translation language** field, type a language name directly, or click the arrow on the right or type to filter the preset dropdown (matches Chinese names, English names, and language codes such as `jap`, `Japanese`, `zh-TW`); for non-preset input, choose the `Use "xxx"` custom entry.
4. Click **Save**; the change applies from the next AI reply.
5. No restart is required after changing settings; restart DSH only after updating plugin code (`lib/`).

## How it works

This is a bundle implemented according to the official dsh plugin development docs, with a host half and a browser half:

1. **Host half** (`src/index.ts`)
   - Declares `Config` (Schemastery schema with `.volatile()` fields) and `inject = ['systemPrompt']`.
   - Registers a dynamic system-prompt section `translate:bilingual-output` through `ctx.systemPrompt.section()` (`order: 10250`, after all built-in prompt sections, with explicit `interpolate: false` so language names are never interpolated as `{{variable}}`).
   - The section's `text` is a callback that reads `config.enabled.get()` and `config.targetLanguage.get()` at every prompt assembly: it returns `''` when disabled (contributing no prompt text), and the paragraph-by-paragraph bilingual instruction when enabled. Under dsh 0.4's per-section admission mechanism, text changes (toggling or changing languages) produce replacement or withdrawal notices affecting only later requests in this session; when the plugin unloads, the `retirement` notice tells the model to stop using the bilingual format.
   - Through the optional `ctx.inject(['settings'], ...)`, calls `settings.configure({ auto: false }, ctx.fiber)` so this bundle ships its own settings page and future auto-generated forms do not duplicate it.
2. **Browser half** (`src/client/index.tsx` → `lib/client.js`)
   - Packaged in the dsh client module system's lazy-CJS factory format (`window.__ModuleLoader__.load({ id, factory })`) and loaded by the Web UI through the `dsh.client` declaration in `package.json`. At runtime it requests only the dsh 0.4 client baseline modules: `react`, `react/jsx-runtime` (provided by the `ui-react` row), and `@deepseek-ai/dsh-client-ui-primitives/client` (provided by the `immediately` `ui-primitives` row), and uses `@deepseek-ai/dsh-client-ui-slots/client` for types.
   - Registers a `settings.section` section (id `translate`, after General Settings / Models / Agent Presets), acquires the settings form for the current entry via `ctx.configForms.get('dsh-translate')`, stages edits through `SettingsFormModel`, and writes them atomically through a revision-guarded `mutate` when Save is clicked.
   - The translation language control is a custom editable dropdown (`LanguageCombobox`): the text box accepts any language name; clicking/focusing, clicking the right arrow, or typing expands the preset list and filters it live; for non-preset values the list includes a `Use "xxx"` custom entry; supports keyboard navigation with arrow keys/Enter/Esc, where Esc only closes the dropdown without closing the settings panel; retains `Customized / Restore default` status and read-only/disabled states.
   - Registers dictionaries for 8 UI languages (Chinese, English, Japanese, Spanish, French, German, Russian, Portuguese) with English fallback for the rest; injects a small set of scoped styles, all cleaned up when the plugin unloads.

Why use a system-prompt contribution instead of a second translation call:

- The model generates the original and the translation together in the same streamed output, so they are inherently "synchronized", with no extra network requests or latency and no extra translation service or API key to configure.
- It does not rewrite `llm/stream` or persisted assistant messages, does not mix translations into the model's later context, and does not break protocols such as tool calls or structured output.
- The toggle and language are fully configuration-driven; removing the plugin capability simply makes the prompt section an empty string, with no need to clean up session logs.

## Development

```sh
npm install
npm run build      # generates lib/index.js, lib/prompt.js, lib/client.js, lib/types/** (uses only the TypeScript API, no extra bundler dependencies)
npm run typecheck  # tsc --noEmit
npm test           # builds first, then runs node:test unit/integration tests
```

Directory structure:

```text
.
├── package.json          # bundle and client declarations (dsh.bundle / dsh.client), dependencies, scripts
├── cordis.patch.yml      # bundle layer: inserts the Loader row with id dsh-translate
├── locale/{zh,en}.json   # plugin manager title and description (meta)
├── src/
│   ├── prompt.ts         # pure helpers: bilingual system-prompt text, section name and order
│   ├── index.ts          # host half: Config schema + systemPrompt.section registration
│   └── client/index.tsx  # browser half: settings section, settings form, dictionaries and styles
├── scripts/build.mjs     # produces lib/ with the TypeScript Compiler API (host ESM, client lazy-CJS, d.ts)
├── test/                 # node:test tests: prompt, host integration, client bundle/components/manifest consistency
└── lib/                  # build artifacts (shipped with the package)
```

Test coverage (18 cases):

- `test/prompt.test.mjs`: paragraph-by-paragraph prompt content (target-language locking and prohibition of defaulting to English, native-language reminder, bilingual language-name descriptions, no HTML tags, separate translation blocks, blank-line separation, no same-paragraph mixing, headings on one line, list/blockquote/table rules, per-message bilingual progress updates/intermediate messages, no deferred translations), language normalization, whitespace/empty language handling.
- `test/plugin.test.mjs`: Config defaults and rejection of invalid values; dynamic section changes with volatile updates; presence of the `retirement` notice; real Cordis + `SystemPrompt` assembly and dispose cleanup (with a `sessionProjections` test stub for dsh 0.4); empty prompt while disabled.
- `test/client.test.mjs`: executes `lib/client.js` in a Node VM following the lazy-factory protocol, verifying runtime dependencies are limited to client baseline modules, dictionaries (consistent keys for 8 languages), style injection/cleanup, settings section registration, form field spec conversion; renders the component with real React 19 `renderToStaticMarkup` to verify initial-state markers of the editable dropdown and read-only/invalid states; also covers language preset filtering (native names, English aliases, language codes), custom value candidate logic, and package manifest / `cordis.patch.yml` consistency.

### Local development and testing (optional)

To start a clean Web configuration for verifying the settings page without touching your real `$DSH_HOME`:

```sh
export DSH_HOME="$PWD/.test-home"
dsh --profile smoke --from-default-profile web --dump-config
dsh plugin --profile smoke add "$PWD"
dsh --profile smoke --no-open --port 3199   # open the tokenized URL printed in the terminal
```

### Restart notes after code changes

- After editing `src/`, run `npm test` (which rebuilds `lib/`).
- The host-side prompt is loaded when DSH starts: **quit the DSH desktop app completely and reopen it** (for the Web UI, restart `dsh web` and refresh the page) for changes to take effect.
- Changing only settings (toggle/language) does not require a restart; a local directory installed as `link:` does not need to be added again.

## Upgrade notes (for dsh 0.4.0-rc.2)

Plugin `0.2.x` was updated for the dsh `0.4.0-rc.2` interfaces and runtime:

- Dependencies and compatibility: `@deepseek-ai/cordis ~4.3.0`, `@deepseek-ai/schemastery ~3.21.0`, dsh packages `0.4.0-rc.2`; `engines.dsh` is `>=0.4.0-rc.2 <0.5.0-0`, and `engines.node` matches dsh 0.4 as `^24.22.3 || >=26.13.1`.
- The browser half follows the 0.4 client module baseline and references `@deepseek-ai/dsh-client-ui-primitives/client` and `@deepseek-ai/dsh-client-ui-slots/client`; React 19 is provided by the `ui-react` row, while `react/jsx-runtime` is still resolved from the module table.
- The system-prompt section adds a `retirement` notice; dynamic text toggling/language changes use dsh 0.4's per-section replacement/withdrawal admission (no longer rewriting the entire system prompt). Tests inject the `sessionProjections` dependency into the `SystemPrompt` service.
- This version no longer supports dsh 0.2 / 0.3 profiles (use the corresponding older plugin version for older dsh releases).

## Known limitations

- Translation quality, target language, and format adherence depend on how well the selected model follows system prompts; this plugin is a prompt-only solution, with no post-processing validation and no automatic retry translation when the model omits the translation or outputs the wrong language.
- The plugin only changes the system prompt visible to the model; enabling, disabling, or changing the language emits a system-prompt update (replacement/withdrawal notice). In dsh 0.4 this only appends or updates the system message for that section, but the model prompt prefix still changes, so KV cache hit rate is affected on the next request after the change.
- Tool calls, pure JSON/code payloads, and structured output are not translated; they remain unchanged.
- The Settings page is a Web UI; in headless / SDK profiles without a Web UI, you can configure `enabled` and `targetLanguage` directly in YAML / a patch file, and the host half works the same way.
- The DSH desktop profile is the same `$DSH_HOME/profiles/desktop` used by the CLI `--profile desktop`; quit the desktop app completely before modifying the desktop profile through the CLI.

## Roadmap

See [`docs/optimization-plan.md`](./docs/optimization-plan.md) (in Chinese) for the planned optimization work: reliability validation, translation modes, reading experience, glossary and style, an independent translation engine, and multi-model evaluation.

## License

[![License: MITNC-1.1](https://img.shields.io/badge/License-MITNC--1.1-red.svg)](https://github.com/the-shop/mitnc/blob/v1.1/LICENSE)

This project is licensed under the **MIT + No Capture License (MITNC-1.1)**; see the [`LICENSE`](./LICENSE) file at the repository root for the full terms.

- In addition to MIT-style permissions (use, copy, modify, merge, publish, distribute, sublicense, and sell), it excludes Excluded Parties as defined in Section 2(a) of MITNC-1.1 (parties engaged in asymmetrically restricted public research or VIP-gated general models) and preserves text and data mining rights; the definitions, safe harbor, and termination/reinstatement terms in the original `LICENSE` text control.
- This is a **source-available** license, not an OSI-approved open-source license; commercial use, forks, and redistribution are fully open to non-Excluded Parties.
- When redistributing this work or substantial portions of it, you must retain the copyright notice, the complete license text (including Sections 1 and 2), and the SPDX identifier `LicenseRef-MITNC-1.1`.
- By custom-license convention for npm, `package.json` uses `"license": "SEE LICENSE IN LICENSE"`.
