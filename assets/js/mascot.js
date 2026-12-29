/*
  Avatado mascot: expression controller + renderers.

  One controller ("performer") per stage. It owns normalised expression channels and blends three layers:
    base      what the page asks for (scroll story, playground, a preset)
    reaction  short-lived overrides (e.g. excited while the Download button is hovered)
    idle      breathing, blinking, pointer gaze
  The blended channels are smoothed and handed to a renderer:
    - the SVG stand-in built from the official mark (default, no WebGL needed)
    - the GLB renderer (assets/js/mascot-gltf.js), loaded only when config.mascot.model is set
  Swapping the renderer never changes the page: every section talks to the controller, not to the art.
*/
(function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var MARK = window.AVATADO_MARK;
  var CFG = (window.AVATADO_CONFIG && window.AVATADO_CONFIG.mascot) || {};
  if (!MARK) return;

  // Geometry of the official mark (viewBox 298 238 530 734).
  var VB = MARK.viewBox.split(/\s+/).map(Number);
  var C = { x: 565.07, y: 725.02 }; // lens centre
  var R = 111.57;                   // lens radius
  var PIVOT = { x: 563, y: 956 };   // bottom of the body: tilt / squash pivot
  var LEAF = { x: 652, y: 369 };    // leaf stem
  var GLINT = { x: 538.8, y: 693.7 };

  var reduceMQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var coarse = window.matchMedia ? window.matchMedia('(pointer: coarse)').matches : false;

  // ---------------------------------------------------------------- channels and expressions
  var CHANNELS = ['smile', 'blink', 'blinkL', 'blinkR', 'eyeWide', 'browRaise', 'browLower', 'lidSlant',
    'mouthOpen', 'cheek', 'tilt', 'lookX', 'lookY', 'squash'];
  // Seconds to reach ~63 % of a new target. Gaze and lids move faster than the head.
  var TAU = { blink: 0.05, blinkL: 0.05, blinkR: 0.05, lookX: 0.09, lookY: 0.09, eyeWide: 0.12 };
  var TAU_DEFAULT = 0.18;
  // Springy channels overshoot a little, so the body feels bouncy instead of tweened. [stiffness, damping]
  var SPRING = { tilt: [130, 13], squash: [260, 14], browRaise: [210, 19] };

  var EXPRESSIONS = {
    neutral: {},
    welcome: { smile: 0.28, browRaise: 0.12 },
    curious: { tilt: 7, lookX: 0.55, lookY: -0.35, lidSlant: 0.55, browRaise: 0.35, browLower: 0.12 },
    happy: { smile: 0.85, cheek: 0.5, browRaise: 0.2, tilt: -3 },
    smile: { smile: 0.85, cheek: 0.5, browRaise: 0.2, tilt: -3 },
    surprised: { eyeWide: 1, browRaise: 1, mouthOpen: 0.7, squash: 1 },
    surprise: { eyeWide: 1, browRaise: 1, mouthOpen: 0.7, squash: 1 },
    playful: { smile: 0.55, tilt: -7, lookX: -0.5, lookY: 0.12, lidSlant: -0.45, browLower: 0.18 },
    confident: { smile: 0.42, browLower: 0.48, tilt: 3, lookX: 0.08 },
    wink: { blinkL: 1, smile: 0.6, cheek: 0.4, tilt: -5 },
    excited: { eyeWide: 0.55, browRaise: 0.85, smile: 0.7, squash: 0.6 },
    relaxed: { smile: 0.2, browLower: 0.22, tilt: -2 }
  };

  var BOOP_FACES = ['surprised', 'happy', 'wink', 'playful', 'excited', 'confident'];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function mix(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function blank() { var o = {}; for (var i = 0; i < CHANNELS.length; i++) o[CHANNELS[i]] = 0; return o; }
  function resolve(expr, k) {
    var src = typeof expr === 'string' ? (EXPRESSIONS[expr] || {}) : (expr || {});
    var o = blank();
    k = k == null ? 1 : k;
    for (var key in src) if (key in o) o[key] = src[key] * k;
    return o;
  }
  // Blend two expressions (names or channel objects).
  function mixExpr(a, b, t) {
    var A = resolve(a), B = resolve(b), o = blank();
    for (var i = 0; i < CHANNELS.length; i++) { var c = CHANNELS[i]; o[c] = mix(A[c], B[c], t); }
    return o;
  }

  // ---------------------------------------------------------------- shared SVG defs (gradients, clips) - injected once
  var defsReady = false, contour = [];
  function ensureDefs() {
    if (defsReady) return;
    defsReady = true;
    var host = document.createElementNS(NS, 'svg');
    host.setAttribute('aria-hidden', 'true');
    host.setAttribute('focusable', 'false');
    host.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
    host.innerHTML = '<defs>' + MARK.defs +
      '<clipPath id="av-lidClip"><circle cx="' + C.x + '" cy="' + C.y + '" r="' + (R + 1.5) + '"/></clipPath>' +
      '<linearGradient id="av-lidUp" gradientUnits="userSpaceOnUse" x1="0" y1="' + (C.y - R) + '" x2="0" y2="' + (C.y + R * 0.2) + '">' +
      '<stop offset="0" stop-color="#f6c848"/><stop offset="0.85" stop-color="#f4c545"/><stop offset="1" stop-color="#ecbc40"/></linearGradient>' +
      '<linearGradient id="av-lidLo" gradientUnits="userSpaceOnUse" x1="0" y1="' + (C.y + R) + '" x2="0" y2="' + (C.y - R * 0.1) + '">' +
      '<stop offset="0" stop-color="#f5c848"/><stop offset="1" stop-color="#efc043"/></linearGradient>' +
      '</defs>';
    document.body.appendChild(host);

    // Sample the outer silhouette once for the tracking contour.
    var m = /id="av-bodyClip"><path[^>]*\sd="([^"]+)"/.exec(MARK.defs);
    if (m) {
      var outer = m[1].split('Z')[0] + 'Z';
      var p = document.createElementNS(NS, 'path');
      p.setAttribute('d', outer);
      host.appendChild(p);
      try {
        var len = p.getTotalLength(), n = 16;
        for (var i = 0; i < n; i++) { var pt = p.getPointAtLength(len * (i + 0.5) / n); contour.push({ x: pt.x, y: pt.y }); }
      } catch (e) { /* no contour, no problem */ }
      host.removeChild(p);
    }
  }

  function el(name, attrs, parent) {
    var n = document.createElementNS(NS, name);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }

  // ---------------------------------------------------------------- SVG renderer (stand-in from the official mark)
  function SvgRenderer(host, opts) {
    ensureDefs();
    var svg = el('svg', { viewBox: MARK.viewBox, class: 'pf-svg', 'aria-hidden': 'true', focusable: 'false', overflow: 'visible' });
    var root = el('g', { class: 'pf-root' }, svg);
    var breathe = el('g', {}, root);
    var body = el('g', { 'clip-path': 'url(#av-bodyClip)' }, breathe);
    body.innerHTML = MARK.body;

    var eye = el('g', { class: 'pf-eye' }, breathe);
    // Lens barrel (fixed) + iris (moves with gaze) + pupil (moves a little more) + glint (moves less).
    el('circle', { cx: C.x, cy: C.y, r: R, fill: '#0e1715' }, eye);
    el('circle', { cx: C.x, cy: C.y, r: 97.9, fill: 'url(#av-gGrey)' }, eye);
    el('circle', { cx: C.x, cy: C.y, r: 97.9, fill: 'url(#av-gGreyO)' }, eye);
    el('circle', { cx: C.x, cy: C.y, r: 96.7, fill: 'none', stroke: 'url(#av-gRimO)', 'stroke-width': 1.4 }, eye);
    var iris = el('g', {}, eye);
    el('circle', { cx: C.x, cy: C.y, r: 75.8, fill: '#0d1a17' }, iris);
    el('circle', { cx: C.x, cy: C.y, r: 72, fill: 'url(#av-gInner)' }, iris);
    el('circle', { cx: C.x, cy: C.y, r: 72, fill: 'url(#av-gInnerO)' }, iris);
    el('circle', { cx: C.x, cy: C.y, r: 77.1, fill: 'none', stroke: 'url(#av-gRimI)', 'stroke-width': 1.4 }, iris);
    var pupil = el('circle', { cx: C.x, cy: C.y, r: 46.6, fill: '#0b1613' }, eye);
    var glint = el('circle', { cx: GLINT.x, cy: GLINT.y, r: 16.4, fill: '#c0c2be' }, eye);
    var lids = el('g', { 'clip-path': 'url(#av-lidClip)' }, eye);
    var lidLo = el('path', { fill: 'url(#av-lidLo)', stroke: '#0e1715', 'stroke-width': 3.5, 'stroke-opacity': 0.55, 'stroke-linejoin': 'round' }, lids);
    var lidUp = el('path', { fill: 'url(#av-lidUp)', stroke: '#0e1715', 'stroke-width': 6, 'stroke-linejoin': 'round' }, lids);

    var leaf = el('g', {}, breathe);
    leaf.innerHTML = MARK.leaf;

    // Tracking overlay (same coordinate space, so it follows every transform of the art).
    var track = el('g', { class: 'pf-track' }, breathe);
    var trackBody = el('g', {}, track);
    var contourLine = el('polygon', { class: 'pf-track-line', points: contour.map(function (p) { return p.x + ',' + p.y; }).join(' ') }, trackBody);
    contour.forEach(function (p) { el('circle', { class: 'pf-track-pt pf-track-pt--minor', cx: p.x, cy: p.y, r: 4 }, trackBody); });
    var trackEye = el('g', {}, eye);
    trackEye.setAttribute('class', 'pf-track');
    var eyeLine = el('polyline', { class: 'pf-track-line pf-track-line--strong' }, trackEye);
    var eyePts = [];
    for (var i = 0; i < 6; i++) eyePts.push(el('circle', { class: 'pf-track-pt', r: 6 }, trackEye));
    var pupilPt = el('circle', { class: 'pf-track-pt pf-track-pt--key', r: 7.5 }, trackEye);
    var leafPt = el('circle', { class: 'pf-track-pt', cx: 812, cy: 253, r: 6 }, leaf);
    leafPt.setAttribute('class', 'pf-track pf-track-pt');
    void contourLine;

    host.appendChild(svg);
    this.svg = svg;
    this.kind = 'svg';

    this.apply = function (ch, idle) {
      var blinkAll = clamp(Math.max(ch.blink, ch.blinkL, ch.blinkR), 0, 1);
      var smile = clamp(ch.smile, 0, 1), wide = clamp(ch.eyeWide, 0, 1);
      var raise = clamp(ch.browRaise, 0, 1), lower = clamp(ch.browLower, 0, 1);

      // Body: tilt, squash and stretch, breathing.
      var sy = 1 + 0.045 * ch.squash - 0.014 * smile + idle.breath * 0.009 + 0.008 * raise;
      var sx = 1 - 0.024 * ch.squash + 0.01 * smile - idle.breath * 0.003;
      root.setAttribute('transform', 'translate(' + PIVOT.x + ' ' + PIVOT.y + ') rotate(' + ch.tilt.toFixed(3) + ') scale(' +
        sx.toFixed(4) + ' ' + sy.toFixed(4) + ') translate(' + (-PIVOT.x) + ' ' + (-PIVOT.y) + ')');

      // Eye lifts with the brows.
      eye.setAttribute('transform', 'translate(0 ' + (-9 * raise + 4 * lower).toFixed(2) + ')');

      var lx = clamp(ch.lookX, -1, 1), ly = clamp(ch.lookY, -1, 1);
      iris.setAttribute('transform', 'translate(' + (lx * 15).toFixed(2) + ' ' + (ly * 12).toFixed(2) + ')');
      var ps = 1 - 0.24 * wide + 0.05 * smile;
      pupil.setAttribute('transform', 'translate(' + (C.x + lx * 19).toFixed(2) + ' ' + (C.y + ly * 15).toFixed(2) + ') scale(' + ps.toFixed(3) + ') translate(' + (-C.x) + ' ' + (-C.y) + ')');
      glint.setAttribute('transform', 'translate(' + (lx * 7).toFixed(2) + ' ' + (ly * 6).toFixed(2) + ')');

      // Lids: upper closes from above, lower rises (and arches) with a smile; both meet when the eye closes.
      var u0 = clamp(0.07 + 0.42 * lower + 0.18 * Math.abs(ch.lidSlant) + 0.1 * smile - 0.08 * wide - 0.04 * raise, 0, 1);
      var u = u0 + (1 - u0) * blinkAll;
      var l0 = clamp(0.62 * smile + 0.12 * ch.cheek, 0, 1);
      var l = l0 + (1 - l0) * blinkAll;
      var yMeet = C.y + 0.12 * R;
      var dClosed = (0.22 - 0.9 * smile * smile) * R; // relaxed closed eye curves down, a smiling one arches up
      lidLo.setAttribute('stroke-opacity', (0.55 * (1 - blinkAll)).toFixed(2));
      var yU = mix(C.y - R - 8, yMeet, u), dU = mix(0.1 * R, dClosed, blinkAll);
      var yL = mix(C.y + R + 8, yMeet, l), dL = mix(mix(0, -0.5 * R, smile), dClosed, blinkAll);
      var slant = ch.lidSlant * 0.32 * R * (1 - blinkAll);
      var x0 = C.x - R - 14, x1 = C.x + R + 14;
      var uL = yU - dU + slant, uR = yU - dU - slant, uC = yU + dU;
      var lL = yL - dL, lR = yL - dL, lC = yL + dL;
      lidUp.setAttribute('d', 'M' + x0 + ' ' + (C.y - R - 60) + 'H' + x1 + 'V' + uR.toFixed(2) + 'Q' + C.x + ' ' + uC.toFixed(2) + ' ' + x0 + ' ' + uL.toFixed(2) + 'Z');
      lidLo.setAttribute('d', 'M' + x0 + ' ' + (C.y + R + 60) + 'H' + x1 + 'V' + lR.toFixed(2) + 'Q' + C.x + ' ' + lC.toFixed(2) + ' ' + x0 + ' ' + lL.toFixed(2) + 'Z');

      // Leaf: its angle comes from the performer's own soft spring (idle.leafAngle).
      leaf.setAttribute('transform', 'rotate(' + idle.leafAngle.toFixed(2) + ' ' + LEAF.x + ' ' + LEAF.y + ')');

      // Tracking points sit on the visible eye opening (the lids clipped to the lens).
      if (idle.track > 0.01) {
        var pts = [], xs = [-0.62, 0, 0.62];
        for (var j = 0; j < 3; j++) {
          var x = C.x + xs[j] * R, t = (x - x0) / (x1 - x0);
          var yu = (1 - t) * (1 - t) * uL + 2 * (1 - t) * t * uC + t * t * uR;
          var yl = (1 - t) * (1 - t) * lL + 2 * (1 - t) * t * lC + t * t * lR;
          var half = Math.sqrt(Math.max(0, R * R - (x - C.x) * (x - C.x)));
          yu = Math.max(yu, C.y - half + 5); yl = Math.min(yl, C.y + half - 5);
          if (yl < yu) { var mid = (yu + yl) / 2; yu = yl = mid; }
          pts[j] = { x: x, y: yu }; pts[5 - j] = { x: x, y: yl };
        }
        for (var k = 0; k < 6; k++) { eyePts[k].setAttribute('cx', pts[k].x.toFixed(1)); eyePts[k].setAttribute('cy', pts[k].y.toFixed(1)); }
        eyeLine.setAttribute('points', pts.concat([pts[0]]).map(function (p) { return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' '));
        pupilPt.setAttribute('cx', (C.x + lx * 19).toFixed(1)); pupilPt.setAttribute('cy', (C.y + ly * 15).toFixed(1));
        pupilPt.style.opacity = (1 - blinkAll * 0.9).toFixed(2);
      }
      svg.style.setProperty('--track', idle.track.toFixed(3));
    };

    // Screen position of the eye (for pointer gaze).
    this.eyeScreen = function () {
      var r = svg.getBoundingClientRect();
      if (!r.width) return null;
      return { x: r.left + (C.x - VB[0]) / VB[2] * r.width, y: r.top + (C.y - VB[1]) / VB[3] * r.height, w: r.width };
    };
    this.destroy = function () { if (svg.parentNode) svg.parentNode.removeChild(svg); };
  }

  // ---------------------------------------------------------------- image renderer (pre-rendered official character)
  // config.mascot.poster = default image; config.mascot.expressions = { smile: 'url', surprised: 'url', blink: 'url', ... }
  // Picks the closest pre-rendered expression and cross-fades; tilt, squash and breathing move the whole image.
  function ImageRenderer(host, cfg) {
    var wrap = document.createElement('div');
    wrap.className = 'pf-img';
    var imgs = {};
    function add(name, src) {
      var im = document.createElement('img');
      im.src = src; im.alt = ''; im.decoding = 'async'; im.draggable = false;
      im.setAttribute('data-expr', name);
      wrap.appendChild(im); imgs[name] = im;
    }
    add('neutral', cfg.poster);
    var ex = cfg.expressions || {};
    Object.keys(ex).forEach(function (k) { if (ex[k] && k !== 'neutral') add(k, ex[k]); });
    host.appendChild(wrap);
    var shown = null;
    function show(name) {
      if (name === shown) return;
      if (shown && imgs[shown]) imgs[shown].classList.remove('is-on');
      imgs[name].classList.add('is-on'); shown = name;
    }
    show('neutral');
    this.kind = 'image';
    this.apply = function (ch, idle) {
      var blink = Math.max(ch.blink, ch.blinkL, ch.blinkR);
      var best = 'neutral', bestD = Infinity;
      if (blink > 0.6 && imgs.blink) best = 'blink';
      else Object.keys(imgs).forEach(function (k) {
        if (k === 'blink') return;
        var e = resolve(k), d = 0;
        for (var i = 0; i < CHANNELS.length; i++) { var c = CHANNELS[i]; if (c === 'tilt' || c === 'lookX' || c === 'lookY') continue; d += (ch[c] - e[c]) * (ch[c] - e[c]); }
        if (d < bestD) { bestD = d; best = k; }
      });
      show(best);
      var sy = 1 + 0.04 * ch.squash + idle.breath * 0.008, sx = 1 - 0.02 * ch.squash;
      wrap.style.transform = 'translateX(' + (ch.lookX * 6).toFixed(1) + 'px) rotate(' + ch.tilt.toFixed(2) + 'deg) scale(' + sx.toFixed(4) + ',' + sy.toFixed(4) + ')';
    };
    this.eyeScreen = function () { var r = wrap.getBoundingClientRect(); return r.width ? { x: r.left + r.width / 2, y: r.top + r.height * 0.35, w: r.width } : null; };
    this.destroy = function () { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); };
  }

  // ---------------------------------------------------------------- performer (controller)
  var performers = [];
  var pointer = { x: 0, y: 0, active: false, last: 0 };

  function Performer(stage, opts) {
    opts = opts || {};
    var self = this;
    this.stage = stage;
    this.opts = opts;
    this.cur = blank();
    this.vel = blank();
    this.base = resolve(opts.expression || 'welcome');
    this.reaction = null;          // { target, w, goal, until }
    this.pointerInfluence = opts.pointer === false ? 0 : (opts.pointerInfluence != null ? opts.pointerInfluence : 1);
    this.track = 0; this.trackGoal = opts.track ? 1 : 0;
    this.visible = false;
    this.idleBlink = 0; this.nextBlink = 1.2 + Math.random() * 2; this.blinkT = -1; this.doubleBlink = false;
    this.leafA = 0; this.leafV = 0; this.prevTiltV = 0; this.prevSquashV = 0; this.leafPhase = Math.random() * 6;
    var host = stage.querySelector('.pf-host') || stage;
    // Full stages show the official character once its image is configured; crops (eye close-ups) keep the mark.
    this.fullStage = stage.hasAttribute('data-mascot-3d');
    this.renderer = this.fullStage && CFG.poster ? new ImageRenderer(host, CFG) : new SvgRenderer(host, opts);
    this.listeners = [];
    stage.classList.add('is-live');

    if ('IntersectionObserver' in window) {
      this.io = new IntersectionObserver(function (entries) {
        self.visible = entries[entries.length - 1].isIntersecting;
        if (self.visible) wake();
      }, { rootMargin: '120px 0px' });
      this.io.observe(stage);
    } else this.visible = true;

    performers.push(this);
    this.applyNow();
  }

  Performer.prototype = {
    // Base expression: a name, a channel object, or an already-blended channel object.
    set: function (expr, intensity) { this.base = resolve(expr, intensity); wake(); if (reduceMQ.matches) this.applyNow(); return this; },
    setChannels: function (obj) { this.base = resolve(obj, 1); wake(); if (reduceMQ.matches) this.applyNow(); return this; },
    // Temporary override, e.g. react('excited'); release() blends back.
    react: function (expr, ms) {
      this.reaction = { target: resolve(expr), w: this.reaction ? this.reaction.w : 0, goal: 1, until: ms ? now() + ms / 1000 : Infinity };
      wake(); return this;
    },
    release: function () { if (this.reaction) this.reaction.goal = 0; wake(); return this; },
    setTracking: function (v) { this.trackGoal = clamp(v, 0, 1); wake(); if (reduceMQ.matches) { this.track = this.trackGoal; this.applyNow(); } return this; },
    setPointerInfluence: function (v) { this.pointerInfluence = clamp(v, 0, 1); return this; },
    on: function (fn) { this.listeners.push(fn); return this; },
    values: function () { return this.cur; },

    targets: function () {
      var t = blank(), b = this.base, r = this.reaction;
      for (var i = 0; i < CHANNELS.length; i++) {
        var c = CHANNELS[i];
        t[c] = r && r.w > 0 ? mix(b[c], r.target[c], smooth(r.w)) : b[c];
      }
      // Pointer gaze overrides the scripted gaze by its influence.
      if (this.pointerInfluence > 0 && pointer.active && !coarse) {
        var e = this.renderer.eyeScreen && this.renderer.eyeScreen();
        if (e) {
          var reach = Math.max(260, e.w * 1.4);
          var gx = clamp((pointer.x - e.x) / reach, -1, 1), gy = clamp((pointer.y - e.y) / reach, -1, 1);
          var w = this.pointerInfluence * clamp(1 - (now() - pointer.last - 4) / 2, 0, 1);
          t.lookX = mix(t.lookX, gx, w); t.lookY = mix(t.lookY, gy, w);
          t.tilt += gx * 2.2 * w;
        }
      }
      return t;
    },

    step: function (dt, time) {
      // reaction weight
      var r = this.reaction;
      if (r) {
        if (time > r.until) r.goal = 0;
        r.w = clamp(r.w + (r.goal ? 1 : -1) * dt / (r.goal ? 0.35 : 0.6), 0, 1);
        if (!r.goal && r.w <= 0) this.reaction = null;
      }
      // idle blink
      if (this.opts.idle !== false) {
        this.nextBlink -= dt;
        if (this.nextBlink <= 0 && this.blinkT < 0) { this.blinkT = 0; this.doubleBlink = Math.random() < 0.18; }
        if (this.blinkT >= 0) {
          this.blinkT += dt;
          var bt = this.blinkT;
          this.idleBlink = bt < 0.07 ? bt / 0.07 : bt < 0.11 ? 1 : bt < 0.23 ? 1 - (bt - 0.11) / 0.12 : 0;
          if (bt >= 0.23) {
            if (this.doubleBlink) { this.blinkT = -1; this.doubleBlink = false; this.nextBlink = 0.12; }
            else { this.blinkT = -1; this.nextBlink = 2.4 + Math.random() * 3.6; }
          }
        }
      }
      var t = this.targets(), cur = this.cur, vel = this.vel;
      for (var i = 0; i < CHANNELS.length; i++) {
        var c = CHANNELS[i], sp = SPRING[c];
        if (sp) {
          // semi-implicit damped spring, sub-stepped for stability
          for (var s = 0; s < 2; s++) {
            var h = dt / 2;
            vel[c] += (sp[0] * (t[c] - cur[c]) - sp[1] * vel[c]) * h;
            cur[c] += vel[c] * h;
          }
        } else {
          cur[c] += (t[c] - cur[c]) * (1 - Math.exp(-dt / (TAU[c] || TAU_DEFAULT)));
        }
      }
      this.track += (this.trackGoal - this.track) * (1 - Math.exp(-dt / 0.22));
      this.stepLeaf(dt, time);
      this.render(time);
      var settled = Math.abs(this.track - this.trackGoal) < 0.002;
      for (var j = 0; j < CHANNELS.length && settled; j++) if (Math.abs(t[CHANNELS[j]] - cur[CHANNELS[j]]) > 0.002 || Math.abs(vel[CHANNELS[j]]) > 0.01) settled = false;
      return settled;
    },

    // A poke: squish, bounce back, then pull a random face.
    boop: function () {
      if (reduceMQ.matches) { this.react(BOOP_FACES[Math.floor(Math.random() * BOOP_FACES.length)], 900); this.applyNow(); return this; }
      this.vel.squash -= 16; this.vel.tilt += (Math.random() - 0.5) * 60;
      this.idleBlink = 1; this.blinkT = 0.07;
      var face = BOOP_FACES[(this.boops = ((this.boops || 0) + 1)) % BOOP_FACES.length];
      this.react(face, 1100);
      return this;
    },

    // The leaf hangs on its own soft, under-damped spring: it sways in the air, perks up with the brows,
    // lags behind the body when it tilts or squashes, and wobbles back into place.
    leafGoal: function (time, idleOn) {
      var c = this.cur, sway = 0;
      if (idleOn) {
        var tt = time + this.leafPhase;
        sway = 2.4 * Math.sin(tt * Math.PI * 2 / 5.6) + 0.7 * Math.sin(tt * Math.PI * 2 / 2.1 + 0.8) + 0.25 * Math.sin(tt * Math.PI * 2 / 0.9 + 2.1);
      }
      return sway - 8 * clamp(c.browRaise, 0, 1) + 3.5 * clamp(c.browLower, 0, 1) - 2.5 * c.squash - 1.5 * clamp(c.smile, 0, 1);
    },
    stepLeaf: function (dt, time) {
      var idleOn = this.opts.idle !== false && !reduceMQ.matches;
      var goal = this.leafGoal(time, idleOn);
      // Inertia: a sudden change in the body's motion throws the leaf the other way.
      var dTilt = this.vel.tilt - this.prevTiltV, dSquash = this.vel.squash - this.prevSquashV;
      this.prevTiltV = this.vel.tilt; this.prevSquashV = this.vel.squash;
      this.leafV += -0.55 * dTilt - 2.6 * dSquash;
      var K = 40, D = 3.1; // soft (about 1 Hz) and springy (damping ratio about 0.25)
      for (var s = 0; s < 3; s++) {
        var h = dt / 3;
        this.leafV += (K * (goal - this.leafA) - D * this.leafV) * h;
        this.leafA += this.leafV * h;
      }
      this.leafA = clamp(this.leafA, -24, 24);
    },

    render: function (time) {
      var idleOn = this.opts.idle !== false && !reduceMQ.matches;
      var ch = this.cur;
      if (idleOn && this.idleBlink > 0) { ch = Object.assign({}, ch); ch.blink = Math.max(ch.blink, this.idleBlink); }
      var idle = {
        breath: idleOn ? Math.sin(time * Math.PI * 2 / 4.2) : 0,
        leafAngle: this.leafA,
        track: this.track
      };
      this.renderer.apply(ch, idle);
      for (var k = 0; k < this.listeners.length; k++) this.listeners[k](ch, this.track);
    },

    applyNow: function () {
      var t = this.targets();
      for (var i = 0; i < CHANNELS.length; i++) { this.cur[CHANNELS[i]] = t[CHANNELS[i]]; this.vel[CHANNELS[i]] = 0; }
      this.track = this.trackGoal;
      this.leafA = this.leafGoal(0, false); this.leafV = 0; this.prevTiltV = 0; this.prevSquashV = 0;
      this.render(0);
    },

    // Replace the SVG stand-in with another renderer (the GLB one). Same channels, same API.
    useRenderer: function (r) {
      var old = this.renderer;
      this.renderer = r;
      this.stage.classList.add('is-3d');
      if (old && old.destroy && old !== r) old.destroy();
      this.applyNow();
    }
  };

  // ---------------------------------------------------------------- ticker: runs only while a performer is visible
  var running = false, lastT = 0, t0 = 0;
  function now() { return (window.performance ? performance.now() : Date.now()) / 1000; }
  function wake() {
    if (running || document.hidden || reduceMQ.matches) return;
    running = true; lastT = now(); requestAnimationFrame(tick);
  }
  function tick() {
    if (document.hidden) { running = false; return; }
    var t = now(), dt = Math.min(0.05, t - lastT); lastT = t;
    var anyVisible = false;
    for (var i = 0; i < performers.length; i++) {
      var p = performers[i];
      if (!p.visible) continue;
      anyVisible = true;
      p.step(dt, t - t0);
    }
    if (anyVisible && !reduceMQ.matches) requestAnimationFrame(tick);
    else running = false;
  }
  t0 = now();
  document.addEventListener('visibilitychange', function () { if (!document.hidden) wake(); });
  if (reduceMQ.addEventListener) reduceMQ.addEventListener('change', function () {
    performers.forEach(function (p) { p.applyNow(); }); wake();
  });
  window.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.active = true; pointer.last = now(); wake();
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', function () { pointer.active = false; });

  // ---------------------------------------------------------------- optional 3D upgrade
  function maybeUpgrade() {
    if (!CFG.model || !performers.length) return;
    var hasWebGL = false;
    try { var c = document.createElement('canvas'); hasWebGL = !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) {}
    if (!hasWebGL) return;
    var url = new URL('assets/js/mascot-gltf.js', document.baseURI).href;
    var start = function () {
      import(url).then(function (mod) { return mod.upgrade(performers, CFG); })
        .catch(function (err) { if (window.console) console.warn('[avatado] 3D mascot not loaded, keeping the stand-in:', err); });
    };
    if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 2500 }); else setTimeout(start, 1200);
  }

  window.Avatado = window.Avatado || {};
  window.Avatado.CHANNELS = CHANNELS;
  window.Avatado.EXPRESSIONS = EXPRESSIONS;
  window.Avatado.mixExpr = mixExpr;
  window.Avatado.resolve = resolve;
  window.Avatado.performers = performers;
  window.Avatado.reducedMotion = function () { return reduceMQ.matches; };
  window.Avatado.createPerformer = function (stage, opts) { var p = new Performer(stage, opts); wake(); return p; };
  window.Avatado.upgrade3D = maybeUpgrade;
  window.Avatado.geometry = { C: C, R: R, VB: VB };
})();
