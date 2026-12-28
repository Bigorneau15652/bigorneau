// Window of the callout editor: type (with its pictogram and colour), title, text, folding and look of a callout, with a live preview.
// It is opened by the callout editor function of the plugin, which gives it the Obsidian module: this file imports Obsidian only for its types.
import type { App } from "obsidian";
import { CalloutForm, CalloutLookChoice, cleanType, overrideOfForm } from "./callout-edit";
import { CALLOUT_ICONS, ICON_STROKE } from "./export/callout-icons";
import { CALLOUT_SWATCHES, CalloutKind, calloutKindOf, CalloutLook, calloutPaint, defaultCalloutTitle } from "./export/callout";
import type { HelpLang } from "./help";

export interface CalloutEditorDeps {
  app: App;
  obsidian: typeof import("obsidian");
  lang: HelpLang;
  // Fields to start from, and whether they come from a callout that exists in the note (false: a new callout).
  form: CalloutForm;
  editing: boolean;
  // Look of the callouts chosen in the settings of the export, which the preview follows for a callout that chooses nothing.
  defaultLook: CalloutLook;
  // Colour that the style sheets of the vault give to a callout type, by type in lower case (the preview shows it).
  colors?: Record<string, string>;
  // Writes the colour of a type (`#rrggbb`), or takes it back with null, in the snippet of the plugin; tells whether that snippet is enabled in
  // Obsidian, or null when the colour could not be written. Without it the window does not offer to change the colour of a type.
  saveColor?: (type: string, color: string | null) => Promise<boolean | null>;
  onSubmit: (form: CalloutForm) => void;
}

const TEXTS = {
  titleNew: { fr: `Nouveau callout`, en: `New callout` },
  titleEdit: { fr: `Modifier le callout`, en: `Edit the callout` },
  type: { fr: `Type (pictogramme et couleur)`, en: `Type (pictogram and colour)` },
  other: { fr: `Autre type…`, en: `Other type…` },
  otherName: { fr: `Nom du type (lettres, chiffres, tiret)`, en: `Name of the type (letters, digits, hyphen)` },
  title: { fr: `Titre (facultatif : le type sert de titre)`, en: `Title (optional: the type is the title)` },
  text: { fr: `Texte`, en: `Text` },
  textHelp: { fr: `Chaque ligne est écrite avec > devant, comme dans Obsidian. Les listes et les citations s'écrivent comme d'habitude.`, en: `Each line is written with > in front, as in Obsidian. Lists and quotes are written as usual.` },
  fold: { fr: `Repliable`, en: `Foldable` },
  foldNone: { fr: `Non`, en: `No` },
  foldClosed: { fr: `Oui, replié au départ`, en: `Yes, folded at first` },
  foldOpen: { fr: `Oui, déplié au départ`, en: `Yes, open at first` },
  look: { fr: `Aspect à l'export`, en: `Look in the export` },
  lookDefault: { fr: `Selon le réglage de l'export`, en: `As the export setting says` },
  lookColor: { fr: `En couleur`, en: `In colour` },
  lookBw: { fr: `Noir et blanc`, en: `Black and white` },
  lookCustom: { fr: `Couleur libre`, en: `Free colour` },
  lookHelp: { fr: `Le choix est écrit dans une ligne de commentaire sous la première ligne, que Obsidian ne montre pas.`, en: `The choice is written in a line of comment under the first line, which Obsidian does not show.` },
  colour: { fr: `Couleur`, en: `Colour` },
  typeColor: { fr: `Couleur du type`, en: `Colour of the type` },
  moreColors: { fr: `Plus de couleurs…`, en: `More colours…` },
  typeColorApply: { fr: `Appliquer à ce type`, en: `Apply to this type` },
  typeColorReset: { fr: `Rétablir`, en: `Reset` },
  typeColorHelp: { fr: `La couleur s'applique à tous les callouts de ce type, dans l'export et dans Obsidian. Elle est écrite dans l'extrait CSS bigorneau-callouts du coffre.`, en: `The colour applies to all the callouts of this type, in the export and in Obsidian. It is written in the CSS snippet bigorneau-callouts of the vault.` },
  typeColorSaved: { fr: `Couleur enregistrée. Pour la voir aussi dans Obsidian, activez l'extrait CSS bigorneau-callouts dans Paramètres, Apparence.`, en: `Colour saved. To see it in Obsidian too, enable the CSS snippet bigorneau-callouts in Settings, Appearance.` },
  typeColorSavedOn: { fr: `Couleur enregistrée.`, en: `Colour saved.` },
  typeColorFailed: { fr: `La couleur n'a pas pu être enregistrée : le nom du type ne doit contenir que des lettres, des chiffres, des tirets.`, en: `The colour could not be saved: the name of the type may only hold letters, digits and hyphens.` },
  preview: { fr: `Aperçu`, en: `Preview` },
  insert: { fr: `Insérer`, en: `Insert` },
  replace: { fr: `Enregistrer les modifications`, en: `Save the changes` },
  cancel: { fr: `Annuler`, en: `Cancel` },
} as const;

type TextId = keyof typeof TEXTS;

// The kinds that the window offers, with their names (the first word of the type is the one written in the note).
const KINDS: { type: string; fr: string; en: string }[] = [
  { type: `note`, fr: `Note`, en: `Note` },
  { type: `abstract`, fr: `Résumé`, en: `Abstract` },
  { type: `info`, fr: `Information`, en: `Info` },
  { type: `todo`, fr: `À faire`, en: `To do` },
  { type: `tip`, fr: `Astuce`, en: `Tip` },
  { type: `success`, fr: `Succès`, en: `Success` },
  { type: `question`, fr: `Question`, en: `Question` },
  { type: `warning`, fr: `Avertissement`, en: `Warning` },
  { type: `failure`, fr: `Échec`, en: `Failure` },
  { type: `danger`, fr: `Danger`, en: `Danger` },
  { type: `bug`, fr: `Bogue`, en: `Bug` },
  { type: `example`, fr: `Exemple`, en: `Example` },
  { type: `quote`, fr: `Citation`, en: `Quote` },
];

const OTHER = `__other__`;

export function openCalloutEditor(deps: CalloutEditorDeps): void {
  const { Modal } = deps.obsidian;
  const lang = deps.lang;
  const tr = (id: TextId): string => TEXTS[id][lang];

  // Colours of the types that the vault gives (a copy: the window changes it when a colour is applied to a type).
  const colors: Record<string, string> = { ...(deps.colors ?? {}) };
  // Types of the vault that are not among the kinds of Obsidian, in alphabetical order.
  const custom = (): string[] => Object.keys(colors).filter((type) => !KINDS.some((k) => k.type === type)).sort();

  class CalloutModal extends Modal {
    private form: CalloutForm = { ...deps.form };
    private preview!: HTMLElement;
    private typeSelect!: HTMLSelectElement;
    private typeColorInput!: HTMLInputElement;
    private typeColorReset!: HTMLButtonElement;
    private markTypeSwatches: () => void = () => undefined;
    private otherRow!: HTMLElement;
    private colorRow!: HTMLElement;

    onOpen(): void {
      this.titleEl.setText(deps.editing ? tr(`titleEdit`) : tr(`titleNew`));
      this.modalEl.addClass(`mmw-calloutmodal`);
      const body = this.contentEl.createDiv({ cls: `mmw-callout-layout` });
      const left = body.createDiv({ cls: `mmw-callout-left` });
      const right = body.createDiv({ cls: `mmw-callout-right` });
      right.createEl(`h4`, { text: tr(`preview`) });
      this.preview = right.createDiv({ cls: `mmw-callout-preview` });

      // Type: one of the kinds of Obsidian, or a name typed by the user (a type made with the Callout Manager plugin, for example).
      // The types that the vault gives a colour to (Callout Manager, hand-written snippets) are listed after the kinds of Obsidian.
      const known = KINDS.some((k) => k.type === this.form.type) || custom().includes(this.form.type);
      const typeRow = left.createDiv({ cls: `mmw-chart-row` });
      typeRow.createEl(`span`, { cls: `mmw-chart-label`, text: tr(`type`) });
      const typeSelect = typeRow.createEl(`select`, { cls: `dropdown mmw-chart-input` });
      this.typeSelect = typeSelect;
      this.fillTypes(this.form.type);
      this.otherRow = left.createDiv({ cls: `mmw-chart-row` });
      this.otherRow.createEl(`span`, { cls: `mmw-chart-label`, text: tr(`otherName`) });
      const otherInput = this.otherRow.createEl(`input`, { cls: `mmw-chart-input`, attr: { type: `text`, maxlength: `40` } });
      otherInput.value = known ? `` : this.form.type;
      const syncType = (): void => {
        this.otherRow.toggleClass(`mmw-hidden`, typeSelect.value !== OTHER);
        this.form.type = typeSelect.value === OTHER ? cleanType(otherInput.value) : typeSelect.value;
        this.syncTypeColor();
        this.refresh();
      };
      typeSelect.addEventListener(`change`, syncType);
      otherInput.addEventListener(`input`, syncType);

      // Colour of the type: a colour chosen here is written in the snippet of the plugin and applies to every callout of this type.
      if (deps.saveColor) {
        const colorRow = left.createDiv({ cls: `mmw-chart-row` });
        colorRow.createEl(`span`, { cls: `mmw-chart-label`, text: tr(`typeColor`) });
        const colorBar = colorRow.createDiv({ cls: `mmw-colorbar` });
        this.typeColorInput = colorBar.createEl(`input`, { cls: `mmw-picker-hidden`, attr: { type: `color`, tabindex: `-1`, "aria-hidden": `true` } });
        this.typeColorInput.addEventListener(`input`, () => {
          colors[this.typeKey()] = this.typeColorInput.value;
          this.refresh();
        });
        this.markTypeSwatches = this.addSwatches(colorBar, this.typeColorInput);
        const buttonRow = left.createDiv({ cls: `mmw-chart-row` });
        buttonRow.createEl(`span`, { cls: `mmw-chart-label` });
        const buttons = buttonRow.createDiv({ cls: `mmw-colorbar` });
        const apply = buttons.createEl(`button`, { cls: `mmw-dlg-btn`, text: tr(`typeColorApply`), attr: { type: `button` } });
        apply.addEventListener(`click`, () => void this.applyTypeColor(this.typeColorInput.value));
        this.typeColorReset = buttons.createEl(`button`, { cls: `mmw-dlg-btn`, text: tr(`typeColorReset`), attr: { type: `button` } });
        this.typeColorReset.addEventListener(`click`, () => void this.applyTypeColor(null));
        left.createDiv({ cls: `mmw-chart-help`, text: tr(`typeColorHelp`) });
        this.syncTypeColor();
      }

      this.textField(left, `title`, this.form.title, (v) => (this.form.title = v));

      // Text: several lines.
      const textRow = left.createDiv({ cls: `mmw-chart-row mmw-chart-rowtop` });
      textRow.createEl(`span`, { cls: `mmw-chart-label`, text: tr(`text`) });
      const area = textRow.createEl(`textarea`, { cls: `mmw-chart-input`, attr: { rows: `7` } });
      area.value = this.form.text;
      area.addEventListener(`input`, () => {
        this.form.text = area.value;
        this.refresh();
      });
      left.createDiv({ cls: `mmw-chart-help`, text: tr(`textHelp`) });

      this.select(left, `fold`, [
        [``, tr(`foldNone`)],
        [`closed`, tr(`foldClosed`)],
        [`open`, tr(`foldOpen`)],
      ], this.form.fold, (v) => (this.form.fold = v as CalloutForm[`fold`]));

      this.select(left, `look`, [
        [`default`, tr(`lookDefault`)],
        [`color`, tr(`lookColor`)],
        [`bw`, tr(`lookBw`)],
        [`custom`, tr(`lookCustom`)],
      ], this.form.look, (v) => {
        this.form.look = v as CalloutLookChoice;
        this.colorRow.toggleClass(`mmw-hidden`, this.form.look !== `custom`);
      });
      this.colorRow = left.createDiv({ cls: `mmw-chart-row` });
      this.colorRow.createEl(`span`, { cls: `mmw-chart-label`, text: tr(`colour`) });
      const freeBar = this.colorRow.createDiv({ cls: `mmw-colorbar` });
      const color = freeBar.createEl(`input`, { cls: `mmw-picker-hidden`, attr: { type: `color`, tabindex: `-1`, "aria-hidden": `true` } });
      color.value = /^#[0-9a-fA-F]{6}$/.test(this.form.color) ? this.form.color : `#448aff`;
      color.addEventListener(`input`, () => {
        this.form.color = color.value;
        this.refresh();
      });
      this.addSwatches(freeBar, color);
      this.colorRow.toggleClass(`mmw-hidden`, this.form.look !== `custom`);
      left.createDiv({ cls: `mmw-chart-help`, text: tr(`lookHelp`) });
      this.otherRow.toggleClass(`mmw-hidden`, typeSelect.value !== OTHER);

      // Buttons.
      const actions = this.contentEl.createDiv({ cls: `mmw-dlg-actions` });
      const cancel = actions.createEl(`button`, { cls: `mmw-dlg-btn`, text: tr(`cancel`), attr: { type: `button` } });
      cancel.addEventListener(`click`, () => this.close());
      const ok = actions.createEl(`button`, { cls: `mmw-dlg-btn mod-cta`, text: deps.editing ? tr(`replace`) : tr(`insert`), attr: { type: `button` } });
      ok.addEventListener(`click`, () => {
        const form = { ...this.form, type: cleanType(this.form.type) };
        this.close();
        deps.onSubmit(form);
      });
      this.refresh();
    }

    // Ready-made colours, then a "+" button that opens the colour picker (kept out of sight in `input`) for any other colour. A click on a
    // colour sets the colour of the picker, as if it had been chosen with it. The one that is the colour of the picker is circled; when it is
    // none of them the "+" button shows it, circled. Returns the function that marks it again after the picker was set by the program.
    private addSwatches(row: HTMLElement, input: HTMLInputElement): () => void {
      const wrap = row.createDiv({ cls: `mmw-cswatches` });
      const buttons = CALLOUT_SWATCHES.map((hex) => {
        const b = wrap.createEl(`button`, { cls: `mmw-cswatch`, attr: { type: `button`, title: hex, "aria-label": hex } });
        b.style.background = hex;
        b.addEventListener(`click`, () => {
          input.value = hex;
          input.dispatchEvent(new Event(`input`));
        });
        return { b, hex };
      });
      const more = wrap.createEl(`button`, { cls: `mmw-cswatch mmw-cswatch-more`, text: `+`, attr: { type: `button`, title: tr(`moreColors`), "aria-label": tr(`moreColors`) } });
      more.addEventListener(`click`, () => {
        if (typeof input.showPicker === `function`) input.showPicker();
        else input.click();
      });
      const mark = (): void => {
        const value = input.value.toLowerCase();
        for (const x of buttons) x.b.toggleClass(`is-active`, x.hex === value);
        const other = !CALLOUT_SWATCHES.includes(value);
        more.toggleClass(`is-active`, other);
        more.style.background = other ? value : ``;
        more.setText(other ? `` : `+`);
      };
      input.addEventListener(`input`, mark);
      mark();
      return mark;
    }

    // The list of the types: the kinds of Obsidian, the types of the vault, then "Other type", with `current` selected.
    private fillTypes(current: string): void {
      const select = this.typeSelect;
      select.empty();
      for (const k of KINDS) select.createEl(`option`, { attr: { value: k.type }, text: k[lang] });
      for (const type of custom()) select.createEl(`option`, { attr: { value: type }, text: defaultCalloutTitle(type) });
      select.createEl(`option`, { attr: { value: OTHER }, text: tr(`other`) });
      select.value = KINDS.some((k) => k.type === current) || custom().includes(current) ? current : OTHER;
    }

    // The type as it is written in the note (lower case).
    private typeKey(): string {
      return cleanType(this.form.type).toLowerCase();
    }

    // The colour picker shows the colour that the type has now (the one of the vault, or the one of its kind).
    private syncTypeColor(): void {
      if (!this.typeColorInput) return;
      const key = this.typeKey();
      const shown = colors[key] ?? calloutPaint(calloutKindOf(key), `color`).bar;
      this.typeColorInput.value = /^#[0-9a-fA-F]{6}$/.test(shown) ? shown : `#448aff`;
      this.markTypeSwatches();
      this.typeColorInput.disabled = key === ``;
      this.typeColorReset.disabled = key === `` || deps.colors?.[key] === undefined;
    }

    // Writes the colour of the type, or takes it back with null, and tells the person whether Obsidian shows it.
    private async applyTypeColor(color: string | null): Promise<void> {
      const key = this.typeKey();
      const enabled = key === `` || !deps.saveColor ? null : await deps.saveColor(key, color);
      if (enabled === null) {
        new deps.obsidian.Notice(tr(`typeColorFailed`));
        return;
      }
      if (color === null) delete colors[key];
      else colors[key] = color;
      if (deps.colors) {
        if (color === null) delete deps.colors[key];
        else deps.colors[key] = color;
      }
      new deps.obsidian.Notice(enabled ? tr(`typeColorSavedOn`) : tr(`typeColorSaved`));
      this.fillTypes(this.form.type);
      this.syncTypeColor();
      this.refresh();
    }

    private select(parent: HTMLElement, id: TextId, choices: [string, string][], value: string, set: (v: string) => void): void {
      const row = parent.createDiv({ cls: `mmw-chart-row` });
      row.createEl(`span`, { cls: `mmw-chart-label`, text: tr(id) });
      const select = row.createEl(`select`, { cls: `dropdown mmw-chart-input` });
      for (const [key, name] of choices) select.createEl(`option`, { attr: { value: key }, text: name });
      select.value = value;
      select.addEventListener(`change`, () => {
        set(select.value);
        this.refresh();
      });
    }

    private textField(parent: HTMLElement, id: TextId, value: string, set: (v: string) => void): void {
      const row = parent.createDiv({ cls: `mmw-chart-row` });
      row.createEl(`span`, { cls: `mmw-chart-label`, text: tr(id) });
      const input = row.createEl(`input`, { cls: `mmw-chart-input`, attr: { type: `text`, maxlength: `200` } });
      input.value = value;
      input.addEventListener(`input`, () => {
        set(input.value);
        this.refresh();
      });
    }

    // The preview: the box as the export prints it (bar, ground or frame, pictogram, title, text).
    private refresh(): void {
      const kind: CalloutKind = calloutKindOf(this.form.type);
      const paint = calloutPaint(kind, deps.defaultLook, overrideOfForm(this.form), colors[this.form.type.trim().toLowerCase()]);
      const box = this.preview;
      box.empty();
      const card = box.createDiv({ cls: `mmw-callout-card` });
      card.style.background = paint.fill === `` ? `transparent` : paint.fill;
      card.style.borderLeft = paint.bar !== `` ? `3px solid ${paint.bar}` : paint.frame !== `` ? `1px solid ${paint.frame}` : `0 solid transparent`;
      if (paint.frame !== ``) {
        card.style.borderRight = `1px solid ${paint.frame}`;
        card.style.borderTop = `1px solid ${paint.frame}`;
        card.style.borderBottom = `1px solid ${paint.frame}`;
      }
      const head = card.createDiv({ cls: `mmw-callout-head` });
      head.style.color = paint.ink;
      const svg = head.createSvg(`svg`, { attr: { width: `18`, height: `18`, viewBox: `0 0 24 24`, fill: `none`, stroke: paint.ink, "stroke-width": String(ICON_STROKE), "stroke-linecap": `round`, "stroke-linejoin": `round` } });
      svg.createSvg(`path`, { attr: { d: CALLOUT_ICONS[kind] } });
      const title = this.form.title.trim() === `` ? defaultCalloutTitle(this.form.type) : this.form.title.trim();
      head.createSpan({ text: title });
      const text = this.form.text.trim();
      if (text !== ``) {
        const content = card.createDiv({ cls: `mmw-callout-text` });
        content.setText(text);
      }
    }
  }

  new CalloutModal(deps.app).open();
}
