import { UI_ATTR } from '@/lib/extract/dom';
import {
  formatAppliedDate,
  matchDetails,
  OPEN_APPLICATION_HINT,
  OPEN_OFFER_HINT,
  STATUS_LABELS,
} from '@/lib/matching/describe';
import type { MatchLevel, MatchResult } from '@/lib/matching/types';
import { HOST_DISPLAY } from '../own-ui';

// Attributes rather than classes: React and other frameworks rewrite `className`, not unknown attributes.
const SIG_ATTR = 'data-deja-apply-sig';
const LEVEL_ATTR = 'data-deja-apply-level';
const DIM_ATTR = 'data-deja-apply-dim';
const POSITION_ATTR = 'data-deja-apply-position';
const STYLE_ID = 'deja-apply-style';

const PAGE_CSS = `
[${LEVEL_ATTR}="same-offer"] { outline: 3px solid #16a34a !important; outline-offset: -3px !important; }
[${LEVEL_ATTR}="not-interested"] { outline: 3px solid #6b7280 !important; outline-offset: -3px !important; }
[${LEVEL_ATTR}="likely-same"] { outline: 2px dashed #f59e0b !important; outline-offset: -2px !important; }
[${LEVEL_ATTR}="same-company"] { outline: 2px dashed #2563eb !important; outline-offset: -2px !important; }
[${POSITION_ATTR}] { position: relative !important; }
[${DIM_ATTR}] > :not([${UI_ATTR}]) { opacity: .45 !important; filter: grayscale(.85) !important; transition: opacity .15s, filter .15s; }
[${DIM_ATTR}]:hover > :not([${UI_ATTR}]) { opacity: 1 !important; filter: none !important; }
`;

const SHADOW_CSS = `
:host { all: initial; }
.wrap { display: flex; gap: 4px; align-items: center; font: 600 12px/1.25 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
.badge { display: inline-flex; max-width: 340px; padding: 3px 8px; border-radius: 999px; color: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.25); white-space: nowrap; cursor: help; }
.badge span { overflow: hidden; text-overflow: ellipsis; }
a.badge, button.badge { text-decoration: none; cursor: pointer; }
button.badge { border: 0; margin: 0; font: inherit; text-align: left; }
a.badge:hover span, button.badge:hover span { text-decoration: underline; }
.same-offer { background: #16a34a; }
.not-interested { background: #4b5563; }
.likely-same { background: #d97706; }
.same-company { background: #2563eb; }
button:not(.badge) { all: unset; cursor: pointer; padding: 3px 8px; border-radius: 999px; background: #fff; color: #111827; border: 1px solid #9ca3af; box-shadow: 0 1px 2px rgba(0,0,0,.15); font: inherit; }
button:not(.badge):hover { background: #f3f4f6; border-color: #4b5563; }
button:not(.badge):disabled { cursor: progress; opacity: .7; }
button:not(.badge).error { border-color: #dc2626; color: #dc2626; }
`;

function badgeText(result: MatchResult): string {
  const { best } = result;
  const date = formatAppliedDate(best.appliedAt);
  const status = best.status === 'applied' ? '' : ` · ${STATUS_LABELS[best.status]}`;
  const texts: Record<MatchLevel, () => string> = {
    'same-offer': () => `✓ Applied ${date}${status}`,
    'not-interested': () => `✕ Not interested · ${date}`,
    'likely-same': () => `? Possibly the same offer · ${date}: ${best.title}`,
    'same-company': () => {
      const more = result.companyApps.length > 1 ? ` (+${result.companyApps.length - 1})` : '';
      return `• Applied to this company · ${date}: ${best.title}${more}`;
    },
  };
  return texts[result.level]();
}

const isSettled = (result: MatchResult | null) => result?.level === 'same-offer' || result?.level === 'not-interested';

function badgeElement(result: MatchResult, onOpen: (id: string) => void): HTMLElement {
  if (isSettled(result)) {
    const button = Object.assign(document.createElement('button'), { type: 'button' });
    button.addEventListener('click', () => onOpen(result.best.id));
    button.title = `${matchDetails(result)}\n\n${OPEN_APPLICATION_HINT}`;
    return button;
  }
  const { url } = result.best;
  if (!url) return Object.assign(document.createElement('div'), { title: matchDetails(result) });
  return Object.assign(document.createElement('a'), {
    href: url,
    target: '_blank',
    rel: 'noopener noreferrer',
    title: `${matchDetails(result)}\n\n${OPEN_OFFER_HINT}`,
  });
}

function badge(result: MatchResult, onOpen: (id: string) => void): HTMLElement {
  const el = badgeElement(result, onOpen);
  el.classList.add('badge', result.level);
  const text = document.createElement('span');
  text.textContent = badgeText(result);
  el.append(text);
  return el;
}

interface Action {
  text: string;
  title: string;
  busyText: string;
  doneText: string;
  run: () => Promise<void>;
}

function actionButton({ text, title, busyText, doneText, run }: Action): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = text;
  button.title = title;
  button.addEventListener('click', async () => {
    button.disabled = true;
    button.textContent = busyText;
    try {
      await run();
      button.textContent = doneText;
    } catch (error) {
      button.disabled = false;
      button.classList.add('error');
      button.textContent = 'Failed, try again';
      button.title = error instanceof Error ? error.message : String(error);
    }
  });
  return button;
}

function ensurePageStyle(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.setAttribute(UI_ATTR, '');
  style.textContent = PAGE_CSS;
  (document.head ?? document.documentElement).append(style);
}

function ownUi(card: Element): Element | null {
  for (const child of card.children) if (child.hasAttribute(UI_ATTR)) return child;
  return null;
}

export function isRendered(card: Element, signature: string): boolean {
  if (card.getAttribute(SIG_ATTR) !== signature) return false;
  const ui = ownUi(card);
  // A card cloned by the page (e.g. a carousel) copies our host element, but not its shadow root.
  return !ui || !!ui.shadowRoot;
}

export function clearMark(card: Element): void {
  ownUi(card)?.remove();
  for (const attr of [SIG_ATTR, LEVEL_ATTR, DIM_ATTR, POSITION_ATTR]) card.removeAttribute(attr);
}

export function clearAllMarks(): void {
  for (const card of document.querySelectorAll(`[${SIG_ATTR}]`)) clearMark(card);
  document.getElementById(STYLE_ID)?.remove();
}

export function markedCards(): Element[] {
  return [...document.querySelectorAll(`[${SIG_ATTR}]`)];
}

interface MarkActions {
  onSave: () => Promise<void>;
  onNotInterested: () => Promise<void>;
  onOpen: (id: string) => void;
}

export function renderMark(card: Element, signature: string, result: MatchResult | null, actions: MarkActions): void {
  clearMark(card);
  card.setAttribute(SIG_ATTR, signature);
  const settled = isSettled(result);

  ensurePageStyle();
  if (result) card.setAttribute(LEVEL_ATTR, result.level);
  if (settled) card.setAttribute(DIM_ATTR, '');
  if (getComputedStyle(card).position === 'static') card.setAttribute(POSITION_ATTR, '');

  const host = document.createElement('div');
  host.setAttribute(UI_ATTR, '');
  // Inline and !important against the portal's styles. Top left keeps clear of the portals' icons on the right;
  // the z-index is above a card's overlay link (justjoin.it) but below sticky page headers.
  host.style.cssText = `all: initial !important; position: absolute !important; z-index: 5 !important; top: 0 !important; left: 12px !important; transform: translateY(-50%) !important; ${HOST_DISPLAY} max-width: calc(100% - 24px) !important;`;
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = SHADOW_CSS;
  const wrap = document.createElement('div');
  wrap.className = 'wrap';
  shadow.append(style, wrap);

  if (result) {
    wrap.append(badge(result, actions.onOpen));
  }
  if (!settled) {
    wrap.append(
      actionButton({
        text: '+ Save',
        title: 'Save this offer as applied today',
        busyText: 'Saving…',
        doneText: 'Saved',
        run: actions.onSave,
      }),
      actionButton({
        text: '✕ Not interested',
        title: 'Mark this offer as not interested, so you can skip it on other job boards too',
        busyText: 'Saving…',
        doneText: 'Not interested',
        run: actions.onNotInterested,
      }),
    );
  }

  // Cards are often links or have click handlers: using the mark must not open the offer.
  for (const type of ['click', 'auxclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart']) {
    host.addEventListener(type, (event) => {
      event.stopPropagation();
      const ownLink = event
        .composedPath()
        .some((target) => target instanceof HTMLAnchorElement && shadow.contains(target));
      if ((type === 'click' || type === 'auxclick') && !ownLink) event.preventDefault();
    });
  }
  card.append(host);
}
