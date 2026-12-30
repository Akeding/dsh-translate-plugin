/**
 * Host half of the DSH translation plugin.
 *
 * Two live (volatile) Config fields — `enabled` and `targetLanguage` — are
 * edited from the Settings page and read through `.get()` at every prompt
 * assembly. The plugin contributes one system-prompt section whose text is
 * derived from those fields: empty while disabled, the bilingual-reply
 * instruction while enabled. No second model call or stream rewrite is needed,
 * so the translation appears in the same streamed reply.
 */
import type { Context, Volatile } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
/** Cordis plugin name used by loader diagnostics. */
export declare const name = "dsh-translate-plugin";
/** The system-prompt registry must be ready before `apply` runs. */
export declare const inject: string[];
/** Live configuration: both fields can be edited from the Settings page without remounting. */
export interface Config {
    /** Whether replies should carry a translation in `targetLanguage`. */
    enabled: Volatile<boolean>;
    /** Target language name for the appended translation, for example "English" or "简体中文". */
    targetLanguage: Volatile<string>;
}
export declare const Config: z<Schemastery.ObjectS<NoInfer<{
    enabled: z<boolean, boolean, "volatile-defined">;
    targetLanguage: z<string, string, "volatile-defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    enabled: z<boolean, boolean, "volatile-defined">;
    targetLanguage: z<string, string, "volatile-defined">;
}>>, "plain">;
/**
 * Register the dynamic system-prompt section and opt out of a future
 * schema-generated settings page (this package ships its own Settings section).
 * @param ctx - plugin context with the `systemPrompt` service injected.
 * @param config - validated live configuration references.
 */
export declare function apply(ctx: Context, config: Config): void;
