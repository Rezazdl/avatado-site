// The site's content model.
// content/site.json is the single source of truth. The admin reads it (or, the first time, reads it out of the live
// pages), edits it, and on publish writes it back INTO the real files: index.html, guide/privacy/terms.html,
// assets/js/config.js and version.json - so the published site stays plain static HTML (fast, indexable, no runtime CMS).

export const SITE_ORIGIN = 'https://avatado.com/';
export const PAGES = ['guide', 'contact', 'privacy', 'terms', 'refund'];
/** The social networks: links key -> address ('' = hidden on the site). */
export const NETWORKS = ['youtube', 'x', 'discord', 'instagram', 'tiktok'];
const networkLinks = (l) => Object.fromEntries(NETWORKS.map((k) => [k, clean(l?.[k] || '')]));
export const SECTION_IDS = { cast: 'cast', platforms: null, make: 'make', videos: 'videos', custom: 'custom', privacy: 'privacy', faq: 'help' };

/* ------------------------------------------------------------------ small DOM helpers */
const $ = (s, r) => r.querySelector(s);
const $$ = (s, r) => [...r.querySelectorAll(s)];
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const txt = (el) => (el ? clean(el.textContent) : '');
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Text of an element's own text nodes (the label of a button that also holds an icon). */
function ownText(el) {
  if (!el) return '';
  return clean([...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join(' '));
}
/** Replaces an element's own text, keeping its icons and the original spacing around the text. */
function setOwnText(el, value) {
  if (!el) return;
  const texts = [...el.childNodes].filter((n) => n.nodeType === 3 && n.nodeValue.trim());
  if (!texts.length) { el.appendChild(el.ownerDocument.createTextNode(' ' + value)); return; }
  const first = texts[0], m = /^(\s*)[\s\S]*?(\s*)$/.exec(first.nodeValue);
  first.nodeValue = m[1] + value + m[2];
  texts.slice(1).forEach((n) => n.remove());
}
function setText(el, v) { if (el) el.textContent = v ?? ''; }
function metaOf(doc, attr, key) { return $(`meta[${attr}="${key}"]`, doc); }
function relAsset(url) { return String(url || '').replace(SITE_ORIGIN, '').replace(/^\//, ''); }
function absAsset(path) { return /^https?:/.test(path || '') ? path : SITE_ORIGIN + String(path || '').replace(/^\.?\//, ''); }

export function parseHtml(text) { return new DOMParser().parseFromString(text, 'text/html'); }
export function serialize(doc) {
  // The HTML parser drops the line break between <html> and <head> and moves the one after </body> inside it: put both back.
  let out = doc.documentElement.outerHTML.replace(/^(<html[^>]*>)<head>/, '$1\n<head>').replace(/\n+<\/body>\n?<\/html>$/, '\n</body>\n</html>');
  return '<!doctype html>\n' + out + '\n';
}

/* ------------------------------------------------------------------ safe HTML for rich fields */
const INLINE_TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'A', 'BR', 'CODE']);
const BLOCK_TAGS = new Set(['H2', 'H3', 'P', 'UL', 'OL', 'LI', ...INLINE_TAGS]);
const KEEP_ATTRS = { A: ['href', 'data-mail', 'data-show-tutorials', 'data-discord', 'data-youtube', 'data-x', 'data-instagram', 'data-tiktok'], P: ['class'] };

/** Keeps only simple formatting (inline: bold, italic, links; block: + headings, paragraphs, lists). */
export function sanitizeHtml(html, block = false) {
  const doc = parseHtml(`<body>${html || ''}</body>`);
  const allowed = block ? BLOCK_TAGS : INLINE_TAGS;
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 3) continue;
      if (child.nodeType !== 1) { child.remove(); continue; }
      walk(child);
      let tag = child.tagName;
      if (tag === 'DIV' && block) { const p = doc.createElement('p'); p.append(...child.childNodes); child.replaceWith(p); continue; }
      if (!allowed.has(tag)) { child.replaceWith(...child.childNodes); continue; }
      for (const a of [...child.attributes]) {
        const keep = (KEEP_ATTRS[tag] || []).includes(a.name);
        const badUrl = a.name === 'href' && /^\s*javascript:/i.test(a.value);
        const badClass = a.name === 'class' && a.value !== 'short';
        if (!keep || badUrl || badClass) child.removeAttribute(a.name);
      }
      if (tag === 'A' && /^https?:/i.test(child.getAttribute('href') || '')) { child.setAttribute('rel', 'noopener'); }
    }
  };
  walk(doc.body);
  return doc.body.innerHTML.replace(/&nbsp;/g, ' ').replace(/\s+$/, '').trim();
}

/* ------------------------------------------------------------------ "What will you make?" card art */
export const CARD_COLORS = ['forest', 'white', 'lime', 'lens', 'ivory', 'avocado', 'sage'];
export const CARD_ARTS = {
  youtube: { label: 'دکمهٔ یوتیوب', html: () => '<span class="yt-pill"><i></i></span>', match: 'yt-pill' },
  live: { label: 'برچسب LIVE', html: () => '<span class="live-pill"><i></i>LIVE</span>', match: 'live-pill' },
  punct: { label: 'علامت بزرگ (متن دلخواه)', html: (t) => `<span class="big-punct">${esc(t || '?!')}</span>`, match: 'big-punct', text: true },
  abc: { label: 'حروف (متن دلخواه)', html: (t) => `<span class="abc">${[...(t || 'ABC')].slice(0, 4).map((ch) => `<i>${esc(ch)}</i>`).join('')}</span>`, match: 'abc', text: true },
  keys: { label: 'کلیدفریم انیمیشن', html: () => '<span class="keys-line"><i></i><i></i><i></i><i></i></span>', match: 'keys-line' },
  tm: { label: 'نشان برند (متن دلخواه)', html: (t) => `<span class="brand-mark-art">${esc(t || '™')}</span>`, match: 'brand-mark-art', text: true },
  wave: { label: 'موج صدا (دو نفره)', html: () => `<span class="wave duo">${'<i></i>'.repeat(9)}</span>`, match: 'wave' }
};

/* ------------------------------------------------------------------ index.html */
export function extractIndex(doc) {
  const c = {};
  c.seo = {
    title: doc.title,
    description: metaOf(doc, 'name', 'description')?.content || '',
    ogTitle: metaOf(doc, 'property', 'og:title')?.content || '',
    ogDescription: metaOf(doc, 'property', 'og:description')?.content || '',
    ogImage: relAsset(metaOf(doc, 'property', 'og:image')?.content)
  };
  const mob = $$('#mobile-menu ul a', doc);
  c.nav = {
    items: $$('.nav-links a', doc).map((a, i) => ({ href: a.getAttribute('href'), label: txt(a), mobileLabel: txt(mob[i]) })),
    downloadLabel: txt($('.nav [data-download]', doc)),
    mobileDownloadLabel: txt($('#mobile-menu [data-download]', doc))
  };
  c.banner = {
    video: '', videoMobile: '', poster: '',
    emptyLabel: txt($('.banner-empty .label', doc)),
    soundLabel: ownText($('.banner-sound', doc))
  };
  const line2 = $('.hero-title .line-2', doc);
  c.hero = {
    eyebrow: ownText($('.hero-eyebrow', doc)),
    line1: txt($('.hero-title .line-1', doc)),
    line2: clean(line2 ? [...line2.childNodes].find((n) => n.nodeType === 3)?.nodeValue : ''),
    words: $$('.rotator .rot-word', doc).map(txt),
    lede: txt($('.hero-lede', doc)),
    downloadLabel: ownText($('.hero-actions [data-download]', doc)),
    demoLabel: ownText($('.hero-actions .play-link', doc))
  };
  c.mascot = { poster: '', model: '', morphMap: {}, landmarks: [], camera: { fov: 28, position: [0, 0.15, 3.2], target: [0, 0.05, 0] } };
  const cast = $('#cast', doc);
  c.cast = {
    show: !cast?.hasAttribute('hidden'),
    label: txt($('.cast-head .label', doc)), title: txt($('#cast-title', doc)), tags: txt($('.cast-tags', doc)),
    image: '', video: '', alt: 'The Avatado characters together', characters: []
  };
  const plat = $('.platforms', doc);
  c.platforms = {
    show: !plat?.hasAttribute('hidden'),
    label: txt($('#platforms-title', doc)), items: $$('.platform-list li', doc).map(txt), fine: txt($('.platforms .fine', doc))
  };
  c.make = {
    show: !$('#make', doc)?.hasAttribute('hidden'),
    label: txt($('.make-head .label', doc)), title: txt($('#make-title', doc)),
    cards: $$('.make-card', doc).map((li) => {
      const color = (li.className.match(/\bmc-(\w+)/) || [])[1] || 'white';
      const artEl = $('.mc-art > *', li);
      const art = Object.keys(CARD_ARTS).find((k) => artEl?.classList.contains(CARD_ARTS[k].match)) || 'punct';
      const artText = CARD_ARTS[art].text ? txt(artEl) : '';
      return { color, art, artText, soon: !!$('.soon', li), tag: txt($('.tag', li)), title: txt($('h3', li)), text: txt($('p', li)) };
    })
  };
  c.videos = {
    show: !$('#videos', doc)?.hasAttribute('hidden'),
    label: txt($('.vid-head .label', doc)), title: txt($('#videos-title', doc)),
    demoTab: txt($('#tab-demo', doc)), tutorialTab: txt($('#tab-tutorial', doc)),
    youtubeLabel: ownText($('.vid-more a', doc)),
    items: []
  };
  const contactP = $('#contact p', doc);
  c.custom = {
    show: !$('#custom', doc)?.hasAttribute('hidden'),
    label: txt($('#custom .head .label', doc)), title: txt($('#custom-title', doc)), lede: txt($('#custom .head .lede', doc)),
    buttonLabel: txt($('#contact .btn', doc)), mailSubject: $('#contact .btn', doc)?.getAttribute('data-mail') || 'Custom character',
    contactLead: clean(contactP ? [...contactP.childNodes].find((n) => n.nodeType === 3)?.nodeValue : ''),
    steps: $$('.proc h3', doc).map(txt)
  };
  c.privacy = {
    show: !$('#privacy', doc)?.hasAttribute('hidden'),
    title: txt($('#privacy-title', doc)), items: $$('.privacy-list li', doc).map(ownText)
  };
  const ring = txt($('.badge textPath', doc));
  c.download = {
    label: txt($('.dl-copy .label', doc)), title: txt($('#download-title', doc)), url: '',
    buttonLabel: ownText($('.dl-actions [data-download]', doc)), reqLinkLabel: ownText($('.dl-actions .link-arrow', doc)),
    meta: $$('.dl-meta li', doc).map(txt), steps: $$('.dl-steps li', doc).map(ownText),
    badgeRing: clean(ring.split('·')[0]), badgeWord: txt($('svg.badge > text', doc)),
    smartscreen: $('.smartscreen span', doc)?.innerHTML.trim() || '',
    reqTitle: txt($('.req-title h3', doc)), reqBadge: txt($('.req-title .label', doc)),
    reqHead: $$('.req-table thead th', doc).map(txt),
    requirements: $$('.req-table tbody tr', doc).map((tr) => {
      const tds = $$('td', tr);
      return tds.length === 1 ? { label: txt($('th', tr)), same: true, min: txt(tds[0]), rec: '' } : { label: txt($('th', tr)), same: false, min: txt(tds[0]), rec: txt(tds[1]) };
    }),
    reqNote: txt($('.req-note', doc))
  };
  c.faq = {
    show: !$('#help', doc)?.hasAttribute('hidden'),
    label: txt($('.faq-head .label', doc)), title: txt($('#help-title', doc)),
    intro: $('.faq-head p', doc)?.innerHTML.trim() || '',
    items: $$('.faq-item', doc).map((it) => ({ q: ownText($('.faq-q', it)), a: $('.faq-a > div', it)?.innerHTML.trim().replace(/^<p>([\s\S]*)<\/p>$/, '$1') || '' }))
  };
  const fb = $$('.foot-bottom span', doc);
  c.footer = {
    lead: txt($('.foot-lead p', doc)), buttonLabel: txt($('.foot-lead .btn', doc)),
    colProduct: txt($('#fc1', doc)), colHelp: txt($('#fc2', doc)), colLegal: txt($('#fc3', doc)),
    copyright: txt(fb[0]), tagline: txt(fb[1])
  };
  c.contact = { email: (/mailto:([^?"]+)/.exec($('[data-mail]', doc)?.getAttribute('href') || '') || [])[1] || 'hello@avatado.com' };
  c.links = networkLinks({});
  const an = $('script[data-avatado-analytics]', doc);
  c.analytics = {
    enabled: !!an, websiteId: an?.getAttribute('data-website-id') || '',
    scriptUrl: an?.getAttribute('src') || 'https://cloud.umami.is/script.js', domains: an?.getAttribute('data-domains') || 'avatado.com,www.avatado.com'
  };
  return c;
}

/** Fills content values from the existing assets/js/config.js (its links, media, videos, characters). */
export function mergeConfig(c, cfg) {
  if (!cfg) return c;
  c.download.url = cfg.downloadUrl || '';
  if (cfg.contactEmail) c.contact.email = cfg.contactEmail;
  c.links = networkLinks(cfg.links);
  const m = cfg.mascot || {};
  c.mascot = { poster: m.poster || '', model: m.model || '', morphMap: m.morphMap || {}, landmarks: m.landmarks || [], camera: m.camera || c.mascot.camera };
  Object.assign(c.banner, { video: cfg.hero?.video || '', videoMobile: cfg.hero?.videoMobile || '', poster: cfg.hero?.poster || '' });
  Object.assign(c.cast, { image: cfg.cast?.image || '', video: cfg.cast?.video || '', alt: cfg.cast?.alt || c.cast.alt });
  c.cast.characters = (cfg.characters || []).map((ch) => ({ name: ch.name || '', role: ch.role || '', image: ch.image || '', alt: ch.alt || '' }));
  c.videos.items = (cfg.videos || []).map((v) => ({ kind: v.kind || 'demo', topic: v.topic || '', title: v.title || '', src: v.src || '', duration: v.duration || '', poster: v.poster || '' }));
  return c;
}

/** Reads window.AVATADO_CONFIG out of config.js without touching the admin's own window. */
export function readConfigJs(code) {
  try { const win = {}; new Function('window', `${code}\n;return window;`)(win); return win.AVATADO_CONFIG || null; } catch { return null; }
}

function hideSection(doc, section, id, show) {
  if (!section) return;
  section.toggleAttribute('hidden', !show);
  if (!id) return;
  $$(`a[href="#${id}"]`, doc).forEach((a) => {
    const li = a.closest('li');
    if (li && (li.closest('.nav-links') || li.closest('#mobile-menu') || li.closest('.foot-col'))) li.toggleAttribute('hidden', !show);
  });
}

export function applyIndex(doc, c) {
  // head
  doc.title = c.seo.title;
  const setMeta = (attr, key, v) => { const m = metaOf(doc, attr, key); if (m) m.setAttribute('content', v); };
  setMeta('name', 'description', c.seo.description);
  setMeta('property', 'og:title', c.seo.ogTitle || c.seo.title);
  setMeta('property', 'og:description', c.seo.ogDescription || c.seo.description);
  if (c.seo.ogImage) setMeta('property', 'og:image', absAsset(c.seo.ogImage));
  applyAnalytics(doc, c.analytics);

  // header + mobile menu
  const navA = $$('.nav-links a', doc), mobA = $$('#mobile-menu ul a', doc);
  c.nav.items.forEach((it, i) => { setText(navA[i], it.label); setText(mobA[i], it.mobileLabel || it.label); });
  setText($('.nav [data-download]', doc), c.nav.downloadLabel);
  setText($('#mobile-menu [data-download]', doc), c.nav.mobileDownloadLabel);

  // banner + hero
  setText($('.banner-empty .label', doc), c.banner.emptyLabel);
  setOwnText($('.banner-sound', doc), c.banner.soundLabel);
  setOwnText($('.hero-eyebrow', doc), c.hero.eyebrow);
  setText($('.hero-title .line-1', doc), c.hero.line1);
  const line2 = $('.hero-title .line-2', doc);
  if (line2) {
    const words = c.hero.words.filter((w) => clean(w));
    line2.innerHTML = `${esc(c.hero.line2)} <span class="sr-only">${esc(words[0] || '')}</span><span class="rotator" aria-hidden="true">` +
      words.map((w, i) => `<span class="rot-word${i ? '' : ' is-on'}">${esc(w)}</span>`).join('') + '</span>';
  }
  setText($('.hero-lede', doc), c.hero.lede);
  setOwnText($('.hero-actions [data-download]', doc), c.hero.downloadLabel);
  setOwnText($('.hero-actions .play-link', doc), c.hero.demoLabel);

  // the cast
  hideSection(doc, $('#cast', doc), 'cast', c.cast.show);
  setText($('.cast-head .label', doc), c.cast.label);
  setText($('#cast-title', doc), c.cast.title);
  setText($('.cast-tags', doc), c.cast.tags);

  // platforms
  hideSection(doc, $('.platforms', doc), null, c.platforms.show);
  setText($('#platforms-title', doc), c.platforms.label);
  const pl = $('.platform-list', doc);
  if (pl) pl.innerHTML = '\n        ' + c.platforms.items.filter((x) => clean(x)).map((x) => `<li>${esc(x)}</li>`).join('') + '\n      ';
  setText($('.platforms .fine', doc), c.platforms.fine);

  // what will you make
  hideSection(doc, $('#make', doc), 'make', c.make.show);
  setText($('.make-head .label', doc), c.make.label);
  setText($('#make-title', doc), c.make.title);
  const mg = $('.make-grid', doc);
  if (mg) mg.innerHTML = '\n' + c.make.cards.map((k) => {
    const art = CARD_ARTS[k.art] || CARD_ARTS.punct;
    return `        <li class="make-card mc-${CARD_COLORS.includes(k.color) ? k.color : 'white'} reveal">\n` +
      `          <div class="mc-art" aria-hidden="true">${art.html(k.artText)}</div>${k.soon ? '<span class="soon">Soon</span>' : ''}\n` +
      `          <span class="tag">${esc(k.tag)}</span>\n          <h3>${esc(k.title)}</h3>\n          <p>${esc(k.text)}</p>\n        </li>\n`;
  }).join('') + '      ';

  // videos (the list itself lives in config.js)
  hideSection(doc, $('#videos', doc), 'videos', c.videos.show);
  setText($('.vid-head .label', doc), c.videos.label);
  setText($('#videos-title', doc), c.videos.title);
  setText($('#tab-demo', doc), c.videos.demoTab);
  setText($('#tab-tutorial', doc), c.videos.tutorialTab);
  setOwnText($('.vid-more a', doc), c.videos.youtubeLabel);

  // custom characters
  hideSection(doc, $('#custom', doc), 'custom', c.custom.show);
  setText($('#custom .head .label', doc), c.custom.label);
  setText($('#custom-title', doc), c.custom.title);
  setText($('#custom .head .lede', doc), c.custom.lede);
  const req = $('#contact .btn', doc);
  if (req) { setText(req, c.custom.buttonLabel); req.setAttribute('data-mail', c.custom.mailSubject || 'Custom character'); }
  const contactP = $('#contact p', doc);
  const lead = contactP && [...contactP.childNodes].find((n) => n.nodeType === 3);
  if (lead) lead.nodeValue = c.custom.contactLead + ' ';
  $$('.proc h3', doc).forEach((h, i) => setText(h, c.custom.steps[i] ?? txt(h)));

  // privacy
  hideSection(doc, $('#privacy', doc), 'privacy', c.privacy.show);
  setText($('#privacy-title', doc), c.privacy.title);
  const pv = $('.privacy-list', doc);
  if (pv) pv.innerHTML = '\n' + c.privacy.items.filter((x) => clean(x)).map((x, i) => `          <li><span>${String(i + 1).padStart(2, '0')}</span>${esc(x)}</li>\n`).join('') + '        ';

  // download
  const d = c.download;
  setText($('.dl-copy .label', doc), d.label);
  setText($('#download-title', doc), d.title);
  setOwnText($('.dl-actions [data-download]', doc), d.buttonLabel);
  setOwnText($('.dl-actions .link-arrow', doc), d.reqLinkLabel);
  const meta = $('.dl-meta', doc);
  if (meta) meta.innerHTML = d.meta.filter((x) => clean(x)).map((x) => `<li>${esc(x)}</li>`).join('');
  const steps = $('.dl-steps', doc);
  if (steps) steps.innerHTML = '\n' + d.steps.filter((x) => clean(x)).map((x, i) => `          <li><span>${String(i + 1).padStart(2, '0')}</span>${esc(x)}</li>\n`).join('') + '        ';
  const tp = $('.badge textPath', doc);
  if (tp) tp.textContent = `${d.badgeRing} · ${d.badgeRing} · `;
  setText($('svg.badge > text', doc), d.badgeWord);
  const ss = $('.smartscreen span', doc);
  if (ss) ss.innerHTML = sanitizeHtml(d.smartscreen);
  setText($('.req-title h3', doc), d.reqTitle);
  setText($('.req-title .label', doc), d.reqBadge);
  $$('.req-table thead th', doc).forEach((th, i) => setText(th, d.reqHead[i] ?? txt(th)));
  const tb = $('.req-table tbody', doc);
  if (tb) {
    const [, hMin = 'Minimum', hRec = 'Recommended'] = d.reqHead;
    tb.innerHTML = '\n' + d.requirements.filter((r) => clean(r.label)).map((r) => r.same
      ? `            <tr><th scope="row">${esc(r.label)}</th><td colspan="2">${esc(r.min)}</td></tr>\n`
      : `            <tr><th scope="row">${esc(r.label)}</th><td data-col="${esc(hMin)}">${esc(r.min)}</td><td data-col="${esc(hRec)}">${esc(r.rec)}</td></tr>\n`).join('') + '          ';
  }
  setText($('.req-note', doc), d.reqNote);

  // FAQ
  hideSection(doc, $('#help', doc), 'help', c.faq.show);
  setText($('.faq-head .label', doc), c.faq.label);
  setText($('#help-title', doc), c.faq.title);
  const intro = $('.faq-head p', doc);
  if (intro) intro.innerHTML = sanitizeHtml(c.faq.intro);
  const fl = $('#faq', doc);
  if (fl) fl.innerHTML = '\n' + c.faq.items.filter((it) => clean(it.q)).map((it, i) => {
    const n = i + 1, open = i === 0;
    return `        <div class="faq-item${open ? ' is-open' : ''}"><h3><button class="faq-q" type="button" aria-expanded="${open}" aria-controls="fa${n}" id="fq${n}">${esc(it.q)}<span class="pm" aria-hidden="true"></span></button></h3>` +
      `<div class="faq-a" id="fa${n}" role="region" aria-labelledby="fq${n}"><div><p>${sanitizeHtml(it.a)}</p></div></div></div>\n`;
  }).join('') + '      ';

  // footer
  setText($('.foot-lead p', doc), c.footer.lead);
  setText($('.foot-lead .btn', doc), c.footer.buttonLabel);
  setText($('#fc1', doc), c.footer.colProduct);
  setText($('#fc2', doc), c.footer.colHelp);
  setText($('#fc3', doc), c.footer.colLegal);
  const fb = $$('.foot-bottom span', doc);
  setText(fb[0], c.footer.copyright);
  setText(fb[1], c.footer.tagline);

  applyLinks(doc, c);
  return doc;
}

/** Download / mail / community links written straight into the HTML (site.js sets them again from config.js). */
function applyLinks(doc, c) {
  const url = clean(c.download.url);
  $$('[data-download]', doc).forEach((a) => {
    if (url) { a.setAttribute('href', url); a.setAttribute('download', ''); } else { a.setAttribute('href', '#download'); a.removeAttribute('download'); }
  });
  const email = clean(c.contact.email);
  if (email) $$('[data-mail]', doc).forEach((a) => {
    const subj = a.getAttribute('data-mail');
    a.setAttribute('href', 'mailto:' + email + (subj ? '?subject=' + encodeURIComponent(subj) : ''));
    if (/@/.test(a.textContent)) a.textContent = email;
  });
  for (const k of NETWORKS) {
    const link = clean(c.links[k]);
    $$(`[data-${k}]`, doc).forEach((a) => {
      a.setAttribute('href', link || '#');
      if (link) { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener'); } else { a.removeAttribute('target'); a.removeAttribute('rel'); }
    });
    $$(`[data-${k}-line]`, doc).forEach((n) => n.toggleAttribute('hidden', !link));
  }
}

/** The Umami tracker in <head> (only with an id; counts only on the real domains, never in previews). */
export function applyAnalytics(doc, a) {
  $$('script[data-avatado-analytics]', doc).forEach((s) => s.remove());
  if (!a?.enabled || !clean(a.websiteId)) return;
  const s = doc.createElement('script');
  s.defer = true;
  s.src = clean(a.scriptUrl) || 'https://cloud.umami.is/script.js';
  s.setAttribute('data-website-id', clean(a.websiteId));
  if (clean(a.domains)) s.setAttribute('data-domains', clean(a.domains));
  s.setAttribute('data-avatado-analytics', '');
  doc.head.appendChild(s);
}

/* ------------------------------------------------------------------ guide / privacy / terms */
export function extractPage(doc) {
  const main = $('main', doc);
  const h1 = $('h1', main), upd = $('.updated', main);
  const rest = main.cloneNode(true);
  $('h1', rest)?.remove();
  $('.updated', rest)?.remove();
  return {
    docTitle: doc.title,
    description: metaOf(doc, 'name', 'description')?.content || '',
    heading: txt(h1),
    updated: txt(upd),
    body: rest.innerHTML.trim()
  };
}

export function applyPage(doc, p, analytics) {
  doc.title = p.docTitle;
  metaOf(doc, 'name', 'description')?.setAttribute('content', p.description);
  const main = $('main', doc);
  if (main) main.innerHTML = `\n<h1>${esc(p.heading)}</h1>\n` + (clean(p.updated) ? `<p class="updated">${esc(p.updated)}</p>\n` : '') + `\n${sanitizeHtml(p.body, true)}\n`;
  applyAnalytics(doc, analytics);
  return doc;
}

/* ------------------------------------------------------------------ config.js + version.json */
export function configJs(c) {
  const cfg = {
    downloadUrl: clean(c.download.url),
    contactEmail: clean(c.contact.email),
    links: networkLinks(c.links),
    mascot: { poster: c.mascot.poster || '', model: c.mascot.model || '', morphMap: c.mascot.morphMap || {}, landmarks: c.mascot.landmarks || [], camera: c.mascot.camera },
    hero: { video: c.banner.video || '', videoMobile: c.banner.videoMobile || '', poster: c.banner.poster || '' },
    cast: { image: c.cast.image || '', video: c.cast.video || '', alt: c.cast.alt || 'The Avatado characters together' },
    videos: c.videos.items.filter((v) => clean(v.title)).map((v) => {
      const o = { kind: v.kind === 'tutorial' ? 'tutorial' : 'demo' };
      if (o.kind === 'tutorial' && clean(v.topic)) o.topic = clean(v.topic);
      Object.assign(o, { title: clean(v.title), src: clean(v.src), duration: clean(v.duration) });
      if (clean(v.poster)) o.poster = clean(v.poster);
      return o;
    }),
    characters: c.cast.characters.filter((ch) => ch.image).map((ch) => ({ name: clean(ch.name), role: clean(ch.role), image: ch.image, ...(clean(ch.alt) ? { alt: clean(ch.alt) } : {}) }))
  };
  return '/*\n  Avatado site configuration - written by the site admin (avatado.com/admin/).\n' +
    '  Edit the site there: this file is generated from content/site.json on every publish.\n*/\n' +
    'window.AVATADO_CONFIG = ' + JSON.stringify(cfg, null, 2) + ';\n';
}

export function versionJson(c) {
  return JSON.stringify({
    version: clean(c.release.version), url: clean(c.release.url), notes: c.release.notes || '', about: clean(c.release.about),
    links: networkLinks(c.links)
  }, null, 2) + '\n';
}

/* ------------------------------------------------------------------ whole site */
/** Builds the first content/site.json from the live files (nothing typed by hand is lost). */
export function contentFromFiles(files) {
  const c = extractIndex(parseHtml(files['index.html']));
  mergeConfig(c, readConfigJs(files['assets/js/config.js'] || ''));
  let ver = {};
  try { ver = JSON.parse(files['version.json'] || '{}'); } catch { /* keep defaults */ }
  c.release = { version: ver.version || '1.0', url: ver.url || 'avatado.com/#download', notes: ver.notes || '', about: ver.about || '' };
  c.pages = {};
  for (const p of PAGES) if (files[`${p}.html`]) c.pages[p] = extractPage(parseHtml(files[`${p}.html`]));
  return normalize(c);
}

/** Fills in anything an older site.json lacks, so the editor and publisher always see every field. */
export function normalize(c) {
  const d = (obj, key, v) => { if (obj[key] === undefined || obj[key] === null) obj[key] = v; };
  d(c, 'version', 1);
  c.links = networkLinks(c.links);
  d(c, 'release', { version: '1.0', url: 'avatado.com/#download', notes: '', about: '' });
  d(c, 'analytics', { enabled: false, websiteId: '', scriptUrl: 'https://cloud.umami.is/script.js', domains: 'avatado.com,www.avatado.com' });
  d(c, 'pages', {});
  for (const k of ['cast', 'platforms', 'make', 'videos', 'custom', 'privacy', 'faq']) if (c[k]) d(c[k], 'show', true);
  if (c.videos) d(c.videos, 'items', []);
  if (c.cast) d(c.cast, 'characters', []);
  return c;
}

/**
 * Every file the published site needs for this content. templates = the current files from the repository.
 * Returns { path: text } only for files whose text changes.
 */
export function buildFiles(content, templates) {
  const out = {};
  const put = (path, text) => { if (templates[path] !== text) out[path] = text; };
  if (templates['index.html']) put('index.html', serialize(applyIndex(parseHtml(templates['index.html']), content)));
  for (const p of PAGES) {
    const t = templates[`${p}.html`], page = content.pages?.[p];
    if (t && page) put(`${p}.html`, serialize(applyPage(parseHtml(t), page, content.analytics)));
  }
  put('assets/js/config.js', configJs(content));
  put('version.json', versionJson(content));
  put('content/site.json', JSON.stringify(content, null, 2) + '\n');
  return out;
}

/** Every media path the content uses (for the media library's "in use" marks). */
export function mediaRefs(c) {
  const refs = new Map();
  const add = (path, where) => { if (path && !/^https?:/.test(path)) refs.set(path, [...(refs.get(path) || []), where]); };
  add(c.banner.video, 'ویدیوی بنر'); add(c.banner.videoMobile, 'ویدیوی بنر موبایل'); add(c.banner.poster, 'تصویر بنر');
  add(c.mascot.poster, 'تصویر ماسکات'); add(c.mascot.model, 'مدل سه‌بعدی ماسکات');
  add(c.cast.image, 'عکس گروهی کاراکترها'); add(c.cast.video, 'ویدیوی گروهی کاراکترها');
  c.cast.characters.forEach((ch) => add(ch.image, `کاراکتر ${ch.name || ''}`.trim()));
  c.videos.items.forEach((v) => { add(v.src, `ویدیو «${v.title}»`); add(v.poster, `کاور «${v.title}»`); });
  add(c.seo.ogImage, 'تصویر اشتراک‌گذاری');
  return refs;
}
