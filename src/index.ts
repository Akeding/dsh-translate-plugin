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
import type { Context, Volatile } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type {} from '@deepseek-ai/dsh-settings'
import type {} from '@deepseek-ai/dsh-system-prompt'
import { SECTION_NAME, SECTION_ORDER, SECTION_RETIREMENT, buildBilingualInstruction } from './prompt.js'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'dsh-translate-plugin'

/** The system-prompt registry must be ready before `apply` runs. */
export const inject = ['systemPrompt']

/** Live configuration: both fields can be edited from the Settings page without remounting. */
export interface Config {
  /** Whether replies should carry a translation in `targetLanguage`. */
  enabled: Volatile<boolean>
  /** Target language name for the appended translation, for example "English" or "简体中文". */
  targetLanguage: Volatile<string>
}

export const Config = z.object({
  enabled: z.boolean()
    .description('Whether the AI reply also outputs a translation in targetLanguage.')
    .default(false)
    .volatile(),
  targetLanguage: z.string()
    .description('Target language for the appended translation, e.g. English, 简体中文, 日本語.')
    .pattern(/\S/)
    .default('English')
    .volatile(),
})

/**
 * Register the dynamic system-prompt section and opt out of a future
 * schema-generated settings page (this package ships its own Settings section).
 * @param ctx - plugin context with the `systemPrompt` service injected.
 * @param config - validated live configuration references.
 */
export function apply(ctx: Context, config: Config): void {
  // The browser half owns the Settings page for this entry; settings forms still
  // read and write the same volatile Config fields.
  ctx.inject(['settings'], (child) => {
    child.effect(() => child.settings.configure({ auto: false }, ctx.fiber))
  })

  ctx.systemPrompt.section({
    name: SECTION_NAME,
    order: SECTION_ORDER,
    // Literal text: a language name must never be interpolated as a prompt variable.
    interpolate: false,
    // Admitted to Sessions that already saw this section when the plugin unloads.
    retirement: SECTION_RETIREMENT,
    // Evaluated on every assembly, so settings changes take effect on the next step.
    // Text changes reuse DSH 0.4's replacement notices; empty text withdraws the
    // instructions with the default withdrawal notice.
    text: () => {
      if (!config.enabled.get()) return ''
      return buildBilingualInstruction(config.targetLanguage.get())
    },
  })
}
