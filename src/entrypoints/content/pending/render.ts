import baseCss from '@/assets/style.css?inline';
import type { PendingApplication, PendingDecision } from '@/lib/pending/pending';
import { cornerHost } from '../own-ui';

const PROMPT_ATTR = 'data-deja-apply-pending';

const SHOWN = 3;

const CSS = `
.stack { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; width: 330px; font: 13px/1.45 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  text-align: left; }
.card { padding: 10px 12px 12px; border: 1px solid var(--border); border-left: 4px solid #ea580c; border-radius: 10px;
  background: var(--bg); color: var(--fg); box-shadow: 0 6px 24px rgba(0, 0, 0, .22); }
h2 { margin: 0; font-size: 14px; }
.offer { display: block; margin: 2px 0 10px; overflow: hidden; color: var(--muted); text-overflow: ellipsis; white-space: nowrap; }
a.offer:hover { color: var(--fg); }
.actions { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.save { background: var(--ok); border-color: var(--ok); color: #fff; font-weight: 600; }
.dismiss { margin-left: auto; }
p { margin: 8px 0 0; }
.more { padding: 6px 12px; border-radius: 10px; background: var(--bg); color: var(--muted); box-shadow: 0 4px 16px rgba(0, 0, 0, .18); }
`;

type Decide = (id: string, decision: PendingDecision) => Promise<void>;

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text = '',
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

function decisionButton(label: string, className: string, title: string, run: () => Promise<void>): HTMLButtonElement {
  const button = element('button', className, label);
  button.type = 'button';
  button.title = title;
  button.addEventListener('click', async () => {
    const buttons = button.parentElement!.querySelectorAll('button');
    buttons.forEach((b) => (b.disabled = true));
    try {
      await run();
    } catch (error) {
      buttons.forEach((b) => (b.disabled = false));
      button.classList.add('danger');
      button.textContent = 'Failed, try again';
      button.title = error instanceof Error ? error.message : String(error);
    }
  });
  return button;
}

function offerLine({ offer }: PendingApplication): HTMLElement {
  const text = `${offer.title} · ${offer.company}`;
  if (!offer.url || offer.url === location.href) return element('span', 'offer', text);
  return Object.assign(element('a', 'offer', text), {
    href: offer.url,
    target: '_blank',
    rel: 'noopener noreferrer',
    title: 'Open the offer',
  });
}

function card(pending: PendingApplication, decide: Decide): HTMLElement {
  const actions = element('div', 'actions');
  actions.append(
    decisionButton('Applied', 'save', 'Save this offer as applied today', () => decide(pending.id, 'applied')),
    decisionButton(
      'Not interested',
      '',
      'Save this offer as not interested, so you can skip it on other job boards too',
      () => decide(pending.id, 'not-interested'),
    ),
    decisionButton('Dismiss', 'dismiss link', 'Save nothing and leave the offer unmarked', () =>
      decide(pending.id, 'dismiss'),
    ),
  );
  const section = element('section', 'card');
  section.append(
    element('h2', '', 'DejaApply: did you apply?'),
    offerLine(pending),
    actions,
    element('p', 'small muted', 'Applied and Not interested save the offer. Dismiss saves nothing.'),
  );
  return section;
}

const promptHost = () => document.querySelector<HTMLElement>(`[${PROMPT_ATTR}]`) ?? cornerHost(PROMPT_ATTR);

export function renderPendingPrompt(pendings: PendingApplication[], decide: Decide): void {
  if (pendings.length === 0) return removePendingPrompt();
  const style = document.createElement('style');
  style.textContent = baseCss + CSS;
  const stack = element('div', 'stack');
  const newest = [...pendings].sort((a, b) => b.createdAt - a.createdAt);
  stack.append(...newest.slice(0, SHOWN).map((pending) => card(pending, decide)));
  if (newest.length > SHOWN) {
    stack.append(element('div', 'more small', `${newest.length - SHOWN} more in the DejaApply menu`));
  }
  promptHost().shadowRoot!.replaceChildren(style, stack);
}

export function removePendingPrompt(): void {
  document.querySelector(`[${PROMPT_ATTR}]`)?.remove();
}
