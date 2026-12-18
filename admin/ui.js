// Small UI kit for the admin: element builder, icons, fields bound to the draft, list editors, dialogs, toasts.

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}

const P = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICON = {
  home: P('<path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z"/>'),
  chart: P('<path d="M4 20h16M7 16v-5M12 16V7M17 16v-8"/>'),
  top: P('<rect x="3.5" y="4.5" width="17" height="9" rx="2"/><path d="M7 17.5h10M9 20.5h6"/>'),
  cast: P('<circle cx="8" cy="8.5" r="2.6"/><circle cx="16" cy="8.5" r="2.6"/><path d="M3.5 19c.6-3 2.4-4.5 4.5-4.5s3.9 1.5 4.5 4.5M11.5 19c.6-3 2.4-4.5 4.5-4.5s3.9 1.5 4.5 4.5"/>'),
  platforms: P('<rect x="3.5" y="5" width="17" height="11" rx="2"/><path d="M8 20h8M12 16v4"/>'),
  make: P('<path d="M12 3.5 14.4 9l5.6.5-4.3 3.7 1.3 5.6L12 15.9 7 18.8l1.3-5.6L4 9.5 9.6 9z"/>'),
  video: P('<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="m10.5 9.5 4 2.5-4 2.5z"/>'),
  custom: P('<path d="M4 20c1.2-4 4-6 8-6s6.8 2 8 6"/><circle cx="12" cy="8" r="3.6"/><path d="m17.5 3.5.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z"/>'),
  lock: P('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>'),
  download: P('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'),
  faq: P('<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.7M12 17v.1"/>'),
  footer: P('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 15h17"/>'),
  page: P('<path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10A.5.5 0 0 1 7 20z"/><path d="M14 3.5V8h4M9.5 12h5M9.5 15.5h5"/>'),
  link: P('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  seo: P('<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>'),
  release: P('<path d="M12 3.5 19.5 8v8L12 20.5 4.5 16V8z"/><path d="M4.5 8 12 12.5 19.5 8M12 12.5v8"/>'),
  media: P('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="9.5" r="1.8"/><path d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5"/>'),
  history: P('<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9"/><path d="M4.5 4.5V9H9M12 8v4.5l3 1.8"/>'),
  settings: P('<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3.9a7 7 0 0 0-2-1.2L14.3 3h-4l-.4 2.6a7 7 0 0 0-2 1.2l-2.3-.9-2 3.4 2 1.5A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.4 2.3-.9a7 7 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7 7 0 0 0 2-1.2l2.3.9 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z"/>'),
  up: P('<path d="m6 15 6-6 6 6"/>'), down: P('<path d="m6 9 6 6 6-6"/>'),
  copy: P('<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>'),
  trash: P('<path d="M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7"/>'),
  plus: P('<path d="M12 5v14M5 12h14"/>'),
  upload: P('<path d="M12 16V5M7 10l5-5 5 5M5 19h14"/>'),
  grid: P('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'),
  eye: P('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff: P('<path d="M3 3l18 18M10.6 6a8.8 8.8 0 0 1 1.4-.1c6 0 9.5 6.1 9.5 6.1a15 15 0 0 1-2.6 3.3M6.6 6.7C4 8.4 2.5 12 2.5 12s3.5 6.5 9.5 6.5a8.7 8.7 0 0 0 4-.9M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
  external: P('<path d="M13.5 4.5h6v6M19.5 4.5 11 13M18 14v4.5a1 1 0 0 1-1 1H5.5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1H10"/>'),
  desktop: P('<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8.5 20h7M12 16.5V20"/>'),
  tablet: P('<rect x="5.5" y="3" width="13" height="18" rx="2"/><path d="M11 18h2"/>'),
  phone: P('<rect x="7.5" y="3" width="9" height="18" rx="2"/><path d="M11 18h2"/>'),
  check: P('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  close: P('<path d="M6 6l12 12M18 6 6 18"/>'),
  drag: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg>',
  bold: P('<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z"/>'),
  italic: P('<path d="M10 5h8M6 19h8M14.5 5l-5 14"/>'),
  list: P('<path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.1M4.5 12h.1M4.5 17.5h.1"/>'),
  olist: P('<path d="M10 6.5h10M10 12h10M10 17.5h10M4 5.5l1.5-1v5M4 14.5a1.5 1.5 0 1 1 2.6 1L4 18.5h3"/>'),
  unlink: P('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7M4 4l16 16"/>'),
  undo: P('<path d="M9 14 4.5 9.5 9 5"/><path d="M4.5 9.5H15a5 5 0 0 1 0 10h-3"/>'),
  redo: P('<path d="m15 14 4.5-4.5L15 5"/><path d="M19.5 9.5H9a5 5 0 0 0 0 10h3"/>'),
  code: P('<path d="m8.5 7-5 5 5 5M15.5 7l5 5-5 5"/>'),
  note: P('<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 5v14" stroke-width="4"/>'),
  refresh: P('<path d="M19.5 12a7.5 7.5 0 0 1-13.3 4.8M4.5 12a7.5 7.5 0 0 1 13.3-4.8M18 3.5v4h-4M6 20.5v-4h4"/>'),
  logout: P('<path d="M14 4.5h4.5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H14M10 8l-4 4 4 4M6 12h10"/>'),
  menu: P('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  globe: P('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.3 3.6 5.2 3.6 8.5s-1.1 6.2-3.6 8.5c-2.5-2.3-3.6-5.2-3.6-8.5S9.5 5.8 12 3.5z"/>'),
  sparkle: P('<path d="M12 3.5 13.8 10l6.7 2-6.7 2-1.8 6.5-1.8-6.5-6.7-2 6.7-2z"/>')
};
export const icon = (name, cls = 'ico') => h('span', { class: cls, html: ICON[name] || '' });

export const fa = (n, opts) => (typeof n === 'number' && isFinite(n) ? n.toLocaleString('fa-IR', opts) : String(n ?? ''));
export function bytes(n) {
  if (!n && n !== 0) return '';
  const u = ['بایت', 'KB', 'MB', 'GB']; let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${fa(+n.toFixed(i ? 1 : 0))} ${u[i]}`;
}
export function ago(date) {
  const s = Math.round((Date.now() - new Date(date).getTime()) / 1000);
  if (s < 60) return 'همین الان';
  const m = Math.round(s / 60); if (m < 60) return `${fa(m)} دقیقه پیش`;
  const hh = Math.round(m / 60); if (hh < 24) return `${fa(hh)} ساعت پیش`;
  const d = Math.round(hh / 24); if (d < 30) return `${fa(d)} روز پیش`;
  return new Date(date).toLocaleDateString('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' });
}

/* ------------------------------------------------------------------ toasts + dialogs */
export function toast(message, kind = 'ok', ms = 3800) {
  let box = document.querySelector('.toasts');
  if (!box) { box = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.append(box); }
  const t = h('div', { class: `toast toast-${kind}` }, icon(kind === 'err' ? 'close' : 'check'), h('span', {}, message));
  box.append(t);
  requestAnimationFrame(() => t.classList.add('is-in'));
  setTimeout(() => { t.classList.remove('is-in'); setTimeout(() => t.remove(), 300); }, ms);
}

export function dialog({ title, body, actions = [], wide = false, onClose }) {
  const dlg = h('dialog', { class: `dlg${wide ? ' dlg-wide' : ''}` });
  const close = (v) => { dlg.close(); dlg.remove(); onClose?.(v); };
  const foot = h('div', { class: 'dlg-foot' }, actions.map((a) => h('button', {
    type: 'button', class: `btn ${a.kind === 'primary' ? 'btn-primary' : a.kind === 'danger' ? 'btn-danger' : 'btn-ghost'}`,
    onclick: async (e) => { if (a.onClick) { const keep = await a.onClick(e, close); if (keep === true) return; } close(a.value); }
  }, a.label)));
  dlg.append(h('div', { class: 'dlg-head' }, h('h2', {}, title), h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'بستن', onclick: () => close(null) }, icon('close'))),
    h('div', { class: 'dlg-body' }, body), actions.length ? foot : null);
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(null); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(null); });
  document.body.append(dlg);
  dlg.showModal();
  return { el: dlg, close, foot };
}

export function confirmBox(title, text, okLabel = 'بله', danger = false) {
  return new Promise((resolve) => dialog({
    title, body: h('p', { class: 'dlg-text' }, text),
    actions: [{ label: 'انصراف', value: false }, { label: okLabel, kind: danger ? 'danger' : 'primary', value: true }],
    onClose: (v) => resolve(v === true)
  }));
}

/* ------------------------------------------------------------------ fields bound to the draft */
let onChange = () => {};
export function setChangeHandler(fn) { onChange = fn; }
export const changed = (what) => onChange(what);

let uid = 0;
const nid = () => `f${++uid}`;

function wrap(label, help, input, extra) {
  const id = input.id || (input.id = nid());
  return h('div', { class: 'field' }, label ? h('label', { for: id, class: 'field-label' }, label, extra?.badge || null) : null, input, help ? h('p', { class: 'field-help' }, help) : null, extra?.after || null);
}

/** Text input / textarea for obj[key]. opts: { label, help, rtl, rows, max, placeholder, type } */
export function text(obj, key, opts = {}) {
  const multi = opts.rows > 1;
  const input = h(multi ? 'textarea' : 'input', {
    class: 'inp', dir: opts.rtl ? 'rtl' : 'ltr', rows: multi ? opts.rows : null, type: multi ? null : (opts.type || 'text'),
    placeholder: opts.placeholder || '', spellcheck: opts.type === 'url' || opts.type === 'email' ? 'false' : 'true', inputmode: opts.inputmode || null
  });
  input.value = obj[key] ?? '';
  let counter = null;
  if (opts.max) {
    counter = h('span', { class: 'counter' });
    const upd = () => { const n = input.value.length; counter.textContent = `${fa(n)} / ${fa(opts.max)}`; counter.classList.toggle('is-over', n > opts.max); };
    input.addEventListener('input', upd); upd();
  }
  input.addEventListener('input', () => { obj[key] = input.value; changed(key); });
  return wrap(opts.label, opts.help, input, { badge: counter });
}

export function toggle(obj, key, label, help) {
  const id = nid();
  const input = h('input', { type: 'checkbox', id, class: 'switch-input', role: 'switch' });
  input.checked = !!obj[key];
  input.addEventListener('change', () => { obj[key] = input.checked; changed(key); });
  return h('div', { class: 'field field-switch' }, h('label', { class: 'switch', for: id }, input, h('span', { class: 'switch-track', 'aria-hidden': 'true' }, h('span', { class: 'switch-dot' })), h('span', { class: 'switch-label' }, label)), help ? h('p', { class: 'field-help' }, help) : null);
}

export function select(obj, key, label, options, help) {
  const s = h('select', { class: 'inp' }, options.map(([v, l]) => h('option', { value: v }, l)));
  s.value = obj[key] ?? options[0]?.[0];
  s.addEventListener('change', () => { obj[key] = s.value; changed(key); });
  return wrap(label, help, s);
}

/** Section header with the "show on site" switch. */
export function sectionHead(title, desc, obj) {
  return h('div', { class: 'sec-head' },
    h('div', {}, h('h2', {}, title), desc ? h('p', {}, desc) : null),
    obj && 'show' in obj ? h('div', { class: 'sec-show' }, toggle(obj, 'show', 'نمایش در سایت')) : null);
}

export const panel = (title, ...kids) => h('section', { class: 'panel' }, title ? h('h3', { class: 'panel-title' }, title) : null, ...kids);
export const row = (...kids) => h('div', { class: 'row' }, ...kids);

/* ------------------------------------------------------------------ rich text (contenteditable) */
function exec(cmd, val) { document.execCommand(cmd, false, val); }
function askLink(editor) {
  const sel = window.getSelection();
  const range = sel.rangeCount ? sel.getRangeAt(0) : null;
  const current = sel.anchorNode?.parentElement?.closest('a')?.getAttribute('href') || 'https://';
  const url = prompt('آدرس لینک (برای ایمیل: mailto:name@example.com)', current);
  if (url === null) return;
  editor.focus();
  if (range) { sel.removeAllRanges(); sel.addRange(range); }
  if (!url.trim()) exec('unlink'); else exec('createLink', url.trim());
}

/**
 * Rich text for obj[key] (HTML). block: headings / paragraphs / lists, else bold / italic / links only.
 * The stored HTML is cleaned when the site is built.
 */
export function rich(obj, key, opts = {}) {
  const editor = h('div', { class: `rich ${opts.block ? 'rich-block' : 'rich-inline'}`, contenteditable: 'true', dir: 'ltr', role: 'textbox', 'aria-multiline': 'true', spellcheck: 'true' });
  editor.innerHTML = obj[key] || '';
  const raw = h('textarea', { class: 'inp rich-raw', dir: 'ltr', rows: opts.block ? 18 : 4, spellcheck: 'false', hidden: true });
  const save = () => { obj[key] = raw.hidden ? editor.innerHTML.trim() : raw.value; changed(key); };
  editor.addEventListener('input', save);
  raw.addEventListener('input', save);
  if (!opts.block) editor.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); exec('insertLineBreak'); } });
  editor.addEventListener('paste', (e) => {
    e.preventDefault();
    const t = e.clipboardData.getData('text/plain');
    exec('insertText', t);
  });
  const b = (ic, title, fn) => h('button', { type: 'button', class: 'tb', title, 'aria-label': title, onmousedown: (e) => e.preventDefault(), onclick: () => { fn(); save(); } }, icon(ic));
  const tbText = (label, title, fn) => h('button', { type: 'button', class: 'tb tb-text', title, onmousedown: (e) => e.preventDefault(), onclick: () => { fn(); save(); } }, label);
  const tools = [b('bold', 'پررنگ', () => exec('bold')), b('italic', 'کج', () => exec('italic')), b('link', 'لینک', () => askLink(editor)), b('unlink', 'حذف لینک', () => exec('unlink'))];
  if (opts.block) tools.unshift(
    tbText('H2', 'تیتر', () => exec('formatBlock', 'h2')), tbText('H3', 'تیتر کوچک', () => exec('formatBlock', 'h3')), tbText('P', 'پاراگراف', () => exec('formatBlock', 'p')),
    b('list', 'فهرست', () => exec('insertUnorderedList')), b('olist', 'فهرست شماره‌دار', () => exec('insertOrderedList')),
    b('note', 'کادر خلاصه (پاراگراف برجسته)', () => {
      exec('formatBlock', 'p');
      const p = window.getSelection().anchorNode?.parentElement?.closest('p');
      if (p && editor.contains(p)) p.classList.toggle('short');
    })
  );
  tools.push(h('span', { class: 'tb-sep' }), b('undo', 'برگرداندن', () => exec('undo')), b('redo', 'دوباره', () => exec('redo')),
    b('code', 'ویرایش HTML', () => {
      if (raw.hidden) { raw.value = editor.innerHTML; raw.hidden = false; editor.hidden = true; }
      else { editor.innerHTML = raw.value; raw.hidden = true; editor.hidden = false; }
    }));
  const box = h('div', { class: 'rich-box' }, h('div', { class: 'rich-tools', role: 'toolbar' }, tools), editor, raw);
  return wrap(opts.label, opts.help, box);
}

/* ------------------------------------------------------------------ list editors */
function move(arr, i, j) { if (j < 0 || j >= arr.length) return; const [x] = arr.splice(i, 1); arr.splice(j, 0, x); }

/**
 * Editable list of objects. opts: { title(item,i), body(item, el), create(), addLabel, min, max, collapsed, summary(item) }
 */
export function list(arr, opts) {
  const root = h('div', { class: 'list' });
  let dragFrom = -1;
  const open = new Set(opts.collapsed ? [] : arr);
  const render = () => {
    root.innerHTML = '';
    arr.forEach((item, i) => {
      const isOpen = open.has(item);
      const body = h('div', { class: 'item-body', hidden: !isOpen });
      if (isOpen) opts.body(item, body, i);
      const titleText = opts.title(item, i) || 'بدون عنوان';
      const head = h('div', { class: 'item-head' },
        h('span', { class: 'drag', title: 'برای جابه‌جایی بکشید', draggable: 'true', html: ICON.drag }),
        h('span', { class: 'item-num' }, fa(i + 1)),
        h('button', { type: 'button', class: 'item-title', 'aria-expanded': String(isOpen), onclick: () => { if (open.has(item)) open.delete(item); else open.add(item); render(); } },
          h('b', { dir: 'auto' }, titleText), opts.summary ? h('small', { dir: 'auto' }, opts.summary(item)) : null),
        h('div', { class: 'item-actions' },
          h('button', { type: 'button', class: 'icon-btn', title: 'بالا', 'aria-label': 'بالا', disabled: i === 0, onclick: () => { move(arr, i, i - 1); changed('list'); render(); } }, icon('up')),
          h('button', { type: 'button', class: 'icon-btn', title: 'پایین', 'aria-label': 'پایین', disabled: i === arr.length - 1, onclick: () => { move(arr, i, i + 1); changed('list'); render(); } }, icon('down')),
          opts.max && arr.length >= opts.max ? null : h('button', { type: 'button', class: 'icon-btn', title: 'تکثیر', 'aria-label': 'تکثیر', onclick: () => { const c = JSON.parse(JSON.stringify(item)); arr.splice(i + 1, 0, c); open.add(c); changed('list'); render(); } }, icon('copy')),
          h('button', { type: 'button', class: 'icon-btn danger', title: 'حذف', 'aria-label': 'حذف', disabled: opts.min && arr.length <= opts.min, onclick: async () => {
            if (await confirmBox('حذف این مورد؟', `«${titleText}» از فهرست حذف می‌شود (تا وقتی منتشر نکنید، روی سایت تغییری نمی‌کند).`, 'حذف کن', true)) { arr.splice(i, 1); changed('list'); render(); }
          } }, icon('trash'))));
      const card = h('div', { class: `item${isOpen ? ' is-open' : ''}` }, head, body);
      const handle = head.querySelector('.drag');
      handle.addEventListener('dragstart', (e) => { dragFrom = i; card.classList.add('is-dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); e.dataTransfer.setDragImage(card, 20, 20); });
      handle.addEventListener('dragend', () => card.classList.remove('is-dragging'));
      card.addEventListener('dragover', (e) => { if (dragFrom < 0) return; e.preventDefault(); card.classList.add('is-over'); });
      card.addEventListener('dragleave', () => card.classList.remove('is-over'));
      card.addEventListener('drop', (e) => { e.preventDefault(); card.classList.remove('is-over'); if (dragFrom >= 0 && dragFrom !== i) { move(arr, dragFrom, i); changed('list'); } dragFrom = -1; render(); });
      root.append(card);
    });
    if (!opts.max || arr.length < opts.max) root.append(h('button', { type: 'button', class: 'add-btn', onclick: () => { const n = opts.create(); arr.push(n); open.add(n); changed('list'); render(); } }, icon('plus'), opts.addLabel || 'افزودن'));
  };
  render();
  return root;
}

/** A list of short texts (one input each), e.g. platform names. */
export function strings(arr, opts = {}) {
  const root = h('div', { class: 'strings' });
  const render = () => {
    root.innerHTML = '';
    arr.forEach((v, i) => {
      const inp = h('input', { class: 'inp', dir: opts.rtl ? 'rtl' : 'ltr', value: v, placeholder: opts.placeholder || '' });
      inp.value = v;
      inp.addEventListener('input', () => { arr[i] = inp.value; changed('strings'); });
      root.append(h('div', { class: 'string-row' },
        opts.numbered ? h('span', { class: 'item-num' }, String(i + 1).padStart(2, '0')) : null, inp,
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'بالا', disabled: i === 0, onclick: () => { move(arr, i, i - 1); changed('strings'); render(); } }, icon('up')),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'پایین', disabled: i === arr.length - 1, onclick: () => { move(arr, i, i + 1); changed('strings'); render(); } }, icon('down')),
        h('button', { type: 'button', class: 'icon-btn danger', 'aria-label': 'حذف', disabled: opts.min && arr.length <= opts.min, onclick: () => { arr.splice(i, 1); changed('strings'); render(); } }, icon('trash'))));
    });
    if (!opts.max || arr.length < opts.max) root.append(h('button', { type: 'button', class: 'add-btn add-btn-small', onclick: () => { arr.push(''); changed('strings'); render(); root.querySelector('.string-row:last-of-type input')?.focus(); } }, icon('plus'), opts.addLabel || 'افزودن'));
  };
  render();
  return wrap(opts.label, opts.help, root);
}
