import baseCss from '@/assets/style.css?inline';
import type { PendingApplication, PendingDecision } from '@/lib/pending/pending';
import { actionButton, el, iconButton, logo } from '../elements';
import { CARD_CSS, dock } from '../own-ui';
import { t, tn } from '@/platform/i18n';

const SHOWN = 3;

const CSS = `
.stack { display: grid; gap: 8px; }
.offer { display: block; margin: 4px 0 10px; overflow: hidden; color: var(--muted); text-overflow: ellipsis; white-space: nowrap; text-decoration: none; }
a.offer:hover { color: var(--fg); text-decoration: underline; }
.more { justify-self: end; padding: 4px 12px; border-radius: 999px; background: var(--surface); color: var(--muted); box-shadow: var(--shadow); font-size: 12px; }
`;

type Decide = (id: string, decision: PendingDecision) => Promise<void>;

function offerLine({ offer }: PendingApplication): HTMLElement {
  const text = `${offer.title} · ${offer.company}`;
  if (!offer.url || offer.url === location.href) return el('span', 'offer', text);
  return Object.assign(el('a', 'offer', text), {
    href: offer.url,
    target: '_blank',
    rel: 'noopener noreferrer',
    title: t('openOffer'),
  });
}

function card(pending: PendingApplication, decide: Decide): HTMLElement {
  const dismiss = iconButton('close', t('pendingDismiss'), () => {
    dismiss.disabled = true;
    void decide(pending.id, 'dismiss').catch(() => (dismiss.disabled = false));
  });
  return el(
    'section',
    'card',
    el(
      'header',
      '',
      logo(),
      el('h2', '', t('pendingTitle')),
      iconButton('minimize', t('collapse'), () => dock.collapse(true)),
      dismiss,
    ),
    offerLine(pending),
    el(
      'div',
      'row',
      actionButton({
        label: t('actionApplied'),
        className: 'btn sm primary',
        title: t('actionAppliedHint'),
        run: () => decide(pending.id, 'applied'),
      }),
      actionButton({
        label: t('statusNotInterested'),
        className: 'btn sm',
        title: t('actionNotInterestedHint'),
        run: () => decide(pending.id, 'not-interested'),
      }),
    ),
  );
}

export function renderPendingPrompt(pendings: PendingApplication[], decide: Decide): void {
  if (pendings.length === 0) return removePendingPrompt();
  const newest = [...pendings].sort((a, b) => b.createdAt - a.createdAt);
  const stack = el('div', 'stack', ...newest.slice(0, SHOWN).map((pending) => card(pending, decide)));
  if (newest.length > SHOWN) stack.append(el('div', 'more', tn('pendingMore', newest.length - SHOWN)));
  dock
    .slot(
      'pending',
      newest.map((pending) => pending.id),
    )
    .replaceChildren(el('style', '', baseCss + CARD_CSS + CSS), el('div', 'ui', stack));
}

export function removePendingPrompt(): void {
  dock.remove('pending');
}
