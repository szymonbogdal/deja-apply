import { elementText, queryAll } from '../extract/dom';
import type { OfferData } from '../matching/types';
import { pageFieldSelector } from '../selectors/fields';

function textElements(doc: Document, wanted: string): Element[] {
  const key = wanted.toLowerCase();
  const matches = queryAll(doc.body, '*').filter((el) => elementText(el).toLowerCase() === key && el.checkVisibility());
  return matches.filter((el) => !matches.some((other) => other !== el && el.contains(other)));
}

const mainHeading = (doc: Document) =>
  queryAll(doc.body, 'h1').find((el) => elementText(el) && el.checkVisibility()) ?? null;

const headingFirst = (els: Element[]) => els.find((el) => el.localName === 'h1') ?? els[0] ?? null;

const selectorFor = (el: Element | null) => (el && pageFieldSelector(el)) ?? undefined;

export function proposeOfferFields(doc: Document, described: OfferData | null): { title?: string; company?: string } {
  if (!described) return { title: selectorFor(mainHeading(doc)) };
  return {
    title: selectorFor(headingFirst(textElements(doc, described.title))),
    company: selectorFor(textElements(doc, described.company)[0] ?? null),
  };
}
