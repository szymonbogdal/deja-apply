import { UI_ATTR } from '@/lib/extract/dom';

const MAX_PROBE_ROUNDS = 3;

interface Area {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

interface Measured {
  rect: DOMRect;
  visible: Area;
}

/** Finds the part of each element the user actually sees: inside its scroll containers and not under a sticky bar. */
export class VisibleAreas {
  private clippers = new WeakMap<Element, Element[]>();

  measure(elements: Element[]): Map<Element, Measured> {
    const viewport = { top: 0, left: 0, right: innerWidth, bottom: innerHeight };
    const measured = new Map<Element, Measured>();
    for (const el of elements) {
      if (measured.has(el) || !el.isConnected) continue;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      let visible = intersect(rect, viewport);
      for (const clipper of this.clippersOf(el)) {
        if (visible) visible = intersect(visible, clipper.getBoundingClientRect());
      }
      if (visible) measured.set(el, { rect, visible });
    }
    const covers = findCovers(measured);
    for (const [el, area] of measured) {
      const visible = uncover(el, area.visible, covers);
      if (visible) area.visible = visible;
      else measured.delete(el);
    }
    return measured;
  }

  private clippersOf(el: Element): Element[] {
    let found = this.clippers.get(el);
    if (found) return found;
    found = [];
    // The viewport already clips, and overflow set on body or html usually applies to the viewport, not to them.
    for (let node: Element | null = el; node && node !== document.body && node !== document.documentElement;) {
      const style = getComputedStyle(node);
      if (node !== el && (style.overflowX !== 'visible' || style.overflowY !== 'visible')) found.push(node);
      if (style.position === 'fixed') break;
      node = node.parentElement;
    }
    this.clippers.set(el, found);
    return found;
  }
}

function findCovers(measured: Map<Element, Measured>): Set<Element> {
  const covers = new Set<Element>();
  for (const [el, { visible }] of measured) {
    // Probing again at the uncovered edge finds a cover behind another one: a sticky filter bar under the navbar.
    for (let round = 0, area = uncover(el, visible, covers); area && round < MAX_PROBE_ROUNDS; round++) {
      const x = (area.left + area.right) / 2;
      const found = [coverAt(x, area.top + 1, el), coverAt(x, area.bottom - 1, el)].filter(
        (cover): cover is Element => !!cover && !covers.has(cover),
      );
      if (!found.length) break;
      for (const cover of found) covers.add(cover);
      area = uncover(el, area, covers);
    }
  }
  return covers;
}

function uncover(el: Element, area: Area, covers: Set<Element>): Area | undefined {
  let visible: Area | undefined = area;
  for (const cover of covers) {
    if (visible && !cover.contains(el) && !el.contains(cover))
      visible = subtract(visible, cover.getBoundingClientRect());
  }
  return visible;
}

const TRANSPARENT = /^transparent$|^rgba\([^)]*,\s*0\)$|\/\s*0\)$/;

// A transparent box over the whole viewport hides nothing: such layers hold popovers and catch clicks around them.
function isClearLayer(el: Element, style: CSSStyleDeclaration): boolean {
  if (!TRANSPARENT.test(style.backgroundColor) || style.backgroundImage !== 'none') return false;
  const { top, right, bottom, left } = el.getBoundingClientRect();
  const { clientWidth, clientHeight } = document.documentElement;
  return top <= 0 && left <= 0 && right >= clientWidth && bottom >= clientHeight;
}

/** The fixed or sticky layer over the point, or the content a clear layer holds there. */
function coverAt(x: number, y: number, el: Element): Element | undefined {
  const hit = document.elementFromPoint(x, y);
  if (!hit || el.contains(hit) || hit.contains(el) || hit.closest(`[${UI_ATTR}]`)) return undefined;
  let content: Element | undefined;
  for (let node: Element | null = hit; node; node = node.parentElement) {
    const style = getComputedStyle(node);
    const clear = isClearLayer(node, style);
    if (style.position === 'fixed' || style.position === 'sticky') {
      const cover = clear ? content : node;
      return !cover || cover.contains(el) ? undefined : cover;
    }
    if (!clear) content = node;
  }
  return undefined;
}

function intersect(a: Area, b: Area): Area | undefined {
  const area = {
    top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right),
    bottom: Math.min(a.bottom, b.bottom),
    left: Math.max(a.left, b.left),
  };
  return area.right > area.left && area.bottom > area.top ? area : undefined;
}

// Only a cover across a whole edge leaves a rectangle; one in the middle (a floating button) is ignored.
function subtract(area: Area, cover: Area): Area | undefined {
  if (!intersect(area, cover)) return area;
  const acrossX = cover.left <= area.left && cover.right >= area.right;
  const acrossY = cover.top <= area.top && cover.bottom >= area.bottom;
  if (acrossX && acrossY) return undefined;
  if (acrossX && cover.top <= area.top) return { ...area, top: cover.bottom };
  if (acrossX && cover.bottom >= area.bottom) return { ...area, bottom: cover.top };
  if (acrossY && cover.left <= area.left) return { ...area, left: cover.right };
  if (acrossY && cover.right >= area.right) return { ...area, right: cover.left };
  return area;
}
