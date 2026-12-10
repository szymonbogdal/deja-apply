import { elementText, queryAll } from '../extract/dom';
import type { OfferData } from '../matching/types';
import { pageFieldSelector } from '../selectors/page';
import { pageHeading } from './offer-page';

function elementsShowing(doc: Document, wanted: string): Element[] {
  const key = wanted.toLowerCase();
  const matches = queryAll(doc.body, '*').filter((el) => elementText(el).toLowerCase() === key && el.checkVisibility());
  return matches.filter((el) => !matches.some((other) => other !== el && el.contains(other)));
}

const headingFirst = (els: Element[]) => els.find((el) => el.localName === 'h1') ?? els[0] ?? null;

const selectorFor = (el: Element | null) => (el && pageFieldSelector(el)) ?? undefined;

export function proposeOfferFields(doc: Document, described: OfferData | null): { title?: string; company?: string } {
  if (!described) return { title: selectorFor(pageHeading(doc)) };
  return {
    title: selectorFor(headingFirst(elementsShowing(doc, described.title))),
    company: selectorFor(elementsShowing(doc, described.company)[0] ?? null),
  };
}
