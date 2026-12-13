import { errorText } from '@/components/error-text';
import { ICONS, type IconData, type IconName } from '@/components/icons';
import { t } from '@/platform/i18n';

const SVG_NS = 'http://www.w3.org/2000/svg';

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

export function icon(name: IconName): SVGSVGElement {
  const data: IconData = ICONS[name];
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('fill', data.filled ? 'currentColor' : 'none');
  if (!data.filled) {
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', String(data.strokeWidth ?? 1.6));
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
  }
  for (const shape of data.shapes) {
    const node = document.createElementNS(SVG_NS, shape.tag);
    for (const [name, value] of Object.entries(shape.attrs)) node.setAttribute(name, value);
    svg.append(node);
  }
  return svg;
}

export function button(className: string, content: Node | string, run: () => void): HTMLButtonElement {
  const node = el('button', className, content);
  node.type = 'button';
  node.addEventListener('click', run);
  return node;
}

export function iconButton(name: IconName, label: string, run: () => void): HTMLButtonElement {
  const node = button('ibtn', icon(name), run);
  node.title = label;
  node.setAttribute('aria-label', label);
  return node;
}

export const externalLink = (className: string, url: string, ...children: (Node | string)[]) =>
  Object.assign(el('a', className, ...children), { href: url, target: '_blank', rel: 'noopener noreferrer' });

export const logo = () => el('span', 'logo', icon('logo'));

export const cardHeader = (title: string, ...buttons: HTMLButtonElement[]) =>
  el('header', '', logo(), el('h2', '', title), ...buttons);

interface Action {
  label: string;
  className: string;
  title: string;
  run: () => Promise<void>;
}

export function actionButton({ label, className, title, run }: Action): HTMLButtonElement {
  const node = button(className, label, async () => {
    node.disabled = true;
    try {
      await run();
    } catch (error) {
      node.disabled = false;
      node.classList.add('danger');
      node.textContent = t('failedTryAgain');
      node.title = errorText(error);
    }
  });
  node.title = title;
  return node;
}
