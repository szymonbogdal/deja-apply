import { describe, expect, it } from 'vitest';
import { normalizeTitle, titleTokens } from '@/lib/matching/normalize';
import { seniorityConflict } from '@/lib/matching/similarity';

const conflict = (a: string, b: string) =>
  seniorityConflict(titleTokens(normalizeTitle(a)), titleTokens(normalizeTitle(b)));

describe('seniorityConflict', () => {
  it.each([
    ['Mid PHP Developer (k/m), e-commerce / SaaS', 'Senior PHP Developer (k/m), e-commerce / SaaS'],
    ['Junior Java Developer', 'Senior Java Developer'],
    ['Junior Java Developer', 'Regular Java Developer'],
    ['Młodszy Programista PHP', 'Starszy Programista PHP'],
    ['Stażysta / Stażystka w dziale IT', 'Młodszy specjalista w dziale IT'],
    ['Java Developer Intern', 'Junior Java Developer'],
    ['Senior Software Engineer (PHP)', 'Principal Software Engineer (PHP)'],
    ['Sr. Backend Developer', 'Mid Backend Developer'],
    ['Lead Developer (PHP Expert)', 'Mid Developer (PHP)'],
  ])('%s vs %s: different levels', (a, b) => {
    expect(conflict(a, b)).toBe(true);
    expect(conflict(b, a)).toBe(true);
  });

  it.each([
    ['Junior PHP Developer', 'Jr. PHP Developer'],
    ['Młodszy Programista PHP (k/m)', 'Junior Programista PHP'],
    ['Senior Java Developer', 'Starszy Programista Java'],
    ['Senior Java Developer', 'Java Expert'],
    ['Mid/Senior PHP Developer', 'Senior PHP Developer'],
    ['Senior/Lead PHP Engineer with AI Skills', 'Lead PHP Engineer'],
    ['Regular Java Developer', 'Mid Java Developer'],
  ])('%s vs %s: shared level', (a, b) => {
    expect(conflict(a, b)).toBe(false);
  });

  it.each([
    ['PHP Developer', 'Senior PHP Developer'],
    ['Fullstack Developer', 'Senior Fullstack Developer'],
    ['PHP Developer', 'Java Developer'],
    ['', 'Senior PHP Developer'],
    ['', ''],
  ])('%j vs %j: one title has no level', (a, b) => {
    expect(conflict(a, b)).toBe(false);
  });
});
