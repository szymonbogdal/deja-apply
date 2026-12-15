import type { ListSelectors } from '@/lib/config/portals';
import { detectList } from '@/lib/detect/detect';
import { entryFromDetection, listAroundTitles } from '@/lib/detect/entry';
import type { Confidence } from '@/lib/detect/types';
import { fieldElement, findCards, markerElement, readCard, type CardData } from '@/lib/extract/cards';
import { fieldSelector, markerSelector, type MarkerSelector } from '@/lib/selectors/fields';
import { t } from '@/platform/i18n';

export type ListField = 'title' | 'company' | 'applied';

interface Field {
  selector?: string;
  words?: string[];
  picked: Element[];
  excluded: Element[];
  proposed?: boolean;
}

type Proposal = Partial<ListSelectors> & { card: string };

const FIELDS: ListField[] = ['title', 'company', 'applied'];

const CONFIDENCE_ORDER: Confidence[] = ['low', 'medium', 'high'];

export class ListDraft {
  private card = '';
  private link?: string;
  private cards: Element[] = [];
  private fields: Record<ListField, Field> = {
    title: { picked: [], excluded: [] },
    company: { picked: [], excluded: [] },
    applied: { picked: [], excluded: [] },
  };

  private constructor(
    private base: string,
    proposal: Proposal | null,
    readonly confidence: Confidence | null,
  ) {
    if (!proposal) return;
    this.card = proposal.card;
    this.link = proposal.link;
    this.cards = findCards(document, { title: '', company: '', ...proposal }, base);
    for (const field of FIELDS) {
      const selector = proposal[field];
      if (!selector) continue;
      const words = field === 'applied' ? proposal.appliedWords : undefined;
      this.fields[field] = { selector, words, picked: [], excluded: [], proposed: true };
      this.fields[field].picked = this.read(field);
    }
  }

  static fromConfig(base: string, current: ListSelectors): ListDraft | null {
    const draft = new ListDraft(base, current, null);
    return draft.offers().length > 0 ? draft : null;
  }

  static fromPage(base: string, current: ListSelectors | null, knownCompanies: string[]): ListDraft {
    const configured = current && ListDraft.fromConfig(base, current);
    if (configured) return configured;
    const detection = detectList(document, base, knownCompanies);
    const proposal = detection && entryFromDetection(detection, base);
    if (!detection || !proposal) return new ListDraft(base, null, null);
    const levels = Object.values(detection.confidence).map((level) => CONFIDENCE_ORDER.indexOf(level ?? 'low'));
    return new ListDraft(base, proposal, CONFIDENCE_ORDER[Math.min(...levels)]!);
  }

  proposeMarker(selector: string): void {
    this.fields.applied = { selector, picked: [], excluded: [], proposed: true };
    this.fields.applied.picked = this.read('applied');
  }

  refresh(): boolean {
    if (!this.card) return false;
    const base = location.href;
    const cards = findCards(document, this.selectors(), base);
    const sameCards = cards.length === this.cards.length && cards.every((card, i) => card === this.cards[i]);
    const gone = FIELDS.some((field) =>
      [...this.fields[field].picked, ...this.fields[field].excluded].some((el) => !el.isConnected),
    );
    if (cards.length === 0 || (sameCards && !gone)) return false;
    this.base = base;
    this.cards = cards;
    if (!gone) return true;
    for (const field of FIELDS) {
      const { selector, words } = this.fields[field];
      this.fields[field] = selector
        ? { selector, words, picked: [], excluded: [], proposed: true }
        : { picked: [], excluded: [] };
      this.fields[field].picked = this.read(field);
    }
    return true;
  }

  cardElements(): Element[] {
    return this.cards;
  }

  read(field: ListField): Element[] {
    const { selector, words } = this.fields[field];
    if (!selector) return [];
    const read = (card: Element) =>
      field === 'applied' ? markerElement(card, selector, words) : fieldElement(card, selector);
    return this.cards.map(read).filter((el) => el !== null);
  }

  appliedWords(): string[] | undefined {
    return this.fields.applied.words;
  }

  offers(): CardData[] {
    const selectors = this.selectors();
    return this.cards.map((card) => readCard(card, selectors, this.base)).filter((offer) => offer.title);
  }

  /**
   * A click on what the field reads leaves it out. A click elsewhere in a card picks it, even if left out before: in
   * place of a proposal, or of the user's pick in that card. A title outside the cards adds the list around it.
   * Returns why nothing changed.
   */
  click(field: ListField, el: Element): string | null {
    const current = this.fields[field];
    const hit = this.read(field).find((read) => read === el || read.contains(el));
    if (hit) {
      current.excluded.push(hit);
      current.picked = current.picked.filter((pick) => !hit.contains(pick) && !pick.contains(hit));
      return this.update(field) ? null : t('pickNothingElse');
    }
    current.excluded = current.excluded.filter((other) => !other.contains(el) && !el.contains(other));
    const outside = !this.cards.some((card) => card.contains(el));
    if (outside) {
      if (field !== 'title') return t('pickInsideOffer');
      let list = listAroundTitles([...current.picked, el], this.base);
      if (!list && current.picked.length > 0) {
        list = listAroundTitles([el], this.base);
        if (list) current.picked = [];
      }
      if (!list) return t('pickNoList');
      this.card = list.card;
      this.link = list.link;
      this.cards = list.cards;
    }
    const card = this.cards.find((c) => c.contains(el));
    if (current.proposed && !outside) current.picked = [];
    current.picked = [...current.picked.filter((pick) => !card?.contains(pick)), el];
    current.proposed = current.proposed && outside;
    for (const other of outside ? FIELDS.filter((f) => f !== field) : []) this.update(other);
    if (this.update(field)) return null;
    return field === 'applied' ? t('pickNoMarker') : t('pickNoSelector');
  }

  entry(): ListSelectors | null {
    const { title, company, applied } = this.fields;
    if (!title.selector || !company.selector) return null;
    return {
      card: this.card,
      title: title.selector,
      company: company.selector,
      ...(this.link && { link: this.link }),
      ...(applied.selector && { applied: applied.selector }),
      ...(applied.selector && applied.words && { appliedWords: applied.words }),
    };
  }

  private selectors(): ListSelectors {
    const { title, company, applied } = this.fields;
    return {
      card: this.card,
      link: this.link,
      title: title.selector ?? '',
      company: company.selector ?? '',
      applied: applied.selector,
      appliedWords: applied.words,
    };
  }

  private update(field: ListField): boolean {
    const current = this.fields[field];
    current.picked = current.picked.filter((pick) => this.cards.some((card) => card.contains(pick)));
    const found = current.picked.length > 0 ? this.select(field, current) : null;
    current.selector = found?.selector;
    current.words = found?.words;
    return current.selector !== undefined;
  }

  private select(field: ListField, { picked, excluded }: Field): MarkerSelector | null {
    if (field === 'applied') return markerSelector(this.cards, picked, excluded);
    const selector = fieldSelector(this.cards, picked, excluded);
    return selector ? { selector } : null;
  }
}
