// 3D layer shared by the home page and the case-study pages.
// Home page: a scroll-driven flight through a node graph, a hero window that tilts toward
// the pointer, and project cards that tilt on hover. Case-study pages: the same graph, dimmer
// and slower, behind the text, with no motion on the content itself.
// Progressive enhancement: without this file the pages are the plain layout. It starts
// switched off for prefers-reduced-motion, and the toggle remembers a choice across pages.
(function(){
  var root = document.documentElement;
  function ready(){ root.classList.remove('fx-pending'); }
  var canvas = document.createElement('canvas');
  var ctx = canvas.getContext ? canvas.getContext('2d') : null;
  if(!ctx || !window.requestAnimationFrame || !document.body){ ready(); return; }
  canvas.id = 'scene'; canvas.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(canvas, document.body.firstChild);

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var saved = null;
  try{ saved = window.localStorage.getItem('fx3d'); }catch(e){}
  var on = saved ? saved === 'on' : !reduce;

  var hero = document.querySelector('.hero');
  var grid = document.getElementById('projectGrid');
  var home = !!(hero && grid);
  root.classList.add(home ? 'fx-home' : 'fx-read');

  // ---------- hero window (home page only) ----------
  var win = null;
  if(home){
    var heroWrap = hero.querySelector('.wrap');
    win = document.createElement('div'); win.className = 'win3d';
    var glass = document.createElement('div'); glass.className = 'win3d-glass';
    var bar = document.createElement('div'); bar.className = 'win3d-bar mono'; bar.setAttribute('aria-hidden', 'true');
    bar.innerHTML = '<i></i><i></i><i></i><span>pobriendev: ~</span>';
    var inner = document.createElement('div'); inner.className = 'win3d-inner';
    var glare = document.createElement('div'); glare.className = 'win3d-glare';
    while(heroWrap.firstChild){ inner.appendChild(heroWrap.firstChild); }
    win.appendChild(glass); win.appendChild(bar); win.appendChild(inner); win.appendChild(glare);
    heroWrap.appendChild(win);
    var hint = document.createElement('div'); hint.className = 'fx-hint mono'; hint.setAttribute('aria-hidden', 'true');
    hint.innerHTML = 'hover the window &middot; <b>scroll to fly in</b>';
    heroWrap.appendChild(hint);
  }

  // ---------- toggle ----------
  var btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'fx-toggle mono';
  document.body.appendChild(btn);
  function label(){ btn.textContent = on ? '3D: on' : '3D: off'; btn.setAttribute('aria-pressed', String(on)); }

  // ---------- scene data ----------
  var seed = 20261203;
  function rnd(){ seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  var DEPTH = 5600, NEAR = 30, FAR = 3400;
  var small = window.innerWidth < 700;
  var SCROLL = home ? 1.55 : 0.22;      // how far the camera moves per pixel scrolled
  var DRIFT = home ? 14 : 7;            // idle forward speed
  var LOOK = home ? 1 : 0.15;           // how much the pointer turns the camera
  var NC = home ? (small ? 22 : 52) : (small ? 16 : 34);
  var clusters = [], nodes = [], edges = [], links = [];
  (function build(){
    for(var i = 0; i < NC; i++){
      var ang = rnd() * Math.PI * 2, rad = 280 + rnd() * 900;
      var c = { z: (i / NC) * DEPTH + rnd() * 100, x: Math.cos(ang) * rad * 1.3, y: Math.sin(ang) * rad * 0.74, teal: rnd() < 0.3, rel: 0 };
      clusters.push(c);
      var hub = { c: c, x: c.x, y: c.y, dz: 0, r: 5.2, hub: true, ph: rnd() * 6.28 };
      nodes.push(hub);
      var n = 5 + Math.floor(rnd() * 6), sats = [];
      for(var k = 0; k < n; k++){
        var a = rnd() * 6.28, b = (rnd() - 0.5) * 3.14, d = 80 + rnd() * 150;
        var s = { c: c, x: c.x + Math.cos(a) * Math.cos(b) * d, y: c.y + Math.sin(b) * d * 0.8, dz: Math.sin(a) * Math.cos(b) * d, r: 1.5 + rnd() * 1.5, hub: false, ph: rnd() * 6.28 };
        nodes.push(s); sats.push(s); edges.push([hub, s]);
      }
      for(var q = 0; q < n / 3; q++){
        var p1 = sats[Math.floor(rnd() * n)], p2 = sats[Math.floor(rnd() * n)];
        if(p1 !== p2){ edges.push([p1, p2]); }
      }
      c.hub = hub;
    }
    for(var j = 0; j < NC; j++){
      links.push([clusters[j].hub, clusters[(j + 1) % NC].hub]);
      if(rnd() < 0.45){ links.push([clusters[j].hub, clusters[(j + 2) % NC].hub]); }
    }
    // loose dust for depth cues, including near the axis
    var ND = (small ? 60 : 200) * (home ? 1 : 0.6);
    for(var m = 0; m < ND; m++){
      var da = rnd() * 6.28, dr = 60 + rnd() * 1300;
      var dc = { z: rnd() * DEPTH, x: 0, y: 0, teal: rnd() < 0.5, rel: 0 };
      clusters.push(dc);
      nodes.push({ c: dc, x: Math.cos(da) * dr * 1.3, y: Math.sin(da) * dr * 0.8, dz: 0, r: 0.9 + rnd() * 0.9, hub: false, dust: true, ph: rnd() * 6.28 });
    }
  })();
  var pulses = [];
  for(var pi = 0; pi < (home ? (small ? 8 : 18) : 6); pi++){ pulses.push({ e: Math.floor(rnd() * edges.length), t: rnd(), v: 0.25 + rnd() * 0.5 }); }

  // glow sprites
  function sprite(r, g, b){
    var s = document.createElement('canvas'); s.width = s.height = 96;
    var c = s.getContext('2d'), gr = c.createRadialGradient(48, 48, 0, 48, 48, 48);
    gr.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',0.95)');
    gr.addColorStop(0.16, 'rgba(' + r + ',' + g + ',' + b + ',0.55)');
    gr.addColorStop(0.45, 'rgba(' + r + ',' + g + ',' + b + ',0.13)');
    gr.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
    c.fillStyle = gr; c.fillRect(0, 0, 96, 96);
    return s;
  }
  var AMBER = [232, 163, 61], TEAL = [92, 196, 207];
  var sprA = sprite(232, 163, 61), sprT = sprite(92, 196, 207);

  // ---------- state ----------
  var W = 0, H = 0, DPR = 1, F = 600;
  var camZ = 0, kick = 0, drift = 0, tint = 0, tintT = 0;
  var yaw = 0, pitch = 0, mx = -1, my = -1, pointerSeen = false, fine = false;
  var overHero = false, hoverCard = null;
  var wrx = 16, wry = -10, wz = -260;          // hero window swoops in from here
  var trx = 0, tryy = 0, heroMoving = true;    // target tilt, set by the pointer
  var tilts = [];                              // cards that are tilted or settling back
  var running = false, raf = 0, last = 0, heroEnd = 0;

  function resize(){
    DPR = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    F = Math.max(W, H) * 0.62;
    heroEnd = hero ? hero.offsetTop + hero.offsetHeight : 0;
  }
  function clamp(v, a, b){ return v < a ? a : v > b ? b : v; }

  // ---------- drawing ----------
  function project(n, cy, sy, cp, sp){
    var z0 = n.c.rel + n.dz;
    if(z0 < NEAR || z0 > FAR){ n.v = false; return; }
    var x1 = n.x * cy + z0 * sy, z1 = -n.x * sy + z0 * cy;
    var y1 = n.y * cp - z1 * sp, z2 = n.y * sp + z1 * cp;
    if(z2 < NEAR){ n.v = false; return; }
    var k = F / z2;
    n.sx = W / 2 + x1 * k; n.sy = H / 2 + y1 * k; n.k = k;
    var a = 1 - z2 / FAR; a = Math.pow(a, 1.45) * (z2 < 200 ? (z2 - NEAR) / 170 : 1);
    n.a = a; n.v = a > 0.01 && n.sx > -200 && n.sx < W + 200 && n.sy > -200 && n.sy < H + 200;
  }
  function rgb(n){ return (n.c.teal || tint > 0.6) ? TEAL : AMBER; }
  function draw(time, dt){
    var target = window.scrollY * SCROLL + drift + kick;
    camZ += (target - camZ) * Math.min(1, dt * 14);   // follow the scroll closely; a loose follow reads as lag
    kick *= Math.pow(0.02, dt);
    drift += dt * DRIFT;
    tint += (tintT - tint) * Math.min(1, dt * 3);
    var yt = pointerSeen ? (mx / W - 0.5) * 0.26 * LOOK : Math.sin(time * 0.00021) * 0.05;
    var pt = pointerSeen ? (my / H - 0.5) * 0.18 * LOOK : 0;
    yaw += (yt - yaw) * Math.min(1, dt * 3.5); pitch += (pt - pitch) * Math.min(1, dt * 3.5);
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);

    ctx.clearRect(0, 0, W, H);
    var i, c, n, e, a, b, al;
    for(i = 0; i < clusters.length; i++){ c = clusters[i]; c.rel = ((c.z - camZ + 400) % DEPTH + DEPTH) % DEPTH - 400; }
    for(i = 0; i < nodes.length; i++){ project(nodes[i], cy, sy, cp, sp); }

    ctx.lineWidth = 1;
    // long links between cluster hubs: the web you fly through
    for(i = 0; i < links.length; i++){
      a = links[i][0]; b = links[i][1];
      if(!a.v || !b.v || Math.abs(a.c.rel - b.c.rel) > DEPTH / 2){ continue; }
      al = Math.min(a.a, b.a) * 0.30;
      ctx.strokeStyle = 'rgba(148,161,178,' + al.toFixed(3) + ')';
      ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
    }
    for(i = 0; i < edges.length; i++){
      a = edges[i][0]; b = edges[i][1];
      if(!a.v || !b.v){ continue; }
      al = Math.min(a.a, b.a) * 0.62;
      var col = rgb(a);
      ctx.strokeStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + al.toFixed(3) + ')';
      ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
    }
    // home page: the pointer becomes a node and nearby ones link to it
    if(home && pointerSeen && fine){
      for(i = 0; i < nodes.length; i++){
        n = nodes[i]; if(!n.v || n.dust){ continue; }
        var dx = n.sx - mx, dy = n.sy - my, d = Math.sqrt(dx * dx + dy * dy);
        if(d < 190){
          al = (1 - d / 190) * n.a * 0.9;
          ctx.strokeStyle = 'rgba(231,235,239,' + al.toFixed(3) + ')';
          ctx.beginPath(); ctx.moveTo(n.sx, n.sy); ctx.lineTo(mx, my); ctx.stroke();
          n.hot = 1;
        }
      }
    }
    for(i = 0; i < nodes.length; i++){
      n = nodes[i]; if(!n.v){ continue; }
      var colr = rgb(n), tw = 0.75 + 0.25 * Math.sin(time * 0.0016 + n.ph);
      if(n.hot){ tw = 1.5; n.hot = 0; }
      var r = clamp(n.r * n.k * 1.2, 0.6, n.hub ? 20 : 8);
      if(n.hub || r > 2.2){
        var g = r * (n.hub ? 8 : 5);
        ctx.globalAlpha = clamp(n.a * tw * (n.hub ? 0.95 : 0.6), 0, 1);
        ctx.drawImage(colr === TEAL ? sprT : sprA, n.sx - g, n.sy - g, g * 2, g * 2);
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = 'rgba(' + colr[0] + ',' + colr[1] + ',' + colr[2] + ',' + clamp(n.a * tw * (n.dust ? 0.55 : 0.95), 0, 1).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(n.sx, n.sy, r, 0, 6.2832); ctx.fill();
    }
    // pulses: events travelling along edges
    for(i = 0; i < pulses.length; i++){
      var p = pulses[i]; p.t += p.v * dt;
      if(p.t > 1){ p.t = 0; p.e = Math.floor(Math.random() * edges.length); }
      e = edges[p.e]; a = e[0]; b = e[1];
      if(!a.v || !b.v){ continue; }
      var px = a.sx + (b.sx - a.sx) * p.t, py = a.sy + (b.sy - a.sy) * p.t, pk = a.k + (b.k - a.k) * p.t;
      ctx.fillStyle = 'rgba(231,235,239,' + clamp(Math.min(a.a, b.a) * 1.1, 0, 1).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(px, py, clamp(1.4 * pk * 1.6, 0.8, 3.2), 0, 6.2832); ctx.fill();
    }
  }

  // ---------- hero window + card hover (home page only) ----------
  // The hero window is still unless the pointer is moving over it. The target tilt is set
  // in the pointermove handler, never while scrolling, and the transform is only written
  // while the window is still settling.
  function heroTilt(dt){
    var kf = Math.min(1, dt * 6);
    wrx += (trx - wrx) * kf; wry += (tryy - wry) * kf; wz += (0 - wz) * Math.min(1, dt * 2.6);
    if(Math.abs(trx - wrx) < 0.01 && Math.abs(tryy - wry) < 0.01 && Math.abs(wz) < 0.3){
      if(heroMoving){ wrx = trx; wry = tryy; wz = 0; win.style.transform = (trx || tryy) ? tiltCss() : ''; heroMoving = false; }
      return;
    }
    heroMoving = true;
    win.style.transform = tiltCss();
  }
  function tiltCss(){
    return 'translateZ(' + wz.toFixed(1) + 'px) rotateX(' + wrx.toFixed(2) + 'deg) rotateY(' + wry.toFixed(2) + 'deg)';
  }
  function aimHero(){
    if(!(overHero && fine)){ trx = 0; tryy = 0; return; }
    var r = win.getBoundingClientRect();
    var u = clamp((mx - r.left) / r.width, 0, 1) - 0.5, v = clamp((my - r.top) / r.height, 0, 1) - 0.5;
    tryy = u * 9; trx = -v * 6;
    win.style.setProperty('--gx', ((u + 0.5) * 100).toFixed(1) + '%');
    win.style.setProperty('--gy', ((v + 0.5) * 100).toFixed(1) + '%');
  }
  // Cards stay where the layout puts them. The one under the pointer leans toward it and
  // catches a highlight, then settles flat again.
  function cardTilt(dt){
    var i, t, kf = Math.min(1, dt * 9);
    if(hoverCard && fine){
      for(t = null, i = 0; i < tilts.length; i++){ if(tilts[i].el === hoverCard){ t = tilts[i]; } }
      if(!t){ tilts.push({ el: hoverCard, tx: 0, ty: 0 }); }
    }
    for(i = tilts.length - 1; i >= 0; i--){
      t = tilts[i];
      var hx = 0, hy = 0, live = t.el === hoverCard && fine;
      if(live){
        var r = t.el.getBoundingClientRect();
        var u = clamp((mx - r.left) / r.width, 0, 1), v = clamp((my - r.top) / r.height, 0, 1);
        var gain = clamp(520 / r.width, 0.45, 1.6);
        hy = (u - 0.5) * 5 * gain; hx = -(v - 0.5) * 3.4 * gain * clamp(520 / r.height, 0.35, 1);
        t.el.style.setProperty('--gx', (u * 100).toFixed(1) + '%');
        t.el.style.setProperty('--gy', (v * 100).toFixed(1) + '%');
        t.el.style.setProperty('--go', '1');
      } else {
        t.el.style.setProperty('--go', '0');
      }
      t.tx += (hx - t.tx) * kf; t.ty += (hy - t.ty) * kf;
      if(!live && Math.abs(t.tx) < 0.02 && Math.abs(t.ty) < 0.02){
        t.el.style.transform = '';
        tilts.splice(i, 1);
        continue;
      }
      t.el.style.transform = 'perspective(1500px) rotateX(' + t.tx.toFixed(2) + 'deg) rotateY(' + t.ty.toFixed(2) + 'deg)';
    }
  }

  function frame(time){
    if(!running){ return; }
    var dt = Math.min(0.05, (time - last) / 1000 || 0.016); last = time;
    draw(time, dt);
    if(home){
      if(window.scrollY < heroEnd){ heroTilt(dt); }   // no tilt work once the hero is off screen
      cardTilt(dt);
    }
    raf = window.requestAnimationFrame(frame);
  }
  function start(){
    if(running){ return; }
    root.classList.add('fx');
    resize();
    running = true; last = performance.now();
    if(win){ window.setTimeout(function(){ win.classList.add('in'); }, 40); }   // a timer, so the hero never waits on a throttled frame
    raf = window.requestAnimationFrame(frame);
  }
  function stop(){
    running = false; window.cancelAnimationFrame(raf);
    root.classList.remove('fx');
    if(win){ win.style.transform = ''; wrx = wry = wz = 0; heroMoving = false; }
    tilts.forEach(function(t){ t.el.style.transform = ''; t.el.style.removeProperty('--go'); });
    tilts = [];
    ctx.clearRect(0, 0, W, H);
  }

  // ---------- events ----------
  window.addEventListener('pointermove', function(e){
    mx = e.clientX; my = e.clientY; pointerSeen = true; fine = e.pointerType === 'mouse';
    if(!home){ return; }
    var t = e.target;
    overHero = !!(t && t.closest && t.closest('.win3d'));
    aimHero();
    hoverCard = t && t.closest ? t.closest('.project-card') : null;
  }, { passive: true });
  document.addEventListener('pointerleave', function(){ pointerSeen = false; overHero = false; hoverCard = null; trx = 0; tryy = 0; });
  // scrolling moves the window out from under a resting pointer: let it settle flat
  window.addEventListener('scroll', function(){ if(overHero){ overHero = false; trx = 0; tryy = 0; } }, { passive: true });
  window.addEventListener('resize', function(){ if(running){ resize(); } });
  document.addEventListener('visibilitychange', function(){
    if(!on){ return; }
    if(document.hidden){ running = false; window.cancelAnimationFrame(raf); }
    else if(!running){ running = true; last = performance.now(); raf = window.requestAnimationFrame(frame); }
  });
  [].forEach.call(document.querySelectorAll('.track-filter button'), function(b){
    b.addEventListener('click', function(){
      var t = b.getAttribute('data-track');
      tintT = t === 'fs' ? 1 : t === 'data' ? 0.5 : 0;
      kick += 520;                          // a short burst forward when the track changes
    });
  });
  btn.addEventListener('click', function(){
    on = !on; label();
    try{ window.localStorage.setItem('fx3d', on ? 'on' : 'off'); }catch(e){}
    if(on){ start(); } else { stop(); }
  });

  label();
  if(on){ start(); }
  ready();
})();
