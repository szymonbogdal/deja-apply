import { UI_ATTR } from '@/lib/extract/dom';

interface PointerListeners {
  onHover: (el: Element | null) => void;
  onPick: (el: Element) => void;
  onCancel: () => void;
}

const SWALLOWED = ['click', 'auxclick', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup'];

const isOwnUi = (target: EventTarget | null) => target instanceof Element && !!target.closest(`[${UI_ATTR}]`);

export class Pointer {
  private picking = false;
  private target: Element | null = null;
  private widened: Element[] = [];

  constructor(private listeners: PointerListeners) {
    addEventListener('mouseover', this.onMouseOver, true);
    addEventListener('keydown', this.onKeyDown, true);
    for (const type of SWALLOWED) addEventListener(type, this.onButton, true);
  }

  setPicking(picking: boolean): void {
    this.picking = picking;
    this.widened = [];
    this.listeners.onHover(picking ? this.target : null);
  }

  destroy(): void {
    removeEventListener('mouseover', this.onMouseOver, true);
    removeEventListener('keydown', this.onKeyDown, true);
    for (const type of SWALLOWED) removeEventListener(type, this.onButton, true);
  }

  private get current(): Element | null {
    return this.widened.at(-1) ?? this.target;
  }

  private onMouseOver = (event: Event) => {
    if (isOwnUi(event.target) || !(event.target instanceof Element)) return;
    this.target = event.target;
    this.widened = [];
    if (this.picking) this.listeners.onHover(this.target);
  };

  private onButton = (event: Event) => {
    if (!this.picking || isOwnUi(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type !== 'click') return;
    if (event.target !== this.target && event.target instanceof Element) {
      this.target = event.target;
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
