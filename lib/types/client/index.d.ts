import type { Context } from '@deepseek-ai/cordis';
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store';
import { type SettingsFieldState, type SettingsFormActions, type SettingsFormScope, type SettingsFormShell } from '@deepseek-ai/dsh-client-ui-primitives/client';
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client';
/** Settings namespace: must equal the Loader row id in cordis.patch.yml. */
export declare const NAMESPACE = "dsh-translate";
/** Values of the plugin's volatile Config fields as projected to the browser. */
export interface TranslateSettings {
    enabled?: boolean;
    targetLanguage?: string;
}
declare const zh: {
    nav: string;
    title: string;
    intro: string;
    enabledLabel: string;
    enabledDescription: string;
    languageLabel: string;
    languageHint: string;
    languagePlaceholder: string;
    overridden: string;
    reset: string;
    invalidLanguage: string;
    useCustom: string;
    save: string;
    saving: string;
    saveFailed: string;
    readOnly: string;
    unavailable: string;
};
export type TranslateLocaleKey = keyof typeof zh;
declare module '@deepseek-ai/dsh-client-ui-slots/client' {
    interface LocaleNamespaceMap {
        /** Translation settings section copy. */
        'settings.translate': TranslateLocaleKey;
    }
}
/** One selectable preset language; `value` is also the prompt-facing language name. */
export interface LanguageOption {
    /** Language name stored in `targetLanguage` and given to the model. */
    readonly value: string;
    /** Additional English names and language codes accepted when filtering. */
    readonly keywords: readonly string[];
}
/** Common preset languages offered by the editable dropdown. */
export declare const LANGUAGE_PRESETS: readonly LanguageOption[];
/** One dropdown row: a preset language or the typed custom value. */
export interface ComboboxEntry {
    readonly value: string;
    readonly custom: boolean;
}
/**
 * Filter preset languages by a typed query (label, English name, or code).
 * @param query - text typed by the user.
 * @returns presets matching the query; all presets when the query is blank.
 */
export declare function filterLanguageOptions(query: string): readonly LanguageOption[];
/**
 * Build the dropdown rows for the current input state.
 * @param filtering - whether the list is filtered by the current text (typing) or shows every preset.
 * @param text - current draft text.
 * @returns matching preset rows, plus a custom-value row when the text is not a preset.
 */
export declare function buildComboboxEntries(filtering: boolean, text: string): ComboboxEntry[];
/** Staged state of the translation card rendered in the section. */
export interface TranslateCardState extends SettingsFormShell {
    /** Current toggle draft (`'true'` / `'false'`). */
    enabled: SettingsFieldState;
    /** Current language draft. */
    targetLanguage: SettingsFieldState;
}
/** Injected face of the settings section component. */
export interface TranslateCardFace extends SettingsFormActions {
    hooks: {
        /** Staged form snapshot bound by the renderer as `useTranslateCard`. */
        translateCard: SnapshotStore<TranslateCardState>;
    };
}
/** Props the renderer binds for the translation section. */
export type TranslateSectionProps = PropsRuntime<'settings.section'> & PropsLocale<'settings.translate'> & InjectFace<TranslateCardFace>;
/** Bridges the plugin's volatile Config form onto the staged settings card. */
export declare class TranslateCardController {
    private readonly form;
    private readonly store;
    /** @param scope - shared configuration form of this plugin's Loader entry. */
    constructor(scope: SettingsFormScope<TranslateSettings>);
    /** @returns the snapshot store and form actions the section component receives. */
    inject(): TranslateCardFace;
    /** Release the form subscription. */
    dispose(): void;
}
/** Translate function seat passed to the combobox. */
type Translate = PropsLocale<'settings.translate'>['t'];
/**
 * Editable dropdown for the translation language: a text input where any
 * language can be typed, with a preset list that filters while typing.
 * @param props - field copy, staged draft state, and form edit actions.
 * @returns the labelled combobox field.
 */
export declare function LanguageCombobox({ id, t, field, disabled, onEdit, onReset }: {
    id: string;
    t: Translate;
    field: SettingsFieldState;
    disabled: boolean;
    onEdit: (text: string) => void;
    onReset: () => void;
}): import("react").JSX.Element;
/**
 * Render the translation settings card.
 * @param props - runtime owner props, localized copy, staged hooks and form actions.
 * @returns the section content.
 */
export declare function TranslateSection({ t, useTranslateCard, edit, resetField, save, discard, }: TranslateSectionProps): import("react").JSX.Element;
/** Required client services (Cordis fiber inject). */
export declare const inject: string[];
/**
 * Register the locale dictionaries, scoped styles, and the Settings section
 * while the Host serves this plugin's settings namespace.
 * @param ctx - browser plugin context.
 */
export declare function apply(ctx: Context): void;
export {};
