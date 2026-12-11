import baseCss from '@/assets/style.css?inline';
import { UI_ATTR } from '@/lib/extract/dom';
import { MATCH_SYMBOLS } from '@/lib/matching/describe';
import type { MatchLevel } from '@/lib/matching/types';
import { t, tn } from '@/platform/i18n';
import { isDockCollapsed, setDockCollapsed } from '@/platform/storage';
import { button, el, icon, iconButton } from './elements';

/** Marks and the dock resist page styles with an inline `all: initial !important`; only this variable can hide them. */
export const DISPLAY_VAR = '--deja-apply-display';

export const HOST_DISPLAY = `display: var(${DISPLAY_VAR}, block) !important;`;

const SLOTS = ['picker', 'notice', 'pending', 'list', 'pill', 'fab'] as const;

type DockSlot = Exclude<(typeof SLOTS)[number], 'fab'>;

const CARDS: DockSlot[] = ['notice', 'pending'];

const COLLAPSIBLE = SLOTS.filter((slot) => slot !== 'picker' && slot !== 'fab');

const DOCK_ATTR = 'data-deja-apply-dock';
const SLOT_ATTR = 'data-deja-apply-slot';

export const CARD_CSS = `
.card { width: 330px; max-width: calc(100vw - 32px); padding: 12px 14px; border: 1px solid var(--line); border-radius: var(--radius);
  background: var(--surface); box-shadow: var(--shadow); }
.card header { display: flex; align-items: center; gap: 8px; }
.card h2 { flex: 1; margin: 0; font-size: 13.5px; }
.card p { margin: 6px 0 10px; }
.card .row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
`;

export const PILL_CSS = `
.pill { display: flex; align-items: center; gap: 8px; width: max-content; max-width: min(520px, calc(100vw - 32px));
  padding: 6px 6px 6px 8px; border: 1px solid var(--line); border-radius: var(--pill-radius); background: var(--surface);
  box-shadow: var(--shadow); }
.text { display: grid; min-width: 0; }
.text b, .text span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.text span { color: var(--muted); font-size: 12px; }
`;

const FAB_CSS = `
.fab { position: relative; display: grid; place-items: center; width: 42px; height: 42px; border: 0; border-radius: 50%;
  background: var(--lv, var(--accent)); color: var(--on-level); box-shadow: var(--shadow); font-size: 16px; font-weight: 700; }
.fab:not([class*='lv-']) { color: var(--accent-fg); }
.fab svg { width: 20px; height: 20px; }
.fab .count { position: absolute; top: -4px; right: -4px; border: 2px solid var(--surface); box-sizing: content-box; }
`;

class Dock {
  private collapsed = false;
  private left = false;
  private level: MatchLevel | null = null;
  private cards = new Map<DockSlot, string[]>();
  private seen = new Set<string>();
  private reported = new Set<DockSlot>();

  async load(): Promise<void> {
    this.collapsed = await isDockCollapsed(location.hostname);
    this.update();
  }

  show(slot: DockSlot, css: string, content: HTMLElement, cards: string[] = []): void {
    if (this.reported.has(slot) && cards.some((card) => !this.seen.has(card))) this.collapsed = false;
    this.reported.add(slot);
    for (const card of cards) this.seen.add(card);
    if (CARDS.includes(slot)) this.cards.set(slot, cards);
    fill(this.host(slot) ?? this.createHost(slot), css, content);
    this.update();
  }

  remove(slot: DockSlot): void {
    this.reported.add(slot);
    this.cards.delete(slot);
    this.host(slot)?.remove();
    this.update();
  }

  collapse(collapsed: boolean): void {
    this.collapsed = collapsed;
    void setDockCollapsed(location.hostname, collapsed);
    this.update();
  }

  setLevel(level: MatchLevel | null): void {
    this.level = level;
    this.update();
  }

  setLeft(left: boolean): void {
    this.left = left;
    this.update();
  }

  private container(): HTMLElement {
    let container = document.querySelector<HTMLElement>(`[${DOCK_ATTR}]`);
    if (!container) {
      container = document.createElement('div');
      container.setAttribute(UI_ATTR, '');
      container.setAttribute(DOCK_ATTR, '');
      document.documentElement.append(container);
    }
    return container;
  }

  private host(slot: (typeof SLOTS)[number]): HTMLElement | null {
    return document.querySelector<HTMLElement>(`[${DOCK_ATTR}] > [${SLOT_ATTR}="${slot}"]`);
  }

  private createHost(slot: (typeof SLOTS)[number]): HTMLElement {
    const container = this.container();
    const host = document.createElement('div');
    host.setAttribute(UI_ATTR, '');
    host.setAttribute(SLOT_ATTR, slot);
    host.attachShadow({ mode: 'open' });
    const next = SLOTS.slice(SLOTS.indexOf(slot) + 1)
      .map((s) => this.host(s))
      .find(Boolean);
    container.insertBefore(host, next ?? null);
    return host;
  }

  private update(): void {
    const container = document.querySelector<HTMLElement>(`[${DOCK_ATTR}]`);
    if (!container) return;
    const side = this.left
      ? 'left: 16px !important; align-items: flex-start !important;'
      : 'right: 16px !important; align-items: flex-end !important;';
    container.style.cssText = `all: initial !important; position: fixed !important; z-index: 2147483647 !important; bottom: 16px !important; ${side} display: flex !important; flex-direction: column !important; gap: 8px !important; max-width: calc(100vw - 32px) !important;`;
    const collapsible = COLLAPSIBLE.map((slot) => this.host(slot)).filter((host) => host !== null);
    for (const host of collapsible) {
      host.style.cssText = `all: initial !important; ${this.collapsed ? 'display: none !important;' : HOST_DISPLAY}`;
    }
    const picker = this.host('picker');
    if (picker) picker.style.cssText = 'all: initial !important; display: block !important;';
    if (this.collapsed && collapsible.length > 0) this.renderFab();
    else this.host('fab')?.remove();
    if (!container.firstChild) container.remove();
  }

  private renderFab(): void {
    const host = this.host('fab') ?? this.createHost('fab');
    host.style.cssText = `all: initial !important; ${HOST_DISPLAY}`;
    const count = [...this.cards.values()].reduce((sum, cards) => sum + cards.length, 0);
    const fab = button(
      `fab ${this.level ? `lv-${this.level}` : ''}`.trim(),
      this.level ? MATCH_SYMBOLS[this.level] : icon('logo'),
      () => this.collapse(false),
    );
    fab.title = count > 0 ? `DejaApply: ${tn('dockWaiting', count)}` : 'DejaApply';
    fab.setAttribute('aria-label', fab.title);
    if (count > 0) fab.append(el('span', 'count', String(count)));
    fill(host, FAB_CSS, fab);
  }
}

function fill(host: HTMLElement, css: string, content: HTMLElement): void {
  host.shadowRoot!.replaceChildren(el('style', '', baseCss + css), el('div', 'ui', content));
}

export const dock = new Dock();

export const collapseButton = () => iconButton('minimize', t('collapse'), () => dock.collapse(true));
