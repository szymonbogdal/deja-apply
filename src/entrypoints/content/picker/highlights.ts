export type HighlightKind = 'card' | 'title' | 'company' | 'applied' | 'apply' | 'hover';

const REDRAW_MS = 300;

/** Boxes drawn over page elements from a fixed layer, so the page's own DOM and styles stay untouched. */
export class Highlights {
  private elements = new Map<HighlightKind, Element[]>();
  private boxes = new Map<HighlightKind, HTMLElement[]>();
  private frame = 0;
  private timer: ReturnType<typeof setInterval>;
  private schedule = () => {
    if (!this.frame) this.frame = requestAnimationFrame(() => this.draw());
  };

  constructor(private layer: HTMLElement) {
    addEventListener('scroll', this.schedule, { capture: true, passive: true });
    addEventListener('resize', this.schedule, { passive: true });
    // Pages move their content without scrolling too: lazy images, banners, expanding cards.
    this.timer = setInterval(this.schedule, REDRAW_MS);
  }

  set(kind: HighlightKind, elements: Element[]): void {
    this.elements.set(kind, elements);
    this.schedule();
  }

  clear(): void {
    this.elements.clear();
    this.schedule();
  }

  destroy(): void {
    removeEventListener('scroll', this.schedule, { capture: true });
    removeEventListener('resize', this.schedule);
    clearInterval(this.timer);
    cancelAnimationFrame(this.frame);
  }

  private draw(): void {
    this.frame = 0;
    const kinds = new Set([...this.elements.keys(), ...this.boxes.keys()]);
    for (const kind of kinds) {
      const rects = (this.elements.get(kind) ?? [])
        .filter((el) => el.isConnected)
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight);
      const boxes = this.boxes.get(kind) ?? [];
      while (boxes.length < rects.length) {
        const box = document.createElement('div');
        box.className = `hl ${kind}`;
        this.layer.append(box);
        boxes.push(box);
      }
      boxes.forEach((box, i) => {
        const rect = rects[i];
        box.hidden = !rect;
        if (rect) {
          box.style.transform = `translate(${rect.left}px, ${rect.top}px)`;
          box.style.width = `${rect.width}px`;
          box.style.height = `${rect.height}px`;
        }
      });
      this.boxes.set(kind, boxes);
    }
  }
}
