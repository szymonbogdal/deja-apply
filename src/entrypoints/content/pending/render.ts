import type { PendingApplication, PendingDecision } from '@/lib/pending/pending';
import { t, tn } from '@/platform/i18n';
import { actionButton, cardHeader, el, externalLink, iconButton } from '../elements';
import { CARD_CSS, collapseButton, dock } from '../own-ui';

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
  const link = externalLink('offer', offer.url, text);
  link.title = t('openOffer');
  return link;
}

function card(pending: PendingApplication, decide: Decide): HTMLElement {
  const dismiss = iconButton('close', t('pendingDismiss'), () => {
    dismiss.disabled = true;
    decide(pending.id, 'dismiss').catch((error: unknown) => {
      dismiss.disabled = false;
      console.warn('[DejaApply]', error);
    });
  });
  return el(
    'section',
    'card',
    cardHeader(t('pendingTitle'), collapseButton(), dismiss),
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
  dock.show(
    'pending',
    CARD_CSS + CSS,
    stack,
    newest.map((pending) => pending.id),
  );
}

export function removePendingPrompt(): void {
  dock.remove('pending');
}
