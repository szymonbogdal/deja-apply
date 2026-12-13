import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const fixture = (name: string) => readFileSync(join(import.meta.dirname, name), 'utf8');

export function load(html: string) {
  document.open();
  document.write(html);
  document.close();
}
