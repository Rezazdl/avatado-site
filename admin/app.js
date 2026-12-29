// Avatado admin: edit every part of avatado.com, preview it live, publish it as one commit to GitHub Pages.
import { h, icon, toast, dialog, confirmBox, setChangeHandler, changed, text, toggle, select, rich, list, strings, sectionHead, panel, row, fa, ago, bytes } from './ui.js';
import * as M from './model.js';
import { createGitHub } from './github.js';
import { settings as S, draft as D, uploads } from './store.js';
import { createMedia } from './media.js';
import { analyticsView, quickStats, umamiClient } from './analytics.js';

const root = document.getElementById('app');
const clone = (o) => JSON.parse(JSON.stringify(o));
const state = {
  gh: null, repoInfo: null, head: '', files: new Map(), templates: {}, published: null, content: null,
  pending: new Map(), removed: new Set(), firstRun: false, draftOld: false,
  view: 'overview', preview: localStorage.getItem('avatado-admin:preview') !== '0' && window.innerWidth > 1280, device: localStorage.getItem('avatado-admin:device') || 'desktop',
  pageTab: 'guide', busy: false
};
const siteRoot = new URL('../', location.href).href;
const app = {
  state,
  settings: () => S.get(),
  fileUrl: (path) => {
    const s = S.get();
    return (s.rawBase || `https://raw.githubusercontent.com/${s.repo}/${state.head || s.branch}/`) + path;
  },
  mediaRefs: () => M.mediaRefs(state.content)
};
const media = createMedia(app);

/* ================================================================== views */
const VIEWS = [
  { group: 'میز کار', items: [
    { id: 'overview', title: 'داشبورد', icon: 'home', render: viewOverview },
    { id: 'analytics', title: 'آمار بازدید', icon: 'chart', render: (el) => analyticsView(el, app) }
  ] },
  { group: 'صفحهٔ اصلی', items: [
    { id: 'top', title: 'بنر و معرفی', icon: 'top', keys: ['banner', 'hero', 'mascot'], anchor: '#top', render: viewTop },
    { id: 'cast', title: 'کاراکترها', icon: 'cast', keys: ['cast'], anchor: '#cast', render: viewCast },
    { id: 'platforms', title: 'پلتفرم‌ها', icon: 'platforms', keys: ['platforms'], anchor: '.platforms', render: viewPlatforms },
    { id: 'make', title: 'ایده‌ها', icon: 'make', keys: ['make'], anchor: '#make', render: viewMake },
    { id: 'videos', title: 'ویدیوها', icon: 'video', keys: ['videos'], anchor: '#videos', render: viewVideos },
    { id: 'custom', title: 'کاراکتر سفارشی', icon: 'custom', keys: ['custom'], anchor: '#custom', render: viewCustom },
    { id: 'privacy', title: 'بخش حریم خصوصی', icon: 'lock', keys: ['privacy'], anchor: '#privacy', render: viewPrivacy },
    { id: 'download', title: 'دانلود و سیستم لازم', icon: 'download', keys: ['download'], anchor: '#download', render: viewDownload },
    { id: 'faq', title: 'سؤال‌های رایج', icon: 'faq', keys: ['faq'], anchor: '#help', render: viewFaq },
    { id: 'footer', title: 'منو و فوتر', icon: 'footer', keys: ['nav', 'footer'], anchor: '.site-footer', render: viewFooter }
  ] },
  { group: 'سایت', items: [
    { id: 'pages', title: 'راهنما، حریم خصوصی، قوانین', icon: 'page', keys: ['pages'], page: true, render: viewPages },
    { id: 'links', title: 'لینک‌ها و ایمیل', icon: 'link', keys: ['links', 'contact'], anchor: '#custom', render: viewLinks },
    { id: 'seo', title: 'گوگل و اشتراک‌گذاری', icon: 'seo', keys: ['seo'], anchor: '#top', render: viewSeo },
    { id: 'release', title: 'نسخهٔ برنامه', icon: 'release', keys: ['release'], render: viewRelease }
  ] },
  { group: 'مدیریت', items: [
    { id: 'media', title: 'رسانه‌ها', icon: 'media', render: viewMedia },
    { id: 'history', title: 'تاریخچهٔ انتشار', icon: 'history', render: viewHistory },
    { id: 'settings', title: 'تنظیمات', icon: 'settings', keys: ['analytics'], render: viewSettings }
  ] }
];
const ALL = VIEWS.flatMap((g) => g.items);
const viewOf = (id) => ALL.find((v) => v.id === id) || ALL[0];
const KEY_NAMES = { seo: 'گوگل و اشتراک‌گذاری', nav: 'منو', banner: 'بنر', hero: 'معرفی', mascot: 'ماسکات', cast: 'کاراکترها', platforms: 'پلتفرم‌ها', make: 'ایده‌ها', videos: 'ویدیوها', custom: 'کاراکتر سفارشی', privacy: 'حریم خصوصی', download: 'دانلود', faq: 'سؤال‌ها', footer: 'فوتر', contact: 'ایمیل', links: 'لینک‌ها', release: 'نسخهٔ برنامه', pages: 'صفحه‌ها', analytics: 'آمار' };
const KEY_EN = { seo: 'SEO', nav: 'menu', banner: 'banner', hero: 'hero', mascot: 'mascot', cast: 'cast', platforms: 'platforms', make: 'ideas', videos: 'videos', custom: 'custom characters', privacy: 'privacy', download: 'download', faq: 'FAQ', footer: 'footer', contact: 'email', links: 'links', release: 'version', pages: 'pages', analytics: 'analytics' };

/* ================================================================== boot + login */
async function boot() {
  const s = S.get();
  if (!s.token) return renderLogin();
  root.className = 'boot';
  root.innerHTML = '<div class="boot-card"><img src="../assets/brand/avatado-mark.svg" alt="" width="46" height="64"><p>در حال خواندن سایت از گیت‌هاب…</p></div>';
  try {
    state.gh = createGitHub(s);
    state.repoInfo = await state.gh.info();
    if (state.repoInfo.permissions && !state.repoInfo.permissions.push) throw new Error('این توکن فقط اجازهٔ خواندن دارد. در گیت‌هاب برای Contents دسترسی «Read and write» بدهید.');
    await loadRemote();
    const d = D.load();
    if (d?.content) { state.content = M.normalize(d.content); state.draftOld = d.baseSha && d.baseSha !== state.head; }
    else state.content = clone(state.published);
    await media.restore();
    renderShell();
  } catch (e) {
    renderLogin(e.message);
  }
}

async function loadRemote() {
  const gh = state.gh;
  state.head = await gh.headSha();
  const files = await gh.files(state.head);
  state.files = new Map(files.map((f) => [f.path, { sha: f.sha, size: f.size }]));
  const want = ['index.html', 'assets/js/config.js', 'version.json', 'content/site.json', ...M.PAGES.map((p) => `${p}.html`)];
  const texts = await Promise.all(want.map((p) => (state.files.has(p) ? gh.readText(p, state.head) : null)));
  state.templates = Object.fromEntries(want.map((p, i) => [p, texts[i]]).filter(([, t]) => t != null));
  if (!state.templates['index.html']) throw new Error('index.html در مخزن پیدا نشد؛ نام مخزن را بررسی کنید.');
  const json = state.templates['content/site.json'];
  state.firstRun = !json;
  state.published = M.normalize(json ? JSON.parse(json) : M.contentFromFiles(state.templates));
  // (a page that came after the last publish)
  for (const p of M.PAGES) if (!state.published.pages[p] && state.templates[`${p}.html`]) state.published.pages[p] = M.extractPage(M.parseHtml(state.templates[`${p}.html`]));
}

function renderLogin(error) {
  const s = S.get();
  root.className = 'login';
  root.innerHTML = '';
  const token = h('input', { class: 'inp', type: 'password', dir: 'ltr', autocomplete: 'off', placeholder: 'github_pat_…', required: true });
  const repo = h('input', { class: 'inp', dir: 'ltr', value: s.repo });
  repo.value = s.repo;
  const branch = h('input', { class: 'inp', dir: 'ltr', value: s.branch });
  branch.value = s.branch;
  const remember = h('input', { type: 'checkbox', checked: s.remember !== false });
  remember.checked = s.remember !== false;
  const form = h('form', { class: 'login-box', onsubmit: (e) => { e.preventDefault(); S.set({ token: token.value.trim(), repo: repo.value.trim(), branch: branch.value.trim() || 'main', remember: remember.checked }); boot(); } },
    h('div', {}, h('p', { class: 'label' }, 'Avatado · Admin'), h('h2', {}, 'ورود به ادمین سایت')),
    error ? h('p', { class: 'login-err' }, error) : null,
    h('div', { class: 'field' }, h('label', { class: 'field-label' }, 'توکن گیت‌هاب'), token, h('p', { class: 'field-help' }, 'فقط در همین مرورگر می‌ماند و جایی منتشر نمی‌شود.')),
    h('div', { class: 'steps' }, h('b', {}, 'ساخت توکن (یک بار):'), h('ol', {},
      h('li', {}, 'در گیت‌هاب: ', h('bdi', { dir: 'ltr' }, 'Settings › Developer settings › Fine-grained tokens › Generate new token')),
      h('li', {}, 'دسترسی فقط به مخزن ', h('bdi', { dir: 'ltr' }, s.repo), ' (', h('bdi', { dir: 'ltr' }, 'Only select repositories'), ')'),
      h('li', {}, 'در ', h('bdi', { dir: 'ltr' }, 'Permissions › Contents'), ' بگذارید: ', h('b', { dir: 'ltr' }, 'Read and write')),
      h('li', {}, 'دکمهٔ Generate را بزنید و توکن را این‌جا بچسبانید.')),
      h('a', { href: 'https://github.com/settings/personal-access-tokens/new', target: '_blank', rel: 'noopener' }, 'باز کردن صفحهٔ ساخت توکن ↗')),
    h('details', {}, h('summary', { class: 'muted' }, 'مخزن و شاخه'), h('div', { class: 'row', style: { marginTop: '10px' } }, h('div', { class: 'field' }, h('label', { class: 'field-label' }, 'مخزن'), repo), h('div', { class: 'field' }, h('label', { class: 'field-label' }, 'شاخه'), branch))),
    h('label', { class: 'switch' }, remember, h('span', {}, 'مرا در این مرورگر به خاطر بسپار')),
    h('button', { class: 'btn btn-primary btn-large btn-block', type: 'submit' }, 'ورود'));
  root.append(
    h('div', { class: 'login-art' },
      h('div', { class: 'brand' }, h('img', { src: '../assets/brand/avatado-mark.svg', alt: '' }), h('img', { src: '../assets/brand/avatado-wordmark-white.svg', alt: 'Avatado' })),
      h('div', {}, h('span', { class: 'rec' }, h('i'), 'REC · ADMIN'), h('h1', {}, 'سایتت، ', h('span', {}, 'زنده'), h('br'), 'و زیر دست خودت.'), h('p', {}, 'متن‌ها، ویدیوها، کاراکترها، لینک دانلود و آمار بازدید avatado.com — همه از همین‌جا، با پیش‌نمایش زنده و انتشار با یک کلیک.')),
      h('img', { class: 'login-mascot', src: '../assets/brand/avatado-mark.svg', alt: '' })),
    h('div', { class: 'login-form' }, form));
  token.focus();
}

/* ================================================================== shell */
let els = {};
function renderShell() {
  root.className = '';
  root.innerHTML = '';
  const s = S.get();
  const nav = h('nav', { class: 'side-nav', 'aria-label': 'بخش‌ها' }, VIEWS.map((g) => h('div', { class: 'side-group' }, h('p', {}, g.group),
    g.items.map((v) => h('a', { href: `#/${v.id}`, 'data-view': v.id }, icon(v.icon), h('span', {}, v.title), h('span', { class: 'dot', hidden: true }))))));
  const side = h('aside', { class: 'side' },
    h('a', { class: 'side-brand', href: '#/overview' }, h('img', { src: '../assets/brand/avatado-mark.svg', alt: '' }), h('img', { class: 'word', src: '../assets/brand/avatado-wordmark-white.svg', alt: 'Avatado' }), h('span', { class: 'tag' }, 'ADMIN')),
    nav,
    h('div', { class: 'side-foot' }, h('a', { href: siteRoot, target: '_blank', rel: 'noopener' }, 'avatado.com ↗'), h('span', { class: 'repo' }, `${s.repo} · ${s.branch}`)));
  const title = h('h1', {});
  const changes = h('span', { class: 'changes' }, h('i'), h('span', {}, ''));
  const previewBtn = h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => { state.preview = !state.preview; localStorage.setItem('avatado-admin:preview', state.preview ? '1' : '0'); layoutPreview(); } }, icon('eye'), h('span', { class: 't' }, 'پیش‌نمایش'));
  const discardBtn = h('button', { type: 'button', class: 'btn btn-ghost', onclick: discard }, icon('undo'), h('span', { class: 't' }, 'لغو تغییرها'));
  const publishBtn = h('button', { type: 'button', class: 'btn btn-primary', onclick: publish }, icon('upload'), h('span', {}, 'انتشار'));
  const menuBtn = h('button', { type: 'button', class: 'icon-btn menu-toggle', 'aria-label': 'منو', onclick: () => els.shell.classList.toggle('menu-open') }, icon('menu'));
  const topbar = h('header', { class: 'topbar' }, menuBtn, title, h('span', { class: 'spacer' }), changes, previewBtn, discardBtn, publishBtn);
  const content = h('div', { class: 'content', id: 'content' });
  const main = h('main', { class: 'main' }, topbar, content);

  const iframe = h('iframe', { title: 'پیش‌نمایش سایت', sandbox: 'allow-scripts allow-same-origin' });
  const frame = h('div', { class: 'preview-frame' }, iframe);
  const busy = h('span', { class: 'preview-busy' }, 'UPDATING');
  const stage = h('div', { class: 'preview-stage' }, frame, busy);
  const devices = h('div', { class: 'seg', role: 'group', 'aria-label': 'اندازهٔ صفحه' }, [['desktop', 'desktop', 'دسکتاپ'], ['tablet', 'tablet', 'تبلت'], ['phone', 'phone', 'موبایل']].map(([k, ic, l]) =>
    h('button', { type: 'button', title: l, 'aria-label': l, 'aria-pressed': String(state.device === k), onclick: (e) => { state.device = k; localStorage.setItem('avatado-admin:device', k); devices.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); fitPreview(); } }, icon(ic))));
  const preview = h('aside', { class: 'preview', 'aria-label': 'پیش‌نمایش' },
    h('div', { class: 'preview-bar' }, h('span', { class: 'label' }, h('i'), 'PREVIEW · DRAFT'), h('span', { class: 'spacer' }), devices,
      h('button', { type: 'button', class: 'icon-btn', title: 'بستن پیش‌نمایش', 'aria-label': 'بستن پیش‌نمایش', onclick: () => { state.preview = false; localStorage.setItem('avatado-admin:preview', '0'); layoutPreview(); } }, icon('close'))),
    stage);
  const shell = h('div', { class: 'shell' }, side, main, preview);
  root.append(shell);
  els = { shell, nav, title, changes, content, preview, iframe, frame, stage, busy, discardBtn, publishBtn, previewBtn };
  new ResizeObserver(fitPreview).observe(stage);
  iframe.addEventListener('load', onPreviewLoad);

  setChangeHandler(onChanged);
  window.addEventListener('hashchange', route);
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); D.save(state.content, state.head); toast('پیش‌نویس ذخیره شد (روی سایت نرفته است).'); }
  });
  window.addEventListener('beforeunload', (e) => { if (state.busy) { e.preventDefault(); e.returnValue = ''; } });
  route();
  updateDirty();
}

function route() {
  const id = (location.hash.match(/^#\/([\w-]+)/) || [])[1] || 'overview';
  state.view = viewOf(id).id;
  renderView();
  els.shell?.classList.remove('menu-open');
}

function renderView() {
  const v = viewOf(state.view);
  els.nav.querySelectorAll('a').forEach((a) => { if (a.dataset.view === v.id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  els.title.innerHTML = '';
  els.title.append(icon(v.icon), v.title);
  document.title = `${v.title} · ادمین آواتادو`;
  els.content.innerHTML = '';
  if (state.draftOld && v.keys) els.content.append(h('p', { class: 'panel-note' }, h('b', {}, 'توجه: '), 'این پیش‌نویس روی نسخهٔ قدیمی‌تری از سایت ساخته شده است. با انتشار، همین پیش‌نویس جایگزین می‌شود.'));
  v.render(els.content);
  layoutPreview(true);
}

/* ================================================================== change tracking */
let saveT = 0, previewT = 0;
function onChanged() {
  clearTimeout(saveT);
  saveT = setTimeout(() => D.save(state.content, state.head), 250);
  updateDirty();
  clearTimeout(previewT);
  previewT = setTimeout(() => refreshPreview(), 650);
}
function changedKeys() {
  return Object.keys({ ...state.published, ...state.content }).filter((k) => JSON.stringify(state.published[k]) !== JSON.stringify(state.content[k]));
}
function updateDirty() {
  if (!els.changes) return;
  const keys = changedKeys();
  const n = keys.length + state.pending.size + state.removed.size;
  els.changes.classList.toggle('has', n > 0);
  els.changes.lastChild.textContent = n ? `${fa(n)} تغییر منتشرنشده` : 'همه‌چیز منتشر شده';
  els.discardBtn.hidden = !n;
  els.nav.querySelectorAll('a').forEach((a) => {
    const v = viewOf(a.dataset.view);
    const dirty = (v.keys || []).some((k) => keys.includes(k)) || (v.id === 'media' && (state.pending.size || state.removed.size));
    a.querySelector('.dot').hidden = !dirty;
  });
}

/* ================================================================== preview */
function layoutPreview(scroll) {
  const v = viewOf(state.view);
  const show = state.preview && (v.anchor || v.page);
  els.shell.classList.toggle('with-preview', !!show);
  els.preview.hidden = !show;
  els.previewBtn.hidden = !(v.anchor || v.page);
  els.previewBtn.querySelector('.ico').innerHTML = (state.preview ? icon('eyeOff') : icon('eye')).innerHTML;
  if (show) { fitPreview(); refreshPreview(scroll ? v : null); }
}

const DEVICE_W = { desktop: 1280, tablet: 820, phone: 390 };
function fitPreview() {
  if (!els.stage || els.preview.hidden) return;
  const w = DEVICE_W[state.device], sw = els.stage.clientWidth - 28, sh = els.stage.clientHeight - 28;
  const scale = Math.min(1, sw / w);
  els.frame.style.width = `${w}px`;
  els.frame.style.height = `${sh / scale}px`;
  els.frame.style.transform = `translateX(-50%) scale(${scale})`;
  els.iframe.style.width = `${w}px`;
  els.iframe.style.height = `${sh / scale}px`;
}

let pendingScroll = null, lastPage = '';
function refreshPreview(goTo) {
  if (!els.iframe || els.preview.hidden) return;
  const v = viewOf(state.view);
  const page = v.page ? state.pageTab : 'index';
  try {
    const win = els.iframe.contentWindow;
    pendingScroll = goTo ? { anchor: goTo.anchor || null } : (page === lastPage && win ? { y: win.scrollY } : { y: 0 });
  } catch { pendingScroll = null; }
  lastPage = page;
  els.busy.classList.add('on');
  els.iframe.srcdoc = buildPreview(page);
}
function onPreviewLoad() {
  els.busy.classList.remove('on');
  const win = els.iframe.contentWindow, doc = els.iframe.contentDocument;
  if (!win || !doc || !pendingScroll) return;
  const p = pendingScroll; pendingScroll = null;
  const go = () => {
    if (p.anchor) { const t = doc.querySelector(p.anchor); if (t) win.scrollTo(0, Math.max(0, t.getBoundingClientRect().top + win.scrollY - 70)); }
    else win.scrollTo(0, p.y || 0);
  };
  go(); setTimeout(go, 250);
}

function swapPending(o) {
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (typeof v === 'string' && state.pending.has(v)) o[k] = media.urlOf(v);
    else if (v && typeof v === 'object') swapPending(v);
  }
  return o;
}
const PREVIEW_HELPER = `document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href]');if(!a)return;var href=a.getAttribute('href')||'';e.preventDefault();if(href.charAt(0)==='#'&&href.length>1){var t=document.querySelector(href);if(t)t.scrollIntoView({behavior:'smooth'});}},true);`;
function buildPreview(page) {
  const c = swapPending(sanitizeContent(clone(state.content)));
  let doc;
  if (page === 'index') {
    doc = M.parseHtml(state.templates['index.html']);
    M.applyIndex(doc, c);
    const cfg = doc.querySelector('script[src="assets/js/config.js"]');
    if (cfg) { const inline = doc.createElement('script'); inline.textContent = M.configJs(c); cfg.replaceWith(inline); }
  } else {
    doc = M.parseHtml(state.templates[`${page}.html`] || '<main></main>');
    if (c.pages[page]) M.applyPage(doc, c.pages[page], null);
  }
  doc.querySelectorAll('script[data-avatado-analytics]').forEach((sc) => sc.remove());
  const base = doc.createElement('base');
  base.href = siteRoot;
  doc.head.prepend(base);
  const helper = doc.createElement('script');
  helper.textContent = PREVIEW_HELPER;
  doc.body.append(helper);
  return M.serialize(doc);
}

/* ================================================================== publish */
function sanitizeContent(c) {
  c.faq.intro = M.sanitizeHtml(c.faq.intro);
  c.faq.items.forEach((it) => { it.a = M.sanitizeHtml(it.a); });
  c.download.smartscreen = M.sanitizeHtml(c.download.smartscreen);
  for (const p of Object.values(c.pages || {})) p.body = M.sanitizeHtml(p.body, true);
  return c;
}

async function publish() {
  // 2026-12-30: the home page is the new design (built from its own source); publishing from here would write the old one's parts into it
  if (/id="orderF"/.test(state.templates['index.html'] || '')) { toast('سایت جدید هنوز به این پنل وصل نشده؛ انتشار از اینجا فعلاً بسته است.'); return; }
  if (state.busy) return;
  const keys = changedKeys();
  let c = sanitizeContent(clone(state.content));
  let files = M.buildFiles(c, state.templates);
  const nothing = !keys.length && !state.pending.size && !state.removed.size && !state.firstRun;
  if (nothing) { toast('همه‌چیز همین الان روی سایت است؛ تغییری برای انتشار نیست.'); return; }
  const names = keys.map((k) => KEY_NAMES[k] || k);
  const msg = h('input', { class: 'inp', dir: 'ltr' });
  msg.value = state.firstRun && !keys.length ? 'Admin: first publish (content/site.json)' : `Admin: update ${keys.map((k) => KEY_EN[k] || k).join(', ') || 'media'}`;
  const fileRows = [
    ...Object.keys(files).map((p) => h('li', {}, h('b', {}, p), h('span', { class: 'tag' }, state.templates[p] ? 'به‌روز' : 'تازه'))),
    ...[...state.pending.values()].map((p) => h('li', {}, h('b', {}, p.path), h('span', { class: 'tag' }, `آپلود (${bytes(p.size)})`))),
    ...[...state.removed].map((p) => h('li', {}, h('b', {}, p), h('span', { class: 'tag del' }, 'حذف')))
  ];
  const prog = h('div', { class: 'progress', hidden: true }, h('i'));
  const status = h('p', { class: 'muted' });
  const body = h('div', { style: { display: 'grid', gap: '14px' } },
    h('p', { class: 'dlg-text' }, names.length ? `بخش‌های تغییرکرده: ${names.join('، ')}.` : 'فایل‌های رسانه تغییر کرده‌اند.'),
    state.firstRun ? h('p', { class: 'panel-note' }, 'اولین انتشار از ادمین: محتوای فعلی سایت در content/site.json ذخیره می‌شود و از این به بعد همه‌چیز از این‌جا مدیریت می‌شود.') : null,
    h('div', {}, h('p', { class: 'field-label' }, `فایل‌ها (${fa(fileRows.length)})`), h('ul', { class: 'filelist' }, fileRows)),
    h('div', { class: 'field' }, h('label', { class: 'field-label' }, 'توضیح این انتشار (در تاریخچه می‌ماند)'), msg),
    prog, status);
  const dlg = dialog({
    title: 'انتشار روی avatado.com', body,
    actions: [
      { label: 'انصراف', value: false },
      { label: 'انتشار', kind: 'primary', onClick: async () => {
        state.busy = true;
        dlg.foot.querySelectorAll('button').forEach((b) => { b.disabled = true; });
        prog.hidden = false;
        try {
          status.textContent = 'بررسی آخرین نسخهٔ سایت…';
          const head = await state.gh.headSha();
          if (head !== state.head) {
            // the site changed elsewhere: rebuild from its newest files so nothing of that is overwritten by accident
            const keepContent = state.content;
            await loadRemote();
            state.content = keepContent;
            c = sanitizeContent(clone(state.content));
            files = M.buildFiles(c, state.templates);
          }
          const changes = [
            ...Object.entries(files).map(([path, content]) => ({ path, content })),
            ...[...state.pending.values()].map((p) => ({ path: p.path, content: p.blob })),
            ...[...state.removed].map((path) => ({ path, remove: true }))
          ];
          status.textContent = 'فرستادن فایل‌ها…';
          const commit = await state.gh.commit(changes, msg.value.trim() || 'Admin: update site', (done, total) => {
            prog.firstChild.style.width = `${Math.round((done / total) * 92)}%`;
            status.textContent = `فرستادن فایل‌ها… ${fa(done)} از ${fa(total)}`;
          });
          prog.firstChild.style.width = '100%';
          // the new state is now the published one
          state.head = commit.sha;
          for (const [p, t] of Object.entries(files)) state.templates[p] = t;
          for (const p of state.pending.values()) state.files.set(p.path, { sha: '', size: p.size });
          for (const p of state.removed) state.files.delete(p);
          state.published = clone(c);
          state.content = clone(c);
          state.pending.clear(); state.removed.clear(); media.revoke();
          await uploads.clear();
          D.clear();
          state.firstRun = false; state.draftOld = false;
          state.busy = false;
          body.innerHTML = '';
          body.append(h('div', { class: 'done-art' }, h('div', { class: 'ok' }, icon('check')), h('h3', {}, 'منتشر شد!'),
            h('p', { class: 'muted' }, 'گیت‌هاب حدود یک دقیقه طول می‌کشد تا نسخهٔ تازه روی avatado.com دیده شود.'),
            h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' } },
              h('a', { class: 'btn btn-primary', href: siteRoot, target: '_blank', rel: 'noopener' }, icon('external'), 'باز کردن سایت'),
              h('a', { class: 'btn btn-ghost', href: `https://github.com/${S.get().repo}/commit/${commit.sha}`, target: '_blank', rel: 'noopener' }, 'دیدن در گیت‌هاب'))));
          dlg.foot.innerHTML = '';
          dlg.foot.append(h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => dlg.close() }, 'بستن'));
          updateDirty();
          renderView();
        } catch (e) {
          state.busy = false;
          status.textContent = '';
          prog.hidden = true;
          body.append(h('p', { class: 'login-err' }, e.message));
          dlg.foot.querySelectorAll('button').forEach((b) => { b.disabled = false; });
        }
        return true;
      } }
    ]
  });
}

async function discard() {
  if (!(await confirmBox('لغو همهٔ تغییرها؟', 'همهٔ تغییرهای منتشرنشده و فایل‌های تازه‌ای که هنوز منتشر نشده‌اند پاک می‌شوند و ادمین به نسخهٔ فعلی سایت برمی‌گردد.', 'لغو تغییرها', true))) return;
  state.content = clone(state.published);
  state.pending.clear(); state.removed.clear(); media.revoke();
  await uploads.clear();
  D.clear();
  state.draftOld = false;
  updateDirty();
  renderView();
  toast('تغییرها لغو شد.');
}

/* ================================================================== content views */
const note = (...kids) => h('p', { class: 'panel-note' }, ...kids);

function viewOverview(el) {
  const c = state.content;
  const s = S.get();
  el.append(h('section', { class: 'hello' },
    h('div', {}, h('span', { class: 'live-pill' }, h('i'), 'LIVE · avatado.com'), h('h2', { style: { marginTop: '12px' } }, 'سلام! سایت ', h('span', {}, 'آواتادو'), ' این‌جاست.'),
      h('p', {}, 'هر بخش را از منوی کنار ویرایش کنید، کنارش پیش‌نمایش زنده را ببینید و با «انتشار» روی سایت بفرستید.'),
      h('div', { class: 'btns' }, h('a', { class: 'btn btn-gold', href: siteRoot, target: '_blank', rel: 'noopener' }, icon('external'), 'باز کردن سایت'), h('a', { class: 'btn btn-ghost', href: '#/top' }, icon('top'), 'ویرایش صفحهٔ اصلی'), h('a', { class: 'btn btn-ghost', href: '#/analytics' }, icon('chart'), 'آمار'))),
    h('img', { src: '../assets/brand/avatado-mark.svg', alt: '' })));
  if (state.firstRun) el.append(note(h('b', {}, 'اولین بار: '), 'محتوای فعلی سایت خوانده شد. با اولین «انتشار»، همه‌چیز در content/site.json ذخیره می‌شود.'));

  const stats = h('div', { class: 'kpis' }, h('div', { class: 'kpi' }, h('span', { class: 'k' }, 'آمار'), h('span', { class: 'v' }, '…')));
  el.append(panel('امروز و این هفته', stats));
  quickStats(app).then((q) => {
    stats.innerHTML = '';
    if (!q) { stats.append(h('a', { class: 'check', href: '#/analytics' }, h('span', { class: 'mark' }), h('span', {}, 'آمار هنوز وصل نیست — راه‌اندازی در حدود ۵ دقیقه'))); return; }
    const k = (t, v, cls) => h('div', { class: `kpi ${cls || ''}` }, h('span', { class: 'k' }, t), h('span', { class: 'v' }, fa(v)));
    stats.append(k('آنلاین الان', q.online, 'dark'), k('بازدیدکنندهٔ امروز', q.today), k('بازدیدکنندهٔ ۷ روز', q.week), k('بازدید صفحه ۷ روز', q.weekViews), k('دانلود ۷ روز', q.downloads, 'accent'));
  });

  const castHas = c.cast.image || c.cast.video || c.cast.characters.some((x) => x.image);
  const vids = c.videos.items.filter((v) => (v.src || '').trim()).length;
  const privacyBody = c.pages.privacy?.body || '';
  const items = [
    [!!c.banner.video, 'ویدیوی بنر بالای صفحه', 'top', 'فعلاً به‌جایش «Demo reel · coming soon» دیده می‌شود.'],
    [!!(c.download.url || '').trim(), 'لینک دانلود برنامه', 'download', 'فعلاً دکمه‌های دانلود فقط به بخش دانلود می‌روند.'],
    [vids > 0, `ویدیوهای دمو و آموزشی (${fa(vids)} از ${fa(c.videos.items.length)} لینک دارند)`, 'videos', 'ویدیوهای بدون لینک با برچسب «Soon» دیده می‌شوند.'],
    [!!castHas, 'عکس یا ویدیوی کاراکترها', 'cast', 'تا خالی است، بخش «The cast» روی سایت پنهان است.'],
    [!!(c.mascot.poster || c.mascot.model), 'کاراکتر اصلی (ماسکات)', 'top', 'فعلاً ماسکات موقت ساخته‌شده از لوگو نمایش داده می‌شود.'],
    [M.NETWORKS.some((n) => c.links[n]), 'لینک شبکه‌های اجتماعی', 'links', 'خالی‌ها روی سایت پنهان‌اند.'],
    [!!(c.analytics.enabled && c.analytics.websiteId), 'آمار بازدید (Umami)', 'analytics', 'بدون آن تعداد بازدید و دانلود ثبت نمی‌شود.'],
    [!!s.umamiKey, 'نمایش آمار در ادمین (کلید API در این مرورگر)', 'settings', '']
  ];
  const warn = c.analytics.enabled && /no accounts, ads or tracking/i.test(privacyBody);
  const checks = h('div', { class: 'checks' }, items.map(([done, t, view, help]) => h('a', { class: `check${done ? ' is-done' : ''}`, href: `#/${view}` }, h('span', { class: 'mark' }, done ? icon('check') : null), h('span', {}, t, !done && help ? h('small', {}, ' — ' + help) : null))),
    warn ? h('a', { class: 'check is-warn', href: '#/pages' }, h('span', { class: 'mark' }), h('span', {}, 'متن حریم خصوصی می‌گوید «no tracking» ', h('small', {}, '— حالا که آمار سایت روشن است، یک جمله دربارهٔ آمار بی‌نام سایت (Umami، بدون کوکی) به آن اضافه کنید.'))) : null);
  el.append(panel('چه چیزهایی هنوز مانده', checks));

  const commits = h('div', { class: 'commits' }, h('p', { class: 'muted' }, 'در حال خواندن…'));
  el.append(panel('آخرین انتشارها', commits, h('a', { href: '#/history' }, 'همهٔ تاریخچه ←')));
  state.gh.commits(5).then((list2) => { commits.innerHTML = ''; list2.forEach((cm) => commits.append(commitRow(cm, false))); }).catch((e) => { commits.innerHTML = ''; commits.append(h('p', { class: 'login-err' }, e.message)); });
}

function viewTop(el) {
  const c = state.content;
  el.append(sectionHead('بنر و معرفی', 'بالای صفحه: ویدیوی تمام‌عرض، و زیرش تیتر، دکمه‌ها و ماسکات زنده.'));
  el.append(panel('ویدیوی بنر (تمام‌عرض، بدون متن)',
    note('ویدیوی کوتاه و بی‌صدا که تکرار می‌شود: ۱۰ تا ۲۰ ثانیه، ۱۹۲۰×۱۰۸۰، کمتر از ۸ مگابایت. تا وقتی خالی است، یک کادر «به‌زودی» جایش دیده می‌شود.'),
    media.field(c.banner, 'video', { label: 'ویدیوی بنر (MP4)', kind: 'video' }),
    row(media.field(c.banner, 'videoMobile', { label: 'نسخهٔ عمودی برای موبایل (اختیاری)', kind: 'video' }),
      media.field(c.banner, 'poster', { label: 'تصویر اول ویدیو (اختیاری)', kind: 'image', image: { maxDim: 1920, type: 'image/jpeg' }, help: 'تا ویدیو بارگذاری شود نمایش داده می‌شود.' })),
    row(text(c.banner, 'emptyLabel', { label: 'متن کادر «به‌زودی»' }), text(c.banner, 'soundLabel', { label: 'دکمهٔ تماشا با صدا' }))));
  el.append(panel('تیتر و معرفی',
    text(c.hero, 'eyebrow', { label: 'متن کوچک بالای تیتر' }),
    row(text(c.hero, 'line1', { label: 'خط اول تیتر' }), text(c.hero, 'line2', { label: 'اول خط دوم', help: 'کلمه‌های چرخان بعد از این می‌آیند.' })),
    strings(c.hero.words, { label: 'کلمه‌های چرخان', help: 'به نوبت عوض می‌شوند؛ اولی را گوگل می‌خواند.', addLabel: 'کلمهٔ تازه', min: 1 }),
    text(c.hero, 'lede', { label: 'جملهٔ معرفی', rows: 2 }),
    row(text(c.hero, 'downloadLabel', { label: 'دکمهٔ دانلود' }), text(c.hero, 'demoLabel', { label: 'لینک تماشای دمو' }))));
  el.append(panel('ماسکات (کاراکتر آووکادو)',
    note('تا وقتی این دو خالی‌اند، ماسکات موقتِ ساخته‌شده از لوگو با حالت‌های چهره نمایش داده می‌شود.'),
    row(media.field(c.mascot, 'poster', { label: 'تصویر کاراکتر (PNG با پس‌زمینهٔ شفاف)', kind: 'image', image: { maxDim: 1600 } }),
      media.field(c.mascot, 'model', { label: 'مدل سه‌بعدی GLB (اختیاری)', kind: 'model', help: 'مدل سبک (۱ تا ۴ مگابایت) با شیپ‌های ARKit؛ با موس و حالت‌ها حرکت می‌کند.' }))));
}

function viewCast(el) {
  const c = state.content.cast;
  el.append(sectionHead('کاراکترها', 'بخش «The cast» زیر معرفی. اگر ویدیو، عکس گروهی یا کاراکتری نباشد، روی سایت خودکار پنهان می‌ماند.', c));
  el.append(panel('متن‌ها', row(text(c, 'label', { label: 'برچسب کوچک' }), text(c, 'title', { label: 'تیتر' })), text(c, 'tags', { label: 'یک خط ویژگی‌ها' })));
  el.append(panel('ویدیو یا عکس گروهی',
    note(h('b', {}, 'اولویت نمایش: '), 'ویدیوی گروهی ← عکس گروهی ← کاراکترهای جدا (پایین). یکی کافی است.'),
    row(media.field(c, 'image', { label: 'عکس گروهی همهٔ کاراکترها', kind: 'image', image: { maxDim: 3200 }, help: '۲۴۰۰ تا ۳۲۰۰ پیکسل عرض؛ پس‌زمینهٔ شفاف بهتر است.' }),
      media.field(c, 'video', { label: 'ویدیوی گروهی (به‌جای عکس)', kind: 'video' })),
    text(c, 'alt', { label: 'توضیح تصویر برای نابیناها و گوگل' })));
  el.append(panel('کاراکترهای جدا (وقتی عکس گروهی ندارید)',
    note('هر کاراکتر یک عکس بریده‌شده با پس‌زمینهٔ شفاف، با ارتفاع دوربین یکسان. کاراکتر وسط جلوتر می‌ایستد.'),
    list(c.characters, {
      title: (ch) => ch.name, summary: (ch) => ch.role, addLabel: 'کاراکتر تازه', collapsed: true,
      create: () => ({ name: '', role: '', image: '', alt: '' }),
      body: (ch, b) => b.append(row(text(ch, 'name', { label: 'نام' }), text(ch, 'role', { label: 'نقش (زیر نام)' })),
        media.field(ch, 'image', { label: 'عکس', kind: 'image', image: { maxDim: 1600 } }), text(ch, 'alt', { label: 'توضیح تصویر (اختیاری)' }))
    })));
}

function viewPlatforms(el) {
  const c = state.content.platforms;
  el.append(sectionHead('پلتفرم‌ها', 'نوار «Shows up as a webcam in» با نام برنامه‌ها.', c));
  el.append(panel(null, text(c, 'label', { label: 'عنوان' }), strings(c.items, { label: 'نام‌ها', addLabel: 'پلتفرم تازه' }), text(c, 'fine', { label: 'متن ریز پایین', rows: 2 })));
}

const SWATCH = { forest: '#1A3A1F', white: '#FFFFFF', lime: '#C7D051', lens: '#0B1613', ivory: '#F8F8F3', avocado: '#4B7225', sage: '#E8EDDC' };
function viewMake(el) {
  const c = state.content.make;
  el.append(sectionHead('ایده‌ها', 'کارت‌های «What will you make?»: هر کارت یک کاربرد آواتادو.', c));
  el.append(panel('متن‌ها', row(text(c, 'label', { label: 'برچسب کوچک' }), text(c, 'title', { label: 'تیتر' }))));
  el.append(panel('کارت‌ها', list(c.cards, {
    title: (k) => k.title, summary: (k) => k.tag + (k.soon ? ' · Soon' : ''), addLabel: 'کارت تازه', collapsed: true,
    create: () => ({ color: 'white', art: 'punct', artText: '!', soon: false, tag: '', title: 'New idea', text: '' }),
    body: (k, b) => {
      const draw = () => {
        b.innerHTML = '';
        const sw = h('div', { class: 'swatches', role: 'group', 'aria-label': 'رنگ کارت' }, M.CARD_COLORS.map((col) => h('button', {
          type: 'button', class: 'swatch', title: col, 'aria-label': col, 'aria-pressed': String(k.color === col), style: { background: SWATCH[col] },
          onclick: () => { k.color = col; changed('color'); draw(); } })));
        const artSel = h('select', { class: 'inp' }, Object.entries(M.CARD_ARTS).map(([key, a]) => h('option', { value: key }, a.label)));
        artSel.value = k.art;
        artSel.addEventListener('change', () => { k.art = artSel.value; changed('art'); draw(); });
        b.append(row(text(k, 'title', { label: 'عنوان' }), text(k, 'tag', { label: 'برچسب بالا' })), text(k, 'text', { label: 'جمله', rows: 2 }),
          row(h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'رنگ'), sw), h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'طرح'), artSel)),
          ...(M.CARD_ARTS[k.art]?.text ? [text(k, 'artText', { label: 'متن طرح', placeholder: '?!' })] : []),
          toggle(k, 'soon', 'برچسب «Soon» (به‌زودی)'));
      };
      draw();
    }
  })));
}

function viewVideos(el) {
  const c = state.content.videos;
  el.append(sectionHead('ویدیوها', 'دموها و آموزش‌ها. هر ویدیو می‌تواند لینک یوتیوب یا فایل MP4 باشد؛ بدون لینک با برچسب «Soon» دیده می‌شود.', c));
  el.append(panel('متن‌ها', row(text(c, 'label', { label: 'برچسب کوچک' }), text(c, 'title', { label: 'تیتر' })),
    row(text(c, 'demoTab', { label: 'زبانهٔ دموها' }), text(c, 'tutorialTab', { label: 'زبانهٔ آموزش‌ها' }), text(c, 'youtubeLabel', { label: 'لینک کانال یوتیوب', help: 'وقتی لینک یوتیوب در «لینک‌ها» باشد نمایش داده می‌شود.' }))));
  el.append(panel('فهرست ویدیوها', note('اولین دمویی که لینک دارد، با دکمهٔ «Watch the demo» پخش می‌شود. ترتیب را با کشیدن عوض کنید.'),
    list(c.items, {
      title: (v) => v.title, collapsed: true, addLabel: 'ویدیوی تازه',
      summary: (v) => `${v.kind === 'tutorial' ? 'آموزش' + (v.topic ? ' · ' + v.topic : '') : 'دمو'} · ${!v.src ? 'بدون لینک (Soon)' : /youtu/.test(v.src) ? 'یوتیوب' : 'فایل'}${v.duration ? ' · ' + v.duration : ''}`,
      create: () => ({ kind: 'demo', topic: '', title: 'New video', src: '', duration: '', poster: '' }),
      body: (v, b) => {
        const draw = () => {
          b.innerHTML = '';
          const kind = h('select', { class: 'inp' }, h('option', { value: 'demo' }, 'دمو'), h('option', { value: 'tutorial' }, 'آموزش'));
          kind.value = v.kind;
          kind.addEventListener('change', () => { v.kind = kind.value; changed('kind'); draw(); });
          b.append(row(h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'نوع'), kind), v.kind === 'tutorial' ? text(v, 'topic', { label: 'موضوع (برای فیلتر)', placeholder: 'Getting started' }) : null),
            text(v, 'title', { label: 'عنوان' }),
            media.field(v, 'src', { label: 'ویدیو: لینک یوتیوب یا فایل MP4', kind: 'video', url: true }),
            row(text(v, 'duration', { label: 'مدت (اختیاری)', placeholder: '1:05' }), media.field(v, 'poster', { label: 'کاور (اختیاری؛ یوتیوب خودش دارد)', kind: 'image', image: { maxDim: 1600, type: 'image/jpeg' } })));
        };
        draw();
      }
    })));
}

function viewCustom(el) {
  const c = state.content.custom;
  el.append(sectionHead('کاراکتر سفارشی', 'بخش سفارش کاراکتر اختصاصی و مراحل ساخت.', c));
  el.append(panel('متن‌ها', row(text(c, 'label', { label: 'برچسب کوچک' }), text(c, 'title', { label: 'تیتر' })), text(c, 'lede', { label: 'توضیح', rows: 2 })));
  el.append(panel('دکمه و تماس', row(text(c, 'buttonLabel', { label: 'دکمهٔ درخواست' }), text(c, 'mailSubject', { label: 'موضوع ایمیل درخواست' })),
    text(c, 'contactLead', { label: 'متن قبل از ایمیل', help: 'آدرس ایمیل از «لینک‌ها و ایمیل» می‌آید.' })));
  el.append(panel('مراحل ساخت', note('پنج مرحله با تصویرهای ثابت؛ فقط نام‌ها عوض می‌شوند.'), strings(c.steps, { numbered: true, min: 5, max: 5 })));
}

function viewPrivacy(el) {
  const c = state.content.privacy;
  el.append(sectionHead('بخش حریم خصوصی', 'بلوک «Your camera stays on your computer» در صفحهٔ اصلی (متن کامل سیاست در «صفحه‌ها» است).', c));
  el.append(panel(null, text(c, 'title', { label: 'تیتر' }), strings(c.items, { label: 'نکته‌ها', numbered: true, addLabel: 'نکتهٔ تازه' })));
}

function viewDownload(el) {
  const d = state.content.download;
  el.append(sectionHead('دانلود و سیستم لازم', 'لینک فایل نصب، متن‌های بخش دانلود و جدول سیستم مورد نیاز.'));
  el.append(panel('لینک دانلود', text(d, 'url', { label: 'لینک مستقیم فایل نصب', type: 'url', placeholder: 'https://…/Avatado_Setup.exe', help: 'همهٔ دکمه‌های Download به این لینک می‌روند. خالی = دکمه‌ها فقط به بخش دانلود اسکرول می‌کنند. هر کلیک در آمار ثبت می‌شود.' })));
  el.append(panel('متن‌ها',
    row(text(d, 'label', { label: 'برچسب کوچک' }), text(d, 'title', { label: 'تیتر' })),
    row(text(d, 'buttonLabel', { label: 'دکمهٔ دانلود' }), text(d, 'reqLinkLabel', { label: 'لینک سیستم مورد نیاز' })),
    strings(d.meta, { label: 'نکته‌های کوتاه زیر دکمه', addLabel: 'نکتهٔ تازه' }),
    strings(d.steps, { label: 'مراحل شروع', numbered: true, addLabel: 'مرحلهٔ تازه' }),
    row(text(d, 'badgeRing', { label: 'متن دور نشان چرخان' }), text(d, 'badgeWord', { label: 'کلمهٔ وسط نشان' })),
    rich(d, 'smartscreen', { label: 'هشدار ویندوز (SmartScreen)' })));
  el.append(panel('جدول سیستم مورد نیاز',
    row(text(d, 'reqTitle', { label: 'تیتر جدول' }), text(d, 'reqBadge', { label: 'برچسب کنار تیتر' })),
    strings(d.reqHead, { label: 'سرستون‌ها', min: 3, max: 3 }),
    list(d.requirements, {
      title: (r) => r.label, summary: (r) => r.same ? r.min : `${r.min} | ${r.rec}`, addLabel: 'ردیف تازه', collapsed: true,
      create: () => ({ label: '', same: false, min: '', rec: '' }),
      body: (r, b) => {
        const draw = () => {
          b.innerHTML = '';
          const t = h('div', {}, toggle(r, 'same', 'یک متن برای هر دو ستون'));
          t.querySelector('input').addEventListener('change', draw);
          b.append(text(r, 'label', { label: 'عنوان ردیف' }), t,
            r.same ? text(r, 'min', { label: 'متن' }) : row(text(r, 'min', { label: d.reqHead[1] || 'Minimum' }), text(r, 'rec', { label: d.reqHead[2] || 'Recommended' })));
        };
        draw();
      }
    }),
    text(d, 'reqNote', { label: 'یادداشت زیر جدول' })));
}

function viewFaq(el) {
  const c = state.content.faq;
  el.append(sectionHead('سؤال‌های رایج', 'سؤال و جواب‌ها. اولی روی سایت باز نمایش داده می‌شود؛ باز شدن هر سؤال در آمار ثبت می‌شود.', c));
  el.append(panel('متن‌ها', row(text(c, 'label', { label: 'برچسب کوچک' }), text(c, 'title', { label: 'تیتر' })), rich(c, 'intro', { label: 'توضیح کنار تیتر' })));
  el.append(panel('سؤال‌ها', list(c.items, {
    title: (it) => it.q, addLabel: 'سؤال تازه', collapsed: true,
    create: () => ({ q: 'New question?', a: '' }),
    body: (it, b) => b.append(text(it, 'q', { label: 'سؤال' }), rich(it, 'a', { label: 'جواب' }))
  })));
}

function viewFooter(el) {
  const c = state.content;
  el.append(sectionHead('منو و فوتر', 'منوی بالای صفحه (کامپیوتر و موبایل) و فوتر پایین صفحه.'));
  el.append(panel('منوی بالا', c.nav.items.map((it) => row(text(it, 'label', { label: `منو: ${it.href}` }), text(it, 'mobileLabel', { label: 'همین در منوی موبایل' }))),
    row(text(c.nav, 'downloadLabel', { label: 'دکمهٔ دانلود منو' }), text(c.nav, 'mobileDownloadLabel', { label: 'دکمهٔ دانلود موبایل' }))));
  el.append(panel('فوتر',
    row(text(c.footer, 'lead', { label: 'جملهٔ بزرگ فوتر' }), text(c.footer, 'buttonLabel', { label: 'دکمهٔ فوتر' })),
    row(text(c.footer, 'colProduct', { label: 'ستون ۱' }), text(c.footer, 'colHelp', { label: 'ستون ۲' }), text(c.footer, 'colLegal', { label: 'ستون ۳' })),
    row(text(c.footer, 'copyright', { label: 'کپی‌رایت' }), text(c.footer, 'tagline', { label: 'جملهٔ پایین' }))));
}

function viewPages(el) {
  const pages = state.content.pages;
  el.append(sectionHead('راهنما، تماس، حریم خصوصی، قوانین، بازپرداخت', 'صفحه‌های جدا: Quick start، Contact، Privacy Policy، Terms of Use و Refund Policy.'));
  const names = { guide: 'راهنمای شروع', contact: 'تماس', privacy: 'حریم خصوصی', terms: 'قوانین استفاده', refund: 'بازپرداخت' };
  const tabs = h('div', { class: 'tabs', role: 'tablist' }, M.PAGES.filter((p) => pages[p]).map((p) => h('button', {
    type: 'button', role: 'tab', 'aria-selected': String(state.pageTab === p), onclick: () => { state.pageTab = p; renderView(); } }, names[p])));
  el.append(tabs);
  const p = pages[state.pageTab];
  if (!p) { el.append(note('این صفحه در مخزن نیست.')); return; }
  el.append(panel('عنوان‌ها',
    row(text(p, 'heading', { label: 'تیتر صفحه' }), text(p, 'docTitle', { label: 'عنوان در تب مرورگر و گوگل', max: 60 })),
    text(p, 'description', { label: 'توضیح برای گوگل', rows: 2, max: 160 }),
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'تاریخ به‌روزرسانی'),
      h('div', { class: 'string-row' }, (() => { const t = text(p, 'updated', {}); return t.querySelector('input'); })(),
        h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => { p.updated = `Last updated: ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`; changed('updated'); renderView(); } }, 'امروز')))));
  el.append(panel('متن صفحه', note('تیترها، پاراگراف‌ها، فهرست‌ها، لینک‌ها و «کادر خلاصه». متن را از جای دیگر بچسبانید: قالب‌بندی‌اش پاک و یکدست می‌شود.'), rich(p, 'body', { block: true })));
}

function viewLinks(el) {
  const c = state.content;
  el.append(sectionHead('لینک‌ها و ایمیل', 'ایمیل تماس و صفحه‌های اجتماعی. لینک‌های خالی روی سایت پنهان می‌شوند.'));
  el.append(panel('ایمیل', text(c.contact, 'email', { label: 'ایمیل تماس', type: 'email', help: 'همهٔ لینک‌های ایمیل و دکمهٔ «درخواست کاراکتر» به این آدرس می‌روند.' })));
  el.append(panel('شبکه‌ها',
    text(c.links, 'youtube', { label: 'YouTube', type: 'url', placeholder: 'https://www.youtube.com/@…' }),
    text(c.links, 'x', { label: 'X (Twitter)', type: 'url', placeholder: 'https://x.com/…' }),
    text(c.links, 'discord', { label: 'Discord', type: 'url', placeholder: 'https://discord.gg/…' }),
    text(c.links, 'instagram', { label: 'Instagram', type: 'url', placeholder: 'https://www.instagram.com/…' }),
    text(c.links, 'tiktok', { label: 'TikTok', type: 'url', placeholder: 'https://www.tiktok.com/@…' }),
    note('این لینک‌ها در فایل version.json هم می‌روند تا برنامهٔ آواتادو هم از آن‌ها استفاده کند.')));
}

function viewSeo(el) {
  const c = state.content.seo;
  el.append(sectionHead('گوگل و اشتراک‌گذاری', 'عنوان و توضیحی که گوگل نشان می‌دهد، و کارتی که هنگام فرستادن لینک در تلگرام، واتساپ، X و… دیده می‌شود.'));
  const serp = h('div', { class: 'serp' });
  const social = h('div', { class: 'social' });
  const draw = () => {
    serp.innerHTML = '';
    serp.append(h('div', { class: 'u' }, h('img', { src: '../favicon.svg', alt: '' }), h('span', {}, 'Avatado', h('br'), h('small', { class: 'muted' }, 'https://avatado.com'))), h('div', { class: 't' }, c.title), h('div', { class: 'd' }, c.description));
    social.innerHTML = '';
    social.append(h('div', { class: 'img', style: { backgroundImage: `url("${media.urlOf(c.ogImage || 'assets/brand/og-image.png')}")` } }), h('div', { class: 'b' }, h('small', {}, 'avatado.com'), h('b', {}, c.ogTitle || c.title), h('p', {}, c.ogDescription || c.description)));
  };
  const p1 = panel('گوگل', text(c, 'title', { label: 'عنوان صفحه', max: 60 }), text(c, 'description', { label: 'توضیح', rows: 3, max: 160 }), h('p', { class: 'field-label' }, 'پیش‌نمایش در گوگل'), serp);
  const p2 = panel('کارت اشتراک‌گذاری',
    row(text(c, 'ogTitle', { label: 'عنوان کارت (خالی = همان عنوان صفحه)' }), text(c, 'ogDescription', { label: 'توضیح کارت', rows: 2 })),
    media.field(c, 'ogImage', { label: 'تصویر کارت', kind: 'image', image: { maxDim: 1200, type: 'image/jpeg' }, help: '۱۲۰۰×۶۳۰ پیکسل؛ JPG یا PNG.' }),
    h('p', { class: 'field-label' }, 'پیش‌نمایش کارت'), social);
  el.append(p1, p2);
  el.addEventListener('input', draw);
  el.addEventListener('click', () => setTimeout(draw, 50));
  draw();
}

function viewRelease(el) {
  const c = state.content.release;
  el.append(sectionHead('نسخهٔ برنامه', 'فایل version.json که برنامهٔ آواتادو می‌خواند تا به کاربر خبر نسخهٔ تازه بدهد.'));
  el.append(panel(null,
    row(text(c, 'version', { label: 'شمارهٔ آخرین نسخه', placeholder: '1.0' }), text(c, 'url', { label: 'لینک صفحهٔ دانلود', placeholder: 'avatado.com/#download' })),
    text(c, 'notes', { label: 'تغییرات این نسخه (به کاربر نشان داده می‌شود)', rows: 4 }),
    text(c, 'about', { label: 'معرفی کوتاه (صفحهٔ About برنامه)', rows: 3 }),
    note(h('b', {}, 'مهم: '), 'شمارهٔ نسخه را فقط وقتی بالا ببرید که فایل نصب تازه آماده و لینکش در «دانلود» گذاشته شده باشد.')));
}

function viewMedia(el) {
  el.append(sectionHead('رسانه‌ها', 'همهٔ تصویرها، ویدیوها و مدل‌های سایت. فایل‌های تازه با انتشار بعدی روی سایت می‌روند.'));
  media.libraryView(el);
}

function commitRow(cm, withRestore) {
  const sha = cm.sha.slice(0, 7);
  const msg = (cm.commit?.message || '').split('\n')[0];
  const who = cm.commit?.author?.name || '';
  return h('div', { class: 'commit' }, h('span', { class: 'sha' }, sha), h('div', { style: { minWidth: 0 } }, h('div', { class: 'msg' }, msg), h('small', {}, `${ago(cm.commit?.author?.date)} · ${who}`)),
    h('div', { class: 'acts' },
      h('a', { class: 'icon-btn', href: cm.html_url || `https://github.com/${S.get().repo}/commit/${cm.sha}`, target: '_blank', rel: 'noopener', title: 'دیدن در گیت‌هاب', 'aria-label': 'دیدن در گیت‌هاب' }, icon('external')),
      withRestore ? h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => restore(cm) }, icon('history'), 'بازگردانی') : null));
}

function viewHistory(el) {
  el.append(sectionHead('تاریخچهٔ انتشار', 'هر انتشار یک نسخه است. هر نسخهٔ قبلی را می‌شود برگرداند؛ چیزی پاک نمی‌شود، برگرداندن خودش یک انتشار تازه است.'));
  const box = h('div', { class: 'commits' }, h('p', { class: 'muted' }, 'در حال خواندن…'));
  el.append(panel(null, box));
  state.gh.commits(40).then((cms) => { box.innerHTML = ''; cms.forEach((cm, i) => box.append(commitRow(cm, i > 0))); }).catch((e) => { box.innerHTML = ''; box.append(h('p', { class: 'login-err' }, e.message)); });
}

async function restore(cm) {
  const n = changedKeys().length + state.pending.size + state.removed.size;
  const ok = await confirmBox('برگرداندن سایت به این نسخه؟', `سایت به حالت «${(cm.commit?.message || '').split('\n')[0]}» (${ago(cm.commit?.author?.date)}) برمی‌گردد. خود ادمین عوض نمی‌شود.${n ? ' تغییرهای منتشرنشدهٔ فعلی هم کنار گذاشته می‌شوند.' : ''}`, 'برگردان', true);
  if (!ok) return;
  try {
    state.busy = true;
    await state.gh.restore(cm.sha, `Admin: restore site to ${cm.sha.slice(0, 7)}`);
    state.busy = false;
    D.clear(); await uploads.clear(); state.pending.clear(); state.removed.clear();
    toast('سایت برگردانده شد؛ حدود یک دقیقه طول می‌کشد تا روی avatado.com دیده شود.');
    boot();
  } catch (e) { state.busy = false; toast(e.message, 'err', 7000); }
}

function viewSettings(el) {
  const s = S.get();
  const c = state.content.analytics;
  el.append(sectionHead('تنظیمات', 'اتصال به گیت‌هاب، آمار بازدید و چند تنظیم پیشرفته.'));
  el.append(panel('اتصال به گیت‌هاب',
    h('div', { class: 'checks' },
      h('div', { class: 'check is-done' }, h('span', { class: 'mark' }, icon('check')), h('span', {}, 'وصل به ', h('b', { class: 'ltr' }, `${s.repo} · ${s.branch}`), h('small', {}, s.remember !== false ? ' — توکن در این مرورگر ذخیره است.' : ' — توکن فقط تا بستن مرورگر می‌ماند.')))),
    h('div', {}, h('button', { type: 'button', class: 'btn btn-ghost', onclick: async () => { if (await confirmBox('خروج از ادمین؟', 'توکن از این مرورگر پاک می‌شود. پیش‌نویس تغییرها می‌ماند.', 'خروج')) { S.logout(); location.hash = ''; renderLogin(); } } }, icon('logout'), 'خروج'))));

  el.append(panel('آمار سایت (با سایت منتشر می‌شود)',
    note('آمار با Umami: بدون کوکی و بدون اطلاعات شخصی؛ فقط روی دامنهٔ avatado.com شمرده می‌شود (پیش‌نمایش و تست‌ها نه). بعد از تغییر این بخش، «انتشار» بزنید.'),
    toggle(c, 'enabled', 'ثبت آمار بازدید روشن باشد'),
    text(c, 'websiteId', { label: 'Website ID از Umami', placeholder: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx' }),
    h('details', {}, h('summary', { class: 'muted' }, 'پیشرفته'), h('div', { style: { display: 'grid', gap: '12px', marginTop: '12px' } },
      text(c, 'scriptUrl', { label: 'آدرس اسکریپت Umami', type: 'url' }), text(c, 'domains', { label: 'دامنه‌هایی که شمرده می‌شوند' })))));

  const local = (key, label, opts = {}) => {
    const inp = h('input', { class: 'inp', dir: 'ltr', type: opts.type || 'text', placeholder: opts.placeholder || '', autocomplete: 'off' });
    inp.value = s[key] || '';
    inp.addEventListener('change', () => { S.set({ [key]: inp.value.trim() }); toast('ذخیره شد.'); });
    return h('div', { class: 'field' }, h('label', { class: 'field-label' }, label), inp, opts.help ? h('p', { class: 'field-help' }, opts.help) : null);
  };
  el.append(panel('نمایش آمار در این ادمین (فقط در همین مرورگر)',
    local('umamiKey', 'کلید API در Umami', { type: 'password', help: 'Umami › Settings › API keys. منتشر نمی‌شود.' }),
    local('umamiShare', 'لینک اشتراک داشبورد Umami (اختیاری)', { type: 'url', placeholder: 'https://cloud.umami.is/share/…' }),
    h('details', {}, h('summary', { class: 'muted' }, 'پیشرفته'), h('div', { style: { marginTop: '12px' } }, local('umamiApi', 'آدرس API (برای Umami روی سرور خودتان)', { type: 'url' }))),
    h('div', {}, h('button', { type: 'button', class: 'btn btn-primary', onclick: async () => {
      const ss = S.get();
      if (!c.websiteId || !ss.umamiKey) { toast('اول Website ID و کلید API را بگذارید.', 'err'); return; }
      try { const w = await umamiClient({ apiBase: ss.umamiApi, apiKey: ss.umamiKey, websiteId: c.websiteId.trim() }).website(); toast(`وصل شد: ${w.name || w.domain || 'Umami'}`); }
      catch (e) { toast(e.message, 'err', 7000); }
    } }, icon('check'), 'آزمایش اتصال'))));

  const mine = { off: localStorage.getItem('umami.disabled') === '1' };
  const t = toggle(mine, 'off', 'بازدیدهای این مرورگر در آمار شمرده نشود', 'روی همین کامپیوتر و مرورگر که سایت را زیاد باز می‌کنید روشن کنید تا آمار دقیق بماند.');
  t.querySelector('input').addEventListener('change', (e) => { if (e.target.checked) localStorage.setItem('umami.disabled', '1'); else localStorage.removeItem('umami.disabled'); toast(e.target.checked ? 'بازدیدهای این مرورگر دیگر شمرده نمی‌شود.' : 'بازدیدهای این مرورگر دوباره شمرده می‌شود.'); });
  el.append(panel('بازدیدهای خودم', t));

  const m = state.content.mascot;
  const ta = h('textarea', { class: 'inp', dir: 'ltr', rows: 8, spellcheck: 'false' });
  ta.value = JSON.stringify({ morphMap: m.morphMap, landmarks: m.landmarks, camera: m.camera }, null, 2);
  const err = h('p', { class: 'field-help' });
  ta.addEventListener('input', () => {
    try { const v = JSON.parse(ta.value); Object.assign(m, { morphMap: v.morphMap || {}, landmarks: v.landmarks || [], camera: v.camera || m.camera }); err.textContent = ''; changed('mascot'); }
    catch { err.textContent = 'JSON معتبر نیست؛ تا درست نشود ذخیره نمی‌شود.'; }
  });
  el.append(h('details', { class: 'panel' }, h('summary', { class: 'panel-title', style: { cursor: 'pointer' } }, 'پیشرفته: تنظیمات مدل سه‌بعدی ماسکات'), h('div', { class: 'field' }, ta, err)));
}

boot();
