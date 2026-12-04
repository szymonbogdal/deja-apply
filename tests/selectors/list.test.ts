import { describe, expect, it } from 'vitest';
import { selectorList } from '@/lib/selectors/list';

describe('selectorList', () => {
  it.each([
    ['', []],
    ['  ', []],
    ['button.apply', ['button.apply']],
    [
      "[aria-label='Łatwo aplikuj na tę ofertę pracy.'], [aria-label='Aplikuj w witrynie firmy']",
      ["[aria-label='Łatwo aplikuj na tę ofertę pracy.']", "[aria-label='Aplikuj w witrynie firmy']"],
    ],
    ["[aria-label='Apply, it takes a minute'],a.apply", ["[aria-label='Apply, it takes a minute']", 'a.apply']],
    ['[title="a, b"] > span, .x', ['[title="a, b"] > span', '.x']],
    ['button:not(.save, .share), a:is(.apply, .send)', ['button:not(.save, .share)', 'a:is(.apply, .send)']],
    ['a,  , b', ['a', 'b']],
  ])('%j', (selector, parts) => {
    expect(selectorList(selector)).toEqual(parts);
  });
});
