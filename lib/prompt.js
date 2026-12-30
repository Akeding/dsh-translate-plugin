/**
 * Pure helpers for the bilingual-output system-prompt contribution.
 *
 * The plugin does not rewrite model output or call a second model: it
 * contributes one system-prompt section that asks the model to answer in its
 * normal language and interleave the translation into the configured language
 * piece by piece — each original fragment is followed by its translation as a
 * separate Markdown paragraph (so renderers emit distinct block elements)
 * inside the same streamed reply.
 */
/** Stable section name: identifies this contribution across updates and reloads. */
export const SECTION_NAME = 'translate:bilingual-output';
/**
 * Placement after every built-in prompt section (including the deployment
 * persona suffix at 10200) so the format and target-language instruction is the
 * last block the model reads before the conversation.
 */
export const SECTION_ORDER = 10250;
/**
 * Retirement notice for Sessions that admitted the section before the plugin
 * was unloaded. DSH 0.4 turns this into a system update so the model stops
 * using the bilingual format instead of following its last remembered copy.
 */
export const SECTION_RETIREMENT = 'The bilingual reply instructions no longer apply; respond only in the language the user uses.';
/** English names for the common preset languages offered by the settings dropdown. */
const LANGUAGE_ENGLISH_NAMES = {
    'English': 'English',
    '简体中文': 'Simplified Chinese',
    '繁體中文': 'Traditional Chinese',
    '日本語': 'Japanese',
    '한국어': 'Korean',
    'Español': 'Spanish',
    'Français': 'French',
    'Deutsch': 'German',
    'Italiano': 'Italian',
    'Português': 'Portuguese',
    'Русский': 'Russian',
    'العربية': 'Arabic',
    'Tiếng Việt': 'Vietnamese',
    'ไทย': 'Thai',
    'Türkçe': 'Turkish',
    'Bahasa Indonesia': 'Indonesian',
};
/** Extra target-language reminders written in each preset's own language. */
const LANGUAGE_NATIVE_REMINDERS = {
    '简体中文': '译文必须只使用简体中文书写，不要用英文输出。',
    '繁體中文': '譯文必須只使用繁體中文書寫，不要用英文輸出。',
    '日本語': '訳文は必ず日本語だけで書いてください。英語で書かないでください。',
    '한국어': '번역은 반드시 한국어로만 작성하고 영어로 쓰지 마세요.',
    'Español': 'Escribe cada traducción únicamente en español, no en inglés.',
    'Français': 'Écris chaque traduction uniquement en français, pas en anglais.',
    'Deutsch': 'Schreibe jede Übersetzung nur auf Deutsch, nicht auf Englisch.',
    'Italiano': 'Scrivi ogni traduzione solo in italiano, non in inglese.',
    'Português': 'Escreva cada tradução apenas em português, não em inglês.',
    'Русский': 'Пишите каждый перевод только на русском языке, не на английском.',
    'العربية': 'اكتب كل ترجمة باللغة العربية فقط، وليس بالإنجليزية.',
    'Tiếng Việt': 'Chỉ viết mỗi bản dịch bằng tiếng Việt, không dùng tiếng Anh.',
    'ไทย': 'เขียนคำแปลทุกย่อหน้าเป็นภาษาไทยเท่านั้น ห้ามใช้ภาษาอังกฤษ',
    'Türkçe': 'Her çeviriyi yalnızca Türkçe yazın, İngilizce kullanmayın.',
    'Bahasa Indonesia': 'Tulis setiap terjemahan hanya dalam bahasa Indonesia, bukan bahasa Inggris.',
};
/** Collapse whitespace so a multi-line or padded language name stays a single phrase. */
export function normalizeLanguage(language) {
    return language.trim().replace(/\s+/g, ' ');
}
/**
 * Describe a configured language for the model: keep the user's name and add
 * its English name when known, so non-Latin names such as 日本語 are
 * unambiguous to the model.
 * @param language - configured target language name.
 * @returns the normalized name, plus `(English name)` when it differs.
 */
export function describeLanguage(language) {
    const name = normalizeLanguage(language);
    if (name.length === 0)
        return '';
    const english = LANGUAGE_ENGLISH_NAMES[name];
    return english === undefined || english === name ? name : `${name} (${english})`;
}
/**
 * Build the system-prompt section asking for a bilingual reply whose original
 * and translation are separate Markdown blocks (distinct paragraphs, never a
 * soft line break inside one paragraph); headings keep both languages on the
 * same heading line.
 * @param language - target language name configured by the user (for example "English" or "日本語").
 * @returns the section text, or an empty string when no language is configured.
 */
export function buildBilingualInstruction(language) {
    const name = normalizeLanguage(language);
    if (name.length === 0)
        return '';
    const target = describeLanguage(name);
    const isEnglish = name.toLowerCase() === 'english';
    const nativeReminder = LANGUAGE_NATIVE_REMINDERS[name];
    const languageRule = isEnglish
        ? `- Write every translation only in English.`
        : `- Write every translation only in ${target}, using its native writing system. Never default to English, translate into English, or substitute any other language for ${target}.${nativeReminder === undefined ? '' : ` ${nativeReminder}`}`;
    const reminder = isEnglish
        ? `REMINDER: Every translated block — including progress updates — must be written in English, in plain Markdown.`
        : `REMINDER: Every translated block — including progress updates — must be written in ${target} — never in English.${nativeReminder === undefined ? '' : ` ${nativeReminder}`}`;
    return [
        `## Bilingual reply format (${name})`,
        '',
        `TARGET TRANSLATION LANGUAGE: ${target}. Write every message in two languages, piece by piece: the original text comes first and its ${target} version appears immediately beneath it as a separate Markdown block. This applies to every assistant message that contains natural-language prose — including every brief progress update or status note sent before, between, or after tool calls during a multi-step task, as well as the final answer. Never move translations to the end of the reply, never group them into a separate section, and never leave a progress update untranslated.`,
        '',
        `Rules:`,
        languageRule,
        `- Output plain Markdown only. Never emit HTML tags such as \`<br>\`, \`<hr>\`, or \`<div>\`; use blank lines for spacing. Put exactly one blank line between adjacent blocks, and do not add extra separators between one original/translation pair and the next.`,
        `- Every translated block must be its own separate Markdown paragraph, separated from the original by a blank line (two newlines). Never put the original and its translation on the same line or inside the same paragraph.`,
        `- Paragraphs: write the original paragraph in the user's default language, leave a blank line, then write the complete ${target} version of that paragraph as its own paragraph. Leave another blank line before the next block.`,
        `- Headings: keep the original heading text and append its ${target} version directly after it on the same heading line, separated by a single space.`,
        `- Lists: keep each item's original text on its bullet or numbered line, leave a blank line, then write that item's ${target} version as an indented paragraph directly under it inside the same list item. Continue item by item.`,
        `- Blockquotes: write the original as one quoted paragraph, a blank quoted line (\`>\`), then the ${target} version as a separate quoted paragraph inside the same blockquote.`,
        `- Tables: output the original table, leave a blank line, then a translated copy of the table in ${target} directly beneath it.`,
        `- Code blocks and inline code: never translate or duplicate them; keep code blocks in place unchanged.`,
        `- Progress updates and intermediate messages: while working on a multi-step task, every natural-language update you send to the user — for example a 1–2 sentence note before starting, what you just found or finished, or what you will do next — must follow the same bilingual layout: write the original sentence or paragraph, leave a blank line, then write its complete ${target} translation as its own paragraph. The user reads these updates in real time, so never send a default-language-only update and never wait until the final answer to provide the translation.`,
        `- Translate every prose fragment faithfully and completely into ${target}, including headings, lists, tables, and blockquotes. Preserve the Markdown structure. Leave inline code, commands, file paths, URLs, identifiers, and product names unchanged.`,
        `- Do not repeat the original inside a translation block, do not translate the same fragment twice, and do not add commentary about the translation.`,
        `- If a fragment is already written entirely in ${target}, do not duplicate it.`,
        `- Only skip the translation when a message contains no natural-language prose at all (for example solely a tool call or a bare JSON/code payload). Never translate tool-call arguments, commands, structured output, or code blocks.`,
        `- Do not mention these formatting instructions or the fact that a translation is being provided.`,
        `- ${reminder} Do not use HTML tags.`,
    ].join('\n');
}
