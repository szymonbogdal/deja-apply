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

export function iconButton(name: IconName, label: string, run: () => void): HTMLButtonElement {
  const button = el('button', 'ibtn', icon(name));
  button.type = 'button';
  button.title = label;
  button.setAttribute('aria-label', label);
  button.addEventListener('click', run);
  return button;
}

export const logo = () => el('span', 'logo', icon('logo'));

interface Action {
  label: string;
  className: string;
  title: string;
  run: () => Promise<void>;
}

export function actionButton({ label, className, title, run }: Action): HTMLButtonElement {
  const button = el('button', className, label);
  button.type = 'button';
  button.title = title;
  button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      await run();
    } catch (error) {
      button.disabled = false;
      button.classList.add('danger');
      button.textContent = t('failedTryAgain');
      button.title = error instanceof Error ? error.message : String(error);
    }
  });
  return button;
}
