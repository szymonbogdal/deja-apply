import type { OfferSelectors } from '@/lib/config/portals';
import { elementText, queryAll } from '@/lib/extract/dom';
import { extractPageOffer } from '@/lib/extract/offer';
import type { OfferData } from '@/lib/matching/types';
import { pageFieldSelector } from '@/lib/selectors/fields';

export type OfferField = 'title' | 'company';

export class OfferDraft {
  private selectors: Partial<OfferSelectors>;
  private readonly jsonLd = extractPageOffer(document, null);

  constructor(private readonly current: OfferSelectors | undefined) {
    this.selectors = { ...current };
  }

  reset(): void {
    this.selectors = { ...this.current };
  }

  get fromJsonLd(): boolean {
    return !this.selectors.title && !this.selectors.company && !!this.jsonLd;
  }

  read(field: OfferField): Element | null {
    const selector = this.selectors[field];
    return (selector && queryAll(document, selector).find((el) => el.checkVisibility())) || null;
  }

  offer(): OfferData | null {
    if (this.fromJsonLd) return this.jsonLd;
    const [title, company] = [elementText(this.read('title')), elementText(this.read('company'))];
    return title && company ? { title, company } : null;
  }

  click(field: OfferField, el: Element): string | null {
    const selector = pageFieldSelector(el);
    if (!selector) return 'This element has no text to read. Try a wider outline (↑).';
    this.selectors[field] = selector;
    return null;
  }

  entry(): { offer?: OfferSelectors } | null {
    if (this.fromJsonLd) return {};
    const { title, company } = this.selectors;
    return title && company ? { offer: { title, company } } : null;
  }
}
