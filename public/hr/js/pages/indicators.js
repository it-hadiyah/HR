// لوحة مؤشرات أرصدة الإجازات: خمسة مؤشرات فقط (التكلفة قبل الخطة، تكلفة المستهدف، التكلفة الحالية، المتبقي لتحقيق المستهدف، نسبة الإنجاز) مع الفلترة المتقدمة
import { h, api, qs, fmt, num, select, download } from '../core.js';
import { createFilterPanel, emptySpec, normalizeSpec, specCount } from '../filter-panel.js';
import { destroyCharts } from '../charts.js';

const LEVEL = 'sector';   // التجميع لم يعد معروضاً (لوحة مختصرة)

function kpi(label, value, unit, { hint, tone, delta } = {}) {
  return h('div', { class: 'card kpi ' + (tone || '') }, h('div', { class: 'label' }, label), h('div', { class: 'value' }, num(value), unit && h('span', { class: 'unit' }, unit), delta || null), hint && h('div', { class: 'hint' }, hint));
}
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
    body.replaceChildren(h('div', { class: 'loading' }, 'جارٍ احتساب المؤشرات…'));
    destroyCharts();
    let d;
    try { d = await api('/tracking/indicators' + qs({ year: yearSel.value, level: LEVEL, f: specCount(spec) ? JSON.stringify(spec) : '' })); } catch (e) { if (my === seq) body.replaceChildren(h('div', { class: 'card err' }, e.message)); return; }
    if (my === seq) body.replaceChildren(render(d));
  }
  yearSel.addEventListener('change', async () => { await buildPanel(); load(); });

  function render(d) {
    const k = d.kpis, fin = d.fin, out = h('div');
    const money = v => fmt.sar(v);
    const pv = d.prev;
    const pct = d.base_total ? Math.round(d.matched / d.base_total * 100) : 0;
    out.append(h('div', { class: 'match-bar' }, h('b', { style: { color: 'var(--text)' } }, `${fmt.int(d.matched)} من ${fmt.int(d.base_total)} موظف`), h('span', { class: 'ibar' }, h('i', { style: { width: pct + '%' } })), `${pct}% من الموظفين مطابقون للفلاتر`,
      pv ? h('span', { class: 'sub', style: { margin: 0 } }, `· المقارنة مع ${pv.year}`) : null));
    if (!k.employees) { out.append(h('div', { class: 'card', style: { textAlign: 'center', color: 'var(--muted)' } }, d.base_total ? 'لا يوجد موظفون مطابقون للفلاتر الحالية. خفّف الفلاتر أو امسحها.' : 'لا توجد بيانات لهذه السنة. عبّئ جدول المتابعة أو استورد ملف Excel.')); return out; }

    // لوحة مختصرة: خمسة مؤشرات فقط (التكاليف تظهر لمن يملك صلاحية الاطلاع على الرواتب)
    const ach = k.achievement_pct, time = d.elapsed_pct;
    const ahead = ach !== null && ach >= time - 5;
    out.append(h('div', { class: 'grid kpis' },
      ...(fin ? [
        kpi('التكلفة قبل الخطة', money(k.cost_now), 'ر.س', { tone: 'bad', hint: 'الرصيد الكلي × أجر اليوم', delta: pv ? deltaOf(k.cost_now, pv.cost_now, false, money) : null }),
        kpi('تكلفة المستهدف', money(k.cost_target), 'ر.س', { hint: 'المستهدف × أجر اليوم' }),
        kpi('التكلفة الحالية', money(k.cost_remaining_total), 'ر.س', { tone: 'warn', hint: '(الكلي − المستخدم) × أجر اليوم' })] : []),
      ...(fin ? [kpi('المنجز لحد الان', money(k.cost_used), 'ر.س', { tone: 'ok', hint: `${fmt.days(k.used_days)} يوم × أجر اليوم` })] : [kpi('المنجز لحد الان', fmt.days(k.used_days), 'يوم', { tone: 'ok', hint: `من مستهدف ${fmt.days(k.target_days)} يوم` })]),
      kpi('المتبقي لتحقيق المستهدف', fmt.days(k.remaining_to_target), 'يوم', { hint: fin ? `${money(k.cost_remaining_target)} ر.س · (المستهدف − المستخدم) × أجر اليوم` : 'المستهدف − المستخدم' }),
      kpi('نسبة الإنجاز الحالية', ach === null ? '—' : fmt.pct(ach), '', { tone: ach === null ? '' : ahead ? 'ok' : 'warn', hint: `الوقت المنقضي من السنة ${fmt.pct(time)}` })));
    return out;
  }

  await buildPanel(); await load();
  return root;
}
