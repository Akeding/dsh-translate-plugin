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
export declare const SECTION_NAME = "translate:bilingual-output";
/**
 * Placement after every built-in prompt section (including the deployment
 * persona suffix at 10200) so the format and target-language instruction is the
 * last block the model reads before the conversation.
 */
export declare const SECTION_ORDER = 10250;
/**
 * Retirement notice for Sessions that admitted the section before the plugin
 * was unloaded. DSH 0.4 turns this into a system update so the model stops
 * using the bilingual format instead of following its last remembered copy.
 */
export declare const SECTION_RETIREMENT = "The bilingual reply instructions no longer apply; respond only in the language the user uses.";
/** Collapse whitespace so a multi-line or padded language name stays a single phrase. */
export declare function normalizeLanguage(language: string): string;
/**
 * Describe a configured language for the model: keep the user's name and add
 * its English name when known, so non-Latin names such as 日本語 are
 * unambiguous to the model.
 * @param language - configured target language name.
 * @returns the normalized name, plus `(English name)` when it differs.
 */
export declare function describeLanguage(language: string): string;
/**
 * Build the system-prompt section asking for a bilingual reply whose original
 * and translation are separate Markdown blocks (distinct paragraphs, never a
 * soft line break inside one paragraph); headings keep both languages on the
 * same heading line.
 * @param language - target language name configured by the user (for example "English" or "日本語").
 * @returns the section text, or an empty string when no language is configured.
 */
export declare function buildBilingualInstruction(language: string): string;
