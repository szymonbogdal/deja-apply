import { addPortalDomain, mergePortals, sameContent, setLocalEntry } from '@/lib/config/layers';
import {
  BUILTIN_PORTALS,
  findPortal,
  listSelectors,
  siteDomain,
  type PortalConfig,
  type PortalEntry,
} from '@/lib/config/portals';
import { isPortalDomain, validatePortalEntry } from '@/lib/config/validate';
import { proposeAppliedMarker } from '@/lib/detect/marker';
import { t, tn } from '@/platform/i18n';
import { sendToBackground, type PickerMode } from '@/platform/messages';
import {
  clearDismissedMarkers,
  dismissMarker,
  isMarkerDismissed,
  loadLocalPortals,
  saveLocalPortals,
} from '@/platform/storage';
import { Highlights, type HighlightKind } from './highlights';
import { createPickerHost, type PickerHost } from './host';
import { ListDraft, type ListField } from './list-draft';
import { OfferDraft, type OfferField } from './offer-draft';
import { renderPanel, type PanelAction, type PanelChoice, type PanelView } from './panel';
import { Pointer } from './pointer';

type Step =
  | { name: 'loading' }
  | { name: 'list' }
  | { name: 'list-pick'; field: ListField }
  | { name: 'offer' }
  | { name: 'offer-pick'; field: OfferField }
  | { name: 'no-list' }
  | { name: 'saved'; list: boolean; otherDomain: string | null };

type Note = NonNullable<PanelView['notes']>[number];

const LIST_STEPS: { field: ListField; title: string; text: string }[] = [
  { field: 'title', title: t('wizardJobTitle'), text: t('wizardListTitleStep') },
  { field: 'company', title: t('wizardCompany'), text: t('wizardListCompanyStep') },
  { field: 'applied', title: t('wizardMarkerOptional'), text: t('wizardListMarkerStep') },
];

const OFFER_STEPS: { field: OfferField; title: string; text: string }[] = [
  { field: 'title', title: t('wizardJobTitle'), text: t('wizardOfferTitleStep') },
  { field: 'company', title: t('wizardCompany'), text: t('wizardOfferCompanyStep') },
  { field: 'apply', title: t('applyButton'), text: t('wizardOfferApplyStep') },
];

const SCOPES: Partial<Record<PickerMode, string>> = {
  list: t('wizardScopeList'),
  offer: t('wizardScopeOffer'),
};

const AUTO_CLOSE_MS = 3000;

const LIST_HINT = t('wizardListKeys');
const OFFER_HINT = t('wizardOfferKeys');

function offerDomain(urls: (string | undefined)[], domain: string, config: PortalConfig): string | null {
  const counts = new Map<string, number>();
  for (const url of urls) {
    const host = url ? new URL(url).hostname : '';
    if (host && host !== domain && !host.endsWith(`.${domain}`)) counts.set(host, (counts.get(host) ?? 0) + 1);
  }
  const [host, count] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [];
  if (!host || count! * 2 < urls.length || findPortal(config, host)) return null;
  const other = siteDomain({ ...BUILTIN_PORTALS, ...config }, host);
  return isPortalDomain(other) ? other : null;
}

export class SitePicker {
  private ui: PickerHost;
  private highlights: Highlights;
  private pointer: Pointer;
  private step: Step = { name: 'loading' };
  private domain = '';
  private list: ListDraft | null = null;
  private offer: OfferDraft | null = null;
  private notes: Note[] = [];
  private left = false;
  private autoClose: ReturnType<typeof setTimeout> | undefined;
  private marker: { proposal: string | null } | null;
  private foundMarker: string | null = null;
  private closed = false;

  constructor(
    private onClose: () => void,
    private readonly mode: PickerMode,
    proposal: string | null = null,
  ) {
    this.marker = mode === 'marker' ? { proposal } : null;
    this.ui = createPickerHost();
    this.highlights = new Highlights(this.ui.layer);
    this.pointer = new Pointer({
      onHover: (el) => this.highlights.set('hover', el ? [el] : []),
      onPick: (el) => this.pick(el),
      onCancel: () => this.close(),
    });
    this.render();
  }

  async open(): Promise<void> {
    try {
      const config = mergePortals(BUILTIN_PORTALS, await loadLocalPortals());
      if (this.closed) return;
      this.domain = siteDomain(config, location.hostname);
      const current = config[this.domain] ?? null;
      if (this.marker) return this.startMarker(current);
      if (this.mode === 'offer') {
        this.offer = new OfferDraft(current?.offer);
        return this.startOffer();
      }
      const known = await sendToBackground({ type: 'listCompanies' }).catch(() => []);
      this.list = ListDraft.fromPage(location.href, listSelectors(current), known);
      this.foundMarker = await this.findMarker(this.list);
      if (this.foundMarker) this.list.proposeMarker(this.foundMarker);
    } catch (error) {
      this.fail(t('wizardCouldNotStart'), error);
      return;
    }
    this.go(this.list.offers().length > 0 ? { name: 'list' } : { name: 'list-pick', field: 'title' });
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.autoClose);
    this.pointer.destroy();
    this.highlights.destroy();
    this.ui.remove();
    this.onClose();
  }

  private async findMarker(list: ListDraft): Promise<string | null> {
    const entry = list.entry();
    if (!entry || entry.applied) return null;
    const proposal = proposeAppliedMarker(list.cardElements(), entry);
    return proposal && !(await isMarkerDismissed(this.domain, proposal)) ? proposal : null;
  }

  private startMarker(current: PortalEntry | null): void {
    const selectors = listSelectors(current);
    const { proposal } = this.marker!;
    this.list =
      selectors && ListDraft.fromConfig(location.href, { ...selectors, ...(proposal && { applied: proposal }) });
    if (!this.list) return this.go({ name: 'no-list' });
    this.go({ name: 'list-pick', field: 'applied' });
    this.list.read('applied')[0]?.scrollIntoView({ block: 'center' });
  }

  private startOffer(): void {
    this.go(this.offer!.offer() ? { name: 'offer' } : { name: 'offer-pick', field: 'title' });
  }

  private fail(what: string, error: unknown): void {
    this.notes = [{ text: `${what}: ${error instanceof Error ? error.message : String(error)}`, tone: 'err' }];
    this.render();
  }

  private go(step: Step): void {
    this.step = step;
    this.notes = [];
    this.render();
  }

  private pick(el: Element): void {
    const { step } = this;
    let error: string | null = null;
    if (step.name === 'list-pick') error = this.list!.click(step.field, el);
    else if (step.name === 'offer-pick') error = this.offer!.click(step.field, el);
    this.notes = error ? [{ text: error, tone: 'err' }] : [];
    this.render();
  }

  private render(): void {
    if (this.closed) return;
    const view = this.view();
    const picking = this.step.name === 'list-pick' || this.step.name === 'offer-pick';
    this.pointer.setPicking(picking);
    this.ui.hideOwnUi(this.step.name !== 'saved');
    this.ui.moveLeft(this.left);
    renderPanel(
      this.ui.panel,
      {
        ...view,
        scope: this.step.name === 'saved' ? undefined : SCOPES[this.mode],
        notes: [...(view.notes ?? []), ...this.notes],
      },
      () => this.close(),
      () => {
        this.left = !this.left;
        this.render();
      },
    );
  }

  private highlight(kinds: Partial<Record<HighlightKind, Element[]>>): HighlightKind[] {
    this.highlights.clear();
    for (const [kind, elements] of Object.entries(kinds)) this.highlights.set(kind as HighlightKind, elements);
    return (Object.keys(kinds) as HighlightKind[]).filter((kind) => kinds[kind]!.length > 0);
  }

  private view(): PanelView {
    const { step } = this;
    switch (step.name) {
      case 'loading':
        return { title: t('wizardLooking'), actions: [] };
      case 'list':
        return this.listView();
      case 'list-pick':
        return this.marker ? this.markerView() : this.listPickView(step.field);
      case 'offer':
        return this.offerView();
      case 'offer-pick':
        return this.offerPickView(step.field);
      case 'no-list':
        return {
          title: t('appliedMarker'),
          text: t('wizardNoList'),
          actions: [{ label: t('close'), primary: true, run: () => this.close() }],
        };
      case 'saved':
        return this.savedView(step.list, step.otherDomain);
    }
  }

  private builtInNote(): Note[] {
    return this.domain in BUILTIN_PORTALS
      ? [
          {
            text: t('wizardBuiltInNote'),
            tone: 'warn',
          },
        ]
      : [];
  }

  private listView(): PanelView {
    const list = this.list!;
    const offers = list.offers();
    const legend = this.highlight({
      card: list.cardElements(),
      title: list.read('title'),
      company: list.read('company'),
      applied: list.read('applied'),
    });
    const notes: Note[] = [];
    if (list.confidence === 'low') notes.push({ text: t('wizardLowConfidence'), tone: 'warn' });
    if (!list.read('company').length) notes.push({ text: t('wizardNoCompany'), tone: 'warn' });
    const marker = this.foundMarker !== null && list.entry()?.applied === this.foundMarker;
    if (marker) {
      const count = list.read('applied').length;
      notes.push({
        text: tn('wizardMarkerFound', count),
        tone: 'ok',
      });
    }
    return {
      title: t('wizardListViewTitle'),
      text: tn('wizardListViewText', offers.length),
      notes: [...notes, ...this.builtInNote()],
      legend,
      offers,
      actions: [
        { label: t('wizardLooksRight'), primary: true, disabled: !list.entry(), run: () => void this.save() },
        { label: t('wizardFixManually'), run: () => this.go({ name: 'list-pick', field: 'title' }) },
      ],
    };
  }

  private listPickView(field: ListField): PanelView {
    const list = this.list!;
    const index = LIST_STEPS.findIndex((s) => s.field === field);
    const { title, text } = LIST_STEPS[index]!;
    const read = list.read(field);
    const found = field === 'applied' && read.length > 0;
    const cards = list.cardElements();
    const legend = this.highlight({ card: cards, [field]: read });
    const next = LIST_STEPS[index + 1];
    const forward: PanelAction = next
      ? {
          label: t('next'),
          primary: true,
          disabled: field !== 'applied' && !read.length,
          run: () => this.go({ name: 'list-pick', field: next.field }),
        }
      : { label: read.length ? t('next') : t('skip'), primary: true, run: () => this.go({ name: 'list' }) };
    const previous = LIST_STEPS[index - 1];
    return {
      title: `${index + 1}/${LIST_STEPS.length} · ${title}`,
      text: found ? t('wizardMarkersHighlighted') : text,
      notes: [
        ...(cards.length ? [{ text: tn('wizardFoundIn', cards.length, read.length), tone: 'ok' } as const] : []),
        ...(field === 'applied' ? this.markerWordsNote() : []),
      ],
      legend,
      offers: field === 'applied' ? undefined : list.offers(),
      hint: LIST_HINT,
      actions: [
        {
          label: t('back'),
          run: () => this.go(previous ? { name: 'list-pick', field: previous.field } : { name: 'list' }),
          disabled: !previous && !list.offers().length,
        },
        forward,
      ],
    };
  }

  private markerWordsNote(): Note[] {
    const words = this.list!.appliedWords();
    return words ? [{ text: t('wizardMarkerByWords', words.join(' / ')), tone: 'warn' }] : [];
  }

  private markerView(): PanelView {
    const list = this.list!;
    const read = list.read('applied');
    const cards = list.cardElements();
    const { proposal } = this.marker!;
    const proposed = proposal !== null && list.entry()?.applied === proposal;
    let text = t('wizardMarkerStep');
    if (proposed) text = t('wizardMarkerProposed');
    else if (read.length) text = t('wizardMarkersHighlighted');
    return {
      title: t('appliedMarker'),
      text,
      notes: [
        ...(read.length ? [{ text: tn('wizardFoundIn', cards.length, read.length), tone: 'ok' } as const] : []),
        ...this.markerWordsNote(),
      ],
      legend: this.highlight({ card: cards, applied: read }),
      hint: LIST_HINT,
      actions: [
        { label: t('save'), primary: true, disabled: !read.length, run: () => void this.save() },
        ...(proposed ? [{ label: t('wizardNotThis'), run: () => void this.dismiss(proposal) }] : []),
      ],
    };
  }

  private async dismiss(proposal: string): Promise<void> {
    try {
      await dismissMarker(this.domain, proposal);
      this.close();
    } catch (error) {
      this.fail(t('wizardCouldNotSaveChoice'), error);
    }
  }

  private offerView(): PanelView {
    const draft = this.offer!;
    const offer = draft.offer();
    const apply = draft.read('apply');
    const legend = this.highlight({ title: draft.read('title'), company: draft.read('company'), apply });
    const notes: Note[] = apply.length
      ? [{ text: t('wizardApplyFound'), tone: 'ok' }]
      : [{ text: t('wizardNoApply'), tone: 'warn' }];
    return {
      title: t('wizardOfferViewTitle'),
      text: t('wizardOfferViewText'),
      notes: [...notes, ...this.builtInNote()],
      legend,
      offers: offer ? [offer] : [],
      actions: [
        apply.length
          ? { label: t('wizardLooksRight'), primary: true, disabled: !draft.entry(), run: () => void this.save() }
          : { label: t('wizardPickButton'), primary: true, run: () => this.go({ name: 'offer-pick', field: 'apply' }) },
        { label: t('wizardFixManually'), run: () => this.go({ name: 'offer-pick', field: 'title' }) },
      ],
    };
  }

  private offerPickView(field: OfferField): PanelView {
    const draft = this.offer!;
    const index = OFFER_STEPS.findIndex((s) => s.field === field);
    const { title, text } = OFFER_STEPS[index]!;
    const read = draft.read(field);
    const legend = this.highlight({ [field]: read });
    const next = OFFER_STEPS[index + 1];
    const previous = OFFER_STEPS[index - 1];
    const choice = this.readingChoice(field);
    return {
      title: `${index + 1}/${OFFER_STEPS.length} · ${title}`,
      text,
      notes: choice ? [] : this.offerPickNotes(field, read),
      choice,
      legend,
      hint: field === 'apply' ? LIST_HINT : OFFER_HINT,
      actions: [
        {
          label: t('back'),
          run: () => this.go(previous ? { name: 'offer-pick', field: previous.field } : { name: 'offer' }),
          disabled: !previous && !draft.offer(),
        },
        {
          label: t('next'),
          primary: true,
          disabled: !read.length,
          run: () => this.go(next ? { name: 'offer-pick', field: next.field } : { name: 'offer' }),
        },
      ],
    };
  }

  private readingChoice(field: OfferField): PanelChoice | undefined {
    if (field === 'apply') return undefined;
    const readings = this.offer!.readings(field);
    if (!readings) return undefined;
    const options = readings.map(({ text, own, selected }) => ({
      text,
      selected,
      pick: () => {
        const error = this.offer!.selectReading(field, own);
        this.notes = error ? [{ text: error, tone: 'err' }] : [];
        this.render();
      },
    }));
    return { label: t('wizardReadAs'), options };
  }

  private offerPickNotes(field: OfferField, read: Element[]): Note[] {
    if (field !== 'apply') {
      if (read.length) return [{ text: t('wizardReads', this.offer!.text(field)), tone: 'ok' }];
      const described = this.offer!.described?.[field];
      return described ? [{ text: t('wizardDescribed', described), tone: 'ok' }] : [];
    }
    const others = this.offer!.otherApplyButtons();
    const elsewhere: Note[] = others ? [{ text: tn('wizardOtherButtons', others), tone: 'ok' }] : [];
    if (read.length) return [{ text: tn('wizardCopies', read.length), tone: 'ok' }, ...elsewhere];
    return [{ text: t('wizardNoButton'), tone: 'warn' }, ...elsewhere];
  }

  private savedView(list: boolean, otherDomain: string | null): PanelView {
    this.highlight({});
    return {
      title: t('wizardSaved'),
      text: this.marker
        ? t('wizardSavedMarker', this.domain)
        : list
          ? t('wizardSavedList', this.domain)
          : t('wizardSavedOffer', this.domain),
      notes: otherDomain ? [{ text: t('wizardOtherDomain', otherDomain), tone: 'warn' }] : [],
      actions: otherDomain
        ? [
            {
              label: t('wizardAddDomain', otherDomain),
              primary: true,
              run: () => void this.addDomain(list, otherDomain),
            },
            { label: t('close'), run: () => this.close() },
          ]
        : [{ label: t('close'), primary: true, run: () => this.close() }],
    };
  }

  private async save(): Promise<void> {
    const listMode = this.mode !== 'offer';
    try {
      const local = await loadLocalPortals();
      const config = mergePortals(BUILTIN_PORTALS, local);
      const current = config[this.domain] ?? null;
      const list = listMode ? this.list!.entry() : listSelectors(current);
      const offer = listMode ? { ...(current?.offer && { offer: current.offer }) } : this.offer!.entry();
      const entry = { ...list, ...offer } as PortalEntry;
      const errors = validatePortalEntry(entry);
      if (errors.length > 0) {
        this.notes = errors.map((text) => ({ text, tone: 'err' }));
        this.render();
        return;
      }
      if (!current || !sameContent(entry, current)) {
        await saveLocalPortals(setLocalEntry(BUILTIN_PORTALS, local, this.domain, entry));
      }
      if (entry.applied) await clearDismissedMarkers(this.domain);
      const urls = listMode && !this.marker ? this.list!.offers().map((o) => o.url) : [];
      const otherDomain = offerDomain(urls, this.domain, config);
      this.go({ name: 'saved', list: listMode, otherDomain });
      if (!otherDomain) this.closeSoon();
    } catch (error) {
      this.fail(t('couldNotSave'), error);
    }
  }

  private closeSoon(): void {
    const panel = this.ui.panel;
    const schedule = () => {
      clearTimeout(this.autoClose);
      this.autoClose = setTimeout(() => this.close(), AUTO_CLOSE_MS);
    };
    panel.addEventListener('mouseenter', () => clearTimeout(this.autoClose));
    panel.addEventListener('mouseleave', schedule);
    schedule();
  }

  private async addDomain(list: boolean, domain: string): Promise<void> {
    try {
      const local = await loadLocalPortals();
      const added = addPortalDomain(BUILTIN_PORTALS, local, domain);
      if (added !== local) await saveLocalPortals(added);
      const granted = await sendToBackground({ type: 'openSiteAccess', domain });
      this.go({ name: 'saved', list, otherDomain: null });
      this.notes = [
        granted
          ? { text: t('wizardDomainAdded', domain), tone: 'ok' }
          : { text: t('wizardDomainAddedAllow', domain), tone: 'warn' },
      ];
      this.render();
      if (granted) this.closeSoon();
    } catch (error) {
      this.fail(t('wizardCouldNotAdd', domain), error);
    }
  }
}
