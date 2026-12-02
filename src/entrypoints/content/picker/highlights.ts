import { VisibleAreas } from './visible-areas';

export type HighlightKind = 'card' | 'title' | 'company' | 'applied' | 'apply' | 'hover';

const REDRAW_MS = 300;
const OUTSIDE_PX = 16;

/** Boxes drawn over page elements from a fixed layer, so the page's own DOM and styles stay untouched. */
export class Highlights {
  private elements = new Map<HighlightKind, Element[]>();
  private boxes = new Map<HighlightKind, HTMLElement[]>();
  private visibleAreas = new VisibleAreas();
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
    const measured = this.visibleAreas.measure([...this.elements.values()].flat());
    const kinds = new Set([...this.elements.keys(), ...this.boxes.keys()]);
    for (const kind of kinds) {
      const areas = (this.elements.get(kind) ?? []).flatMap((el) => measured.get(el) ?? []);
      const boxes = this.boxes.get(kind) ?? [];
      while (boxes.length < areas.length) {
        const box = document.createElement('div');
        box.className = `hl ${kind}`;
        this.layer.append(box);
        boxes.push(box);
      }
      boxes.forEach((box, i) => {
        const area = areas[i];
        box.hidden = !area;
        if (!area) return;
        const { rect, visible } = area;
        box.style.transform = `translate(${rect.left}px, ${rect.top}px)`;
        box.style.width = `${rect.width}px`;
        box.style.height = `${rect.height}px`;
        const cut = [
          visible.top - rect.top,
          rect.right - visible.right,
          rect.bottom - visible.bottom,
          visible.left - rect.left,
        ];
        box.style.clipPath = `inset(${cut.map((px) => (px > 0.5 ? `${px}px` : `-${OUTSIDE_PX}px`)).join(' ')})`;
      });
      this.boxes.set(kind, boxes);
    }
  }
}
