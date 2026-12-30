import test from 'node:test'
import assert from 'node:assert/strict'
import { Context } from '@deepseek-ai/cordis'
import { updateVolatile } from '@deepseek-ai/cosmokit'
import SystemPrompt, { renderPrompt } from '@deepseek-ai/dsh-system-prompt'
import * as plugin from '../lib/index.js'
import { SECTION_NAME, SECTION_ORDER, SECTION_RETIREMENT, buildBilingualInstruction } from '../lib/prompt.js'

/** DSH 0.4's SystemPrompt service registers one session projection during init. */
async function createSystemPromptContext() {
  const ctx = new Context()
  ctx.provide('sessionProjections', {
    async register() {
      return {
        stateOf: () => ({ sections: [], complete: false, needsRebuild: false }),
      }
    },
  })
  await ctx.plugin(SystemPrompt, {})
  assert.ok(ctx.systemPrompt, 'SystemPrompt service activated')
  return ctx
}

test('Config schema provides live defaults and rejects invalid values', () => {
  const defaults = plugin.Config({})
  assert.equal(defaults.enabled.get(), false)
  assert.equal(defaults.targetLanguage.get(), 'English')

  const configured = plugin.Config({ enabled: true, targetLanguage: '日本語' })
  assert.equal(configured.enabled.get(), true)
  assert.equal(configured.targetLanguage.get(), '日本語')

  assert.throws(() => plugin.Config({ targetLanguage: '   ' }), /targetLanguage/)
  assert.throws(() => plugin.Config({ enabled: 'yes' }))
})

test('apply registers one live section and opts out of auto-generated pages', () => {
  const config = plugin.Config({ enabled: false, targetLanguage: 'English' })
  const sections = []
  const configured = []
  const fakeCtx = {
    fiber: { marker: 'owner-fiber' },
    inject(names, callback) {
      assert.deepEqual(names, ['settings'])
      callback({
        effect(fn) { fn() },
        settings: {
          configure(policy, owner) {
            configured.push({ policy, owner })
            return () => {}
          },
        },
      })
    },
    systemPrompt: {
      section(section) {
        sections.push(section)
        return () => {}
      },
    },
  }

  plugin.apply(fakeCtx, config)

  assert.deepEqual(configured, [{ policy: { auto: false }, owner: fakeCtx.fiber }])
  assert.equal(sections.length, 1)
  const [section] = sections
  assert.equal(section.name, SECTION_NAME)
  assert.equal(section.order, SECTION_ORDER)
  assert.equal(section.interpolate, false)
  assert.equal(section.retirement, SECTION_RETIREMENT)
  assert.ok(section.retirement.trim().length > 0)
  assert.equal(section.replacement, undefined)
  assert.equal(section.text(), '')

  // The Loader commits volatile-only edits by copying into the running refs.
  updateVolatile(config.enabled, plugin.Config({ enabled: true }).enabled)
  assert.equal(section.text(), buildBilingualInstruction('English'))

  updateVolatile(config.targetLanguage, plugin.Config({ targetLanguage: '简体中文' }).targetLanguage)
  assert.equal(section.text(), buildBilingualInstruction('简体中文'))
  assert.match(section.text(), /^## Bilingual reply format \(简体中文\)/)

  updateVolatile(config.enabled, plugin.Config({ enabled: false }).enabled)
  assert.equal(section.text(), '')
})

test('Cordis integration assembles the instruction and cleans up on dispose', async () => {
  const ctx = await createSystemPromptContext()
  const fiber = await ctx.plugin(plugin, { enabled: true, targetLanguage: '日本語' })

  const assembly = await ctx.systemPrompt.assemble()
  const section = assembly.sections.find(entry => entry.name === SECTION_NAME)
  assert.ok(section, 'registered section is assembled')
  assert.equal(section.text, buildBilingualInstruction('日本語'))
  assert.equal(section.interpolate, false)
  assert.deepEqual(
    assembly.sections.map(entry => entry.name),
    ['harness:identity', 'deployment:persona-prefix', 'deployment:persona-suffix', SECTION_NAME],
  )
  assert.ok(renderPrompt(assembly).includes('## Bilingual reply format (日本語)'))

  await fiber.dispose()
  const after = await ctx.systemPrompt.assemble()
  assert.equal(after.sections.some(entry => entry.name === SECTION_NAME), false)
  assert.ok(!renderPrompt(after).includes('Bilingual reply format'))
  await ctx.fiber.dispose()
})

test('disabled plugin contributes no prompt text', async () => {
  const ctx = await createSystemPromptContext()
  await ctx.plugin(plugin, { enabled: false, targetLanguage: '日本語' })

  const assembly = await ctx.systemPrompt.assemble()
  const section = assembly.sections.find(entry => entry.name === SECTION_NAME)
  assert.equal(section?.text, '')
  assert.ok(!renderPrompt(assembly).includes('Bilingual reply format'))
  await ctx.fiber.dispose()
})
