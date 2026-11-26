import { cleanUrl } from '../matching/url';
import { normalizeCompany } from '../matching/normalize';
import { pickCompanies, pickTitles } from './fields';
import { findOfferList } from './list';
import type { ListDetection } from './types';

function offerUrl(card: Element, links: Element[], base: string): string | undefined {
  const link = links.find((l) => card.contains(l));
  return (link && cleanUrl(link.getAttribute('href') ?? '', base)) || undefined;
}

/** Proposes where the offers, titles and companies of an unknown list are. Cards without a title are left out. */
export function detectList(doc: Document, base: string, knownCompanies: string[] = []): ListDetection | null {
  const list = findOfferList(doc, base);
  if (!list) return null;
  const known = new Set(knownCompanies.map(normalizeCompany).filter(Boolean));
  const contexts = list.cards.map((card) => ({ card, url: offerUrl(card, list.links, base) }));
  const titles = pickTitles(contexts, known);
  if (!titles) return null;
  const titled = contexts.flatMap((context, i) => {
    const title = titles.elements[i];
    return title ? [{ ...context, title }] : [];
  });
  const companies = pickCompanies(
    titled,
    titled.map((offer) => offer.title),
    known,
    titles.jobList,
  );
  return {
    offers: titled.map((offer, i) => ({ ...offer, company: companies?.elements[i] })),
    confidence: { cards: list.confidence, title: titles.confidence, company: companies?.confidence ?? null },
  };
}
