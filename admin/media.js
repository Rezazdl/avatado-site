// Media for the admin: uploads (optimised in the browser, kept until published), the picker and the media field.
import { h, icon, toast, dialog, bytes, changed, confirmBox } from './ui.js';
import { uploads } from './store.js';

export const KINDS = {
  image: { exts: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'avif'], accept: 'image/*', label: 'تصویر' },
  video: { exts: ['mp4', 'webm', 'mov', 'm4v'], accept: 'video/mp4,video/webm,video/quicktime', label: 'ویدیو' },
  model: { exts: ['glb', 'gltf'], accept: '.glb,.gltf', label: 'مدل سه‌بعدی' }
};
export const kindOf = (path) => {
  const ext = String(path || '').split('?')[0].split('.').pop().toLowerCase();
  return Object.keys(KINDS).find((k) => KINDS[k].exts.includes(ext)) || 'other';
};
const isYouTube = (s) => /youtu\.?be/.test(s || '');
const MAX_BYTES = 95 * 1024 * 1024;   // GitHub refuses files over 100 MB
const WARN_VIDEO = 25 * 1024 * 1024;

function slug(name) {
  const base = name.replace(/\.[^.]+$/, '').normalize('NFKD').replace(/[^\w\s-]/g, '').trim().toLowerCase().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 48);
  return base || 'file';
}

/** Images: scaled down to maxDim and re-encoded (WebP keeps transparency) when that makes them smaller. */
async function optimizeImage(file, { maxDim = 2560, type } = {}) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return file;
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { return file; }
  const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
  const outType = type || 'image/webp';
  if (scale === 1 && file.size < 400 * 1024 && (!type || type === file.type)) return file;
  const w = Math.max(1, Math.round(bmp.width * scale)), hh = Math.max(1, Math.round(bmp.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = hh;
  const ctx = canvas.getContext('2d');
  if (outType === 'image/jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, hh); }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, hh);
  const blob = await new Promise((r) => canvas.toBlob(r, outType, outType === 'image/png' ? undefined : 0.9));
  if (!blob || (blob.size >= file.size && scale === 1 && !type)) return file;
  const ext = outType === 'image/webp' ? 'webp' : outType === 'image/jpeg' ? 'jpg' : 'png';
  return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.' + ext, { type: outType });
}

export function createMedia(app) {
  const urls = new Map();   // pending path -> object URL

  function urlOf(path) {
    if (!path) return '';
    if (/^(https?:|blob:|data:)/.test(path)) return path;
    const p = app.state.pending.get(path);
    if (p) { if (!urls.has(path)) urls.set(path, URL.createObjectURL(p.blob)); return urls.get(path); }
    return app.fileUrl(path);
  }

  async function restore() {
    for (const rec of await uploads.all()) app.state.pending.set(rec.path, rec);
  }

  /** Adds files as pending uploads; returns their repository paths. */
  async function add(fileList, opts = {}) {
    const out = [];
    for (let file of fileList) {
      const kind = kindOf(file.name);
      if (opts.kind && opts.kind !== 'any' && kind !== opts.kind) { toast(`«${file.name}» ${KINDS[opts.kind]?.label || 'فایل'} نیست.`, 'err'); continue; }
      if (kind === 'image' && opts.optimize !== false) file = await optimizeImage(file, opts.image || {});
      if (file.size > MAX_BYTES) { toast(`«${file.name}» بزرگ‌تر از ۹۵ مگابایت است؛ گیت‌هاب آن را نمی‌پذیرد. ویدیوهای بلند را در یوتیوب بگذارید.`, 'err', 7000); continue; }
      if (kind === 'video' && file.size > WARN_VIDEO) toast(`ویدیو ${bytes(file.size)} است. برای سرعت سایت، ویدیوی بنر بهتر است زیر ۸ مگابایت باشد و ویدیوهای بلند در یوتیوب.`, 'ok', 8000);
      const ext = (file.name.split('.').pop() || 'bin').toLowerCase();
      let path = `assets/media/${slug(file.name)}.${ext}`;
      if (app.state.files.has(path) || app.state.pending.has(path)) path = `assets/media/${slug(file.name)}-${Date.now().toString(36).slice(-5)}.${ext}`;
      const rec = { path, blob: file, name: file.name, type: file.type, size: file.size, at: Date.now() };
      app.state.pending.set(path, rec);
      app.state.removed.delete(path);
      await uploads.put(rec);
      out.push(path);
    }
    if (out.length) changed('media');
    return out;
  }

  function pickFile(kind, multiple = false) {
    return new Promise((resolve) => {
      const inp = h('input', { type: 'file', accept: kind && KINDS[kind] ? KINDS[kind].accept : '', multiple, hidden: true });
      inp.addEventListener('change', () => { resolve([...inp.files]); inp.remove(); });
      document.body.append(inp);
      inp.click();
    });
  }

  /** Every media file the site has (repo + pending), minus those marked for deletion. */
  function library(kind) {
    const items = [];
    for (const [path, f] of app.state.files) if (path.startsWith('assets/') && kindOf(path) !== 'other') items.push({ path, size: f.size, pending: false });
    for (const [path, p] of app.state.pending) if (!app.state.files.has(path)) items.push({ path, size: p.size, pending: true });
    return items.filter((i) => !kind || kind === 'any' || kindOf(i.path) === kind).sort((a, b) => Number(b.pending) - Number(a.pending) || a.path.localeCompare(b.path));
  }

  function thumb(path, small) {
    const box = h('div', { class: 'media-thumb' });
    const k = kindOf(path);
    if (!path) box.append(icon('media'));
    else if (isYouTube(path)) {
      const id = (/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/.exec(path) || [])[1];
      box.append(id ? h('img', { src: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`, alt: '', loading: 'lazy' }) : icon('video'));
    } else if (k === 'image') box.append(h('img', { src: urlOf(path), alt: '', loading: 'lazy', decoding: 'async' }));
    else if (k === 'video') {
      const v = h('video', { src: urlOf(path), muted: true, playsinline: true, preload: 'metadata', loop: true });
      v.muted = true;
      if (!small) { v.autoplay = true; }
      else { box.addEventListener('mouseenter', () => v.play().catch(() => {})); box.addEventListener('mouseleave', () => v.pause()); }
      box.append(v);
    } else box.append(icon(k === 'model' ? 'release' : 'page'));
    if (path && app.state.pending.has(path)) box.append(h('span', { class: 'pend' }, 'NEW'));
    return box;
  }

  /** Picker dialog: choose a file from the library (or upload one there). Resolves a path or null. */
  function pick(kind) {
    return new Promise((resolve) => {
      let picked = null;
      const grid = h('div', { class: 'lib-grid pick-grid' });
      const draw = () => {
        grid.innerHTML = '';
        const items = library(kind);
        if (!items.length) grid.append(h('div', { class: 'empty-state' }, icon('media'), h('p', {}, 'هنوز فایلی از این نوع نیست. یکی آپلود کنید.')));
        for (const it of items) {
          const card = h('div', { class: 'lib-card', tabindex: '0', role: 'button' }, thumb(it.path, true), h('div', { class: 'meta' }, h('b', {}, it.path.replace(/^assets\//, '')), h('small', {}, bytes(it.size))));
          const choose = () => { picked = it.path; grid.querySelectorAll('.lib-card').forEach((c) => c.classList.toggle('is-picked', c === card)); };
          card.addEventListener('click', choose);
          card.addEventListener('dblclick', () => { picked = it.path; d.close(picked); });
          card.addEventListener('keydown', (e) => { if (e.key === 'Enter') { picked = it.path; d.close(picked); } });
          grid.append(card);
        }
      };
      draw();
      const d = dialog({
        title: `انتخاب ${KINDS[kind]?.label || 'فایل'} از کتابخانه`, wide: true, body: grid,
        actions: [
          { label: 'انصراف', value: null },
          { label: 'آپلود فایل تازه', onClick: async () => { const fs = await pickFile(kind, true); const ps = await add(fs, { kind }); if (ps.length) { picked = ps[0]; draw(); } return true; } },
          { label: 'انتخاب', kind: 'primary', onClick: () => picked }
        ],
        onClose: (v) => resolve(typeof v === 'string' ? v : (v === undefined ? picked : null))
      });
    });
  }

  /**
   * Field for a media path in obj[key]. opts: { label, kind: image|video|model, help, url: true (allow a link, e.g. YouTube),
   * image: { maxDim, type } }
   */
  function field(obj, key, opts = {}) {
    const root = h('div', { class: 'field' });
    const draw = () => {
      root.innerHTML = '';
      const val = obj[key] || '';
      const set = (v) => { obj[key] = v; changed(key); draw(); };
      const th = thumb(val);
      th.addEventListener('dragover', (e) => { e.preventDefault(); th.classList.add('is-drop'); });
      th.addEventListener('dragleave', () => th.classList.remove('is-drop'));
      th.addEventListener('drop', async (e) => { e.preventDefault(); th.classList.remove('is-drop'); const ps = await add([...e.dataTransfer.files].slice(0, 1), opts); if (ps[0]) set(ps[0]); });
      const urlInp = h('input', { class: 'inp', dir: 'ltr', type: 'url', placeholder: opts.kind === 'video' ? 'https://www.youtube.com/watch?v=…' : 'https://…', hidden: !(opts.url && /^https?:/.test(val)) });
      urlInp.value = /^https?:/.test(val) ? val : '';
      urlInp.addEventListener('change', () => set(urlInp.value.trim()));
      const name = val ? h('div', { class: 'media-name' }, val) : h('div', { class: 'media-name empty' }, 'خالی است');
      const size = app.state.pending.get(val)?.size || app.state.files.get(val)?.size;
      root.append(...[
        opts.label ? h('span', { class: 'field-label' }, opts.label) : null,
        h('div', { class: 'media-field' }, th, h('div', { class: 'media-side' }, name,
          size ? h('small', { class: 'muted' }, bytes(size) + (app.state.pending.has(val) ? ' · هنوز منتشر نشده' : '')) : null,
          h('div', { class: 'media-btns' },
            h('button', { type: 'button', class: 'btn btn-primary', onclick: async () => { const fs = await pickFile(opts.kind); const ps = await add(fs.slice(0, 1), opts); if (ps[0]) set(ps[0]); } }, icon('upload'), 'آپلود'),
            h('button', { type: 'button', class: 'btn btn-ghost', onclick: async () => { const p = await pick(opts.kind); if (p) set(p); } }, icon('grid'), 'از کتابخانه'),
            opts.url ? h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => { urlInp.hidden = !urlInp.hidden; if (!urlInp.hidden) urlInp.focus(); } }, icon('link'), opts.kind === 'video' ? 'لینک یوتیوب' : 'لینک') : null,
            val ? h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => set('') }, icon('trash'), 'خالی کن') : null),
          urlInp)),
        opts.help ? h('p', { class: 'field-help' }, opts.help) : null].filter(Boolean));
    };
    draw();
    return root;
  }

  /** The media library page. */
  function libraryView(el) {
    let filter = 'any';
    const grid = h('div', { class: 'lib-grid' });
    const refs = app.mediaRefs();
    const draw = () => {
      grid.innerHTML = '';
      const items = library(filter === 'any' ? null : filter);
      const removed = [...app.state.removed];
      if (!items.length && !removed.length) grid.append(h('div', { class: 'empty-state' }, icon('media'), h('p', {}, 'فایلی نیست.')));
      for (const it of items) {
        const used = refs.get(it.path);
        const editable = it.path.startsWith('assets/media/');
        grid.append(h('div', { class: `lib-card${app.state.removed.has(it.path) ? ' is-removed' : ''}` }, thumb(it.path, true),
          h('div', { class: 'meta' }, h('b', {}, it.path.replace(/^assets\//, '')),
            h('small', {}, bytes(it.size), it.pending ? ' · منتشرنشده' : ''),
            used ? h('small', { class: 'use' }, 'در حال استفاده: ' + used.join('، ')) : h('small', {}, editable ? 'استفاده نشده' : 'فایل برند')),
          h('div', { class: 'acts' },
            h('button', { type: 'button', class: 'icon-btn', title: 'کپی مسیر', 'aria-label': 'کپی مسیر', onclick: () => { navigator.clipboard?.writeText(it.path); toast('مسیر فایل کپی شد.'); } }, icon('copy')),
            h('a', { class: 'icon-btn', title: 'باز کردن', 'aria-label': 'باز کردن', href: urlOf(it.path), target: '_blank', rel: 'noopener' }, icon('external')),
            editable ? h('button', { type: 'button', class: 'icon-btn danger', title: 'حذف', 'aria-label': 'حذف', onclick: async () => {
              const msg = used ? `این فایل الان در «${used.join('، ')}» استفاده می‌شود. اگر حذف شود، آن‌جا خالی می‌ماند.` : 'فایل با انتشار بعدی از سایت حذف می‌شود.';
              if (!(await confirmBox('حذف فایل؟', msg, 'حذف کن', true))) return;
              if (it.pending) { app.state.pending.delete(it.path); await uploads.remove(it.path); } else app.state.removed.add(it.path);
              changed('media'); draw();
            } }, icon('trash')) : null)));
      }
      for (const path of removed) grid.append(h('div', { class: 'lib-card is-removed' }, thumb(''), h('div', { class: 'meta' }, h('b', {}, path.replace(/^assets\//, '')), h('small', {}, 'با انتشار بعدی حذف می‌شود')),
        h('div', { class: 'acts' }, h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => { app.state.removed.delete(path); changed('media'); draw(); } }, 'برگرداندن'))));
    };
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'نوع فایل' }, [['any', 'همه'], ['image', 'تصویر'], ['video', 'ویدیو'], ['model', 'مدل']].map(([k, l]) =>
      h('button', { type: 'button', 'aria-pressed': String(k === filter), onclick: (e) => { filter = k; seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); draw(); } }, l)));
    const zone = h('div', { class: 'dropzone' }, icon('upload'), h('b', {}, 'فایل‌ها را این‌جا رها کنید'), h('span', {}, 'تصویر، ویدیو یا مدل GLB · تصویرها خودکار سبک می‌شوند · تا ۹۵ مگابایت'),
      h('button', { type: 'button', class: 'btn btn-primary', onclick: async () => { const fs = await pickFile(null, true); if ((await add(fs)).length) { toast('فایل‌ها اضافه شدند؛ با انتشار روی سایت می‌روند.'); draw(); } } }, icon('upload'), 'انتخاب فایل'));
    zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('is-drop'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('is-drop'));
    zone.addEventListener('drop', async (e) => { e.preventDefault(); zone.classList.remove('is-drop'); if ((await add([...e.dataTransfer.files])).length) { toast('فایل‌ها اضافه شدند.'); draw(); } });
    draw();
    el.append(h('div', { class: 'lib-tools' }, seg, h('span', { class: 'muted' }, 'فایل‌های تازه تا انتشار فقط در همین مرورگر نگه داشته می‌شوند.')), zone, grid);
  }

  return { urlOf, restore, add, pick, field, libraryView, thumb, revoke: () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls.clear(); } };
}
