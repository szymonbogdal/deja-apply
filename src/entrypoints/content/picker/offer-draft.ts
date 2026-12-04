import { OWN_TEXT_PREFIX, type OfferSelectors } from '@/lib/config/portals';
import { clickedButton, proposeApplyButton } from '@/lib/detect/apply-button';
import { proposeOfferFields } from '@/lib/detect/offer-fields';
import { elementText, ownText, queryAll } from '@/lib/extract/dom';
import { extractPageOffer, pageField } from '@/lib/extract/offer';
import type { OfferData } from '@/lib/matching/types';
import { ownTextSelector, pageButtonSelector, pageFieldSelector } from '@/lib/selectors/fields';
import { t } from '@/platform/i18n';

export type OfferField = 'title' | 'company' | 'apply';
type TextField = Exclude<OfferField, 'apply'>;

export class OfferDraft {
  private selectors: Partial<Record<OfferField, string>>;
  private sources: Partial<Record<TextField, Element>> = {};
  readonly described = extractPageOffer(document, null);

  constructor(current: OfferSelectors | undefined) {
    const proposed = proposeOfferFields(document, this.described);
    this.selectors = {
      title: current?.title ?? proposed.title,
      company: current?.company ?? proposed.company,
      apply: current?.apply ?? proposeApplyButton(document) ?? undefined,
    };
  }

  read(field: OfferField): Element[] {
    const selector = this.selectors[field];
    if (!selector) return [];
    if (field !== 'apply') {
      const element = pageField(document, selector)?.element;
      return element ? [element] : [];
    }
    return queryAll(document, selector).filter((el) => el.checkVisibility());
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
    const selector = field === 'apply' ? pageButtonSelector(clickedButton(el)) : pageFieldSelector(el);
    if (!selector) {
      return field === 'apply' ? t('pickUnrecognized') : t('pickNoText');
    }
    this.selectors[field] = selector;
    if (field !== 'apply') this.sources[field] = el;
    return null;
  }

  entry(): { offer: OfferSelectors } | null {
    const { title, company, apply } = this.selectors;
    return title && company && apply && this.offer() ? { offer: { title, company, apply } } : null;
  }
}
