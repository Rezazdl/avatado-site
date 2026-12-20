/* Avatado site: page wiring (config, header, menu, reveals, banner, videos, cast, small interactions). */
(function () {
  'use strict';
  var CFG = window.AVATADO_CONFIG || {};
  // Local preview (file:// or localhost) shows empty asset slots; the live site hides them.
  var LOCAL = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var A = window.Avatado || {};
  var reduce = function () { return A.reducedMotion ? A.reducedMotion() : false; };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  var trackQueue = [];


  // ------------------------------------------------------------ config: links
  if (CFG.downloadUrl) $$('[data-download]').forEach(function (a) { a.href = CFG.downloadUrl; a.setAttribute('download', ''); });
  if (CFG.contactEmail) $$('[data-mail]').forEach(function (a) {
    var subj = a.getAttribute('data-mail');
    a.href = 'mailto:' + CFG.contactEmail + (subj ? '?subject=' + encodeURIComponent(subj) : '');
    if (a.classList.contains('mail') || /@/.test(a.textContent)) a.textContent = CFG.contactEmail;
  });
  var links = CFG.links || {};
  ['youtube', 'x', 'discord', 'instagram', 'tiktok'].forEach(function (k) {
    if (!links[k]) return;
    $$('[data-' + k + ']').forEach(function (a) { a.href = links[k]; a.rel = 'noopener'; a.target = '_blank'; });
    $$('[data-' + k + '-line]').forEach(function (n) { n.hidden = false; });
  });

  // ------------------------------------------------------------ header: compact on scroll + progress line
  var header = $('#header');
  var scrollLine = $('.scroll-line', header);
  function onScrollHeader() {
    var y = window.scrollY || window.pageYOffset;
    header.classList.toggle('is-compact', y > 24);
    var max = document.documentElement.scrollHeight - window.innerHeight;
    if (scrollLine) scrollLine.style.setProperty('--progress', max > 0 ? (y / max).toFixed(4) : 0);
  }

  // active nav item
  var navLinks = $$('.nav-links a');
  if ('IntersectionObserver' in window) {
    var sections = navLinks.map(function (a) { return document.querySelector(a.getAttribute('href')); }).filter(Boolean);
    var navIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var id = '#' + e.target.id;
        navLinks.forEach(function (a) { if (a.getAttribute('href') === id) { if (e.isIntersecting) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); } });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach(function (s) { navIO.observe(s); });
  }

  // ------------------------------------------------------------ mobile menu (a disclosure, not a modal: nothing traps focus)
  var menuBtn = $('.menu-btn'), menu = $('#mobile-menu');
  function setMenu(open) {
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    menu.classList.toggle('is-open', open);
    document.documentElement.classList.toggle('is-menu-open', open);
    if (open) { var first = $('a', menu); if (first) first.focus(); }
  }
  if (menuBtn && menu) {
    menuBtn.addEventListener('click', function () { setMenu(menuBtn.getAttribute('aria-expanded') !== 'true'); });
    $$('a', menu).forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && menu.classList.contains('is-open')) { setMenu(false); menuBtn.focus(); } });
    window.addEventListener('resize', function () { if (window.innerWidth >= 900) setMenu(false); });
  }

  // ------------------------------------------------------------ reveals
  $$('.words').forEach(function (h) {
    var words = h.textContent.trim().split(/\s+/);
    h.setAttribute('aria-label', h.textContent.trim());
    h.innerHTML = words.map(function (w, i) { return '<span class="w" aria-hidden="true"><span style="--i:' + i + '">' + w + '</span></span>'; }).join(' ');
  });
  var revealIO = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); revealIO.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }) : null;
  $$('.reveal, .words').forEach(function (n) { if (revealIO) revealIO.observe(n); else n.classList.add('is-in'); });

  // ------------------------------------------------------------ mascot stages
  var mcfg = CFG.mascot || {};
  if (mcfg.poster) $$('[data-mascot-3d] .pf-poster').forEach(function (img) { img.src = mcfg.poster; });
  var make = A.createPerformer;
  var heroStage = $('#hero-stage'), dlStage = $('#dl-stage');

  // Banner: the full-width demo loop from config (the mascot hero sits under it).
  var hcfg = CFG.hero || {};
  var banner = $('.hero-banner'), bannerMedia = $('#banner-media'), bannerVideo = null;
  if (banner && bannerMedia && hcfg.video) {
    var phone = window.matchMedia && window.matchMedia('(max-width: 899px)').matches;
    var hv = bannerVideo = document.createElement('video');
    hv.className = 'banner-video';
    hv.muted = true; hv.loop = true; hv.playsInline = true; hv.preload = 'auto';
    hv.setAttribute('muted', ''); hv.setAttribute('playsinline', ''); hv.setAttribute('aria-hidden', 'true');
    if (hcfg.poster) hv.poster = hcfg.poster;
    hv.src = phone && hcfg.videoMobile ? hcfg.videoMobile : hcfg.video;
    if (phone && hcfg.videoMobile) banner.classList.add('has-portrait');
    if (!reduce()) { hv.autoplay = true; hv.setAttribute('autoplay', ''); }
    var empty = $('.banner-empty', bannerMedia); if (empty) empty.remove();
    bannerMedia.appendChild(hv);
    banner.classList.add('has-video');
    var soundBtn = $('.banner-sound', banner); if (soundBtn) soundBtn.hidden = false;
    // A moving banner needs a pause button (WCAG 2.2.2).
    var pauseBtn = $('.banner-pause', banner);
    if (pauseBtn) {
      pauseBtn.hidden = false;
      var setPaused = function (paused) {
        pauseBtn.setAttribute('aria-pressed', paused ? 'true' : 'false');
        $('.sr-only', pauseBtn).textContent = paused ? 'Play the banner video' : 'Pause the banner video';
      };
      setPaused(reduce());
      pauseBtn.addEventListener('click', function () {
        if (hv.paused) { hv.play(); setPaused(false); } else { hv.pause(); setPaused(true); }
      });
    }
    // Do not decode video while the banner is off screen.
    if ('IntersectionObserver' in window) new IntersectionObserver(function (en) {
      if (pauseBtn && pauseBtn.getAttribute('aria-pressed') === 'true') return;
      if (en[0].isIntersecting) { var pr = hv.play(); if (pr && pr.catch) pr.catch(function () {}); } else hv.pause();
    }).observe(banner);
  }
  var heroLive = !!heroStage;
  var story = heroLive && make ? make(heroStage, { expression: 'welcome' }) : null;
  var dl = dlStage && make ? make(dlStage, { expression: 'welcome', pointerInfluence: 0.9 }) : null;
  var privacyEye = $('#privacy-eye') && make ? make($('#privacy-eye'), { expression: 'relaxed', pointerInfluence: 0.7 }) : null;
  var footMascot = $('#foot-mascot') && make ? make($('#foot-mascot'), { expression: 'welcome', pointerInfluence: 0.8 }) : null;

  // Live readouts (the real channel values that drive the art).
  function bindReadout(p, stage) {
    if (!p || !stage) return;
    var smileEl = $('[data-ro="smile"]', stage), blinkEl = $('[data-ro="blink"]', stage), gazeEl = $('[data-ro="gaze"]', stage);
    var vf = $('.viewfinder', stage), frame = 0;
    p.on(function (ch, track) {
      stage.style.setProperty('--track', track.toFixed(3));
      if (track < 0.02 || (frame++ % 4)) return;
      if (smileEl) smileEl.textContent = clamp(ch.smile, 0, 1).toFixed(2);
      if (blinkEl) blinkEl.textContent = clamp(Math.max(ch.blink, ch.blinkL, ch.blinkR), 0, 1).toFixed(2);
      if (gazeEl) gazeEl.textContent = (ch.lookX >= 0 ? '+' : '−') + Math.abs(ch.lookX).toFixed(2);
    });
  }
  bindReadout(story, heroStage);

  // ------------------------------------------------------------ hero: the mascot acts like a live camera feed
  if (story) {
    var DEMO = ['welcome', 'happy', 'surprised', 'wink', 'curious', 'excited', 'confident', 'playful'], di = 0, dn = 0, dTimer = null;
    whenVisible(heroStage, function (vis) {
      clearInterval(dTimer);
      if (!vis || reduce()) { story.setTracking(0); return; }
      dTimer = setInterval(function () {
        if (document.hidden) return;
        di = (di + 1) % DEMO.length; dn++;
        story.set(DEMO[di]);
        story.setTracking(dn % 6 === 4 ? 1 : 0); // now and then, show the tracking points
      }, 2300);
    }, { threshold: 0.2 });
  }

  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { ticking = false; onScrollHeader(); });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onScrollHeader();

  // ------------------------------------------------------------ boop: poke the mascot (click, tap, Enter, Space)
  var stageOf = [[heroStage, story], [dlStage, dl]];
  $$('[data-boop]').forEach(function (b) {
    var pair = stageOf.filter(function (s) { return s[0] && s[0].contains(b); })[0];
    if (!pair || !pair[1]) return;
    b.addEventListener('click', function () { pair[1].boop(); pair[0].classList.add('was-booped'); });
  });

  // ------------------------------------------------------------ hero word rotator
  var words = $$('.rotator .rot-word'), wi = 0;
  if (words.length > 1 && !reduce()) {
    setInterval(function () {
      if (document.hidden) return;
      var cur = words[wi], next = words[(wi + 1) % words.length];
      cur.classList.remove('is-on'); cur.classList.add('is-out');
      next.classList.remove('is-out'); next.classList.add('is-on');
      setTimeout(function () { cur.classList.remove('is-out'); }, 700);
      wi = (wi + 1) % words.length;
      if (story && wi && Math.random() < 0.5) story.react(['happy', 'playful', 'wink', 'surprised'][wi % 4], 700);
    }, 2400);
  }

  // ------------------------------------------------------------ REC timer (time on the page, like a camera's counter)
  var recEl = $('[data-rec-time]'), recStart = Date.now();
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  if (recEl) setInterval(function () {
    var s = Math.floor((Date.now() - recStart) / 1000);
    recEl.textContent = pad(Math.floor(s / 3600)) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60);
  }, 1000);

  // ------------------------------------------------------------ download excitement
  $$('[data-excite]').forEach(function (btn) {
    var near = btn.closest('#download') ? dl : story;
    function on() { if (near) near.react('excited'); }
    function off() { if (near) near.release(); }
    btn.addEventListener('pointerenter', on); btn.addEventListener('pointerleave', off);
    btn.addEventListener('focus', on); btn.addEventListener('blur', off);
  });

  // ------------------------------------------------------------ small performers: privacy winks, footer blinks
  function whenVisible(node, fn, opts) {
    if (!node || !('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (entries) { entries.forEach(function (e) { fn(e.isIntersecting); }); }, opts || { threshold: 0.35 });
    io.observe(node);
  }
  if (privacyEye) whenVisible($('#privacy-eye'), function (vis) { if (vis && !reduce()) setTimeout(function () { privacyEye.react('wink', 650); }, 900); }, { threshold: 0.6 });
  if (footMascot) whenVisible($('#foot-mascot'), function (vis) { if (vis && !reduce()) setTimeout(function () { footMascot.react('wink', 600); }, 500); }, { threshold: 1 });

  // ------------------------------------------------------------ videos: demos + tutorials from config.videos
  var VIDEOS = (CFG.videos || []).filter(function (v) { return v && v.title; });
  var player = $('#vid-player'), list = $('#vid-list'), topicsBox = $('#vid-topics');
  var modal = $('#vid-modal'), modalPlayer = $('#vid-modal-player');
  var MARK_IMG = 'assets/brand/avatado-mark.svg';
  var vidState = { kind: 'demo', topic: '', current: null };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ytId(src) {
    src = String(src || '').trim();
    var m = /(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/.exec(src);
    if (m) return m[1];
    return /^[\w-]{11}$/.test(src) ? src : null;
  }
  function thumbOf(v, big) {
    if (v.poster) return v.poster;
    var id = ytId(v.src);
    return id ? 'https://i.ytimg.com/vi/' + id + '/' + (big ? 'maxresdefault' : 'mqdefault') + '.jpg' : '';
  }
  function playInto(box, v) {
    track('Video: ' + v.title);
    box.innerHTML = '';
    var id = ytId(v.src), node;
    if (id) {
      node = document.createElement('iframe');
      node.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0&modestbranding=1&playsinline=1';
      node.title = v.title;
      node.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      node.setAttribute('allowfullscreen', '');
      node.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    } else {
      node = document.createElement('video');
      node.src = v.src; node.controls = true; node.autoplay = true; node.playsInline = true;
      if (v.poster) node.poster = v.poster;
    }
    box.appendChild(node);
  }
  // A poster with a play button; the heavy player only loads on click.
  function facade(box, v) {
    box.innerHTML = '';
    if (!v || !v.src) {
      box.innerHTML = '<div class="vid-empty"><img src="' + MARK_IMG + '" alt="" width="530" height="734"><span class="label">' +
        (v ? 'Soon · ' + esc(v.title) : 'Videos coming soon') + '</span></div>';
      return;
    }
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'vid-facade';
    b.setAttribute('aria-label', 'Play video: ' + v.title);
    var th = thumbOf(v, true);
    b.innerHTML = (th ? '<img src="' + esc(th) + '" alt="" loading="lazy" decoding="async">' : '<span class="vid-noposter"><img src="' + MARK_IMG + '" alt=""></span>') +
      '<span class="vid-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8.5 5.8v12.4L18.6 12z"/></svg></span>' +
      '<span class="vid-cap"><b>' + esc(v.title) + '</b>' + (v.duration ? '<em>' + esc(v.duration) + '</em>' : '') + '</span>';
    var img = $('img', b);
    if (img && !v.poster && ytId(v.src)) img.addEventListener('error', function () { img.src = thumbOf(v, false); }, { once: true });
    b.addEventListener('click', function () { playInto(box, v); });
    box.appendChild(b);
  }
  function itemsFor(kind, topic) {
    return VIDEOS.filter(function (v) { return (v.kind || 'demo') === kind && (!topic || v.topic === topic); });
  }
  function renderList() {
    if (!list) return;
    var items = itemsFor(vidState.kind, vidState.topic);
    list.setAttribute('aria-labelledby', 'tab-' + vidState.kind);
    list.innerHTML = items.map(function (v, i) {
      var th = v.src ? thumbOf(v, false) : '';
      var on = v === vidState.current;
      return '<li><button type="button" class="vid-item' + (on ? ' is-on' : '') + '" data-i="' + VIDEOS.indexOf(v) + '"' + (on ? ' aria-current="true"' : '') + (v.src ? '' : ' disabled') + '>' +
        '<span class="vid-thumb">' + (th ? '<img src="' + esc(th) + '" alt="" loading="lazy" decoding="async">' : '<img class="mk" src="' + MARK_IMG + '" alt="">') + (v.duration ? '<em>' + esc(v.duration) + '</em>' : '') + '</span>' +
        '<span class="vid-meta">' + (v.topic && vidState.kind === 'tutorial' ? '<span class="vid-topic">' + esc(v.topic) + '</span>' : '') +
        '<b>' + esc(v.title) + '</b>' + (v.src ? '' : '<span class="vid-soon">Soon</span>') + '</span></button></li>';
    }).join('');
  }
  function renderTopics() {
    if (!topicsBox) return;
    var topics = [];
    itemsFor('tutorial').forEach(function (v) { if (v.topic && topics.indexOf(v.topic) < 0) topics.push(v.topic); });
    topicsBox.hidden = vidState.kind !== 'tutorial' || topics.length < 2;
    topicsBox.innerHTML = [''].concat(topics).map(function (t) {
      return '<button type="button" class="chip" data-topic="' + esc(t) + '" aria-pressed="' + (t === vidState.topic) + '">' + (t ? esc(t) : 'All') + '</button>';
    }).join('');
  }
  function select(v, autoplay) {
    vidState.current = v || null;
    if (!player) return;
    if (v && v.src && autoplay) playInto(player, v); else facade(player, v);
    renderList();
  }
  function setKind(kind, topic) {
    vidState.kind = kind; vidState.topic = topic || '';
    $$('.vid-tabs [role="tab"]').forEach(function (t) {
      var on = t.getAttribute('data-kind') === kind;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
    });
    renderTopics();
    var items = itemsFor(kind, vidState.topic);
    select(items.filter(function (v) { return v.src; })[0] || items[0], false);
  }
  if (player && list) {
    // Hide a tab that has nothing in it.
    $$('.vid-tabs [role="tab"]').forEach(function (t) { if (!itemsFor(t.getAttribute('data-kind')).length) t.hidden = true; });
    var tabs = $$('.vid-tabs [role="tab"]').filter(function (t) { return !t.hidden; });
    if (tabs.length < 2) { var tl = $('.vid-tabs'); if (tl) tl.hidden = true; }
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { setKind(t.getAttribute('data-kind')); });
      t.addEventListener('keydown', function (e) {
        var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!d) return;
        var n = tabs[(i + d + tabs.length) % tabs.length]; n.focus(); n.click();
      });
    });
    list.addEventListener('click', function (e) {
      var b = e.target.closest('.vid-item'); if (!b || b.disabled) return;
      select(VIDEOS[+b.getAttribute('data-i')], true);
    });
    if (topicsBox) topicsBox.addEventListener('click', function (e) {
      var c = e.target.closest('.chip'); if (!c) return;
      setKind('tutorial', c.getAttribute('data-topic'));
    });
    setKind(itemsFor('demo').length ? 'demo' : 'tutorial');
  }
  function goVideos(kind, v) {
    if (kind && kind !== vidState.kind) setKind(kind);
    if (v) select(v, true);
    var sec = $('#videos');
    if (sec) sec.scrollIntoView({ behavior: reduce() ? 'auto' : 'smooth', block: 'start' });
  }
  $$('[data-show-tutorials]').forEach(function (a) {
    a.addEventListener('click', function (e) { if (!itemsFor('tutorial').length) return; e.preventDefault(); goVideos('tutorial'); });
  });

  // "Watch the demo": the first demo with a source plays in a dialog; with none yet, go to the Videos section.
  var firstDemo = VIDEOS.filter(function (v) { return (v.kind || 'demo') === 'demo' && v.src; })[0];
  function closeModal() { if (modal && modal.open) { modal.close(); } }
  if (modal) {
    modal.addEventListener('close', function () { modalPlayer.innerHTML = ''; });
    modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
    var closeBtn = $('.vid-close', modal); if (closeBtn) closeBtn.addEventListener('click', closeModal);
  }
  // With no demo in the list yet, the banner loop itself plays with sound and controls.
  var modalDemo = firstDemo || (hcfg.video ? { title: 'Avatado demo', src: hcfg.video, poster: hcfg.poster } : null);
  $$('[data-play-demo]').forEach(function (b) {
    b.addEventListener('click', function (e) {
      if (!modalDemo) return; // the link scrolls to #videos
      e.preventDefault();
      if (modal && typeof modal.showModal === 'function') {
        if (bannerVideo && !bannerVideo.paused) bannerVideo.pause();
        playInto(modalPlayer, modalDemo); modal.showModal();
        var mv = $('video', modalPlayer); if (mv) mv.muted = false;
      } else if (firstDemo) goVideos('demo', firstDemo);
    });
  });
  if (modal) modal.addEventListener('close', function () {
    var pb = $('.banner-pause');
    if (bannerVideo && !(pb && pb.getAttribute('aria-pressed') === 'true')) { var pr = bannerVideo.play(); if (pr && pr.catch) pr.catch(function () {}); }
  });


  // ------------------------------------------------------------ the cast: one group shot, a group loop, or a lineup of cut-outs
  var cast = CFG.cast || {}, chars = (CFG.characters || []).filter(function (c) { return c && c.image; });
  var castLine = $('#cast-line'), castStage = $('#cast-stage'), castSec = $('[data-cast]');
  if (castLine && cast.video && castStage) {
    var cv = document.createElement('video');
    cv.className = 'cast-video';
    cv.src = cast.video; cv.muted = true; cv.loop = true; cv.playsInline = true; cv.autoplay = !reduce();
    cv.setAttribute('muted', ''); cv.setAttribute('playsinline', ''); cv.setAttribute('aria-label', cast.alt || 'The Avatado characters');
    castStage.innerHTML = '';
    castStage.appendChild(cv);
    castLine = null;
  } else if (castLine && cast.image) {
    castLine.innerHTML = '<img class="cast-group" src="' + esc(cast.image) + '" alt="' + esc(cast.alt || 'The Avatado characters together') + '" loading="lazy" decoding="async">';
  } else if (castLine && chars.length) {
    // The middle character stands in front; the others step back a little on each side.
    var mid = (chars.length - 1) / 2;
    castLine.innerHTML = chars.map(function (c, i) {
      var d = Math.abs(i - mid), s = Math.max(0.6, 1 - d * 0.1), z = 10 - Math.round(d * 2);
      return '<figure class="cast-member" tabindex="0" style="--s:' + s.toFixed(3) + ';--z:' + z + '">' +
        '<img src="' + esc(c.image) + '" alt="' + esc(c.alt || c.name || '') + '" loading="lazy" decoding="async">' +
        (c.name ? '<figcaption><b>' + esc(c.name) + '</b>' + (c.role ? '<span>' + esc(c.role) + '</span>' : '') + '</figcaption>' : '') + '</figure>';
    }).join('');
  } else if (castSec) {
    // Nothing to show yet: the live site hides the section; a local preview marks the empty spot.
    if (LOCAL) { var slot = $('.cast-slot', castSec); if (slot) slot.hidden = false; $$('.cast-sun, .cast-floor', castSec).forEach(function (n) { n.hidden = true; }); }
    else { castSec.hidden = true; $$('a[href="#cast"]').forEach(function (a) { a.closest('li').hidden = true; }); }
    castLine = null;
  }
  // Shrink the lineup until everyone fits across the stage.
  function fitCast() {
    if (!castLine || !castLine.isConnected || !$('.cast-member', castLine)) return;
    castLine.style.setProperty('--fit', 1);
    var avail = castLine.clientWidth, used = 0;
    $$('.cast-member', castLine).forEach(function (m) {
      var cs = getComputedStyle(m);
      used += m.getBoundingClientRect().width + parseFloat(cs.marginLeft) + parseFloat(cs.marginRight);
    });
    if (used > avail && used > 0) castLine.style.setProperty('--fit', (avail / used * 0.98).toFixed(4));
  }
  if (castLine) {
    $$('img', castLine).forEach(function (im) { if (!im.complete) im.addEventListener('load', fitCast); });
    window.addEventListener('resize', fitCast);
    fitCast();
  }

  // ------------------------------------------------------------ studio process art (from the official mark's own geometry)
  var MARK = window.AVATADO_MARK;
  if (MARK) {
    var vb = MARK.viewBox;
    var bodyPath = (/id="av-bodyClip"><path[^>]*\sd="([^"]+)"/.exec(MARK.defs) || [])[1] || '';
    var outer = bodyPath.split('Z')[0] + 'Z';
    var flesh = (/<path fill="url\(#av-gY\)" d="([^"]+)"/.exec(MARK.body) || [])[1] || '';
    var leafD = (/<path fill="url\(#av-gLeaf\)" d="([^"]+)"/.exec(MARK.leaf) || [])[1] || '';
    var lens = '<circle cx="565.07" cy="725.02" r="111.57"/>';
    var arts = {
      sketch: '<g fill="none" stroke="#39403C" stroke-width="3" stroke-linejoin="round" vector-effect="non-scaling-stroke"><path d="' + outer + '"/><path d="' + flesh + '"/><path d="' + leafD + '"/>' + lens + '<circle cx="565.07" cy="725.02" r="72"/></g>' +
        '<g stroke="#C8D0BC" stroke-width="1" vector-effect="non-scaling-stroke"><line x1="298" y1="725" x2="828" y2="725"/><line x1="565" y1="238" x2="565" y2="972"/></g>',
      flat: '<path d="' + outer + '" fill="#4B7225"/><path d="' + flesh + '" fill="#F5C848"/><path d="' + leafD + '" fill="#799A2D"/><circle cx="565.07" cy="725.02" r="111.57" fill="#0B1613"/><circle cx="565.07" cy="725.02" r="72" fill="#1D332E"/><path d="M450 690 Q565 640 680 690 L680 600 L450 600Z" fill="#F5C848" clip-path="url(#av-lidClip)"/>',
      rig: '<path d="' + outer + '" fill="#E8EDDC"/><path d="' + flesh + '" fill="#F1F3E9"/><g stroke="#1A3A1F" stroke-width="2.5" fill="none" vector-effect="non-scaling-stroke"><path d="M563 940 L563 820 L565 725 L600 520 L652 369 L760 300"/><path d="M563 820 L420 800 M563 820 L706 800"/></g>' +
        '<g fill="#BBC645" stroke="#1A3A1F" stroke-width="2" vector-effect="non-scaling-stroke"><circle cx="563" cy="940" r="14"/><circle cx="563" cy="820" r="14"/><circle cx="565" cy="725" r="16"/><circle cx="600" cy="520" r="12"/><circle cx="652" cy="369" r="12"/><circle cx="760" cy="300" r="10"/><circle cx="420" cy="800" r="11"/><circle cx="706" cy="800" r="11"/></g>',
      material: null,
      final: null
    };
    $$('.proc-art').forEach(function (box) {
      var k = box.getAttribute('data-art');
      if (arts[k]) box.innerHTML = '<svg viewBox="' + vb + '" overflow="visible">' + arts[k] + '</svg>';
      else box.innerHTML = '<img src="assets/brand/avatado-mark.svg" alt="" style="width:62%;height:auto' + (k === 'material' ? ';filter:saturate(1.15) contrast(1.05)' : '') + '">';
    });
  }

  // ------------------------------------------------------------ FAQ accordion
  $$('.faq-q').forEach(function (q) {
    q.addEventListener('click', function () {
      var item = q.closest('.faq-item'), open = q.getAttribute('aria-expanded') !== 'true';
      q.setAttribute('aria-expanded', open ? 'true' : 'false');
      item.classList.toggle('is-open', open);
    });
  });

  // ------------------------------------------------------------ analytics: the site's own events for the admin's statistics
  // Umami (cookieless) is loaded only when the admin turned it on; without it these calls do nothing.
  $$('[data-download]').forEach(function (a) {
    a.addEventListener('click', function () { track(CFG.downloadUrl ? 'Download' : 'Download button (no file yet)', { place: placeOf(a) }); });
  });
  $$('[data-play-demo]').forEach(function (a) { a.addEventListener('click', function () { track('Watch demo', { place: placeOf(a) }); }); });
  ['youtube', 'x', 'discord', 'instagram', 'tiktok'].forEach(function (k) {
    $$('[data-' + k + ']').forEach(function (a) { a.addEventListener('click', function () { if (links[k]) track('Open: ' + ({ discord: 'Discord', youtube: 'YouTube', x: 'X', instagram: 'Instagram', tiktok: 'TikTok' })[k]); }); });
  });
  $$('[data-mail]').forEach(function (a) {
    a.addEventListener('click', function () { track(a.classList.contains('btn') && a.closest('#contact') ? 'Request character' : 'Email'); });
  });
  $$('.faq-q').forEach(function (q) {
    q.addEventListener('click', function () { if (q.getAttribute('aria-expanded') === 'true') track('FAQ: ' + q.textContent.trim()); });
  });
  $$('[data-boop]').forEach(function (b) { b.addEventListener('click', function () { track('Boop the mascot'); }); });
  if ('IntersectionObserver' in window) {
    var SEEN = { cast: 'Characters', make: 'Ideas', videos: 'Videos', custom: 'Custom characters', download: 'Download', requirements: 'System requirements', help: 'FAQ' };
    var seenIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { track('Seen: ' + SEEN[e.target.id]); seenIO.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -40% 0px' });
    Object.keys(SEEN).forEach(function (id) { var n = document.getElementById(id); if (n && !n.hidden) seenIO.observe(n); });
  }
  function placeOf(el) {
    var s = el.closest('#header, #mobile-menu, .hero, .hero-banner, #download, .site-footer, section');
    return s ? (s.id || String(s.className).split(' ')[0]) : 'page';
  }
  // Events before the tracker has loaded wait for it (a few seconds at most).
  function track(name, data) {
    name = String(name).slice(0, 50);
    var u = window.umami;
    if (u && typeof u.track === 'function') { try { u.track(name, data); } catch (e) { /* never break the page */ } return; }
    if (!document.querySelector('script[data-avatado-analytics]')) return;
    trackQueue.push([name, data]);
    if (trackQueue.length > 1) return;
    var tries = 0, iv = setInterval(function () {
      tries++;
      if (window.umami && typeof window.umami.track === 'function') {
        clearInterval(iv);
        trackQueue.splice(0).forEach(function (q) { try { window.umami.track(q[0], q[1]); } catch (e) { /* ignore */ } });
      } else if (tries > 40) { clearInterval(iv); trackQueue.length = 0; }
    }, 250);
  }

  // ------------------------------------------------------------ 3D upgrade (only when config.mascot.model is set)
  if (A.upgrade3D) A.upgrade3D();
})();
