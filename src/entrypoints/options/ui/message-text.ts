import { h, type FunctionalComponent, type VNode } from 'vue';
import { t, tn, type MessageKey, type PluralKey } from '@/platform/i18n';

interface Props {
  message: MessageKey | PluralKey;
  values?: string[];
  count?: number;
}

const slot = (i: number) => `${i}`;
const TOKEN = /<(\/?)(b|code)>|<br>|(\d)/g;

export const MessageText: FunctionalComponent<Props> = ({ message, values = [], count }) => {
  const slots = values.map((_, i) => slot(i));
  const text = count === undefined ? t(message as MessageKey, ...slots) : tn(message as PluralKey, count, ...slots);
  const stack: { tag: string; children: (VNode | string)[] }[] = [{ tag: '', children: [] }];
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    const { children } = stack.at(-1)!;
    if (match.index > last) children.push(text.slice(last, match.index));
    last = match.index + match[0].length;
    if (match[3] !== undefined) children.push(values[Number(match[3])] ?? '');
    else if (match[0] === '<br>') children.push(h('br'));
    else if (!match[1]) stack.push({ tag: match[2]!, children: [] });
    else if (stack.length > 1) {
      const { tag, children: inner } = stack.pop()!;
      stack.at(-1)!.children.push(h(tag, inner));
    }
  }
  stack[0]!.children.push(text.slice(last));
  return stack[0]!.children;
};

MessageText.props = ['message', 'values', 'count'];
