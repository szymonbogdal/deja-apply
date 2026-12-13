import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';

const root = new URL('../', import.meta.url);
const outDir = new URL('public/icon/', root);
const logo = readFileSync(new URL('assets/logo.svg', root), 'utf8');

const VIEW_BOX = 'viewBox="0 0 16 16"';
if (!logo.includes(VIEW_BOX)) throw new Error(`assets/logo.svg must keep ${VIEW_BOX}`);
// The store icon keeps 16 px of transparent padding around 96 px of artwork, so the 16-unit view box grows to
// 16 * 128 / 96 = 21.3333 and stays centred.
const padded = logo.replace(VIEW_BOX, 'viewBox="-2.6667 -2.6667 21.3333 21.3333"');

const render = (svg, size) => new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng();

mkdirSync(outDir, { recursive: true });
for (const size of [16, 32, 48]) writeFileSync(new URL(`${size}.png`, outDir), render(logo, size));
writeFileSync(new URL('128.png', outDir), render(padded, 128));
