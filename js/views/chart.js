// Il grafico del peso: una linea sola, con l'età del gatto sull'asse orizzontale.

import { addMonths, ageAt, daysBetween, formatAge, formatDate, formatMonths } from '../lib/dates.js';
import { formatWeight } from '../lib/weight.js';
import { h, svg } from '../ui.js';

const HEIGHT = 220;
const PAD = { top: 26, right: 18, bottom: 28, left: 46 };

/** Tacche "tonde" (1, 2, 5 × 10ⁿ) che coprono i valori, tre o quattro in tutto. */
export function niceTicks(min, max) {
  const span = Math.max(max - min, max * 0.1, 0.1);
  const power = 10 ** Math.floor(Math.log10(span / 3));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => span / s <= 4);
  const first = Math.max(0, Math.floor((min - span * 0.05) / step));
  const last = Math.ceil((max + span * 0.05) / step);
  return Array.from({ length: last - first + 1 }, (_, i) => Math.round((first + i) * step * 1000) / 1000);
}

/** Tacche sui mesi compiuti (o sul primo del mese se la nascita non c'è), al massimo `limit`. */
export function monthTicks(birth, from, to, limit = 5) {
  const anchor = birth && birth <= from ? birth : `${from.slice(0, 7)}-01`;
  const first = ageAt(anchor, from).months + (anchor === from ? 0 : 1);
  const last = ageAt(anchor, to).months;
  const step = [1, 2, 3, 6, 12, 24, 36, 60, 120].find((s) => Math.floor(last / s) - Math.ceil(first / s) + 1 <= limit) ?? 120;
  const ticks = [];
  for (let m = Math.ceil(first / step) * step; m <= last; m += step) {
    const date = addMonths(anchor, m);
    ticks.push({ date, label: anchor === birth ? (m === 0 ? 'nascita' : formatMonths(m)) : formatDate(date, 'axis') });
  }
  return ticks;
}

const shortAge = (label) => label.replace(/(\d+) ann[oi] e (\d+) mes[ei]/, '$1a $2m');

export function weightChart(points, birth) {
  const tip = h('div', { class: 'chart-tip', hidden: true });
  const box = h('div', { class: 'chart' }, tip);
  const from = points[0].date;
  const to = points.at(-1).date;
  const days = Math.max(1, daysBetween(from, to));
  const yTicks = niceTicks(Math.min(...points.map((p) => p.kg)), Math.max(...points.map((p) => p.kg)));
  const [low, high] = [yTicks[0], yTicks.at(-1)];
  let active = -1;

  function draw(width) {
    const right = width - PAD.right;
    const bottom = HEIGHT - PAD.bottom;
    const x = (date) => PAD.left + (daysBetween(from, date) / days) * (right - PAD.left);
    const y = (kg) => bottom - ((kg - low) / (high - low)) * (bottom - PAD.top);
    const spots = points.map((p) => ({ ...p, x: x(p.date), y: y(p.kg) }));
    const last = spots.at(-1);
    const path = spots.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');

    let xTicks = monthTicks(birth, from, to, width < 480 ? 4 : 7);
    if (xTicks.length < 2) xTicks = [from, to].map((date) => ({ date, label: formatDate(date, 'dayMonth') }));

    const cross = svg('line', { class: 'cross', y1: PAD.top, y2: bottom, visibility: 'hidden' });
    const marker = svg('circle', { class: 'dot', r: 6, visibility: 'hidden' });

    const show = (i) => {
      active = i;
      const p = spots[i];
      const hidden = p ? 'visible' : 'hidden';
      cross.setAttribute('visibility', hidden);
      marker.setAttribute('visibility', hidden);
      tip.hidden = !p;
      if (!p) return;
      cross.setAttribute('x1', p.x);
      cross.setAttribute('x2', p.x);
      marker.setAttribute('cx', p.x);
      marker.setAttribute('cy', p.y);
      tip.replaceChildren(h('strong', null, formatWeight(p.kg)), h('span', null, formatDate(p.date, 'short')), h('span', null, formatAge(ageAt(birth, p.date))));
      const half = tip.offsetWidth / 2;
      tip.style.setProperty('left', `${Math.min(width - half - 4, Math.max(half + 4, p.x))}px`);
      tip.style.setProperty('top', `${p.y > 100 ? p.y - 14 : p.y + 14}px`);
      tip.classList.toggle('below', p.y <= 100);
    };
    const nearest = (event) => {
      const at = event.clientX - box.getBoundingClientRect().left;
      show(spots.reduce((best, p, i) => (Math.abs(p.x - at) < Math.abs(spots[best].x - at) ? i : best), 0));
    };

    const plot = svg('svg', {
      width, height: HEIGHT, viewBox: `0 0 ${width} ${HEIGHT}`, tabindex: '0', role: 'img',
      'aria-label': `Peso da ${formatWeight(points[0].kg)} (${formatDate(from, 'short')}) a ${formatWeight(last.kg)} (${formatDate(to, 'short')}). I valori sono nell’elenco sotto.`,
      onpointermove: nearest,
      onpointerdown: nearest,
      onpointerleave: (e) => e.pointerType === 'mouse' && show(-1),
      onblur: () => show(-1),
      onkeydown: (event) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (!step) return;
        event.preventDefault();
        show(Math.min(spots.length - 1, Math.max(0, active < 0 ? spots.length - 1 : active + step)));
      },
    },
    yTicks.map((kg) => [
      svg('line', { class: 'grid', x1: PAD.left, x2: right, y1: y(kg), y2: y(kg) }),
      svg('text', { class: 'tick', x: PAD.left - 8, y: y(kg) + 4, 'text-anchor': 'end' }, kg === 0 ? '0' : formatWeight(kg).replace(',0 ', ' ')),
    ]),
    xTicks.map(({ date, label }) => {
      const at = x(date);
      const anchor = at < PAD.left + 20 ? 'start' : at > right - 20 ? 'end' : 'middle';
      return svg('text', { class: 'tick', x: at, y: HEIGHT - 8, 'text-anchor': anchor }, shortAge(label));
    }),
    svg('path', { class: 'line', d: path }),
    points.length <= 20 && spots.map((p) => svg('circle', { class: 'dot', cx: p.x, cy: p.y, r: 4 })),
    svg('circle', { class: 'dot', cx: last.x, cy: last.y, r: 5 }),
    cross, marker);
    box.querySelector('svg')?.remove();
    box.prepend(plot);
  }

  new ResizeObserver(([{ contentRect }]) => contentRect.width > 0 && draw(Math.round(contentRect.width))).observe(box);
  return box;
}
