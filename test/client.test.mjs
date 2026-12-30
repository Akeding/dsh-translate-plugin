import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import vm from 'node:vm'
import React from 'react'
import * as jsxRuntime from 'react/jsx-runtime'
import { renderToStaticMarkup } from 'react-dom/server'

const root = new URL('../', import.meta.url)
const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'))
const clientCode = readFileSync(new URL('lib/client.js', root), 'utf8')
const patchText = readFileSync(new URL('cordis.patch.yml', root), 'utf8')

const LOCALE_IDS = ['de', 'en', 'es', 'fr', 'ja', 'pt', 'ru', 'zh']

class FakeFormModel {
  static instances = []

  constructor(scope, specs) {
    this.scope = scope
    this.specs = specs
    this.disposed = false
    FakeFormModel.instances.push(this)
  }

  shell() {
    return { available: true, writable: true, dirty: false, invalid: false, saving: false, failed: false }
  }

  field(field) {
    return {
      text: field === 'enabled' ? 'false' : 'English',
      overridden: false,
      invalid: false,
    }
  }

  bind(project) {
    this.project = project
    return { getSnapshot: () => project(), subscribe: () => () => {} }
  }

  actions() {
    return {
      edit: (field, text) => { this.edited = [field, text] },
      resetField: (field) => { this.reset = field },
      save: () => { this.saved = true },
      discard: () => { this.discarded = true },
    }
  }

  dispose() {
    this.disposed = true
  }
}

const primitives = {
  SettingsFormModel: FakeFormModel,
  SettingsForm: props => React.createElement(
    'section',
    {
      'data-stub': 'settings-form',
      'data-available': String(props.state.available),
      'data-writable': String(props.state.writable),
    },
    props.state.available
      ? [
        React.createElement('button', {
          key: 'save',
          'data-stub': 'save',
          disabled: !props.state.dirty || props.state.invalid || props.state.saving,
        }, props.state.saving ? props.labels.saving : props.labels.save),
        React.createElement('span', { key: 'failed' }, props.state.failed ? props.labels.saveFailed : ''),
        React.createElement('span', { key: 'readonly' }, props.state.writable ? '' : props.labels.readOnly),
        props.children,
      ]
      : React.createElement('p', null, props.labels.unavailable),
  ),
  Switch: props => React.createElement('button', {
    'data-stub': 'switch',
    type: 'button',
    role: 'switch',
    'aria-checked': String(props.checked),
    'aria-label': props.label,
    disabled: props.disabled,
    onClick: () => { props.onChange(!props.checked) },
  }),
}

function loadClientBundle() {
  const registrations = []
  const styles = []
  const requested = []
  const document = {
    createElement(tag) {
      return {
        tagName: tag,
        textContent: '',
        dataset: {},
        removed: false,
        remove() { this.removed = true },
      }
    },
    head: {
      append(node) { styles.push(node) },
    },
  }
  const sandbox = {
    window: { __ModuleLoader__: { load: registration => registrations.push(registration) } },
    document,
  }
  vm.createContext(sandbox)
  vm.runInContext(clientCode, sandbox)
  assert.equal(registrations.length, 1, 'bundle registers exactly one module')
  const [registration] = registrations
  const module = registration.factory((id) => {
    requested.push(id)
    if (id === 'react') return React
    if (id === 'react/jsx-runtime') return jsxRuntime
    if (id === '@deepseek-ai/dsh-client-ui-primitives/client') return primitives
    throw new Error(`unexpected require: ${id}`)
  })
  return { registration, module, styles, requested }
}

function createFakeContext() {
  FakeFormModel.instances = []
  const effects = []
  const localeRegistrations = []
  const slotRegistrations = []
  const whileServedCalls = []
  const fakeForm = { __fakeForm: true }
  const fakeCtx = {
    effect(fn, label) {
      const disposer = fn()
      effects.push({ label, disposer })
      return () => {}
    },
    locale: {
      register(ns, dicts) {
        localeRegistrations.push({ ns, dicts })
        return () => {}
      },
      bind(ns) {
        assert.equal(ns, 'settings.translate')
        return (key, params) => {
          let text = localeRegistrations[0]?.dicts.zh[key] ?? key
          if (params !== undefined) {
            for (const [name, value] of Object.entries(params)) text = text.replaceAll(`{${name}}`, String(value))
          }
          return text
        }
      },
    },
    configForms: {
      get(ns) {
        assert.equal(ns, 'dsh-translate')
        return fakeForm
      },
      whileServed(namespaces, register) {
        whileServedCalls.push(namespaces)
        return register(new Set(namespaces))
      },
    },
    slots: {
      inject(name, callback) {
        assert.equal(name, 'settings.section')
        return callback()
      },
      register(options, component) {
        slotRegistrations.push({ options, component })
        return () => {}
      },
    },
  }
  return { fakeCtx, effects, localeRegistrations, slotRegistrations, whileServedCalls, fakeForm }
}

function zhTranslator(dicts) {
  return (key, params) => {
    let text = dicts.zh[key] ?? key
    if (params !== undefined) {
      for (const [name, value] of Object.entries(params)) text = text.replaceAll(`{${name}}`, String(value))
    }
    return text
  }
}

test('bundle is a lazy-CJS factory using only baseline client modules', () => {
  const { registration, requested } = loadClientBundle()
  assert.equal(registration.id, pkg.name)
  assert.equal(typeof registration.factory, 'function')
  assert.ok(clientCode.startsWith(`window.__ModuleLoader__.load({id:${JSON.stringify(pkg.name)},factory:require=>{`))
  assert.deepEqual([...new Set(requested)].sort(), [
    '@deepseek-ai/dsh-client-ui-primitives/client',
    'react',
    'react/jsx-runtime',
  ])
})

test('apply registers dictionaries, styles, form and the Settings section', () => {
  const { module, styles } = loadClientBundle()
  assert.deepEqual(Array.from(module.inject), ['slots', 'locale', 'configForms'])
  assert.equal(module.NAMESPACE, 'dsh-translate')

  const { fakeCtx, effects, localeRegistrations, slotRegistrations, whileServedCalls, fakeForm } = createFakeContext()
  module.apply(fakeCtx)

  // Dictionaries: all built-in locales with an identical, complete key set.
  assert.equal(localeRegistrations.length, 1)
  const [{ ns, dicts }] = localeRegistrations
  assert.equal(ns, 'settings.translate')
  assert.deepEqual(Object.keys(dicts).sort(), LOCALE_IDS)
  const zhKeys = Object.keys(dicts.zh).sort()
  for (const locale of LOCALE_IDS) {
    assert.deepEqual(Object.keys(dicts[locale]).sort(), zhKeys, `${locale} dictionary key parity`)
    for (const key of zhKeys) assert.equal(typeof dicts[locale][key], 'string')
  }
  assert.equal(dicts.zh.nav, '翻译')
  assert.equal(dicts.en.nav, 'Translation')
  assert.equal(dicts.zh.title, 'AI 翻译输出')
  assert.ok(dicts.zh.languageHint.includes('下拉列表'))
  assert.ok(dicts.zh.useCustom.includes('{language}'))
  assert.ok(dicts.en.useCustom.includes('{language}'))

  // Styles are injected once and removed by their disposer.
  assert.equal(styles.length, 1)
  assert.match(styles[0].textContent, /\.dsh-translate-section/)
  assert.match(styles[0].textContent, /\.dsh-translate-list/)
  const styleEffect = effects.find(entry => entry.label === 'dsh-translate: styles')
  assert.ok(styleEffect)
  styleEffect.disposer()
  assert.equal(styles[0].removed, true)

  // Form scope and section registration follow the served namespace.
  assert.deepEqual(whileServedCalls.map(call => Array.from(call)), [['dsh-translate']])
  assert.equal(slotRegistrations.length, 1)
  const [{ options, component }] = slotRegistrations
  assert.equal(options.name, 'settings.section')
  assert.equal(options.id, 'translate')
  assert.equal(options.order, 20)
  assert.equal(options.locale, 'settings.translate')
  assert.equal(options.label(), '翻译')
  assert.equal(component, module.TranslateSection)

  const face = options.inject()
  assert.equal(typeof face.edit, 'function')
  assert.equal(typeof face.resetField, 'function')
  assert.equal(typeof face.save, 'function')
  assert.equal(typeof face.discard, 'function')
  assert.ok(face.hooks.translateCard)
  assert.equal(typeof face.hooks.translateCard.getSnapshot, 'function')

  // The controller used the shared form scope and translates values through specs.
  const model = FakeFormModel.instances[0]
  assert.equal(model.scope, fakeForm)
  const [enabledSpec, languageSpec] = model.specs
  assert.equal(enabledSpec.field, 'enabled')
  assert.equal(enabledSpec.format(true), 'true')
  assert.equal(enabledSpec.format(false), 'false')
  assert.deepEqual({ ...enabledSpec.parse('true') }, { kind: 'set', value: true })
  assert.deepEqual({ ...enabledSpec.parse('false') }, { kind: 'set', value: false })
  assert.equal(languageSpec.field, 'targetLanguage')
  assert.equal(languageSpec.format('日本語'), '日本語')
  assert.equal(languageSpec.format(undefined), '')
  assert.deepEqual({ ...languageSpec.parse('  日本語  ') }, { kind: 'set', value: '日本語' })
  assert.deepEqual({ ...languageSpec.parse('   ') }, { kind: 'clear' })

  // Disposal wires through.
  const controllerEffect = effects.find(entry => entry.label === 'dsh-translate: form subscription')
  controllerEffect.disposer()
  assert.equal(model.disposed, true)
})

test('language presets filter by native name, English alias, and code', () => {
  const { module } = loadClientBundle()
  const values = query => module.filterLanguageOptions(query).map(option => option.value)
  assert.ok(module.LANGUAGE_PRESETS.length >= 12)
  assert.ok(values('').includes('English'))
  assert.ok(values('').includes('日本語'))
  assert.deepEqual(Array.from(values('jap')), ['日本語'])
  assert.deepEqual(Array.from(values('Japanese')), ['日本語'])
  assert.deepEqual(Array.from(values('ZH-TW')), ['繁體中文'])
  assert.deepEqual(Array.from(values('中文')), ['简体中文', '繁體中文'])
  assert.ok(values('english').includes('English'))
  assert.deepEqual(Array.from(module.filterLanguageOptions('zzzzz')), [])
})

test('combobox entries include presets and a custom typed value', () => {
  const { module } = loadClientBundle()
  const all = module.buildComboboxEntries(false, 'English')
  assert.equal(all.length, module.LANGUAGE_PRESETS.length)
  assert.ok(all.every(entry => entry.custom === false))

  const custom = module.buildComboboxEntries(false, 'Klingon')
  assert.equal(custom.length, module.LANGUAGE_PRESETS.length + 1)
  assert.deepEqual({ ...custom.at(-1) }, { value: 'Klingon', custom: true })

  const filtered = module.buildComboboxEntries(true, 'jap')
  assert.deepEqual(Array.from(filtered, entry => ({ ...entry })), [
    { value: '日本語', custom: false },
    { value: 'jap', custom: true },
  ])

  // A typed English alias matches the preset and still allows keeping the typed name as custom.
  const alias = module.buildComboboxEntries(true, 'Japanese')
  assert.ok(alias.some(entry => entry.value === '日本語' && entry.custom === false))
  assert.ok(alias.some(entry => entry.value === 'Japanese' && entry.custom === true))

  // Case-insensitive exact preset value match suppresses the custom row.
  const exact = module.buildComboboxEntries(true, '日本語')
  assert.deepEqual(Array.from(exact, entry => ({ ...entry })), [{ value: '日本語', custom: false }])

  const blank = module.buildComboboxEntries(true, '   ')
  assert.equal(blank.length, module.LANGUAGE_PRESETS.length)
  assert.ok(blank.every(entry => entry.custom === false))
})

test('TranslateSection renders the staged form with an editable language combobox', () => {
  const { module } = loadClientBundle()
  const { fakeCtx, localeRegistrations } = createFakeContext()
  module.apply(fakeCtx)
  const t = zhTranslator(localeRegistrations[0].dicts)

  const actions = []
  const state = {
    available: true,
    writable: true,
    dirty: true,
    invalid: false,
    saving: false,
    failed: false,
    enabled: { text: 'true', overridden: true, invalid: false },
    targetLanguage: { text: '日本語', overridden: true, invalid: false },
  }
  const html = renderToStaticMarkup(React.createElement(module.TranslateSection, {
    t,
    useTranslateCard: selector => selector(state),
    edit: (field, text) => actions.push(['edit', field, text]),
    resetField: field => actions.push(['reset', field]),
    save: () => actions.push(['save']),
    discard: () => actions.push(['discard']),
  }))

  assert.ok(html.includes('AI 翻译输出'))
  assert.ok(html.includes('开启翻译输出'))
  assert.ok(html.includes('翻译语言'))
  assert.ok(html.includes('已自定义'))
  assert.ok(html.includes('恢复默认'))
  assert.ok(html.includes(t('languageHint')))
  assert.ok(html.includes('保存'))
  assert.match(html, /<button[^>]*role="switch"[^>]*aria-checked="true"/)
  assert.match(html, /<input[^>]*id="dsh-translate-language"/)
  assert.match(html, /<input[^>]*role="combobox"/)
  assert.match(html, /<input[^>]*aria-expanded="false"/)
  assert.match(html, /<input[^>]*value="日本語"/)
  assert.match(html, /<input[^>]*placeholder="例如：简体中文 \/ English \/ 日本語"/)
  assert.match(html, /aria-haspopup="listbox"/)
  // Closed dropdown: no listbox and no options in the initial markup.
  assert.ok(!html.includes('role="listbox"'))
  assert.ok(!html.includes('role="option"'))
})

test('TranslateSection shows invalid and read-only states', () => {
  const { module } = loadClientBundle()
  const { fakeCtx, localeRegistrations } = createFakeContext()
  module.apply(fakeCtx)
  const t = zhTranslator(localeRegistrations[0].dicts)

  const state = {
    available: true,
    writable: false,
    dirty: false,
    invalid: false,
    saving: false,
    failed: true,
    enabled: { text: 'false', overridden: false, invalid: false },
    targetLanguage: { text: '', overridden: false, invalid: true },
  }
  const html = renderToStaticMarkup(React.createElement(module.TranslateSection, {
    t,
    useTranslateCard: selector => selector(state),
    edit() {},
    resetField() {},
    save() {},
    discard() {},
  }))

  assert.match(html, /<input[^>]*disabled=""/)
  assert.match(html, /<input[^>]*aria-invalid="true"/)
  assert.ok(html.includes(t('invalidLanguage')))
  assert.ok(html.includes(t('readOnly')))
  assert.ok(html.includes(t('saveFailed')))
  assert.match(html, /<button[^>]*role="switch"[^>]*disabled=""/)
  // No overridden state -> no badge or reset control.
  assert.ok(!html.includes('已自定义'))
  assert.ok(!html.includes('恢复默认'))
})

test('manifest, bundle and patch stay consistent', () => {
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.exports['./client'], './lib/client.js')
  assert.ok(existsSync(new URL('lib/index.js', root)))
  assert.ok(existsSync(new URL('lib/client.js', root)))
  assert.match(patchText, /id:\s*dsh-translate\b/)
  assert.match(patchText, new RegExp(`name:\\s*['"]?${pkg.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]?`))
  const { module } = loadClientBundle()
  assert.equal(module.NAMESPACE, 'dsh-translate')

  for (const locale of ['zh', 'en']) {
    const meta = JSON.parse(readFileSync(new URL(`locale/${locale}.json`, root), 'utf8'))
    assert.equal(typeof meta.meta.title, 'string')
    assert.equal(typeof meta.meta.description, 'string')
    assert.ok(meta.meta.title.length > 0)
    assert.ok(meta.meta.description.length > 0)
  }
})
