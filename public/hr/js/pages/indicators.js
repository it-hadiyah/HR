// لوحة مؤشرات أرصدة الإجازات: خمسة مؤشرات فقط (التكلفة قبل الخطة، تكلفة المستهدف، التكلفة الحالية، المتبقي لتحقيق المستهدف، نسبة الإنجاز) مع الفلترة المتقدمة
import { h, api, qs, fmt, num, select, table, download } from '../core.js';
import { createFilterPanel, emptySpec, normalizeSpec, specCount } from '../filter-panel.js';
import { destroyCharts, chart, dataset, palette } from '../charts.js';
import { kpiCard, skeletonKpis, emptyState, errorState } from '../ui.js';

const LEVEL = 'sector';   // التجميع لم يعد معروضاً (لوحة مختصرة)

// تغيّر عن السنة السابقة (goodUp: هل الارتفاع إيجابي؟)
const deltaOf = (cur, prev, goodUp = true, f = fmt.days) => {
  if (prev === null || prev === undefined || cur === null || cur === undefined) return null;
  const d = Math.round((cur - prev) * 100) / 100;
  if (d === 0) return h('span', { class: 'delta flat', title: 'لا تغيّر عن السنة السابقة' }, '＝');
  return h('span', { class: 'delta ' + ((d > 0) === goodUp ? 'up' : 'down'), title: `السنة السابقة: ${f(prev)}` }, (d > 0 ? '▲ ' : '▼ ') + f(Math.abs(d)));
};

export default async function indicators() {
  const root = h('div');
  const thisYear = new Date().getFullYear();
  // الحالة تُقرأ من الرابط (للمشاركة) وتُكتب فيه دون إعادة تحميل الصفحة
  const q0 = new URLSearchParams((location.hash.split('?')[1]) || '');
  let spec = emptySpec(); try { spec = normalizeSpec(JSON.parse(q0.get('f') || '{}')); } catch { /* رابط تالف */ }
  const yearsInfo = await api('/tracking/years');
  const yearSel = select(yearsInfo.years.map(i => [i.year, i.employees ? `${i.year}  (${i.employees} موظف)` : `${i.year}  (فارغة)`]), +q0.get('y') || thisYear, { 'aria-label': 'السنة' });
  const body = h('div'), panelBox = h('div');
  let panel = null, seq = 0;
  const shareUrl = sp => `${location.origin}${location.pathname}#/indicators?${new URLSearchParams({ y: yearSel.value, f: JSON.stringify(sp) })}`;
  const syncUrl = () => history.replaceState(null, '', shareUrl(spec).slice(location.origin.length));

  root.append(h('div', { class: 'card filters no-print', style: { marginBottom: '10px' } }, h('div', { class: 'row center' },
    h('label', { class: 'f' }, 'السنة', yearSel), h('div', { class: 'spacer' }),
    h('a', { class: 'btn', href: '#/' }, 'فتح جدول المتابعة'),
    h('button', { class: 'btn', onclick: () => download('/tracking/export' + qs({ year: yearSel.value, f: JSON.stringify(spec) })) }, 'تصدير النتائج Excel'),
    h('button', { class: 'btn', onclick: () => window.print() }, 'طباعة'))), panelBox, body);

  async function buildPanel() {
    const facets = await api('/tracking/facets' + qs({ year: yearSel.value }));
    panel = createFilterPanel({ facets, spec, fin: facets.fin, viewsKey: 'hr.indicators.views', shareUrl, onChange: sp => { spec = sp; load(); } });
    panelBox.replaceChildren(panel.el);
  }

  async function load() {
    const my = ++seq; syncUrl();
    body.replaceChildren(skeletonKpis(6));
    destroyCharts();
    let d;
    try { d = await api('/tracking/indicators' + qs({ year: yearSel.value, level: LEVEL, f: specCount(spec) ? JSON.stringify(spec) : '' })); } catch (e) { if (my === seq) body.replaceChildren(errorState(e.message)); return; }
    if (my === seq) body.replaceChildren(render(d));
  }
  const toggleIn = (key, value) => { const cur = new Set(spec[key]); cur.has(value) ? cur.delete(value) : cur.add(value); spec = { ...spec, [key]: [...cur] }; panel.setSpec(spec); load(); };
  yearSel.addEventListener('change', async () => { await buildPanel(); load(); });

  function render(d) {
    const k = d.kpis, fin = d.fin, out = h('div');
    const money = v => fmt.sar(v), P = palette(), pv = d.prev, yr = d.yearly || [];
    const pct = d.base_total ? Math.round(d.matched / d.base_total * 100) : 0;
    out.append(h('div', { class: 'match-bar' }, h('b', { style: { color: 'var(--text)' } }, `${fmt.int(d.matched)} من ${fmt.int(d.base_total)} موظف`), h('span', { class: 'ibar' }, h('i', { style: { width: pct + '%' } })), `${pct}%`,
      pv ? h('span', { class: 'sub', style: { margin: 0 } }, `· المقارنة مع ${pv.year}`) : null));
    if (!k.employees) { out.append(emptyState(d.base_total ? 'لا يوجد موظفون مطابقون للفلاتر الحالية. خفّف الفلاتر.' : 'لا توجد بيانات لهذه السنة.')); return out; }

    const ach = k.achievement_pct, time = d.elapsed_pct, ahead = ach !== null && ach >= time - 5;
    const sp = key => yr.map(y => y[key]);
    const dl = (cur, old, goodUp) => pv ? deltaOf(cur, old, goodUp, money) : null;
    out.append(h('div', { class: 'grid kpis' },
      ...(fin ? [
        kpiCard({ label: 'التكلفة قبل الخطة', value: k.cost_now, format: money, unit: 'ر.س', icon: 'wallet', tone: 'bad', tip: 'الرصيد الكلي × أجر اليوم لكل موظف', spark: sp('cost_now'), delta: dl(k.cost_now, pv?.cost_now, false) }),
        kpiCard({ label: 'تكلفة المستهدف', value: k.cost_target, format: money, unit: 'ر.س', icon: 'target', tip: 'المستهدف × أجر اليوم' }),
        kpiCard({ label: 'التكلفة الحالية', value: k.cost_remaining_total, format: money, unit: 'ر.س', icon: 'banknote', tone: 'warn', tip: '(الرصيد الكلي − المستخدم) × أجر اليوم' }),
        kpiCard({ label: 'المنجز لحد الان', value: k.cost_used, format: money, unit: 'ر.س', icon: 'circle-check', tone: 'ok', tip: 'الأيام المستخدمة × أجر اليوم', hint: `${fmt.days(k.used_days)} يوم`, spark: sp('used_days') })]
        : [kpiCard({ label: 'المنجز لحد الان', value: k.used_days, format: fmt.days, unit: 'يوم', icon: 'circle-check', tone: 'ok', tip: 'مجموع الأيام المستخدمة', spark: sp('used_days') })]),
      kpiCard({ label: 'المتبقي لتحقيق المستهدف', value: k.remaining_to_target, format: fmt.days, unit: 'يوم', icon: 'hourglass', tip: 'المستهدف − المستخدم', hint: fin ? `${money(k.cost_remaining_target)} ر.س` : undefined }),
      kpiCard({ label: 'نسبة الإنجاز الحالية', value: ach, format: v => v === null ? '—' : fmt.pct(v), icon: 'percent', tone: ach === null ? '' : ahead ? 'ok' : 'warn', tip: 'المستخدم ÷ المستهدف', hint: `الوقت المنقضي من السنة ${fmt.pct(time)}`, gauge: ach === null ? null : ach })));

    // الرسوم التفاعلية (انقر على عنصر لتصفية النتائج)
    const dist = d.distribution, lvl = d.level === 'sector' ? 'القطاع' : d.level === 'department' ? 'الإدارة' : 'القسم';
    const card = (cls, ...kids) => h('div', { class: 'dash-cell ' + cls }, ...kids);
    const gc = (title, hasNum) => h('div', { class: 'card-head' }, h('h3', null, title));
    const timeCard = h('div', { class: 'card' }, h('h3', null, 'الإنجاز مقابل الوقت المنقضي'),
      h('div', { class: 'sub' }, 'هل نسبة الإنجاز متقدمة أم متأخرة عن مرور السنة؟'),
      ...[['نسبة الإنجاز', ach ?? 0, ahead ? 'var(--ok)' : 'var(--warn)'], ['الوقت المنقضي', time, 'var(--brand)']].map(([t, v, c]) =>
        h('div', { class: 'mini-row' }, h('span', null, t), h('span', { class: 'ibar', style: { flex: 1 } }, h('i', { style: { width: Math.min(100, v) + '%', background: c } })), h('b', { class: 'num' }, fmt.pct(v)))));
    const empTable = (t, rows, valueLabel, valFn) => h('div', { class: 'card' }, h('h3', null, t), h('div', { class: 'tbl-wrap' }, h('table', null,
      h('thead', null, h('tr', null, ['الموظف', 'الوحدة', 'الرصيد', 'المستهدف', 'المستخدم', valueLabel].map(x => h('th', null, x)))),
      h('tbody', null, rows.length ? rows.map(e => h('tr', null, h('td', null, e.full_name), h('td', { class: 'sub' }, e.unit || '—'), h('td', { class: 'n' }, fmt.days(e.total_balance)),
        h('td', { class: 'n' }, fmt.days(e.target_days)), h('td', { class: 'n' }, fmt.days(e.used_days)), h('td', { class: 'n' }, valFn(e)))) : h('tr', null, h('td', { colspan: 6 }, emptyState('لا يوجد')))))));
    out.append(h('div', { class: 'dash-grid' },
      card('w4', chart('توزيع حالات أرصدة الموظفين', 'doughnut', { labels: ['حققوا المستهدف', 'وفق الخطة', 'متأخرون', 'بلا مستهدف'], datasets: [{ data: [dist.achieved, dist.on_track, dist.lagging, dist.no_target], backgroundColor: [P[0], P[1], '#e5484d', P[5]], borderWidth: 0 }] },
        { options: { cutout: '68%', plugins: { legend: { position: 'bottom' } } } })),
      card('w8', chart(`المستهدف مقابل المنجز (${lvl})`, 'bar', { labels: d.groups.map(g => g.name), datasets: [dataset('المستهدف', d.groups.map(g => g.target_days), P[3]), dataset('المستخدم', d.groups.map(g => g.used_days), P[0])] },
        { sub: 'انقر على عمود لتصفية هذه الوحدة', options: { onClick: (_e, els) => { if (els.length) toggleIn(d.level, d.groups[els[0].index].name); } } })),
      card('w8', chart('مقارنة السنوات', 'bar', { labels: yr.map(y => String(y.year)), datasets: fin
        ? [dataset('التكلفة قبل الخطة (ر.س)', yr.map(y => y.cost_now ?? 0), '#e5484d'), dataset('المستخدم (يوم)', yr.map(y => y.used_days), P[0], { yAxisID: 'y1' })]
        : [dataset('الرصيد الكلي', yr.map(y => y.total_balance), P[0]), dataset('المستهدف', yr.map(y => y.target_days), P[3]), dataset('المستخدم', yr.map(y => y.used_days), P[4])] },
        { options: fin ? { scales: { y1: { position: 'left', grid: { display: false }, beginAtZero: true } } } : {} })),
      card('w4', timeCard),
      ...(fin ? [card('w12', chart(`التكلفة المالية (${lvl}) — ر.س`, 'bar', { labels: d.groups.map(g => g.name), datasets: [dataset('قبل الخطة', d.groups.map(g => g.cost_now), '#e5484d'), dataset('تكلفة المستهدف', d.groups.map(g => g.cost_target), P[3]), dataset('الحالية', d.groups.map(g => g.cost_remaining_total), P[2])] }))] : []),
      card('w6', empTable('الموظفون المتأخرون عن الخطة', d.lagging, 'المتبقي للمستهدف', e => fmt.days(e.remaining_to_target))),
      card('w6', empTable('الموظفون ذوو الأرصدة المرتفعة', d.top, fin ? 'التكلفة (ر.س)' : 'الرصيد', e => fin ? money(e.cost_now) : fmt.days(e.total_balance)))));

    const STATE = { achieved: ['حقق المستهدف', 'ok'], on_track: ['وفق الخطة', 'info'], lagging: ['متأخر', 'bad'], no_target: ['بلا مستهدف', ''] };
    out.append(h('div', { class: 'section-title' }, `جدول متابعة الموظفين (${fmt.int(d.matched)}${d.matched > d.employees.length ? ` — عرض أول ${d.employees.length}` : ''})`),
      table([
        { key: 'full_name', label: 'الموظف', render: e => h('span', null, e.full_name) },
        { key: 'job_title', label: 'المسمى' }, { key: 'unit', label: 'الوحدة' },
        { key: 'total_balance', label: 'الرصيد الكلي', num: true, render: e => num(fmt.days(e.total_balance)), sortValue: e => e.total_balance ?? -1e9 },
        { key: 'target_days', label: 'المستهدف', num: true, render: e => num(fmt.days(e.target_days)), sortValue: e => e.target_days ?? -1 },
        { key: 'used_days', label: 'المستخدم', num: true, render: e => num(fmt.days(e.used_days)), sortValue: e => e.used_days ?? -1 },
        { key: 'remaining_to_target', label: 'المتبقي', num: true, render: e => num(fmt.days(e.remaining_to_target)), sortValue: e => e.remaining_to_target ?? -1 },
        { key: 'state', label: 'الحالة', render: e => h('span', { class: 'badge ' + STATE[e.state][1] }, STATE[e.state][0]), sortValue: e => STATE[e.state][0] },
        ...(fin ? [{ key: 'cost_now', label: 'التكلفة (ر.س)', num: true, render: e => num(money(e.cost_now)), sortValue: e => e.cost_now ?? -1 }] : []),
      ], d.employees, { empty: 'لا يوجد' }));
    return out;
  }

  await buildPanel(); await load();
  return root;
}
