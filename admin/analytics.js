// Visitor statistics in the admin, from Umami (cookieless, no personal data). The site sends page views plus its own
// events (downloads, video plays, FAQ opens, sections seen, outbound links) - see assets/js/site.js "analytics".
// The API key stays in this browser only; it is never published.
import { h, icon, fa, toast } from './ui.js';

const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const DAY = 86400000;

export function umamiClient({ apiBase, apiKey, websiteId }) {
  const base = `${String(apiBase || 'https://api.umami.is/v1').replace(/\/$/, '')}/websites/${encodeURIComponent(websiteId)}`;
  const typeAlias = {};
  async function get(path, params = {}) {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString();
    let res;
    try { res = await fetch(`${base}${path}${qs ? '?' + qs : ''}`, { headers: { 'x-umami-api-key': apiKey, Accept: 'application/json' }, cache: 'no-store' }); }
    catch { throw new Error('اتصال به Umami برقرار نشد.'); }
    if (res.status === 401 || res.status === 403) throw Object.assign(new Error('کلید API برای Umami درست نیست یا به این سایت دسترسی ندارد.'), { status: res.status });
    if (res.status === 404) throw Object.assign(new Error('سایت با این Website ID در Umami پیدا نشد.'), { status: 404 });
    if (!res.ok) throw Object.assign(new Error(`خطای Umami (${res.status})`), { status: res.status });
    return res.json();
  }
  const num = (v) => (v && typeof v === 'object' ? Number(v.value ?? 0) : Number(v ?? 0));
  return {
    website: () => get(''),
    async stats(startAt, endAt) {
      const s = await get('/stats', { startAt, endAt });
      return { pageviews: num(s.pageviews), visitors: num(s.visitors), visits: num(s.visits), bounces: num(s.bounces), totaltime: num(s.totaltime) };
    },
    async series(startAt, endAt, unit) {
      const s = await get('/pageviews', { startAt, endAt, unit, timezone: TZ });
      return { pageviews: s.pageviews || [], sessions: s.sessions || [] };
    },
    /** [{ x, y }] for one dimension. Umami 2 calls page paths "url", Umami 3 "path": both are tried. */
    async metrics(type, startAt, endAt, limit = 50) {
      const t = typeAlias[type] || type;
      try { return await get('/metrics', { type: t, startAt, endAt, limit, timezone: TZ }); }
      catch (e) {
        const alt = { url: 'path', path: 'url' }[t];
        if (!alt || e.status === 401 || e.status === 403) throw e;
        typeAlias[type] = alt;
        return get('/metrics', { type: alt, startAt, endAt, limit, timezone: TZ });
      }
    },
    async active() {
      const a = await get('/active');
      return Number(a?.visitors ?? a?.x ?? (Array.isArray(a) ? a[0]?.x : 0) ?? 0);
    }
  };
}

/* ------------------------------------------------------------------ ranges */
function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
export const RANGES = {
  today: { label: 'امروز', make: () => ({ start: startOfDay(Date.now()), end: new Date(), unit: 'hour' }) },
  yesterday: { label: 'دیروز', make: () => { const e = startOfDay(Date.now()); return { start: new Date(e - DAY), end: new Date(e - 1), unit: 'hour' }; } },
  d7: { label: '۷ روز', make: () => ({ start: startOfDay(Date.now() - 6 * DAY), end: new Date(), unit: 'day' }) },
  d30: { label: '۳۰ روز', make: () => ({ start: startOfDay(Date.now() - 29 * DAY), end: new Date(), unit: 'day' }) },
  d90: { label: '۹۰ روز', make: () => ({ start: startOfDay(Date.now() - 89 * DAY), end: new Date(), unit: 'day' }) },
  y1: { label: '۱۲ ماه', make: () => { const s = startOfDay(Date.now()); s.setMonth(s.getMonth() - 11, 1); return { start: s, end: new Date(), unit: 'month' }; } }
};

/* ------------------------------------------------------------------ labels */
const regionNames = (() => { try { return new Intl.DisplayNames(['fa'], { type: 'region' }); } catch { return null; } })();
const langNames = (() => { try { return new Intl.DisplayNames(['fa'], { type: 'language' }); } catch { return null; } })();
const flag = (cc) => (/^[A-Z]{2}$/i.test(cc || '') ? String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 0x1F1E6 + c.charCodeAt(0) - 65)) : '🏳️');
const DEVICES = { desktop: 'دسکتاپ', laptop: 'لپ‌تاپ', mobile: 'موبایل', tablet: 'تبلت' };
const label = {
  country: (x) => `${flag(x)}  ${regionNames?.of(String(x).toUpperCase()) || x}`,
  language: (x) => { const code = String(x || '').split('-')[0]; try { return `${langNames?.of(code) || x} (${x})`; } catch { return x; } },
  device: (x) => DEVICES[x] || x,
  referrer: (x) => x || 'ورود مستقیم',
  url: (x) => (x === '/' ? '/ (صفحهٔ اصلی)' : x)
};
function duration(sec) {
  sec = Math.round(sec || 0);
  const m = Math.floor(sec / 60), s = sec % 60;
  return m ? `${fa(m)}:${String(s).padStart(2, '0').replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d])}` : `${fa(s)} ثانیه`;
}

/* ------------------------------------------------------------------ chart */
function bucketKeys(range) {
  const keys = [];
  const d = new Date(range.start);
  if (range.unit === 'hour') d.setMinutes(0, 0, 0); else if (range.unit === 'day') d.setHours(0, 0, 0, 0); else { d.setHours(0, 0, 0, 0); d.setDate(1); }
  while (d <= range.end) {
    keys.push(new Date(d));
    if (range.unit === 'hour') d.setHours(d.getHours() + 1); else if (range.unit === 'day') d.setDate(d.getDate() + 1); else d.setMonth(d.getMonth() + 1);
  }
  return keys;
}
function keyOf(date, unit) {
  const p = (n) => String(n).padStart(2, '0');
  const d = new Date(date);
  return unit === 'hour' ? `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}` : unit === 'day' ? `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` : `${d.getFullYear()}-${p(d.getMonth() + 1)}`;
}
function parseX(x) { return new Date(String(x).replace(' ', 'T').replace(/Z?$/, '')); }

function chart(series, range) {
  const keys = bucketKeys(range);
  const pv = new Map(), ss = new Map();
  series.pageviews.forEach((p) => pv.set(keyOf(parseX(p.x), range.unit), (pv.get(keyOf(parseX(p.x), range.unit)) || 0) + Number(p.y)));
  series.sessions.forEach((p) => ss.set(keyOf(parseX(p.x), range.unit), (ss.get(keyOf(parseX(p.x), range.unit)) || 0) + Number(p.y)));
  const rows = keys.map((k) => ({ d: k, pv: pv.get(keyOf(k, range.unit)) || 0, vi: ss.get(keyOf(k, range.unit)) || 0 }));
  const W = 1000, H = 240, pad = { l: 8, r: 46, t: 12, b: 28 };
  const max = Math.max(4, ...rows.map((r) => r.pv));
  const nice = Math.pow(10, Math.floor(Math.log10(max))); const top = Math.ceil(max / nice) * nice;
  const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b, n = rows.length || 1;
  const bw = iw / n;
  const x = (i) => pad.l + bw * i + bw / 2, y = (v) => pad.t + ih - (v / top) * ih;
  const fmtTick = (d) => range.unit === 'hour' ? d.toLocaleTimeString('fa-IR', { hour: '2-digit' }) : range.unit === 'day' ? d.toLocaleDateString('fa-IR', { month: 'short', day: 'numeric' }) : d.toLocaleDateString('fa-IR', { month: 'short' });
  const every = Math.ceil(n / 8);
  let svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="نمودار بازدید">`;
  for (let i = 0; i <= 4; i++) { const v = (top / 4) * i, yy = y(v); svg += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${yy}" y2="${yy}" stroke="#E0E5D8" stroke-dasharray="${i ? '3 5' : ''}"/><text x="${W - pad.r + 8}" y="${yy + 4}" font-size="11" fill="#5A645C" font-family="Vazirmatn">${fa(Math.round(v))}</text>`; }
  rows.forEach((r, i) => { const hgt = (r.pv / top) * ih; svg += `<rect x="${x(i) - Math.min(18, bw * 0.32)}" y="${y(r.pv)}" width="${Math.min(36, bw * 0.64)}" height="${Math.max(0, hgt)}" rx="4" fill="#C7D051" opacity=".85"/>`; });
  const line = rows.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(r.vi).toFixed(1)}`).join(' ');
  svg += `<path d="${line} L${x(n - 1)} ${y(0)} L${x(0)} ${y(0)} Z" fill="rgba(26,58,31,.07)"/><path d="${line}" fill="none" stroke="#1A3A1F" stroke-width="2.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
  rows.forEach((r, i) => { if (n <= 40) svg += `<circle cx="${x(i)}" cy="${y(r.vi)}" r="3.2" fill="#1A3A1F"/>`; if (i % every === 0) svg += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="#5A645C" font-family="Vazirmatn">${fmtTick(r.d)}</text>`; });
  svg += '</svg>';
  const box = h('div', { class: 'chart', html: svg });
  const tip = h('div', { class: 'tip' });
  box.append(tip);
  box.addEventListener('mousemove', (e) => {
    const rect = box.getBoundingClientRect();
    const i = Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - rect.left) / rect.width * W - pad.l) / bw)));
    const r = rows[i]; if (!r) return;
    tip.innerHTML = `<b>${range.unit === 'hour' ? r.d.toLocaleString('fa-IR', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }) : r.d.toLocaleDateString('fa-IR', { day: 'numeric', month: 'long', year: range.unit === 'month' ? 'numeric' : undefined })}</b><br>بازدیدکننده: ${fa(r.vi)}<br>بازدید صفحه: ${fa(r.pv)}`;
    tip.style.left = `${(x(i) / W) * 100}%`; tip.style.top = `${(y(Math.max(r.pv, r.vi)) / H) * 100}%`; tip.classList.add('on');
  });
  box.addEventListener('mouseleave', () => tip.classList.remove('on'));
  return box;
}

/* ------------------------------------------------------------------ tables */
function metricCard(title, rows, fmt, opts = {}) {
  const total = rows.reduce((a, r) => a + Number(r.y), 0);
  const max = Math.max(1, ...rows.map((r) => Number(r.y)));
  let limit = opts.limit || 8;
  const bars = h('div', { class: 'bars' });
  const more = h('button', { type: 'button', class: 'btn btn-ghost', hidden: rows.length <= limit, onclick: () => { limit = rows.length; draw(); more.hidden = true; } }, `همه (${fa(rows.length)})`);
  const draw = () => {
    bars.innerHTML = '';
    if (!rows.length) { bars.append(h('div', { class: 'empty-state' }, h('p', {}, opts.empty || 'هنوز داده‌ای نیست.'))); return; }
    rows.slice(0, limit).forEach((r) => {
      const name = fmt ? fmt(r.x) : r.x;
      const bar = h('div', { class: 'bar', title: String(r.x ?? '') }, h('span', { class: `x${opts.ltr ? ' ltr' : ''}` }, name || '—'), h('span', { class: 'n' }, fa(Number(r.y)), opts.percent && total ? h('small', { class: 'pct' }, `${fa(Math.round((r.y / total) * 100))}٪`) : null));
      bar.style.setProperty('--w', `${(Number(r.y) / max) * 100}%`);
      bars.append(bar);
    });
  };
  draw();
  return h('div', { class: 'metric' }, h('h4', {}, title, h('small', {}, opts.unit || 'بازدیدکننده')), bars, more);
}

const EVENT_GROUPS = [
  { key: 'Download', title: 'دانلود', test: (x) => /^Download/.test(x) },
  { key: 'Video', title: 'پخش ویدیوها', test: (x) => /^(Video:|Watch demo|Banner)/.test(x), fmt: (x) => x.replace(/^Video:\s*/, '') },
  { key: 'Seen', title: 'بخش‌هایی که دیده شد', test: (x) => /^Seen:/.test(x), fmt: (x) => x.replace(/^Seen:\s*/, '') },
  { key: 'FAQ', title: 'سؤال‌هایی که باز شد', test: (x) => /^FAQ:/.test(x), fmt: (x) => x.replace(/^FAQ:\s*/, '') },
  { key: 'Links', title: 'لینک‌ها و تماس', test: (x) => /^(Open:|Email|Request character)/.test(x), fmt: (x) => x.replace(/^Open:\s*/, '') }
];

/* ------------------------------------------------------------------ the page */
export function analyticsView(el, app) {
  const s = app.settings();
  const a = app.state.content.analytics;
  const websiteId = (a.websiteId || '').trim();
  const share = (s.umamiShare || '').trim();
  const head = h('div', { class: 'sec-head' }, h('div', {}, h('h2', {}, 'آمار بازدید'), h('p', {}, 'بازدیدکننده‌ها، صفحه‌ها، منبع ورود، کشور، دستگاه و کلیک‌های مهم سایت (دانلود، ویدیو، سؤال‌ها). بدون کوکی و بدون اطلاعات شخصی.')));
  el.append(head);

  if (!websiteId || !s.umamiKey) {
    el.append(setupCard(app, websiteId, !!s.umamiKey));
    if (share) el.append(h('iframe', { class: 'umami-frame', src: share, title: 'داشبورد Umami', loading: 'lazy' }));
    return;
  }

  const api = umamiClient({ apiBase: s.umamiApi, apiKey: s.umamiKey, websiteId });
  let rangeKey = sessionStorage.getItem('avatado-admin:range') || 'd7';
  let tab = 'stats';
  const body = h('div', { class: 'content-sub', style: { display: 'grid', gap: '18px' } });
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'بازه' }, Object.entries(RANGES).map(([k, r]) =>
    h('button', { type: 'button', 'aria-pressed': String(k === rangeKey), onclick: (e) => { rangeKey = k; sessionStorage.setItem('avatado-admin:range', k); seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); load(); } }, r.label)));
  const live = h('span', { class: 'live-pill' }, h('i'), h('span', {}, 'آنلاین: …'));
  const tabs = h('div', { class: 'seg' },
    h('button', { type: 'button', 'aria-pressed': 'true', onclick: (e) => { tab = 'stats'; tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); load(); } }, 'گزارش'),
    share ? h('button', { type: 'button', 'aria-pressed': 'false', onclick: (e) => { tab = 'umami'; tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); load(); } }, 'داشبورد کامل Umami') : null);
  el.append(h('div', { class: 'range-bar' }, h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' } }, seg, live),
    h('div', { style: { display: 'flex', gap: '8px' } }, tabs, h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => load() }, icon('refresh'), 'تازه‌سازی'))), body);

  const tickLive = async () => { try { live.lastChild.textContent = `آنلاین: ${fa(await api.active())}`; } catch { live.lastChild.textContent = 'آنلاین: —'; } };
  tickLive();
  const timer = setInterval(() => { if (!el.isConnected) { clearInterval(timer); return; } tickLive(); }, 30000);

  async function load() {
    body.innerHTML = '';
    if (tab === 'umami') { body.append(h('iframe', { class: 'umami-frame', src: share, title: 'داشبورد Umami' })); return; }
    body.append(h('div', { class: 'empty-state' }, h('p', {}, 'در حال گرفتن آمار…')));
    const range = RANGES[rangeKey].make();
    const st = +range.start, en = +range.end, len = en - st;
    try {
      const [cur, prev, series, pages, refs, countries, cities, browsers, oses, devices, langs, screens, events, queries] = await Promise.all([
        api.stats(st, en), api.stats(st - len, st - 1), api.series(st, en, range.unit),
        api.metrics('url', st, en), api.metrics('referrer', st, en), api.metrics('country', st, en), api.metrics('city', st, en).catch(() => []),
        api.metrics('browser', st, en), api.metrics('os', st, en), api.metrics('device', st, en), api.metrics('language', st, en).catch(() => []),
        api.metrics('screen', st, en).catch(() => []), api.metrics('event', st, en, 200).catch(() => []), api.metrics('query', st, en).catch(() => [])
      ]);
      body.innerHTML = '';
      const delta = (a, b, invert) => {
        if (!b) return h('span', { class: 'd' }, a ? 'تازه' : '—');
        const p = Math.round(((a - b) / b) * 100);
        const good = invert ? p < 0 : p > 0;
        return h('span', { class: `d ${p === 0 ? '' : good ? 'up' : 'down'}` }, `${p > 0 ? '▲' : p < 0 ? '▼' : ''} ${fa(Math.abs(p))}٪ نسبت به دورهٔ قبل`);
      };
      const bounce = cur.visits ? Math.round((Math.min(cur.bounces, cur.visits) / cur.visits) * 100) : 0;
      const bounceP = prev.visits ? Math.round((Math.min(prev.bounces, prev.visits) / prev.visits) * 100) : 0;
      const dl = events.filter((e) => /^Download$/.test(e.x)).reduce((s2, e) => s2 + Number(e.y), 0);
      body.append(h('div', { class: 'kpis' },
        kpi('بازدیدکننده', fa(cur.visitors), delta(cur.visitors, prev.visitors), 'dark'),
        kpi('ورود به سایت', fa(cur.visits), delta(cur.visits, prev.visits)),
        kpi('بازدید صفحه', fa(cur.pageviews), delta(cur.pageviews, prev.pageviews)),
        kpi('نرخ خروج سریع', `${fa(bounce)}٪`, delta(bounce, bounceP, true)),
        kpi('میانگین زمان', duration(cur.visits ? cur.totaltime / cur.visits : 0), delta(cur.visits ? cur.totaltime / cur.visits : 0, prev.visits ? prev.totaltime / prev.visits : 0)),
        kpi('دانلود', fa(dl), h('span', { class: 'd' }, cur.visitors ? `${fa(Math.round((dl / cur.visitors) * 1000) / 10)}٪ از بازدیدکننده‌ها` : '—'), 'accent')));
      body.append(h('section', { class: 'panel' }, h('div', { class: 'range-bar' }, h('h3', { class: 'panel-title' }, 'روند بازدید'),
        h('div', { class: 'legend' }, h('span', {}, h('i', { style: { background: '#1A3A1F' } }), 'بازدیدکننده'), h('span', {}, h('i', { style: { background: '#C7D051' } }), 'بازدید صفحه'))), chart(series, range)));

      const groups = EVENT_GROUPS.map((g) => ({ ...g, rows: events.filter((e) => g.test(String(e.x))) }));
      const other = events.filter((e) => !EVENT_GROUPS.some((g) => g.test(String(e.x))));
      body.append(h('div', { class: 'metric-grid' },
        metricCard('صفحه‌ها', pages, label.url, { ltr: true, unit: 'بازدید' }),
        metricCard('از کجا آمده‌اند', refs, label.referrer, { ltr: true, percent: true, empty: 'همه ورود مستقیم بوده‌اند یا داده‌ای نیست.' }),
        metricCard('کشورها', countries, label.country, { percent: true }),
        metricCard('شهرها', cities, null, { ltr: true }),
        metricCard('دستگاه', devices, label.device, { percent: true }),
        metricCard('مرورگر', browsers, null, { ltr: true, percent: true }),
        metricCard('سیستم‌عامل', oses, null, { ltr: true, percent: true }),
        metricCard('زبان مرورگر', langs, label.language, { percent: true }),
        metricCard('اندازهٔ صفحه‌نمایش', screens, null, { ltr: true })));
      body.append(h('h3', { class: 'panel-title', style: { marginTop: '6px' } }, 'کلیک‌ها و رفتار بازدیدکننده‌ها'));
      body.append(h('div', { class: 'metric-grid' },
        groups.map((g) => metricCard(g.title, g.rows, g.fmt || null, { ltr: true, unit: 'بار', empty: 'هنوز ثبت نشده.' })),
        other.length ? metricCard('رویدادهای دیگر', other, null, { ltr: true, unit: 'بار' }) : null,
        metricCard('کمپین‌ها و پارامترهای لینک (UTM)', queries, null, { ltr: true, empty: 'لینک‌هایی با ?utm_source=… این‌جا دیده می‌شوند.' })));
    } catch (e) {
      body.innerHTML = '';
      body.append(h('div', { class: 'panel' }, h('p', { class: 'login-err' }, e.message), h('p', { class: 'muted' }, 'کلید API و Website ID را در «تنظیمات» بررسی کنید.')));
    }
  }
  load();
}

function kpi(k, v, d, cls = '') { return h('div', { class: `kpi ${cls}` }, h('span', { class: 'k' }, k), h('span', { class: 'v' }, v), d); }

function setupCard(app, hasId, hasKey) {
  const step = (done, title, text) => h('div', { class: `check${done ? ' is-done' : ''}` }, h('span', { class: 'mark' }, done ? icon('check') : null), h('span', {}, h('b', {}, title), h('br'), h('small', {}, text)));
  return h('section', { class: 'panel' }, h('h3', { class: 'panel-title' }, 'راه‌اندازی آمار (یک بار، حدود ۵ دقیقه)'),
    h('div', { class: 'checks' },
      step(false, '۱. حساب رایگان Umami', 'در cloud.umami.is ثبت‌نام کنید (پلن رایگان Hobby کافی است).'),
      step(hasId, '۲. اضافه کردن سایت', 'در Umami: Settings › Websites › Add website، نام Avatado و دامنهٔ avatado.com. سپس Website ID را در «تنظیمات › آمار سایت» همین ادمین بگذارید و منتشر کنید.'),
      step(hasKey, '۳. کلید API برای همین صفحه', 'در Umami: Settings › API keys › Create key. کلید را در «تنظیمات › اتصال آمار در این مرورگر» بگذارید. کلید فقط در همین مرورگر می‌ماند.'),
      step(false, 'اختیاری: لینک اشتراک داشبورد', 'در Umami: Website › Edit › Share URL را روشن کنید؛ لینکش را در تنظیمات بگذارید تا داشبورد کامل Umami هم این‌جا باز شود.')),
    h('div', {}, h('a', { class: 'btn btn-primary', href: '#/settings' }, icon('settings'), 'رفتن به تنظیمات'), ' ', h('a', { class: 'btn btn-ghost', href: 'https://cloud.umami.is/signup', target: '_blank', rel: 'noopener' }, icon('external'), 'ساخت حساب Umami')));
}

/** Small numbers for the overview page (or null when the statistics are not connected). */
export async function quickStats(app) {
  const s = app.settings(), id = (app.state.content.analytics.websiteId || '').trim();
  if (!id || !s.umamiKey) return null;
  const api = umamiClient({ apiBase: s.umamiApi, apiKey: s.umamiKey, websiteId: id });
  const t = RANGES.today.make(), w = RANGES.d7.make();
  try {
    const [today, week, online, events] = await Promise.all([api.stats(+t.start, +t.end), api.stats(+w.start, +w.end), api.active(), api.metrics('event', +w.start, +w.end, 200).catch(() => [])]);
    return { today: today.visitors, week: week.visitors, weekViews: week.pageviews, online, downloads: events.filter((e) => e.x === 'Download').reduce((a, e) => a + Number(e.y), 0) };
  } catch (e) { toast(e.message, 'err'); return null; }
}
