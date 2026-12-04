import { OWN_TEXT_PREFIX, type OfferSelectors } from '@/lib/config/portals';
import { clickedButton, proposeApplyButton } from '@/lib/detect/apply-button';
import { proposeOfferFields } from '@/lib/detect/offer-fields';
import { elementText, ownText, queryAll } from '@/lib/extract/dom';
import { extractPageOffer, pageField } from '@/lib/extract/offer';
import type { OfferData } from '@/lib/matching/types';
import { ownTextSelector, pageButtonSelector, pageFieldSelector } from '@/lib/selectors/fields';
import { selectorList } from '@/lib/selectors/list';
import { t } from '@/platform/i18n';

export type OfferField = 'title' | 'company' | 'apply';
type TextField = Exclude<OfferField, 'apply'>;

const visibleButtons = (selector: string) => queryAll(document, selector).filter((el) => el.checkVisibility());

export class OfferDraft {
  private selectors: Partial<Record<TextField, string>>;
  private sources: Partial<Record<TextField, Element>> = {};
  private applyButtons: string[];
  readonly described = extractPageOffer(document, null);

  constructor(current: OfferSelectors | undefined) {
    const proposed = proposeOfferFields(document, this.described);
    this.selectors = {
      title: current?.title ?? proposed.title,
      company: current?.company ?? proposed.company,
    };
    const apply = current?.apply ?? proposeApplyButton(document);
    this.applyButtons = apply ? selectorList(apply) : [];
  }

  read(field: OfferField): Element[] {
    if (field === 'apply') return this.applyButtons.flatMap(visibleButtons);
    const selector = this.selectors[field];
    const element = selector && pageField(document, selector)?.element;
    return element ? [element] : [];
  }

  otherApplyButtons(): number {
    return this.applyButtons.filter((selector) => !visibleButtons(selector).length).length;
  }

  text(field: TextField): string {
    const selector = this.selectors[field];
    return (selector && pageField(document, selector)?.text) || '';
  }

  offer(): OfferData | null {
    const [title, company] = [this.text('title'), this.text('company')];
    return title && company ? { title, company } : null;
  }

  /** Both ways to read a field whose element holds a label and the value: "Acme" and "Company: Acme". */
  readings(field: TextField): { text: string; own: boolean; selected: boolean }[] | null {
    const element = this.source(field);
    if (!element) return null;
    const [whole, own] = [elementText(element), ownText(element)];
    if (!own || own === whole) return null;
    const readsOwn = this.readsOwnText(field);
    return [
      { text: own, own: true, selected: readsOwn },
      { text: whole, own: false, selected: !readsOwn },
    ];
  }

  selectReading(field: TextField, own: boolean): string | null {
    if (own === this.readsOwnText(field)) return null;
    const element = this.source(field);
    const selector = element && (own ? ownTextSelector(element) : pageFieldSelector(element));
    if (!selector) return t('pickNoText');
    this.selectors[field] = selector;
    this.sources[field] = element;
    return null;
  }

  /** The picked element, not the selector's match: that may be a wrapper with the same text but no text of its own. */
  private source(field: TextField): Element | undefined {
    return this.sources[field] ?? this.read(field)[0];
  }

  private readsOwnText(field: TextField): boolean {
    return !!this.selectors[field]?.startsWith(OWN_TEXT_PREFIX);
  }

  click(field: OfferField, el: Element): string | null {
    if (field === 'apply') return this.clickButton(clickedButton(el));
    const selector = pageFieldSelector(el);
    if (!selector) return t('pickNoText');
    this.selectors[field] = selector;
    this.sources[field] = el;
    return null;
  }

  entry(): { offer: OfferSelectors } | null {
    const { title, company } = this.selectors;
    const apply = this.applyButtons.join(', ');
    return title && company && apply && this.offer() ? { offer: { title, company, apply } } : null;
  }

  private clickButton(button: Element): string | null {
    const reading = this.applyButtons.filter((selector) => button.closest(selector));
    if (reading.length) {
      this.applyButtons = this.applyButtons.filter((selector) => !reading.includes(selector));
      return null;
    }
    const selector = pageButtonSelector(button);
    if (!selector) return t('pickUnrecognized');
    this.applyButtons.push(selector);
    return null;
  }
}
