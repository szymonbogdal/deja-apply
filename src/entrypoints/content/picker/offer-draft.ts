import type { OfferSelectors } from '@/lib/config/portals';
import { clickedButton, proposeApplyButton } from '@/lib/detect/apply-button';
import { proposeOfferFields } from '@/lib/detect/offer-fields';
import { elementText, queryAll } from '@/lib/extract/dom';
import { extractPageOffer } from '@/lib/extract/offer';
import type { OfferData } from '@/lib/matching/types';
import { pageButtonSelector, pageFieldSelector } from '@/lib/selectors/fields';

export type OfferField = 'title' | 'company' | 'apply';

export class OfferDraft {
  private selectors: Partial<Record<OfferField, string>>;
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
    const visible = selector ? queryAll(document, selector).filter((el) => el.checkVisibility()) : [];
    return field === 'apply' ? visible : visible.slice(0, 1);
  }

  offer(): OfferData | null {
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
    return title && company && apply && this.offer() ? { offer: { title, company, apply } } : null;
  }
}
