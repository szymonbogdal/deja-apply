interface IconShape {
  tag: 'path' | 'circle';
  attrs: Record<string, string>;
}

export interface IconData {
  filled?: boolean;
  strokeWidth?: number;
  shapes: IconShape[];
}

const path = (d: string, attrs: Record<string, string> = {}): IconShape => ({ tag: 'path', attrs: { d, ...attrs } });
const circle = (cx: number, cy: number, r: number, attrs: Record<string, string> = {}): IconShape => ({
  tag: 'circle',
  attrs: { cx: String(cx), cy: String(cy), r: String(r), ...attrs },
});

export const ICONS = {
  logo: {
    strokeWidth: 1.5,
    shapes: [
      path('M11.47 7.51A4.25 4.25 0 0 1 7.25 12.25H3.75V3.75H7.25A4.25 4.25 0 0 1 9.72 4.54', {
        'stroke-linecap': 'butt',
      }),
      path('M5.7 7.3L7.5 9.2L13 3', { 'stroke-width': '1.7' }),
    ],
  },
  search: { shapes: [circle(7, 7, 4.5), path('M10.5 10.5L14 14')] },
  close: { shapes: [path('M4 4l8 8M12 4l-8 8')] },
  more: { filled: true, shapes: [circle(3.5, 8, 1.3), circle(8, 8, 1.3), circle(12.5, 8, 1.3)] },
  open: { shapes: [path('M9 3h4v4M13 3L7 9M11 9.5V13H3V5h3.5')] },
  minimize: { shapes: [path('M4 8h8')] },
  up: { shapes: [path('M4 10l4-4 4 4')] },
  down: { shapes: [path('M4 6l4 4 4-4')] },
  swap: { shapes: [path('M2.5 5.5h11M10.5 2.5l3 3-3 3M13.5 10.5h-11M5.5 7.5l-3 3 3 3')] },
  list: {
    strokeWidth: 1.5,
    shapes: [
      path('M5.5 4h8M5.5 8h8M5.5 12h8'),
      circle(2.5, 4, 0.6, { fill: 'currentColor' }),
      circle(2.5, 8, 0.6, { fill: 'currentColor' }),
      circle(2.5, 12, 0.6, { fill: 'currentColor' }),
    ],
  },
  building: {
    strokeWidth: 1.5,
    shapes: [path('M2.5 14V3.5l6-1.5V14M8.5 6l5 1.5V14M1.5 14h13M5 6v.01M5 9v.01M11 10v.01')],
  },
  globe: { strokeWidth: 1.5, shapes: [circle(8, 8, 6), path('M2 8h12M8 2c2 2 2 10 0 12M8 2c-2 2-2 10 0 12')] },
  box: { strokeWidth: 1.5, shapes: [path('M2 5l6-3 6 3v6l-6 3-6-3z'), path('M2 5l6 3 6-3M8 8v6')] },
  merge: { shapes: [path('M4 2v3c0 2 4 3 4 6v3M12 2v3c0 2-4 3-4 6')] },
} satisfies Record<string, IconData>;

export type IconName = keyof typeof ICONS;
