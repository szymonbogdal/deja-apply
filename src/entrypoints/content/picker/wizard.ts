import { mergePortals, sameContent, setLocalEntry } from '@/lib/config/layers';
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
import { elementText } from '@/lib/extract/dom';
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
import { renderPanel, type PanelAction, type PanelView } from './panel';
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
  { field: 'title', title: 'Job title', text: 'Click the job title in any offer.' },
  { field: 'company', title: 'Company', text: 'Click the company name, or its logo, in any offer.' },
  {
    field: 'applied',
    title: '“Applied” marker (optional)',
    text: 'If the site marks offers you have applied to, click that marker on one of them. DejaApply imports those offers. Skip when there is none.',
  },
];

const OFFER_STEPS: { field: OfferField; title: string; text: string }[] = [
  { field: 'title', title: 'Job title', text: 'Click the job title of this offer.' },
  { field: 'company', title: 'Company', text: 'Click the company name, or its logo.' },
  {
    field: 'apply',
    title: '“Apply” button',
    text: 'Click the button you apply with, like “Apply” or “Send CV”. After you click it, DejaApply asks whether you applied.',
  },
];

const SCOPES: Partial<Record<PickerMode, string>> = {
  list: 'Offer lists · use a page that lists many offers, like search results',
  offer: 'Offer pages · use the page of a single offer',
};

const AUTO_CLOSE_MS = 3000;

const LIST_HINT = '↑ ↓ widen or narrow the outline · click something highlighted to leave it out · Esc cancels';
const OFFER_HINT = '↑ ↓ widen or narrow the outline · Esc cancels';

function offerDomain(urls: (string | undefined)[], domain: string, config: PortalConfig): string | null {
  const counts = new Map<string, number>();
  for (const url of urls) {
    const host = url ? new URL(url).hostname : '';
    if (host && host !== domain && !host.endsWith(`.${domain}`)) counts.set(host, (counts.get(host) ?? 0) + 1);
  }
  const [host, count] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [];
  if (!host || count! * 2 < urls.length || findPortal(config, host)) return null;
  const other = siteDomain(config, host);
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
      this.fail('Could not start', error);
      return;
    }
    this.go(this.list.offers().length > 0 ? { name: 'list' } : { name: 'list-pick', field: 'title' });
  }

  close(): void {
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
    const view = this.view();
    const picking = this.step.name === 'list-pick' || this.step.name === 'offer-pick';
    this.pointer.setPicking(picking);
    this.ui.hideOwnUi(this.step.name !== 'saved');
    this.ui.panel.classList.toggle('left', this.left);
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
        return { title: 'Looking for offers…', actions: [] };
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
          title: '“Applied” marker',
          text: 'No offers found on this page. Open a list of offers on this site and pick the marker there.',
          actions: [{ label: 'Close', primary: true, run: () => this.close() }],
        };
      case 'saved':
        return this.savedView(step.list, step.otherDomain);
    }
  }

  private builtInNote(): Note[] {
    return this.domain in BUILTIN_PORTALS
      ? [
          {
            text: 'Your version replaces the built-in one; the options tell you when the built-in one changes.',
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
    if (list.confidence === 'low') notes.push({ text: 'Not sure this is the list of offers: check it.', tone: 'warn' });
    if (!list.read('company').length) notes.push({ text: 'No company name found: pick it by hand.', tone: 'warn' });
    const marker = this.foundMarker !== null && list.entry()?.applied === this.foundMarker;
    if (marker) {
      const count = list.read('applied').length;
      notes.push({
        text: `Found the “Applied” marker on ${count === 1 ? '1 offer' : `${count} offers`}. DejaApply imports them.`,
        tone: 'ok',
      });
    }
    return {
      title: 'Offers on this page',
      text: `Found ${offers.length} offers. Check that the highlighted titles and companies are right.`,
      notes: [...notes, ...this.builtInNote()],
      legend,
      offers,
      actions: [
        { label: 'Looks right, save', primary: true, disabled: !list.entry(), run: () => void this.save() },
        { label: 'Fix manually', run: () => this.go({ name: 'list-pick', field: 'title' }) },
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
          label: 'Next',
          primary: true,
          disabled: field !== 'applied' && !read.length,
          run: () => this.go({ name: 'list-pick', field: next.field }),
        }
      : { label: read.length ? 'Next' : 'Skip', primary: true, run: () => this.go({ name: 'list' }) };
    const previous = LIST_STEPS[index - 1];
    return {
      title: `${index + 1}/${LIST_STEPS.length} · ${title}`,
      text: found
        ? 'The highlighted markers are what DejaApply imports. Click one only if it is not that marker.'
        : text,
      notes: cards.length ? [{ text: `Found in ${read.length} of ${cards.length} offers.`, tone: 'ok' }] : [],
      legend,
      offers: field === 'applied' ? undefined : list.offers(),
      hint: LIST_HINT,
      actions: [
        {
          label: 'Back',
          run: () => this.go(previous ? { name: 'list-pick', field: previous.field } : { name: 'list' }),
          disabled: !previous && !list.offers().length,
        },
        forward,
      ],
    };
  }

  private markerView(): PanelView {
    const list = this.list!;
    const read = list.read('applied');
    const cards = list.cardElements();
    const { proposal } = this.marker!;
    const proposed = proposal !== null && list.entry()?.applied === proposal;
    let text = 'Click the marker the site shows on the offers you have applied to.';
    if (proposed) {
      text =
        'DejaApply found this marker on the highlighted offers. Save it if it marks the offers you have applied to, or click the right one.';
    } else if (read.length) {
      text = 'The highlighted markers are what DejaApply imports. Click one only if it is not that marker.';
    }
    return {
      title: '“Applied” marker',
      text,
      notes: read.length ? [{ text: `Found in ${read.length} of ${cards.length} offers.`, tone: 'ok' }] : [],
      legend: this.highlight({ card: cards, applied: read }),
      hint: LIST_HINT,
      actions: [
        { label: 'Save', primary: true, disabled: !read.length, run: () => void this.save() },
        ...(proposed ? [{ label: 'Not this', run: () => void this.dismiss(proposal) }] : []),
      ],
    };
  }

  private async dismiss(proposal: string): Promise<void> {
    try {
      await dismissMarker(this.domain, proposal);
      this.close();
    } catch (error) {
      this.fail('Could not save your choice', error);
    }
  }

  private offerView(): PanelView {
    const draft = this.offer!;
    const offer = draft.offer();
    const apply = draft.read('apply');
    const legend = this.highlight({ title: draft.read('title'), company: draft.read('company'), apply });
    const notes: Note[] = apply.length
      ? [{ text: 'DejaApply asks whether you applied after you click the highlighted “Apply” button.', tone: 'ok' }]
      : [{ text: 'No “Apply” button found: pick it.', tone: 'warn' }];
    return {
      title: 'This offer',
      text: draft.fromJsonLd
        ? 'The title and company come from the description of the offer the page gives to search engines.'
        : 'Check the highlighted title, company and “Apply” button.',
      notes: [...notes, ...this.builtInNote()],
      legend,
      offers: offer ? [offer] : [],
      actions: [
        apply.length
          ? { label: 'Looks right, save', primary: true, disabled: !draft.entry(), run: () => void this.save() }
          : { label: 'Pick the button', primary: true, run: () => this.go({ name: 'offer-pick', field: 'apply' }) },
        { label: 'Fix manually', run: () => this.go({ name: 'offer-pick', field: 'title' }) },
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
    // An offer read from JSON-LD has no title or company to go back to.
    const previous = field === 'apply' && draft.fromJsonLd ? undefined : OFFER_STEPS[index - 1];
    return {
      title: `${index + 1}/${OFFER_STEPS.length} · ${title}`,
      text,
      notes: this.offerPickNotes(field, read),
      legend,
      hint: OFFER_HINT,
      actions: [
        {
          label: 'Back',
          run: () => {
            if (previous) return this.go({ name: 'offer-pick', field: previous.field });
            draft.reset();
            this.startOffer();
          },
        },
        {
          label: 'Next',
          primary: true,
          disabled: !read.length,
          run: () => this.go(next ? { name: 'offer-pick', field: next.field } : { name: 'offer' }),
        },
      ],
    };
  }

  private offerPickNotes(field: OfferField, read: Element[]): Note[] {
    if (field !== 'apply') return read.length ? [{ text: `Reads “${elementText(read[0])}”.`, tone: 'ok' }] : [];
    if (read.length)
      return [{ text: `Found ${read.length === 1 ? '1 copy' : `${read.length} copies`} on this page.`, tone: 'ok' }];
    return [{ text: 'No such button here, like on an expired offer? Open another offer of this site.', tone: 'warn' }];
  }

  private savedView(list: boolean, otherDomain: string | null): PanelView {
    this.highlight({});
    return {
      title: 'Saved',
      text: this.marker
        ? `DejaApply now saves the offers that ${this.domain} marks as applied.`
        : `${list ? 'Offers on the lists' : 'Offer pages'} of ${this.domain} get marked now.`,
      notes: otherDomain
        ? [{ text: `The offers of this list open on ${otherDomain}. Mark them there too?`, tone: 'warn' }]
        : [],
      actions: otherDomain
        ? [
            { label: `Add ${otherDomain}`, primary: true, run: () => void this.addDomain(list, otherDomain) },
            { label: 'Close', run: () => this.close() },
          ]
        : [{ label: 'Close', primary: true, run: () => this.close() }],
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
      this.fail('Could not save', error);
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
      if (!findPortal(mergePortals(BUILTIN_PORTALS, local), domain)) {
        await saveLocalPortals(setLocalEntry(BUILTIN_PORTALS, local, domain, {}));
      }
      const granted = await sendToBackground({ type: 'openSiteAccess', domain });
      this.go({ name: 'saved', list, otherDomain: null });
      this.notes = [
        granted
          ? { text: `Added ${domain}.`, tone: 'ok' }
          : { text: `Added ${domain}. Allow access to it in the DejaApply tab that has just opened.`, tone: 'warn' },
      ];
      this.render();
      if (granted) this.closeSoon();
    } catch (error) {
      this.fail(`Could not add ${domain}`, error);
    }
  }
}
