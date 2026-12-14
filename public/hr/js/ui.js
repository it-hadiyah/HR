// مكونات واجهة مشتركة (Design System): بطاقة مؤشر KPI، رسم Sparkline، عدّاد متحرك، حالات فارغة وتحميل
import { h } from './core.js';

const NS = 'http://www.w3.org/2000/svg';
// أيقونات Lucide (ISC) المستخدمة في البطاقات
const LUCIDE = {
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  banknote: '<rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
  'circle-check': '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  hourglass: '<path d="M5 22h14"/><path d="M5 2h14"/><path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22"/><path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"/>',
  percent: '<line x1="19" x2="5" y1="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  'trending-up': '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
  'triangle-alert': '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  search: '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
  inbox: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  panel: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2m-7.07-15.07 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"/>',
  moon: '<path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/>',
};
export function lucide(name) {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = LUCIDE[name] || LUCIDE.target;
  return s;
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** عدّاد متحرك (Count-up) يحترم تفضيل تقليل الحركة */
export function countUp(el, to, format, ms = 750) {
  if (to === null || to === undefined || !Number.isFinite(to) || reduced()) { el.textContent = format(to); return; }
  const t0 = performance.now(), from = 0;
  const step = now => {
    const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
    el.textContent = format(from + (to - from) * e);
    if (k < 1) requestAnimationFrame(step); else el.textContent = format(to);
  };
  requestAnimationFrame(step);
}

/** رسم بياني مصغر من سلسلة أرقام (يُرسم فقط عند توفر نقطتين على الأقل) */
export function sparkline(points) {
  const v = (points || []).filter(x => Number.isFinite(x));
  if (v.length < 2) return null;
  const min = Math.min(...v), max = Math.max(...v), span = max - min || 1;
  const xy = v.map((y, i) => [(i / (v.length - 1)) * 100, 28 - ((y - min) / span) * 24]);
  const d = xy.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 100 32'); s.setAttribute('preserveAspectRatio', 'none'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = `<path d="${d} L100 32 L0 32 Z" fill="currentColor" opacity=".10"/><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
  const box = h('div', { class: 'spark', style: { color: 'var(--brand)' } }); box.append(s); return box;
}

/**
 * بطاقة مؤشر: عنوان، قيمة كبيرة (عدّاد)، أيقونة في إطار دائري، نسبة تغيّر، Sparkline، تدرج لوني خفيف،
 * شرح طريقة الاحتساب (Tooltip) ورابط للتفاصيل عند توفره.
 */
export function kpiCard({ label, value, format = String, unit, icon = 'target', tone = '', hint, delta, tip, spark, gauge, href }) {
  const num = h('span', { class: 'num' }, format(value));
  const val = h('div', { class: 'value' }, num, unit && h('span', { class: 'unit' }, unit), delta || null);
  const card = h(href ? 'a' : 'div', { class: 'card kpi ' + tone, ...(href ? { href } : {}), ...(tip ? { title: tip } : {}) },
    h('div', { class: 'kpi-top' }, h('div', { class: 'label' }, label, tip ? h('i', { class: 'tip', title: tip, 'aria-label': tip }, '؟') : null), h('span', { class: 'ico' }, lucide(icon))),
    val, hint && h('div', { class: 'hint' }, hint),
    gauge !== undefined && gauge !== null ? h('div', { class: 'gauge', role: 'progressbar', 'aria-valuenow': Math.round(gauge) }, h('i', { style: { width: Math.max(0, Math.min(100, gauge)) + '%' } })) : null,
    sparkline(spark));
  if (typeof value === 'number') queueMicrotask(() => countUp(num, value, format));
  return card;
}

export const skeletonKpis = (n = 6) => h('div', { class: 'skel-row', 'aria-busy': 'true' }, Array.from({ length: n }, () => h('div', { class: 'skel' })));
export const emptyState = (text, icon = 'inbox') => h('div', { class: 'empty-state' }, lucide(icon), h('div', null, text));
export const errorState = text => h('div', { class: 'err-state', role: 'alert' }, text);
