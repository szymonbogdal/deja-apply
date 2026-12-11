import baseCss from '@/assets/style.css?inline';
import { matchHeadline } from '@/components/match-text';
import { UI_ATTR } from '@/lib/extract/dom';
import { MATCH_SYMBOLS } from '@/lib/matching/describe';
import type { MatchResult, OfferData } from '@/lib/matching/types';
import { el } from '../elements';
import {
  actionButtons,
  isSettled,
  matchTitle,
  notInterested,
  openApplication,
  type OfferActions,
  type Undo,
} from '../offer-actions';
import { HOST_DISPLAY } from '../own-ui';

// Attributes rather than classes: React and other frameworks rewrite `className`, not unknown attributes.
const SIG_ATTR = 'data-deja-apply-sig';
const DIM_ATTR = 'data-deja-apply-dim';
const POSITION_ATTR = 'data-deja-apply-position';
const UNCLIP_ATTR = 'data-deja-apply-unclip';
const FOCUS_ATTR = 'data-deja-apply-focus';
const STYLE_ID = 'deja-apply-style';

// Custom properties pass through the host's `all: initial`, so the page's :hover can reach into the shadow root.
const PAGE_CSS = `
[${POSITION_ATTR}] { position: relative !important; }
[${UNCLIP_ATTR}] { contain: layout style !important; }
[${SIG_ATTR}]:hover, [${SIG_ATTR}]:focus-within { --deja-apply-actions: 1; --deja-apply-actions-events: auto; }
[${DIM_ATTR}] > :not([${UI_ATTR}]) { opacity: .45 !important; filter: grayscale(.85) !important; transition: opacity .15s, filter .15s; }
[${DIM_ATTR}]:hover > :not([${UI_ATTR}]) { opacity: 1 !important; filter: none !important; }
[${FOCUS_ATTR}] { animation: deja-apply-focus 1.6s ease-out !important; }
@keyframes deja-apply-focus { 0%, 50% { outline: 3px solid #5b3fd0; outline-offset: -3px; } 100% { outline: 3px solid transparent; outline-offset: -3px; } }
`;
const FOCUS_MS = 1600;

const SHADOW_CSS = `
.ui { position: absolute; inset: 0; border-radius: inherit; font-size: 12px; line-height: 1.25; }
.frame { position: absolute; inset: 0; border-radius: inherit; pointer-events: none; }
/* Cuts the frame's top edge around the ribbon, like a fieldset legend; --ribbon-w comes from ribbonWidths. */
.frame:has(+ .ribbon) { --gap-end: calc(21px + var(--ribbon-w, 0px));
  mask: linear-gradient(#000 0 0) left top / 11px 100% no-repeat, linear-gradient(#000 0 0) right top / calc(100% - var(--gap-end)) 100% no-repeat,
    linear-gradient(#000 0 0) left bottom / 100% calc(100% - 4px) no-repeat; }
.lv-same-offer .frame, .lv-not-interested .frame { box-shadow: inset 0 0 0 2px var(--lv); }
.lv-likely-same .frame, .lv-same-company .frame { border: 2px dashed color-mix(in srgb, var(--lv) 80%, transparent); }
.no-reply .frame { display: none; }
.ribbon { position: absolute; top: 0; left: 16px; transform: translateY(-50%); display: inline-flex; align-items: center; gap: 6px;
  max-width: calc(100% - 32px); margin: 0; padding: 2px 10px 2px 3px; border: 0; border-radius: 999px; background: var(--lv);
  color: var(--on-level); box-shadow: 0 1px 4px color-mix(in srgb, var(--lv) 40%, transparent); font: inherit; font-size: 11px;
  white-space: nowrap; text-decoration: none; pointer-events: auto; cursor: help; }
a.ribbon, button.ribbon { cursor: pointer; }
a.ribbon:hover b, button.ribbon:hover b { text-decoration: underline; }
.ribbon b { font-weight: 600; }
.ribbon .sub { overflow: hidden; text-overflow: ellipsis; opacity: .85; }
.ribbon .lv-ico { width: 16px; height: 16px; background: color-mix(in srgb, var(--on-level) 22%, transparent); color: inherit; font-size: 10px; }
.no-reply .ribbon { border: 1.5px dashed var(--lv); background: var(--surface); color: var(--fg); box-shadow: none; }
.no-reply .ribbon .sub { color: var(--muted); opacity: 1; }
.no-reply .ribbon .lv-ico { background: color-mix(in srgb, var(--lv) 75%, transparent); color: var(--on-level); }
.actions { position: absolute; right: 12px; bottom: 10px; display: flex; gap: 4px; opacity: var(--deja-apply-actions, 0);
  pointer-events: var(--deja-apply-actions-events, none); transition: opacity .15s; }
.actions .btn { box-shadow: 0 1px 4px rgba(0, 0, 0, .18); }
`;

const ribbonWidths = new ResizeObserver((entries) => {
  for (const { target } of entries) {
    target.parentElement?.style.setProperty('--ribbon-w', `${(target as HTMLElement).offsetWidth}px`);
  }
});

function ribbon(result: MatchResult): { node: HTMLElement; noReply: number | null } {
  const { main, sub, noReply } = matchHeadline(result);
  const { title, opensApplication } = matchTitle(result, noReply);
  const { best } = result;
  let node: HTMLElement;
  if (opensApplication) {
    node = Object.assign(el('button', 'ribbon'), { type: 'button' });
    node.addEventListener('click', () => openApplication(best.id));
  } else if (best.url) {
    node = Object.assign(el('a', 'ribbon'), { href: best.url, target: '_blank', rel: 'noopener noreferrer' });
  } else {
    node = el('div', 'ribbon');
  }
  node.title = title;
  node.append(el('i', 'lv-ico', MATCH_SYMBOLS[result.level]), el('b', '', main));
  if (sub) node.append(el('span', 'sub', `· ${sub}`));
  return { node, noReply };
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
  return !!ui?.shadowRoot;
}

interface Dismissal {
  offer: OfferData;
  run: () => Promise<Undo>;
}

const dismissals = new WeakMap<Element, Dismissal>();

/** Taken, so a second press cannot save the offer twice, and given back when saving fails. */
export function takeDismissal(card: Element): Dismissal | null {
  const dismissal = dismissals.get(card);
  if (!dismissal) return null;
  dismissals.delete(card);
  return {
    offer: dismissal.offer,
    run: async () => {
      try {
        return await dismissal.run();
      } catch (error) {
        const undecided = card.hasAttribute(SIG_ATTR) && !card.hasAttribute(DIM_ATTR);
        if (undecided && !dismissals.has(card)) dismissals.set(card, dismissal);
        throw error;
      }
    },
  };
}

export function clearMark(card: Element): void {
  dismissals.delete(card);
  const ui = ownUi(card);
  const ribbonNode = ui?.shadowRoot?.querySelector('.ribbon');
  if (ribbonNode) ribbonWidths.unobserve(ribbonNode);
  ui?.remove();
  for (const attr of [SIG_ATTR, DIM_ATTR, POSITION_ATTR, UNCLIP_ATTR, FOCUS_ATTR]) card.removeAttribute(attr);
}

export function clearAllMarks(): void {
  for (const card of document.querySelectorAll(`[${SIG_ATTR}]`)) clearMark(card);
  document.getElementById(STYLE_ID)?.remove();
}

export function markedCards(): Element[] {
  return [...document.querySelectorAll(`[${SIG_ATTR}]`)];
}

export function undecidedCards(): Element[] {
  return [...document.querySelectorAll(`[${SIG_ATTR}]:not([${DIM_ATTR}])`)];
}

const focusTimers = new WeakMap<Element, ReturnType<typeof setTimeout>>();

export function flashCard(card: Element): void {
  clearTimeout(focusTimers.get(card));
  card.removeAttribute(FOCUS_ATTR);
  void (card as HTMLElement).offsetWidth;
  card.setAttribute(FOCUS_ATTR, '');
  focusTimers.set(
    card,
    setTimeout(() => card.removeAttribute(FOCUS_ATTR), FOCUS_MS),
  );
}

export function renderMark(card: Element, signature: string, result: MatchResult | null, actions: OfferActions): void {
  clearMark(card);
  card.setAttribute(SIG_ATTR, signature);
  ensurePageStyle();
  const style = getComputedStyle(card);
  if (style.position === 'static') card.setAttribute(POSITION_ATTR, '');
  if (/paint|strict|content/.test(style.contain)) card.setAttribute(UNCLIP_ATTR, '');

  const ui = el('div', 'ui');
  let noReply: number | null = null;
  if (result) {
    const mark = ribbon(result);
    noReply = mark.noReply;
    ui.classList.add(`lv-${result.level}`);
    ui.classList.toggle('no-reply', noReply !== null);
    ui.append(el('div', 'frame'), mark.node);
    ribbonWidths.observe(mark.node);
  }
  if (isSettled(result, noReply)) card.setAttribute(DIM_ATTR, '');
  else dismissals.set(card, { offer: actions.offer, run: notInterested(result, noReply, actions) });
  const buttons = actionButtons(result, noReply, actions);
  if (buttons.length) ui.append(el('div', 'actions', ...buttons));

  const host = document.createElement('div');
  host.setAttribute(UI_ATTR, '');
  host.style.cssText = `all: initial !important; position: absolute !important; inset: 0 !important; z-index: 5 !important; pointer-events: none !important; border-radius: inherit !important; ${HOST_DISPLAY}`;
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.append(el('style', '', baseCss + SHADOW_CSS), ui);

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
