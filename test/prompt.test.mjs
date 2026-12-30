import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SECTION_NAME,
  SECTION_RETIREMENT,
  SECTION_ORDER,
  buildBilingualInstruction,
  describeLanguage,
  normalizeLanguage,
} from '../lib/prompt.js'

test('section placement is stable and independent', () => {
  assert.equal(SECTION_NAME, 'translate:bilingual-output')
  assert.equal(SECTION_ORDER, 10250)
  assert.ok(SECTION_RETIREMENT.trim().length > 0)
})

test('normalizeLanguage trims and collapses whitespace', () => {
  assert.equal(normalizeLanguage('  简体中文  '), '简体中文')
  assert.equal(normalizeLanguage('Brazilian\n  Portuguese'), 'Brazilian Portuguese')
  assert.equal(normalizeLanguage(' \t '), '')
})

test('describeLanguage adds the English name for non-Latin presets', () => {
  assert.equal(describeLanguage('日本語'), '日本語 (Japanese)')
  assert.equal(describeLanguage('  简体中文 '), '简体中文 (Simplified Chinese)')
  assert.equal(describeLanguage('English'), 'English')
  assert.equal(describeLanguage('Klingon'), 'Klingon')
  assert.equal(describeLanguage('  '), '')
})

test('instruction asks for separate-block original-above-translation output', () => {
  const text = buildBilingualInstruction('日本語')
  assert.match(text, /^## Bilingual reply format \(日本語\)/)
  assert.match(text, /^TARGET TRANSLATION LANGUAGE: 日本語 \(Japanese\)\./m)
  assert.match(text, /Write every translation only in 日本語 \(Japanese\), using its native writing system/)
  assert.match(text, /Never default to English, translate into English, or substitute any other language for 日本語 \(Japanese\)/)
  assert.match(text, /訳文は必ず日本語だけで書いてください。英語で書かないでください。/)
  assert.match(text, /Never emit HTML tags such as `<br>`/)
  assert.match(text, /Never put the original and its translation on the same line or inside the same paragraph/)
  assert.match(text, /Paragraphs:.*complete 日本語 \(Japanese\) version of that paragraph as its own paragraph/)
  assert.match(text, /Headings:.*same heading line/)
  assert.match(text, /Lists:.*same list item/)
  assert.match(text, /Blockquotes:.*blank quoted line/)
  assert.match(text, /Tables: output the original table, leave a blank line/)
  assert.match(text, /never translate or duplicate them/)
  assert.match(text, /already written entirely in 日本語 \(Japanese\), do not duplicate it/)
  assert.match(text, /REMINDER: Every translated block — including progress updates — must be written in 日本語 \(Japanese\) — never in English\./)
  assert.match(text, /Do not use HTML tags\.$/)
  // Progress updates during multi-step tool work must be translated too.
  assert.match(text, /applies to every assistant message that contains natural-language prose/)
  assert.match(text, /including every brief progress update or status note sent before, between, or after tool calls/)
  assert.match(text, /Progress updates and intermediate messages:.*complete 日本語 \(Japanese\) translation as its own paragraph/)
  assert.match(text, /never send a default-language-only update and never wait until the final answer/)
  assert.match(text, /Only skip the translation when a message contains no natural-language prose at all/)
  assert.ok(!text.includes('Brief progress notes next to tool calls may stay in the default language'))
  assert.ok(!text.includes('apply the bilingual layout to answers addressed to the user'))
  // The earlier whole-answer, hard-break, and wrong-language examples must be gone.
  assert.ok(!text.includes('horizontal rule'))
  assert.ok(!text.includes('### 日本語'))
  assert.ok(!text.includes('hard line break'))
  assert.ok(!text.includes('two trailing spaces'))
  assert.ok(!text.includes('trailing backslash'))
  assert.ok(!text.includes('## Styles 风格'))
})

test('English target does not get a contradictory fallback warning', () => {
  const text = buildBilingualInstruction('English')
  assert.match(text, /^## Bilingual reply format \(English\)/)
  assert.match(text, /- Write every translation only in English\./)
  assert.match(text, /REMINDER: Every translated block — including progress updates — must be written in English, in plain Markdown\./)
  assert.match(text, /Progress updates and intermediate messages:.*complete English translation as its own paragraph/)
  assert.ok(!text.includes('Never default to English'))
  assert.ok(!text.includes('never in English'))
  assert.ok(!text.includes('English (English)'))
})

test('language name is inserted literally and normalized', () => {
  const text = buildBilingualInstruction('  Brazilian   Portuguese\n')
  assert.match(text, /^## Bilingual reply format \(Brazilian Portuguese\)/)
  assert.ok(!text.includes('Brazilian   Portuguese'))
  assert.ok(!text.includes('Brazilian Portuguese\n)'))
  assert.match(text, /Write every translation only in Brazilian Portuguese, using its native writing system/)
})

test('an empty language produces no instruction', () => {
  assert.equal(buildBilingualInstruction(''), '')
  assert.equal(buildBilingualInstruction('   '), '')
})
