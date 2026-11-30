import { UI_ATTR } from '@/lib/extract/dom';
import {
  formatAppliedDate,
  MATCH_LABELS,
  MATCH_SYMBOLS,
  matchDetails,
  OPEN_APPLICATION_HINT,
  OPEN_OFFER_HINT,
  STATUS_LABELS,
} from '@/lib/matching/describe';
import type { MatchResult } from '@/lib/matching/types';
import { HOST_DISPLAY } from '../own-ui';

const PILL_ATTR = 'data-deja-apply-pill';

const CSS = `
:host { all: initial; }
.pill { display: flex; align-items: center; gap: 8px; max-width: 480px; padding: 6px 6px 6px 10px; border-radius: 12px;
  background: #fff; color: #111827; border: 1px solid #d1d5db; box-shadow: 0 4px 16px rgba(0,0,0,.18);
  font: 13px/1.3 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
.pill.same-offer { border-color: #16a34a; }
.pill.not-interested { border-color: #6b7280; }
.pill.likely-same { border-color: #d97706; }
.pill.same-company { border-color: #2563eb; }
.symbol { flex: none; display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; color: #fff; font-weight: 700; }
.same-offer .symbol, .symbol.same-offer { background: #16a34a; }
.not-interested .symbol, .symbol.not-interested { background: #4b5563; }
.likely-same .symbol, .symbol.likely-same { background: #d97706; }
.same-company .symbol, .symbol.same-company { background: #2563eb; }
.summary { display: flex; align-items: center; gap: 8px; min-width: 0; margin: -4px 0 -4px -6px; padding: 4px 8px 4px 6px;
  border-radius: 8px; color: inherit; text-decoration: none; cursor: help; }
a.summary, button.summary { cursor: pointer; }
a.summary:hover, button.summary:hover { background: #f3f4f6; }
a.summary:hover .offer, button.summary:hover .offer { color: #111827; text-decoration: underline; }
.text { min-width: 0; }
.text div { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.label { font-weight: 600; }
.offer { color: #4b5563; }
button { all: unset; cursor: pointer; box-sizing: border-box; font: inherit; }
.save { flex: none; padding: 4px 10px; border-radius: 999px; background: #2563eb; color: #fff; font-weight: 600; }
.save:hover { background: #1d4ed8; }
.save:disabled { cursor: progress; opacity: .7; }
.save.error { background: #dc2626; }
.not-interested-button { flex: none; padding: 4px 10px; border-radius: 999px; border: 1px solid #d1d5db; color: #374151; font-weight: 600; }
.not-interested-button:hover { background: #f3f4f6; }
.not-interested-button:disabled { cursor: progress; opacity: .7; }
.not-interested-button.error { border-color: #dc2626; color: #dc2626; }
.collapse { flex: none; width: 24px; height: 24px; border-radius: 50%; text-align: center; color: #6b7280; }
.collapse:hover { background: #f3f4f6; color: #111827; }
.expand { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%; color: #fff; font-weight: 700;
  background: #2563eb; box-shadow: 0 4px 16px rgba(0,0,0,.25); }
`;

export interface PillState {
  result: MatchResult | null;
  collapsed: boolean;
  onSave?: () => Promise<void>;
  onNotInterested?: () => Promise<void>;
  onSetUp?: () => void;
  onOpenApplication: (id: string) => void;
  onCollapse: (collapsed: boolean) => void;
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text = '',
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

const isSettled = (result: MatchResult | null) => result?.level === 'same-offer' || result?.level === 'not-interested';

function summaryElement(result: MatchResult, onOpenApplication: (id: string) => void): HTMLElement {
  const { best } = result;
  if (isSettled(result)) {
    const button = element('button', 'summary');
    button.title = `${matchDetails(result)}\n\n${OPEN_APPLICATION_HINT}`;
    button.addEventListener('click', () => onOpenApplication(best.id));
    return button;
  }
  if (!best.url) return Object.assign(element('div', 'summary'), { title: matchDetails(result) });
  return Object.assign(element('a', 'summary'), {
    href: best.url,
    target: '_blank',
    rel: 'noopener noreferrer',
    title: `${matchDetails(result)}\n\n${OPEN_OFFER_HINT}`,
  });
}

function matchSummary(result: MatchResult, onOpenApplication: (id: string) => void): HTMLElement {
  const { best } = result;
  const status =
    best.status === 'applied' || best.status === 'not-interested' ? '' : ` · ${STATUS_LABELS[best.status]}`;
  const text = element('div', 'text');
  text.append(
    element('div', 'label', `${MATCH_LABELS[result.level]} · ${formatAppliedDate(best.appliedAt)}${status}`),
    element('div', 'offer', `${best.company} · ${best.title}`),
  );
  const summary = summaryElement(result, onOpenApplication);
  summary.append(element('span', 'symbol', MATCH_SYMBOLS[result.level]), text);
  return summary;
}

interface Action {
  className: string;
  text: string;
  title: string;
  busyText: string;
  run: () => Promise<void>;
}

function actionButton({ className, text, title, busyText, run }: Action): HTMLButtonElement {
  const button = element('button', className, text);
  button.title = title;
  button.addEventListener('click', async () => {
    button.disabled = true;
    button.textContent = busyText;
    try {
      await run();
    } catch (error) {
      button.disabled = false;
      button.classList.add('error');
      button.textContent = 'Failed, try again';
      button.title = error instanceof Error ? error.message : String(error);
    }
  });
  return button;
}

function setUpPrompt(onSetUp: () => void): HTMLElement[] {
  const text = element('div', 'text');
  text.append(
    element('div', 'label', 'Cannot read this offer'),
    element('div', 'offer', 'This site’s offer pages are not set up'),
  );
  const button = element('button', 'save', 'Set up');
  button.title = 'Pick the job title, the company and the “Apply” button of this offer';
  button.addEventListener('click', onSetUp);
  return [text, button];
}

function pillContent({
  result,
  collapsed,
  onSave,
  onNotInterested,
  onSetUp,
  onOpenApplication,
  onCollapse,
}: PillState): HTMLElement {
  if (collapsed) {
    const expand = element('button', `expand ${result?.level ?? ''}`, result ? MATCH_SYMBOLS[result.level] : '+');
    if (result) expand.classList.add('symbol');
    expand.title = result
      ? `DejaApply: ${MATCH_LABELS[result.level]}`
      : onSetUp
        ? 'DejaApply: set up this offer page'
        : 'DejaApply: save this offer';
    expand.addEventListener('click', () => onCollapse(false));
    return expand;
  }
  const pill = element('div', `pill ${result?.level ?? ''}`);
  if (result) pill.append(matchSummary(result, onOpenApplication));
  else if (onSetUp) pill.append(...setUpPrompt(onSetUp));
  if (!isSettled(result)) {
    if (onSave) {
      pill.append(
        actionButton({
          className: 'save',
          text: result ? '+ Save' : '+ Save this offer',
          title: 'Save this offer as applied today',
          busyText: 'Saving…',
          run: onSave,
        }),
      );
    }
    if (onNotInterested) {
      pill.append(
        actionButton({
          className: 'not-interested-button',
          text: 'Not interested',
          title: 'Mark this offer as not interested, so you can skip it on other job boards too',
          busyText: 'Saving…',
          run: onNotInterested,
        }),
      );
    }
  }
  const collapse = element('button', 'collapse', '–');
  collapse.title = 'Collapse';
  collapse.addEventListener('click', () => onCollapse(true));
  pill.append(collapse);
  return pill;
}

function pillHost(): HTMLElement {
  const existing = document.querySelector<HTMLElement>(`[${PILL_ATTR}]`);
  if (existing?.shadowRoot) return existing;
  existing?.remove();
  const host = document.createElement('div');
  host.setAttribute(UI_ATTR, '');
  host.setAttribute(PILL_ATTR, '');
  host.style.cssText = `all: initial !important; position: fixed !important; z-index: 2147483646 !important; right: 16px !important; bottom: 16px !important; ${HOST_DISPLAY}`;
  host.attachShadow({ mode: 'open' });
  document.documentElement.append(host);
  return host;
}

export function renderPill(state: PillState): void {
  if (!state.result && !state.onSave && !state.onNotInterested && !state.onSetUp) return removePill();
  const style = document.createElement('style');
  style.textContent = CSS;
  pillHost().shadowRoot!.replaceChildren(style, pillContent(state));
}

export function removePill(): void {
  document.querySelector(`[${PILL_ATTR}]`)?.remove();
}
