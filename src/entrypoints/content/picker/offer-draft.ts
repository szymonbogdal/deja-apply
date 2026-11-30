import type { OfferSelectors } from '@/lib/config/portals';
import { clickedButton, proposeApplyButton } from '@/lib/detect/apply-button';
import { elementText, queryAll } from '@/lib/extract/dom';
import { extractPageOffer } from '@/lib/extract/offer';
import type { OfferData } from '@/lib/matching/types';
import { pageButtonSelector, pageFieldSelector } from '@/lib/selectors/fields';

export type OfferField = 'title' | 'company' | 'apply';

type Selectors = { title?: string; company?: string; apply?: string };

export class OfferDraft {
  private selectors: Selectors;
  private readonly jsonLd = extractPageOffer(document, null);

  constructor(private readonly current: OfferSelectors | undefined) {
    this.selectors = { ...current };
    this.selectors.apply ??= proposeApplyButton(document) ?? undefined;
  }

  reset(): void {
    this.selectors = { ...this.current, apply: this.selectors.apply };
  }

  get fromJsonLd(): boolean {
    return !this.selectors.title && !this.selectors.company && !!this.jsonLd;
  }

  read(field: OfferField): Element[] {
    const selector = this.selectors[field];
    const visible = selector ? queryAll(document, selector).filter((el) => el.checkVisibility()) : [];
    return field === 'apply' ? visible : visible.slice(0, 1);
  }

  offer(): OfferData | null {
    if (this.fromJsonLd) return this.jsonLd;
    const [title, company] = [elementText(this.read('title')[0]), elementText(this.read('company')[0])];
    return title && company ? { title, company } : null;
  }

  click(field: OfferField, el: Element): string | null {
    const selector = field === 'apply' ? pageButtonSelector(clickedButton(el)) : pageFieldSelector(el);
    if (!selector) {
      return field === 'apply'
        ? 'This element says nothing DejaApply could recognize. Try a wider outline (↑).'
        : 'This element has no text to read. Try a wider outline (↑).';
    }
    this.selectors[field] = selector;
    return null;
  }

  entry(): { offer: OfferSelectors } | null {
    const { title, company, apply } = this.selectors;
    if (!apply || !this.offer()) return null;
    if (this.fromJsonLd) return { offer: { apply } };
    return title && company ? { offer: { title, company, apply } } : null;
  }
}
