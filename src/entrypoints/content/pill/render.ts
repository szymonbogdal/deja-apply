import baseCss from '@/assets/style.css?inline';
import { MATCH_SYMBOLS, summarizeMatch } from '@/lib/matching/describe';
import type { MatchResult, OfferData } from '@/lib/matching/types';
import { el, iconButton, logo } from '../elements';
import { actionButtons, matchTitle, openApplication, type OfferActions } from '../offer-actions';
import { dock } from '../own-ui';

const CSS = `
.pill { display: flex; align-items: center; gap: 8px; width: max-content; max-width: min(520px, calc(100vw - 32px));
  padding: 6px 6px 6px 8px; border: 1px solid var(--line); border-radius: var(--pill-radius); background: var(--surface);
  box-shadow: var(--shadow); }
.pill[class*='lv-'] { border-color: color-mix(in srgb, var(--lv) 55%, var(--line)); }
.pill.no-reply { border-style: dashed; }
.pill .lv-ico { width: 24px; height: 24px; border-radius: 8px; font-size: 13px; }
.pill.no-reply .lv-ico { background: var(--surface-2); color: var(--lv); outline: 1.5px dashed var(--lv); outline-offset: -1.5px; }
.summary { display: flex; align-items: center; gap: 8px; min-width: 0; margin: -4px 0 -4px -4px; padding: 4px 8px 4px 4px;
  border: 0; border-radius: var(--radius-sm); background: none; color: inherit; text-align: left; text-decoration: none; cursor: help; }
a.summary, button.summary { cursor: pointer; }
a.summary:hover, button.summary:hover { background: var(--surface-2); }
.text { display: grid; min-width: 0; }
.text b, .text span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.text span { color: var(--muted); font-size: 12px; }
.actions { display: flex; flex: none; gap: 6px; }
`;

export interface PillState {
  result: MatchResult | null;
  offer: OfferData | null;
  actions: OfferActions | null;
  onSetUp?: () => void;
}

const text = (main: string, sub: string) => el('span', 'text', el('b', '', main), el('span', '', sub));

function matchSummary(result: MatchResult): { summary: HTMLElement; noReply: number | null } {
  const { main, sub, noReply } = summarizeMatch(result);
  const { best } = result;
  const { title, opensApplication } = matchTitle(result, noReply);
  let summary: HTMLElement;
  if (opensApplication) {
    summary = el('button', 'summary');
    (summary as HTMLButtonElement).type = 'button';
    summary.addEventListener('click', () => openApplication(best.id));
  } else if (best.url) {
    summary = Object.assign(el('a', 'summary'), { href: best.url, target: '_blank', rel: 'noopener noreferrer' });
  } else {
    summary = el('div', 'summary');
  }
  summary.title = title;
  const details = [sub, best.company, best.title].filter(Boolean).join(' · ');
  summary.append(el('i', 'lv-ico', MATCH_SYMBOLS[result.level]), text(main, details));
  return { summary, noReply };
}

function pillContent({ result, offer, actions, onSetUp }: PillState): HTMLElement {
  const pill = el('div', 'pill');
  let noReply: number | null = null;
  if (result) {
    const match = matchSummary(result);
    noReply = match.noReply;
    pill.classList.add(`lv-${result.level}`);
    pill.classList.toggle('no-reply', noReply !== null);
    pill.append(match.summary);
  } else if (offer) {
    pill.append(logo(), text('Not saved yet', `${offer.company} · ${offer.title}`));
  } else if (onSetUp) {
    const setUp = el('button', 'btn sm primary', 'Set up');
    setUp.type = 'button';
    setUp.title = 'Pick the job title, the company and the “Apply” button of this offer';
    setUp.addEventListener('click', onSetUp);
    pill.append(logo(), text('Cannot read this offer', 'This site’s offer pages are not set up'), setUp);
  }
  if (actions) pill.append(el('span', 'actions', ...actionButtons(result, noReply, actions)));
  pill.append(iconButton('minimize', 'Collapse', () => dock.collapse(true)));
  return pill;
}

export function renderPill(state: PillState): void {
  if (!state.result && !state.offer && !state.onSetUp) return removePill();
  const shadow = dock.slot('pill');
  dock.setLevel(state.result?.level ?? null);
  shadow.replaceChildren(el('style', '', baseCss + CSS), el('div', 'ui', pillContent(state)));
}

export function removePill(): void {
  dock.setLevel(null);
  dock.remove('pill');
}
