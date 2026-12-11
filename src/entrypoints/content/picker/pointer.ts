import { elementText, UI_ATTR } from '@/lib/extract/dom';

interface PointerListeners {
  onHover: (el: Element | null) => void;
  onPick: (el: Element) => void;
  onCancel: () => void;
}

const SWALLOWED = ['click', 'auxclick', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup'];

const isOwnUi = (target: EventTarget | null) => target instanceof Element && !!target.closest(`[${UI_ATTR}]`);

function covers(el: Element, x: number, y: number): boolean {
  const rect = el.getBoundingClientRect();
  return x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom;
}

// Hit testing skips elements with `pointer-events: none` and gives their
// parent instead, so the text under the cursor is looked for among its children.
function textElementAt(target: Element, x: number, y: number): Element {
  let el = target;
  for (;;) {
    const child = [...el.children].find((c) => !isOwnUi(c) && elementText(c) && covers(c, x, y));
    if (!child) return el;
    el = child;
  }
}

export class Pointer {
  private picking = false;
  private target: Element | null = null;
  private widened: Element[] = [];

  constructor(private listeners: PointerListeners) {
    addEventListener('mousemove', this.onMouseMove, true);
    addEventListener('keydown', this.onKeyDown, true);
    for (const type of SWALLOWED) addEventListener(type, this.onButton, true);
  }

  setPicking(picking: boolean): void {
    this.picking = picking;
    this.widened = [];
    this.listeners.onHover(picking ? this.target : null);
  }

  destroy(): void {
    removeEventListener('mousemove', this.onMouseMove, true);
    removeEventListener('keydown', this.onKeyDown, true);
    for (const type of SWALLOWED) removeEventListener(type, this.onButton, true);
  }

  private get current(): Element | null {
    return this.widened.at(-1) ?? this.target;
  }

  private onMouseMove = (event: MouseEvent) => {
    if (isOwnUi(event.target) || !(event.target instanceof Element)) return;
    const target = textElementAt(event.target, event.clientX, event.clientY);
    if (target === this.target) return;
    this.target = target;
    this.widened = [];
    if (this.picking) this.listeners.onHover(this.target);
  };

  private onButton = (event: Event) => {
    if (!this.picking || isOwnUi(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type !== 'click' || !(event instanceof MouseEvent) || !(event.target instanceof Element)) return;
    const target = textElementAt(event.target, event.clientX, event.clientY);
    if (target !== this.target) {
      this.target = target;
      this.widened = [];
    }
    if (this.current) this.listeners.onPick(this.current);
  };

  private onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.listeners.onCancel();
      return;
    }
    if (!this.picking || !this.current || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    if (event.composedPath()[0] instanceof HTMLInputElement) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.key === 'ArrowDown') this.widened.pop();
    else {
      const parent = this.current.parentElement;
      if (parent && parent !== document.body && parent !== document.documentElement) this.widened.push(parent);
    }
    this.listeners.onHover(this.current);
  };
}
