/**
 * Browser half of the translation plugin: a Settings section with the enable
 * toggle and the translation language.
 *
 * The controls stage changes in the shared settings form model and write the
 * plugin's live Config fields (`enabled`, `targetLanguage`) through the
 * `configForms` service. The language control is an editable dropdown: users
 * can type any language name or pick one of the presets, filtering them while
 * typing.
 */
import { useEffect, useId, useRef, useState } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client'
import {
  SettingsForm,
  SettingsFormModel,
  Switch,
  type SettingsFieldSpec,
  type SettingsFieldState,
  type SettingsFormActions,
  type SettingsFormScope,
  type SettingsFormShell,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'

/** Settings namespace: must equal the Loader row id in cordis.patch.yml. */
export const NAMESPACE = 'dsh-translate'

/** Locale dictionary namespace owned by this plugin. */
const NS = 'settings.translate'

/** Section id inside the Settings navigation. */
const SECTION_ID = 'translate'

/** Navigation position: after the built-in General (0), Models (10) and Plugins (15) sections. */
const SECTION_ORDER = 20

/** Values of the plugin's volatile Config fields as projected to the browser. */
export interface TranslateSettings {
  enabled?: boolean
  targetLanguage?: string
}

const zh = {
  nav: '翻译',
  title: 'AI 翻译输出',
  intro: '开启后，AI 的每条回答都会逐段对照输出：上方是默认语言原文，下方是设置语言的翻译。',
  enabledLabel: '开启翻译输出',
  enabledDescription: '回答中的每个段落、列表项都会先写原文，紧接着在下方给出所选语言的译文；关闭后只输出默认语言。',
  languageLabel: '翻译语言',
  languageHint: '可直接输入语言名称，也可点击右侧箭头或输入筛选后从下拉列表选择。留空并保存会恢复默认值（English）。',
  languagePlaceholder: '例如：简体中文 / English / 日本語',
  overridden: '已自定义',
  reset: '恢复默认',
  invalidLanguage: '请输入语言名称',
  useCustom: '使用 “{language}”',
  save: '保存',
  saving: '保存中…',
  saveFailed: '部署未接受这些值，尚未保存，请修改后重试。',
  readOnly: '当前部署的设置是只读的。',
  unavailable: '翻译插件的设置当前不可用。',
}

export type TranslateLocaleKey = keyof typeof zh

const en: Record<TranslateLocaleKey, string> = {
  nav: 'Translation',
  title: 'AI translation output',
  intro: 'When enabled, every AI reply is bilingual piece by piece: the original answer in the default language on top, with its translation in the configured language directly below each fragment.',
  enabledLabel: 'Enable translated output',
  enabledDescription: 'Each paragraph, list item, and heading keeps the original text first and places its translation in the selected language immediately beneath it. When off, replies stay in the default language only.',
  languageLabel: 'Translation language',
  languageHint: 'Type a language name, or click the arrow / type to filter and pick from the list. Clear the field and save to restore the default (English).',
  languagePlaceholder: 'e.g. English / 简体中文 / 日本語',
  overridden: 'Customized',
  reset: 'Reset to default',
  invalidLanguage: 'Enter a language name',
  useCustom: 'Use “{language}”',
  save: 'Save',
  saving: 'Saving…',
  saveFailed: 'The deployment did not accept these values; nothing was saved.',
  readOnly: 'This deployment stores settings read-only.',
  unavailable: 'Translation settings are currently unavailable.',
}

const ja: Record<TranslateLocaleKey, string> = {
  nav: '翻訳',
  title: 'AI 翻訳出力',
  intro: '有効にすると、AI の各回答は元の言語に加えて、設定した言語の完全な翻訳も出力します。',
  enabledLabel: '翻訳出力を有効にする',
  enabledDescription: '各回答の末尾に、選択した言語の翻訳を追加します。オフにすると元の言語のみ出力します。',
  languageLabel: '翻訳先の言語',
  languageHint: '言語名を直接入力するか、右側の矢印をクリックするか入力で絞り込んで一覧から選択できます。空にして保存すると既定値（English）に戻ります。',
  languagePlaceholder: '例：English / 简体中文 / 日本語',
  overridden: 'カスタム',
  reset: '既定に戻す',
  invalidLanguage: '言語名を入力してください',
  useCustom: '「{language}」を使用',
  save: '保存',
  saving: '保存中…',
  saveFailed: 'この設定値は受け付けられませんでした。保存されていません。',
  readOnly: 'このデプロイの設定は読み取り専用です。',
  unavailable: '翻訳プラグインの設定は現在利用できません。',
}

const es: Record<TranslateLocaleKey, string> = {
  nav: 'Traducción',
  title: 'Salida traducida de la IA',
  intro: 'Cuando está activado, cada respuesta de la IA incluye la respuesta original y una traducción completa al idioma configurado.',
  enabledLabel: 'Activar salida traducida',
  enabledDescription: 'Cada respuesta añade una traducción al idioma seleccionado después del texto original. Desactivado, solo se responde en el idioma predeterminado.',
  languageLabel: 'Idioma de traducción',
  languageHint: 'Escribe el nombre del idioma o haz clic en la flecha o escribe para filtrar y elegir de la lista. Vacía el campo y guarda para restaurar el valor predeterminado (English).',
  languagePlaceholder: 'p. ej. English / 简体中文 / 日本語',
  overridden: 'Personalizado',
  reset: 'Restablecer valor predeterminado',
  invalidLanguage: 'Introduce un nombre de idioma',
  useCustom: 'Usar «{language}»',
  save: 'Guardar',
  saving: 'Guardando…',
  saveFailed: 'La implementación no aceptó estos valores; no se guardó nada.',
  readOnly: 'Esta implementación almacena la configuración en modo de solo lectura.',
  unavailable: 'La configuración de traducción no está disponible en este momento.',
}

const fr: Record<TranslateLocaleKey, string> = {
  nav: 'Traduction',
  title: 'Sortie traduite de l’IA',
  intro: 'Une fois activé, chaque réponse de l’IA inclut la réponse originale et une traduction complète dans la langue configurée.',
  enabledLabel: 'Activer la sortie traduite',
  enabledDescription: 'Chaque réponse ajoute une traduction dans la langue choisie après le texte original. Désactivé, la réponse reste dans la langue par défaut.',
  languageLabel: 'Langue de traduction',
  languageHint: 'Saisissez le nom de la langue, ou cliquez sur la flèche / tapez pour filtrer et choisir dans la liste. Videz le champ et enregistrez pour revenir à la valeur par défaut (English).',
  languagePlaceholder: 'ex. English / 简体中文 / 日本語',
  overridden: 'Personnalisé',
  reset: 'Rétablir la valeur par défaut',
  invalidLanguage: 'Saisissez un nom de langue',
  useCustom: 'Utiliser « {language} »',
  save: 'Enregistrer',
  saving: 'Enregistrement…',
  saveFailed: 'Le déploiement n’a pas accepté ces valeurs ; rien n’a été enregistré.',
  readOnly: 'Ce déploiement stocke les paramètres en lecture seule.',
  unavailable: 'Les paramètres de traduction ne sont pas disponibles pour le moment.',
}

const de: Record<TranslateLocaleKey, string> = {
  nav: 'Übersetzung',
  title: 'KI-Übersetzungsausgabe',
  intro: 'Wenn aktiviert, enthält jede KI-Antwort die ursprüngliche Antwort und eine vollständige Übersetzung in die konfigurierte Sprache.',
  enabledLabel: 'Übersetzte Ausgabe aktivieren',
  enabledDescription: 'Jede Antwort hängt eine Übersetzung in die gewählte Sprache an den Originaltext an. Deaktiviert bleibt die Antwort nur in der Standardsprache.',
  languageLabel: 'Übersetzungssprache',
  languageHint: 'Sprachnamen eingeben oder auf den Pfeil klicken bzw. tippen, um zu filtern und aus der Liste zu wählen. Feld leeren und speichern, um den Standardwert (English) wiederherzustellen.',
  languagePlaceholder: 'z. B. English / 简体中文 / 日本語',
  overridden: 'Angepasst',
  reset: 'Auf Standard zurücksetzen',
  invalidLanguage: 'Bitte einen Sprachnamen eingeben',
  useCustom: '„{language}“ verwenden',
  save: 'Speichern',
  saving: 'Speichern…',
  saveFailed: 'Die Bereitstellung hat diese Werte nicht akzeptiert; nichts wurde gespeichert.',
  readOnly: 'Diese Bereitstellung speichert Einstellungen schreibgeschützt.',
  unavailable: 'Die Übersetzungseinstellungen sind derzeit nicht verfügbar.',
}

const ru: Record<TranslateLocaleKey, string> = {
  nav: 'Перевод',
  title: 'Перевод ответов ИИ',
  intro: 'Если включено, каждый ответ ИИ содержит исходный ответ и полный перевод на выбранный язык.',
  enabledLabel: 'Включить перевод ответов',
  enabledDescription: 'К каждому ответу после исходного текста добавляется перевод на выбранный язык. Если выключено, ответ выводится только на языке по умолчанию.',
  languageLabel: 'Язык перевода',
  languageHint: 'Введите название языка или нажмите стрелку / начните печатать, чтобы отфильтровать и выбрать из списка. Очистите поле и сохраните, чтобы восстановить значение по умолчанию (English).',
  languagePlaceholder: 'например, English / 简体中文 / 日本語',
  overridden: 'Изменено',
  reset: 'Сбросить по умолчанию',
  invalidLanguage: 'Введите название языка',
  useCustom: 'Использовать «{language}»',
  save: 'Сохранить',
  saving: 'Сохранение…',
  saveFailed: 'Развёртывание не приняло эти значения; ничего не сохранено.',
  readOnly: 'В этом развёртывании настройки доступны только для чтения.',
  unavailable: 'Настройки перевода сейчас недоступны.',
}

const pt: Record<TranslateLocaleKey, string> = {
  nav: 'Tradução',
  title: 'Saída traduzida da IA',
  intro: 'Quando ativado, cada resposta da IA inclui a resposta original e uma tradução completa no idioma configurado.',
  enabledLabel: 'Ativar saída traduzida',
  enabledDescription: 'Cada resposta acrescenta uma tradução no idioma escolhido após o texto original. Desativado, responde apenas no idioma padrão.',
  languageLabel: 'Idioma da tradução',
  languageHint: 'Digite o nome do idioma ou clique na seta / digite para filtrar e escolher na lista. Limpe o campo e salve para restaurar o padrão (English).',
  languagePlaceholder: 'ex.: English / 简体中文 / 日本語',
  overridden: 'Personalizado',
  reset: 'Restaurar padrão',
  invalidLanguage: 'Informe o nome do idioma',
  useCustom: 'Usar “{language}”',
  save: 'Salvar',
  saving: 'Salvando…',
  saveFailed: 'A implantação não aceitou estes valores; nada foi salvo.',
  readOnly: 'Esta implantação armazena as configurações como somente leitura.',
  unavailable: 'As configurações de tradução não estão disponíveis no momento.',
}

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** Translation settings section copy. */
    'settings.translate': TranslateLocaleKey
  }
}

/** One selectable preset language; `value` is also the prompt-facing language name. */
export interface LanguageOption {
  /** Language name stored in `targetLanguage` and given to the model. */
  readonly value: string
  /** Additional English names and language codes accepted when filtering. */
  readonly keywords: readonly string[]
}

/** Common preset languages offered by the editable dropdown. */
export const LANGUAGE_PRESETS: readonly LanguageOption[] = [
  { value: 'English', keywords: ['en'] },
  { value: '简体中文', keywords: ['Chinese Simplified', 'Simplified Chinese', 'zh-CN', 'zh'] },
  { value: '繁體中文', keywords: ['Chinese Traditional', 'Traditional Chinese', 'zh-TW', 'zh-Hant'] },
  { value: '日本語', keywords: ['Japanese', 'ja', 'jp'] },
  { value: '한국어', keywords: ['Korean', 'ko', 'kr'] },
  { value: 'Español', keywords: ['Spanish', 'es'] },
  { value: 'Français', keywords: ['French', 'fr'] },
  { value: 'Deutsch', keywords: ['German', 'de'] },
  { value: 'Italiano', keywords: ['Italian', 'it'] },
  { value: 'Português', keywords: ['Portuguese', 'pt'] },
  { value: 'Русский', keywords: ['Russian', 'ru'] },
  { value: 'العربية', keywords: ['Arabic', 'ar'] },
  { value: 'Tiếng Việt', keywords: ['Vietnamese', 'vi'] },
  { value: 'ไทย', keywords: ['Thai', 'th'] },
  { value: 'Türkçe', keywords: ['Turkish', 'tr'] },
  { value: 'Bahasa Indonesia', keywords: ['Indonesian', 'id'] },
]

/** One dropdown row: a preset language or the typed custom value. */
export interface ComboboxEntry {
  readonly value: string
  readonly custom: boolean
}

/**
 * Filter preset languages by a typed query (label, English name, or code).
 * @param query - text typed by the user.
 * @returns presets matching the query; all presets when the query is blank.
 */
export function filterLanguageOptions(query: string): readonly LanguageOption[] {
  const q = query.trim().toLowerCase()
  if (q === '') return LANGUAGE_PRESETS
  return LANGUAGE_PRESETS.filter(option => option.value.toLowerCase().includes(q)
    || option.keywords.some(keyword => keyword.toLowerCase().includes(q)))
}

/**
 * Build the dropdown rows for the current input state.
 * @param filtering - whether the list is filtered by the current text (typing) or shows every preset.
 * @param text - current draft text.
 * @returns matching preset rows, plus a custom-value row when the text is not a preset.
 */
export function buildComboboxEntries(filtering: boolean, text: string): ComboboxEntry[] {
  const trimmed = text.trim()
  const options = filtering ? filterLanguageOptions(text) : LANGUAGE_PRESETS
  const entries: ComboboxEntry[] = options.map(option => ({ value: option.value, custom: false }))
  const lower = trimmed.toLowerCase()
  if (trimmed.length > 0 && !LANGUAGE_PRESETS.some(option => option.value.toLowerCase() === lower)) {
    entries.push({ value: trimmed, custom: true })
  }
  return entries
}

/** Staged state of the translation card rendered in the section. */
export interface TranslateCardState extends SettingsFormShell {
  /** Current toggle draft (`'true'` / `'false'`). */
  enabled: SettingsFieldState
  /** Current language draft. */
  targetLanguage: SettingsFieldState
}

/** Injected face of the settings section component. */
export interface TranslateCardFace extends SettingsFormActions {
  hooks: {
    /** Staged form snapshot bound by the renderer as `useTranslateCard`. */
    translateCard: SnapshotStore<TranslateCardState>
  }
}

/** Props the renderer binds for the translation section. */
export type TranslateSectionProps =
  PropsRuntime<'settings.section'>
  & PropsLocale<'settings.translate'>
  & InjectFace<TranslateCardFace>

/** Boolean field staged as `'true'` / `'false'` draft text. */
const enabledField: SettingsFieldSpec = {
  field: 'enabled',
  format: value => value === true ? 'true' : 'false',
  parse: text => ({ kind: 'set', value: text === 'true' }),
}

/** Free-text language field; trimming keeps Host validation and prompts clean. */
const languageField: SettingsFieldSpec = {
  field: 'targetLanguage',
  format: value => typeof value === 'string' ? value : '',
  parse: (text) => {
    const trimmed = text.trim()
    return trimmed === '' ? { kind: 'clear' } : { kind: 'set', value: trimmed }
  },
}

/** Bridges the plugin's volatile Config form onto the staged settings card. */
export class TranslateCardController {
  private readonly form: SettingsFormModel<TranslateSettings>
  private readonly store: SnapshotStore<TranslateCardState>

  /** @param scope - shared configuration form of this plugin's Loader entry. */
  constructor(scope: SettingsFormScope<TranslateSettings>) {
    this.form = new SettingsFormModel(scope, [enabledField, languageField])
    this.store = this.form.bind(() => ({
      ...this.form.shell(),
      enabled: this.form.field('enabled'),
      targetLanguage: this.form.field('targetLanguage'),
    }))
  }

  /** @returns the snapshot store and form actions the section component receives. */
  inject(): TranslateCardFace {
    return { hooks: { translateCard: this.store }, ...this.form.actions() }
  }

  /** Release the form subscription. */
  dispose(): void {
    this.form.dispose()
  }
}

/** Translate function seat passed to the combobox. */
type Translate = PropsLocale<'settings.translate'>['t']

/**
 * Editable dropdown for the translation language: a text input where any
 * language can be typed, with a preset list that filters while typing.
 * @param props - field copy, staged draft state, and form edit actions.
 * @returns the labelled combobox field.
 */
export function LanguageCombobox({ id, t, field, disabled, onEdit, onReset }: {
  id: string
  t: Translate
  field: SettingsFieldState
  disabled: boolean
  onEdit: (text: string) => void
  onReset: () => void
}) {
  const [open, setOpen] = useState(false)
  const [filtering, setFiltering] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const listId = useId()
  const messageId = `${id}-message`
  const entries = buildComboboxEntries(filtering, field.text)
  const activeEntry = activeIndex >= 0 ? entries[activeIndex] : undefined
  const optionId = (index: number): string => `${listId}-option-${index}`

  const closeList = (refocusInput: boolean): void => {
    setOpen(false)
    setFiltering(false)
    setActiveIndex(-1)
    if (refocusInput) inputRef.current?.focus()
  }

  const openList = (filter: boolean, highlightCurrent: boolean): void => {
    if (disabled) return
    setFiltering(filter)
    setOpen(true)
    if (!highlightCurrent) {
      setActiveIndex(-1)
      return
    }
    const current = field.text.trim().toLowerCase()
    const nextEntries = buildComboboxEntries(filter, field.text)
    setActiveIndex(nextEntries.findIndex(entry => entry.value.toLowerCase() === current))
  }

  const choose = (entry: ComboboxEntry): void => {
    onEdit(entry.value)
    closeList(true)
  }

  useEffect(() => {
    if (!open || activeIndex < 0) return
    listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }, [open, activeIndex])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent): void => {
      const root = rootRef.current
      if (root === null) return
      if (event.target instanceof Node && !root.contains(event.target)) closeList(false)
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    return () => { window.removeEventListener('pointerdown', onPointerDown, true) }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      closeList(true)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => { window.removeEventListener('keydown', onKeyDown, true) }
  }, [open])

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>): void => {
    onEdit(event.target.value)
    setFiltering(true)
    setOpen(true)
    setActiveIndex(-1)
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) {
        openList(false, true)
        return
      }
      if (entries.length === 0) return
      const delta = event.key === 'ArrowDown' ? 1 : -1
      setActiveIndex((current) => {
        if (current < 0) return delta > 0 ? 0 : entries.length - 1
        return (current + delta + entries.length) % entries.length
      })
      return
    }
    if (event.key === 'Enter') {
      if (!open) return
      event.preventDefault()
      if (activeEntry !== undefined) choose(activeEntry)
      else closeList(false)
      return
    }
    if (event.key === 'Tab' && open) closeList(false)
  }

  const handleBlur = (event: React.FocusEvent<HTMLDivElement>): void => {
    const next = event.relatedTarget instanceof Node ? event.relatedTarget : null
    if (next === null || !event.currentTarget.contains(next)) closeList(false)
  }

  return (
    <div
      className="dsh-translate-field"
      ref={rootRef}
      onBlur={handleBlur}
    >
      <div className="dsh-translate-fieldHead">
        <label className="dsh-translate-fieldLabel" htmlFor={id}>{t('languageLabel')}</label>
        {field.overridden && (
          <span className="dsh-translate-badges">
            <span className="dsh-translate-tag">{t('overridden')}</span>
            <button
              type="button"
              className="dsh-translate-reset"
              disabled={disabled}
              onClick={onReset}
            >
              {t('reset')}
            </button>
          </span>
        )}
      </div>
      <div className="dsh-translate-combo">
        <input
          ref={inputRef}
          id={id}
          className="dsh-translate-comboInput"
          type="text"
          role="combobox"
          autoComplete="off"
          spellCheck={false}
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open && activeEntry !== undefined ? optionId(activeIndex) : undefined}
          aria-invalid={field.invalid ? true : undefined}
          aria-describedby={messageId}
          value={field.text}
          placeholder={t('languagePlaceholder')}
          disabled={disabled}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onClick={() => { if (!open) openList(false, true) }}
        />
        <button
          type="button"
          className="dsh-translate-chevronButton"
          disabled={disabled}
          tabIndex={-1}
          aria-label={t('languageLabel')}
          aria-haspopup="listbox"
          aria-expanded={open}
          onMouseDown={(event) => { event.preventDefault() }}
          onClick={() => {
            if (open) {
              closeList(true)
            } else {
              openList(false, true)
              inputRef.current?.focus()
            }
          }}
        >
          <svg
            className="dsh-translate-chevron"
            data-open={open ? 'true' : undefined}
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
          >
            <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        {open && (
          <div className="dsh-translate-list" id={listId} role="listbox" ref={listRef} aria-label={t('languageLabel')}>
            {entries.map((entry, index) => {
              const selected = entry.value.toLowerCase() === field.text.trim().toLowerCase()
              const label = entry.custom ? t('useCustom', { language: entry.value }) : entry.value
              return (
                <button
                  key={`${entry.custom ? 'custom' : 'preset'}:${entry.value}`}
                  id={optionId(index)}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className="dsh-translate-option"
                  data-index={index}
                  data-active={index === activeIndex ? 'true' : undefined}
                  tabIndex={-1}
                  onMouseDown={(event) => { event.preventDefault() }}
                  onMouseEnter={() => { setActiveIndex(index) }}
                  onClick={() => { choose(entry) }}
                >
                  <span className="dsh-translate-optionLabel">{label}</span>
                  {selected && (
                    <svg
                      className="dsh-translate-optionCheck"
                      width="14"
                      height="14"
                      viewBox="0 0 16 16"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path d="M3.5 8.5l3 3 6-6.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </button>
              )
            })}
          </div>
        )}
      </div>
      <p id={messageId} className={field.invalid ? 'dsh-translate-invalid' : 'dsh-translate-hint'}>
        {field.invalid ? t('invalidLanguage') : t('languageHint')}
      </p>
    </div>
  )
}

const STYLES = `
.dsh-translate-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 760px;
  color: var(--dsw-alias-label-primary);
}
.dsh-translate-heading {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}
.dsh-translate-intro {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--dsw-alias-label-tertiary);
}
.dsh-translate-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 16px 0;
  border-bottom: 0.5px solid var(--dsw-alias-border-l2);
}
.dsh-translate-rowText {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.dsh-translate-title {
  font-size: 14px;
  line-height: 20px;
  color: var(--dsw-alias-label-primary);
}
.dsh-translate-desc {
  margin-top: 4px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}
.dsh-translate-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 0;
}
.dsh-translate-fieldHead {
  display: flex;
  align-items: center;
  gap: 8px;
}
.dsh-translate-fieldLabel {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.5;
  color: var(--dsw-alias-label-primary);
}
.dsh-translate-badges {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.dsh-translate-tag {
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  padding: 1px 8px;
  font-size: 11px;
  line-height: 17px;
  font-weight: 500;
  white-space: nowrap;
  background: var(--dsw-alias-bg-module-platform);
  color: var(--dsw-alias-label-secondary);
}
.dsh-translate-reset {
  border: none;
  background: none;
  padding: 0;
  font: inherit;
  font-size: 12px;
  line-height: 1.5;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
@media (hover: hover) {
  .dsh-translate-reset:hover:not(:disabled) {
    color: var(--dsw-alias-label-primary);
  }
}
.dsh-translate-reset:disabled {
  cursor: default;
}
.dsh-translate-combo {
  position: relative;
  display: flex;
  min-width: 0;
}
.dsh-translate-comboInput {
  width: 100%;
  box-sizing: border-box;
  height: 34px;
  padding: 0 36px 0 12px;
  border: 0.5px solid var(--dsw-alias-border-l4);
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-layer-3);
  font: inherit;
  font-size: 13px;
  line-height: 1.5;
  color: var(--dsw-alias-label-primary);
  outline: none;
}
.dsh-translate-comboInput::placeholder {
  color: var(--dsw-alias-label-tertiary);
}
.dsh-translate-comboInput:focus-visible {
  border-color: var(--dsw-alias-state-business-primary);
}
.dsh-translate-comboInput:disabled {
  color: var(--dsw-alias-label-tertiary);
  cursor: default;
}
.dsh-translate-comboInput[aria-invalid='true'] {
  border-color: var(--dsw-alias-state-error-primary);
}
.dsh-translate-chevronButton {
  position: absolute;
  right: 4px;
  top: 50%;
  transform: translateY(-50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: var(--dsw-radius-sm);
  background: none;
  color: var(--dsw-alias-label-tertiary);
  cursor: pointer;
}
@media (hover: hover) {
  .dsh-translate-chevronButton:hover:not(:disabled) {
    color: var(--dsw-alias-label-primary);
    background: var(--dsw-alias-interactive-bg-hover);
  }
}
.dsh-translate-chevronButton:disabled {
  cursor: default;
  opacity: 0.5;
}
.dsh-translate-chevronButton:focus-visible {
  outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 1px;
}
.dsh-translate-chevron {
  transition: transform 120ms ease;
}
.dsh-translate-chevron[data-open='true'] {
  transform: rotate(180deg);
}
.dsh-translate-list {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  z-index: 60;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  max-height: 264px;
  overflow-y: auto;
  padding: 4px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-lg);
  background: var(--dsw-alias-bg-layer-3);
  box-shadow: var(--dsw-elevation-prominent);
}
.dsh-translate-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  min-height: 34px;
  padding: 0 10px;
  border: 0;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  font: inherit;
  font-size: 13px;
  line-height: 1.4;
  color: var(--dsw-alias-label-primary);
  text-align: left;
  cursor: pointer;
}
.dsh-translate-option[data-active='true'] {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dsh-translate-option[aria-selected='true'] {
  font-weight: 500;
}
.dsh-translate-option:focus-visible {
  outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: -2px;
}
.dsh-translate-optionLabel {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-translate-optionCheck {
  flex: none;
  color: var(--dsw-alias-label-secondary);
}
.dsh-translate-invalid {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--dsw-alias-state-error-primary);
}
.dsh-translate-hint {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--dsw-alias-label-tertiary);
}
`

/** Inject the section stylesheet and return its disposer. */
function mountStyles(): () => void {
  const style = document.createElement('style')
  style.dataset.dshTranslatePlugin = ''
  style.textContent = STYLES
  document.head.append(style)
  return () => { style.remove() }
}

/**
 * Render the translation settings card.
 * @param props - runtime owner props, localized copy, staged hooks and form actions.
 * @returns the section content.
 */
export function TranslateSection({
  t, useTranslateCard, edit, resetField, save, discard,
}: TranslateSectionProps) {
  const state = useTranslateCard(snapshot => snapshot)
  const disabled = !state.writable || state.saving
  return (
    <div className="dsh-translate-section">
      <h2 className="dsh-translate-heading">{t('title')}</h2>
      <p className="dsh-translate-intro">{t('intro')}</p>
      <SettingsForm
        labels={{
          unavailable: t('unavailable'),
          readOnly: t('readOnly'),
          saveFailed: t('saveFailed'),
          save: t('save'),
          saving: t('saving'),
        }}
        state={state}
        onSave={save}
        onDiscard={discard}
      >
        <div className="dsh-translate-row">
          <div className="dsh-translate-rowText">
            <div className="dsh-translate-title">{t('enabledLabel')}</div>
            <div className="dsh-translate-desc">{t('enabledDescription')}</div>
          </div>
          <Switch
            checked={state.enabled.text === 'true'}
            disabled={disabled}
            label={t('enabledLabel')}
            onChange={(next) => { edit('enabled', next ? 'true' : 'false') }}
          />
        </div>
        <LanguageCombobox
          id="dsh-translate-language"
          t={t}
          field={state.targetLanguage}
          disabled={disabled}
          onEdit={(text) => { edit('targetLanguage', text) }}
          onReset={() => { resetField('targetLanguage') }}
        />
      </SettingsForm>
    </div>
  )
}

/** Required client services (Cordis fiber inject). */
export const inject = ['slots', 'locale', 'configForms']

/**
 * Register the locale dictionaries, scoped styles, and the Settings section
 * while the Host serves this plugin's settings namespace.
 * @param ctx - browser plugin context.
 */
export function apply(ctx: Context): void {
  const t = ctx.locale.bind(NS)
  ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }), 'dsh-translate: dictionaries')
  ctx.effect(() => mountStyles(), 'dsh-translate: styles')
  const scope: ConfigForm<TranslateSettings> = ctx.configForms.get<TranslateSettings>(NAMESPACE)
  const controller = new TranslateCardController(scope)
  ctx.effect(() => () => { controller.dispose() }, 'dsh-translate: form subscription')
  ctx.effect(() => ctx.configForms.whileServed([NAMESPACE], () => ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section',
    id: SECTION_ID,
    order: SECTION_ORDER,
    label: () => t('nav'),
    locale: NS,
    inject: () => controller.inject(),
  }, TranslateSection))), 'dsh-translate: settings section')
}
