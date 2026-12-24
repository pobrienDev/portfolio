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
  // The home page's head script applies the 3D layout before first paint, so nothing jumps when
  // this file arrives. If the layer cannot run here, put the plain layout back.
  if(!ctx || !window.requestAnimationFrame || !document.body){ root.classList.remove('fx', 'fx-home'); ready(); return; }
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


  // ---------- project map (home page only) ----------
  // A dendrimer: a core, one branch per track, one node per project, small tips beyond.
  // It turns slowly, can be dragged, and every project node is a real link to its card.
  var map = null;
  // mini: on a case-study page, the same map built from the home page's cards, as a way to the
  // other projects. It always uses the stacked layout, and a project opens its page instead of scrolling.
  function buildMap(cardEls, mini){
    if(!cardEls.length){ return null; }
    var TRACKS = [
      { key: 'identity', name: 'Identity & cloud', col: [232, 163, 61] },
      { key: 'data', name: 'Data pipelines', col: [187, 166, 255] },
      { key: 'fs', name: 'Full-stack', col: [92, 196, 207] }
    ];
    var section = document.createElement('section');
    section.className = 'fx-map' + (mini ? ' fx-mini' : ''); section.id = 'map'; section.setAttribute('aria-label', mini ? 'More projects' : 'Project map');
    section.innerHTML = '<div class="wrap">' + (mini ? '<p class="fx-mini-head mono">More projects</p>' : '') + '<div class="fx-map-stage"><canvas aria-hidden="true"></canvas><div class="fx-map-labels"></div></div>' +
      '<p class="fx-map-hint mono" aria-hidden="true">drag to turn &middot; <b>click a project</b></p></div>';
    var projects = document.getElementById('projects');
    if(mini){ var foot = document.querySelector('footer'); foot.parentNode.insertBefore(section, foot); }
    else { projects.parentNode.insertBefore(section, projects); }
    var stage = section.querySelector('.fx-map-stage'), cv = stage.querySelector('canvas'), c2 = cv.getContext('2d');
    var labels = section.querySelector('.fx-map-labels'), hintEl = section.querySelector('.fx-map-hint');
    // On a narrow screen the three systems stack down the left, each still turning in 3D, and every
    // project name sits in a column on the right, tied to its dot by a line. One tap opens a project.
    var compact = false, ROW = 28, SX = 74;
    // one preview card, reused: the hovered (or, on a phone, tapped) project's summary and stack
    var tip = document.createElement('div'), tipN = null, tipW = 0, tipH = 0;
    tip.className = 'fx-map-tip'; tip.setAttribute('aria-hidden', 'true');
    section.querySelector('.fx-map-stage').appendChild(tip);
    function fillTip(n){
      var tg = n.card.querySelector('.tagline'), tags = n.card.querySelectorAll('.stack-tags span'), i;
      tip.textContent = '';
      // a card can carry its own preview line; otherwise its summary, or the start of its first bullet
      var txt = n.card.getAttribute('data-preview') || (tg ? tg.textContent : ((n.card.querySelector('li') || {}).textContent || ''));
      txt = txt.replace(/\s+/g, ' ').trim();
      if(txt.length > 175){
        var stop = txt.lastIndexOf('. ', 175);                // end on a whole sentence when one fits
        txt = stop > 60 ? txt.slice(0, stop + 1) : txt.slice(0, 170).replace(/[\s,;:(\u2014-]+\S*$/, '') + '\u2026';
      }
      var p = document.createElement('p'); p.textContent = txt; tip.appendChild(p);
      var row = document.createElement('div'); row.className = 'mono';
      for(i = 0; i < tags.length; i++){ var s = document.createElement('span'); s.textContent = tags[i].textContent; row.appendChild(s); }
      tip.appendChild(row);
      tip.style.setProperty('--tc', 'rgb(' + n.col.join(',') + ')');
      tipW = tip.offsetWidth; tipH = tip.offsetHeight;
    }

    var mnodes = [], medges = [], rings = [];
    function add(n){ mnodes.push(n); return n; }
    function norm(v){ var l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
    function cross(a, b){ return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
    function label(n, text, href, cls){
      var el = document.createElement('a');
      el.className = 'fx-map-label mono ' + cls; el.textContent = text; el.href = href;
      el.draggable = false;                     // dragging from a name turns the map, not the link
      el.addEventListener('click', function(e){
        var turned = dragged && e.detail !== 0;   // the end of a drag, not a key press on the link
        if(mini){ if(turned || n.here){ e.preventDefault(); } return; }       // a real link: let it go to its page
        e.preventDefault(); if(!turned){ activate(n); }
      });
      el.addEventListener('pointerenter', function(){ hot = n; });
      el.addEventListener('pointerleave', function(){ if(hot === n){ hot = null; } });
      el.addEventListener('focus', function(){ hot = n; });
      el.addEventListener('blur', function(){ if(hot === n){ hot = null; } });
      if(n.col){ el.style.setProperty('--tc', 'rgb(' + n.col.join(',') + ')'); }   // each track keeps its own colour
      labels.appendChild(el); n.el = el;
    }
    var core = add({ p: [0, 0, 0], r: 9, col: [231, 235, 239], kind: 'core' });
    TRACKS.forEach(function(tr, ti){
      var mine = cardEls.filter(function(c){
        var k = c.classList.contains('fs') ? 'fs' : c.classList.contains('data') ? 'data' : 'identity';
        return k === tr.key;
      });
      if(!mine.length){ return; }
      // Each track is its own star system, set well apart from the others: the track is the
      // star, and its projects sit on one tilted plane at layered distances, like orbits.
      var ang = ti * 2.094 + 0.5, d = norm([Math.cos(ang), (ti - 1) * 0.3, Math.sin(ang)]);
      var dist = mine.length > 4 ? 255 : mine.length > 1 ? 205 : 170;
      var T = [d[0] * dist, d[1] * dist, d[2] * dist];
      // The middle system sits level with the eye, so its plane leans further over: seen edge-on,
      // two projects would land on one line with their names on top of each other.
      var lean = ti === 1 ? 1.15 : 0.42, ph = ti === 1 ? Math.PI : ang * 1.7 + 1;
      var nrm = norm([lean * Math.cos(ph), 1, lean * Math.sin(ph)]);
      var u = norm(cross(nrm, [0.2, 0, 1])), v = cross(nrm, u);
      var tn = add({ p: T, r: 7, col: tr.col, kind: 'track', track: tr.key, ang: ang, parent: core });
      medges.push([core, tn]);
      label(tn, tr.name, mini ? mini.home + '#projects' : '#projects', 'is-track');
      var step = mine.length > 4 ? 31 : 40;
      mine.forEach(function(card, i){
        var rad = 74 + i * step;                       // one orbit per project, so no two share a distance
        var th = i * 2.4 + ti * 1.3;                   // golden angle keeps neighbours on opposite sides
        var cs = Math.cos(th) * rad, sn = Math.sin(th) * rad;
        var P = [T[0] + cs * u[0] + sn * v[0], T[1] + cs * u[1] + sn * v[1], T[2] + cs * u[2] + sn * v[2]];
        var pn = add({ p: P, r: 5, col: tr.col, kind: 'project', card: card, parent: tn });
        // each project travels slowly round its own ring, the inner ones faster, as planets do
        pn.orb = { T: T, u: u, v: v, rad: rad, th: th, w: 0.055 * Math.pow(74 / rad, 1.5) };
        medges.push([tn, pn]);
        rings.push({ c: T, u: u, v: v, r: rad, col: tr.col, node: pn });
        var h = card.querySelector('h3');
        if(!card.id){ card.id = 'project-' + (h ? h.textContent : 'p' + i).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
        if(mini){
          // its case study when it has one, otherwise its card on the home page
          var cs = card.querySelector('a[href*="case-studies/"]');
          pn.url = cs ? new URL(cs.getAttribute('href'), mini.home).href : mini.home + '#' + card.id;
          pn.here = !!cs && new URL(pn.url).pathname === window.location.pathname;
        }
        label(pn, h ? h.textContent : 'Project', mini ? pn.url : '#' + card.id, 'is-project' + (pn.here ? ' is-here' : ''));
        if(pn.here){ pn.el.setAttribute('aria-current', 'page'); }
        var tips = card.querySelectorAll('.stack-tags span').length > 4 ? 2 : 1;   // moons
        for(var q = 0; q < tips; q++){
          var ta = q * 3.1 + i * 1.9, mr = 17 + q * 7;
          var tip = add({ p: [P[0] + mr * (Math.cos(ta) * u[0] + Math.sin(ta) * nrm[0]),
                              P[1] + mr * (Math.cos(ta) * u[1] + Math.sin(ta) * nrm[1]),
                              P[2] + mr * (Math.cos(ta) * u[2] + Math.sin(ta) * nrm[2])], r: 1.8, col: tr.col, kind: 'tip', parent: pn });
          tip.off = [tip.p[0] - P[0], tip.p[1] - P[1], tip.p[2] - P[2]];      // a moon keeps its place beside its planet
          medges.push([pn, tip]);
        }
      });
    });

    // which system each node belongs to, so a filter can dim the other two
    mnodes.forEach(function(n){
      n.f = 1;
      for(var h = n; h; h = h.parent){ if(h.track){ n.tk = h.track; n.sys = h; break; } }
      if(n.sys){
        n.lp = [n.p[0] - n.sys.p[0], n.p[1] - n.sys.p[1], n.p[2] - n.sys.p[2]];    // position inside its own system
        if(n.kind === 'project'){ n.row = n.sys.count = (n.sys.count || 0) + 1; }
        n.sys.outer = Math.max(n.sys.outer || 0, Math.sqrt(n.lp[0] * n.lp[0] + n.lp[1] * n.lp[1] + n.lp[2] * n.lp[2]));
      }
    });
    var systems = mnodes.filter(function(n){ return n.kind === 'track'; });
    var mlabels = mnodes.filter(function(n){ return !!n.el; });
    var orbT = 0, focusKey = null, rotT = 0, turning = false, zoomS = 1, shiftY = 0, shiftX = 0;
    var mw = 0, mh = 0, rotY = 0, rot0 = 0, sway = 0, rotX = 0.52, velY = 0.12, hot = null, drag = null, dragged = false, visible = false;
    function activate(n){
      if(mini){
        if(n.kind === 'track'){ window.location.href = mini.home + '#projects'; }
        else if(n.kind === 'project' && !n.here){ window.location.href = n.url; }
        return;
      }
      if(n.kind === 'track'){
        var fb = document.querySelector('.track-filter button[data-track="' + n.track + '"]');
        if(fb){ fb.click(); }
        projects.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      if(n.kind !== 'project'){ return; }
      if(n.card.offsetParent === null){
        var all = document.querySelector('.track-filter button[data-track="all"]');
        if(all){ all.click(); }
      }
      flash(n.tk);                                  // the scene takes the project's colour for the trip
      n.card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      n.card.classList.add('fx-ping');
      window.setTimeout(function(){ n.card.classList.remove('fx-ping'); }, 2200);
    }
    function nearest(x, y){
      var best = null, bd = 26 * 26;
      for(var i = 0; i < mnodes.length; i++){
        var n = mnodes[i]; if(n.kind !== 'project' && n.kind !== 'track'){ continue; }
        var dx = n.sx - x, dy = n.sy - y, dd = dx * dx + dy * dy;
        if(dd < bd){ bd = dd; best = n; }
      }
      return best;
    }
    function local(e){ var r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    stage.addEventListener('pointerdown', function(e){
      if(e.button !== 0){ return; }
      drag = { x: e.clientX, y: e.clientY, ry: rot0, rx: rotX, t: e.pointerType }; dragged = false; turning = false;
    });
    window.addEventListener('pointermove', function(e){
      if(drag && e.pointerType === 'mouse' && !(e.buttons & 1)){ endDrag(); }   // the release happened somewhere else
      if(drag){
        var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if(Math.abs(dx) > 4 || Math.abs(dy) > 4){ dragged = true; stage.classList.add('is-dragging'); }
        rot0 = drag.ry + dx * 0.008;
        if(drag.t === 'mouse'){ rotX = clamp(drag.rx + dy * 0.006, -0.9, 0.9); }
        velY = 0;
      } else if(visible && e.pointerType === 'mouse' && e.target === cv){
        var p = local(e); hot = nearest(p[0], p[1]);
        stage.style.cursor = hot ? 'pointer' : 'grab';
      }
    }, { passive: true });
    function endDrag(){ if(drag){ drag = null; stage.classList.remove('is-dragging'); velY = 0.12; } }
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    cv.addEventListener('click', function(e){
      if(dragged){ return; }
      var p = local(e), n = nearest(p[0], p[1]);
      if(n){ activate(n); }
    });
    cv.addEventListener('pointerleave', function(){ if(!drag){ hot = null; } });
    if('IntersectionObserver' in window){
      new IntersectionObserver(function(es){ visible = es[0].isIntersecting; }, { rootMargin: '80px' }).observe(section);
    } else { visible = true; }

    function onBranch(n){ for(var h = hot; h; h = h.parent){ if(h === n){ return true; } } return false; }
    return {
      // a filter turns the chosen system to the front and dims the others; 'all' turns it back
      focus: function(t){
        focusKey = t === 'all' ? null : t; rotT = 0;
        for(var i = 0; i < mnodes.length; i++){ if(mnodes[i].kind === 'track' && mnodes[i].track === focusKey){ rotT = mnodes[i].ang + 1.5708; } }
        rotT += 6.2832 * Math.round((rot0 - rotT) / 6.2832);
        turning = true;
      },
      resize: function(){
        var narrow = mini || stage.clientWidth < 640, top = 64;        // room above for the centre star and its glow
        systems.forEach(function(s){
          // a band per system: tall enough for its names, and the system scaled to sit inside it
          var bh = Math.max((s.count + 1) * ROW + 8, 112);
          s.bTop = top; s.bH = bh; s.cy = top + bh / 2;
          // how far the system can reach sideways and up or down at any turn, measured along its rings,
          // so a steeply tilted system cannot spill out of its band into the one above or below
          var ex = 1, ey = 1, cxr = Math.cos(rotX), sxr = Math.sin(rotX);
          rings.forEach(function(rg){
            if(rg.node.sys !== s){ return; }
            for(var ai = 0; ai < 24; ai++){
              var aa = ai / 24 * 6.2832, lc = Math.cos(aa) * rg.r, ls = Math.sin(aa) * rg.r;
              var lx = lc * rg.u[0] + ls * rg.v[0], ly = lc * rg.u[1] + ls * rg.v[1], lz = lc * rg.u[2] + ls * rg.v[2];
              for(var ri = 0; ri < 24; ri++){
                var ra = ri / 24 * 6.2832, x3 = lx * Math.cos(ra) + lz * Math.sin(ra), z3 = -lx * Math.sin(ra) + lz * Math.cos(ra);
                var y3 = ly * cxr - z3 * sxr, k3 = 520 / (520 + ly * sxr + z3 * cxr);
                if(Math.abs(x3 * k3) > ex){ ex = Math.abs(x3 * k3); } if(Math.abs(y3 * k3) > ey){ ey = Math.abs(y3 * k3); }
              }
            }
          });
          s.ks = Math.min(0.6, (SX - 10) / (ex + 30), (bh / 2 - 6) / (ey + 30));    // + 30: moons and glow
          top += bh + 6;
        });
        stage.style.height = narrow ? (top + 8) + 'px' : '';
        mw = stage.clientWidth; mh = stage.clientHeight;
        for(var li = 0; li < mlabels.length; li++){ mlabels[li].el._dw = 0; mlabels[li].el._dh = 0; }
        var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        cv.width = Math.round(mw * dpr); cv.height = Math.round(mh * dpr);
        c2.setTransform(dpr, 0, 0, dpr, 0, 0);
        var was = compact; compact = mini || mw < 640;
        if(was !== compact || !hintEl._set){
          hintEl._set = true;
          hintEl.innerHTML = mini ? '<b>this page</b> is marked &middot; pick another project' : compact ? 'drag to turn &middot; <b>tap a project</b>' : 'drag to turn &middot; <b>click a project</b>';
          for(var i = 0; i < mnodes.length; i++){ if(mnodes[i].el){ mnodes[i].el._h = 0; mnodes[i].el._w = 0; mnodes[i].el._px = ''; } }
        }
      },
      draw: function(time, dt){
        if(!visible || !mw){ return; }
        // sway side to side instead of spinning, so the three systems stay next to each other
        if(!drag && !hot){ sway += velY * dt * 2.2; }
        if(turning && !drag){
          rot0 += (rotT - rot0) * Math.min(1, dt * 3);
          if(Math.abs(rotT - rot0) < 0.002){ rot0 = rotT; turning = false; }
        }
        rotY = rot0 + Math.sin(sway) * (compact ? 0.55 : focusKey ? 0.16 : 0.38);
        if(!drag && !hot){ orbT += dt; }                 // the orbits wait while a project is pointed at or the map is dragged
        for(var oi = 0; oi < mnodes.length; oi++){
          var on_ = mnodes[oi], ob = on_.orb;
          if(ob){
            var oa = ob.th + orbT * ob.w, oc = Math.cos(oa) * ob.rad, os = Math.sin(oa) * ob.rad;
            on_.lp[0] = oc * ob.u[0] + os * ob.v[0]; on_.lp[1] = oc * ob.u[1] + os * ob.v[1]; on_.lp[2] = oc * ob.u[2] + os * ob.v[2];
            on_.p[0] = ob.T[0] + on_.lp[0]; on_.p[1] = ob.T[1] + on_.lp[1]; on_.p[2] = ob.T[2] + on_.lp[2];
          } else if(on_.off){
            var pp = on_.parent;
            for(var ok = 0; ok < 3; ok++){ on_.p[ok] = pp.p[ok] + on_.off[ok]; on_.lp[ok] = pp.lp[ok] + on_.off[ok]; }
          }
        }
        var cy = Math.cos(rotY), sy = Math.sin(rotY), cx = Math.cos(rotX), sx = Math.sin(rotX);
        // zoomS / shiftY keep the whole structure inside the stage, top to bottom, at any rotation:
        // they are eased toward what the last frame's measured height asked for.
        var fit = Math.min(mw / 860, mh / 700) * zoomS, cam = 900, i, n, e, ox = mw / 2 + shiftX, oy = mh / 2 + shiftY;
        var yLo = 1e9, yHi = -1e9, xLo = 1e9, xHi = -1e9;
        for(i = 0; i < mnodes.length; i++){
          n = mnodes[i];
          var x = n.p[0] * cy + n.p[2] * sy, z = -n.p[0] * sy + n.p[2] * cy;
          var y = n.p[1] * cx - z * sx; z = n.p[1] * sx + z * cx;
          var k = cam / (cam + z) * fit;
          n.sx = ox + x * k; n.sy = oy + y * k; n.k = k; n.z = z;
          if(n.kind !== 'tip'){ var yr = y * k / zoomS; if(yr < yLo){ yLo = yr; } if(yr > yHi){ yHi = yr; }
            var xr = x * k / zoomS; if(xr < xLo){ xLo = xr; } if(xr > xHi){ xHi = xr; } }
          n.a = clamp(0.72 - z / 900, n.kind === 'track' ? 0.85 : n.kind === 'project' ? 0.6 : 0.4, 1);
          n.f += ((focusKey && n.tk && n.tk !== focusKey ? 0.25 : 1) - n.f) * Math.min(1, dt * 5);
          n.a *= n.f;   // gentle depth fade, so the far system is not washed out
        }
        if(!compact && yHi > yLo){
          var padT = 48, padB = 34;                       // group names sit above their star; dots need room below
          var padX = 22;                                  // and no dot may leave the map sideways as its orbit carries it out
          var zt = Math.min(1, (mh - padT - padB) / (yHi - yLo), (mw - 2 * padX) / (xHi - xLo));
          var sxT = Math.max(-mw / 2 + padX - xLo * zt, Math.min(mw / 2 - padX - xHi * zt, 0));
          var st = (padT + (mh - padB)) / 2 - mh / 2 - (yLo + yHi) / 2 * zt;
          var ez = Math.min(1, dt * 4);
          zoomS += (zt - zoomS) * ez; shiftY += (st - shiftY) * ez; shiftX += (sxT - shiftX) * ez;
        }
        function local3(s, lx, ly, lz){
          var x3 = lx * cy + lz * sy, z3 = -lx * sy + lz * cy;
          var y3 = ly * cx - z3 * sx; z3 = ly * sx + z3 * cx;
          var k3 = 520 / (520 + z3);
          return [SX + x3 * k3 * s.ks, s.cy + y3 * k3 * s.ks, z3, k3];
        }
        if(compact){
          // each node is placed inside its own system's band, turned and tilted about that system's star
          for(i = 0; i < mnodes.length; i++){
            n = mnodes[i];
            if(!n.sys){ n.sx = SX; n.sy = 36; n.k = 0.7; n.z = 0; n.a = 1; continue; }
            var q3 = local3(n.sys, n.lp[0], n.lp[1], n.lp[2]);
            n.sx = q3[0]; n.sy = q3[1]; n.z = q3[2]; n.k = 0.82 * q3[3];
            n.a = clamp(0.85 - q3[2] / 420, 0.5, 1) * n.f;
          }
        }
        c2.clearRect(0, 0, mw, mh);
        // orbit rings: one per project, around its track's star
        c2.lineWidth = 1;
        for(i = 0; i < rings.length; i++){
          var rg = rings[i], hotRing = hot && onBranch(rg.node);
          c2.strokeStyle = 'rgba(' + rg.col[0] + ',' + rg.col[1] + ',' + rg.col[2] + ',' + ((hotRing ? 0.5 : 0.13) * rg.node.f).toFixed(3) + ')';
          c2.beginPath();
          for(var s = 0; s <= 40; s++){
            var ra = s / 40 * 6.2832, rc = Math.cos(ra) * rg.r, rs = Math.sin(ra) * rg.r;
            var px = rg.c[0] + rc * rg.u[0] + rs * rg.v[0], py = rg.c[1] + rc * rg.u[1] + rs * rg.v[1], pz = rg.c[2] + rc * rg.u[2] + rs * rg.v[2];
            var qx = px * cy + pz * sy, qz = -px * sy + pz * cy;
            var qy = py * cx - qz * sx; qz = py * sx + qz * cx;
            var qk = cam / (cam + qz) * fit;
            var rx = ox + qx * qk, ry = oy + qy * qk;
            if(compact){ var rq = local3(rg.node.sys, rc * rg.u[0] + rs * rg.v[0], rc * rg.u[1] + rs * rg.v[1], rc * rg.u[2] + rs * rg.v[2]); rx = rq[0]; ry = rq[1]; }
            if(s){ c2.lineTo(rx, ry); } else { c2.moveTo(rx, ry); }
          }
          c2.stroke();
        }
        for(i = 0; i < medges.length; i++){
          e = medges[i]; var lit = hot && onBranch(e[1]);
          var col = e[1].col, al = Math.min(e[0].a, e[1].a) * (lit ? 1 : e[1].kind === 'project' ? 0.22 : 0.5);
          c2.strokeStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + al.toFixed(3) + ')';
          c2.lineWidth = lit ? 1.8 : 1;
          c2.beginPath(); c2.moveTo(e[0].sx, e[0].sy); c2.lineTo(e[1].sx, e[1].sy); c2.stroke();
        }
        for(i = 0; i < mnodes.length; i++){
          n = mnodes[i];
          var on = hot && onBranch(n), r = n.r * n.k * (on ? 1.5 : 1.15);
          if(n.kind !== 'tip'){
            var g = r * (on ? 6 : 4.2);
            c2.globalAlpha = n.a * (on ? 1 : 0.75);
            c2.drawImage(n.col === TRACKS[2].col ? sprT : n.col === TRACKS[0].col ? sprA : n.col === TRACKS[1].col ? sprV : sprW, n.sx - g, n.sy - g, g * 2, g * 2);
            c2.globalAlpha = 1;
          }
          c2.fillStyle = 'rgba(' + n.col[0] + ',' + n.col[1] + ',' + n.col[2] + ',' + n.a.toFixed(3) + ')';
          c2.beginPath(); c2.arc(n.sx, n.sy, Math.max(1, r), 0, 6.2832); c2.fill();
          if(n.el && compact){
            // names keep still in a column on the right; a line runs from each dot to its name
            var el = n.el, lw = el._w || (el._w = el.offsetWidth), lh = el._h || (el._h = el.offsetHeight);
            var lx = mw - lw - 2, ly = n.sys.bTop + (n.kind === 'track' ? 0 : n.row) * ROW + (ROW - lh) / 2;
            var px = lx.toFixed(1) + 'px,' + ly.toFixed(1) + 'px';
            if(el._px !== px){ el._px = px; el.style.transform = 'translate(' + px + ')'; el.style.zIndex = '1000'; }
            el.style.opacity = clamp(n.f, 0.3, 1).toFixed(2);
            if(n.kind === 'project'){
              c2.strokeStyle = 'rgba(' + n.col[0] + ',' + n.col[1] + ',' + n.col[2] + ',' + ((on ? 0.9 : 0.3) * n.f).toFixed(3) + ')';
              c2.lineWidth = 1; c2.beginPath(); c2.moveTo(n.sx, n.sy); c2.lineTo(lx - 2, ly + lh / 2); c2.stroke();
            }
            if(el._on !== !!on){ el._on = !!on; el.classList.toggle('is-hot', !!on); }
          }
        }
        if(!compact){
          // Names that would land on top of each other are moved apart, up and down, and a short
          // line ties a moved name back to its dot. Group names stay put; project names give way.
          var L = mlabels, a, b, A, B, flip = false;
          for(i = 0; i < L.length; i++){
            n = L[i]; var el2 = n.el, w2 = el2._dw || (el2._dw = el2.offsetWidth), h2 = el2._dh || (el2._dh = el2.offsetHeight);
            n.bw = w2; n.bh = h2; n.ty = 0;
            // a name sits on the outer side of its dot, unless it would run off the edge of the map
            // (the outer side is the one away from its group's star; close to the line it keeps the side it has)
            var rel = n.sx - (n.sys ? n.sys.sx : mw / 2), sd = Math.abs(rel) < 16 && n.sd !== undefined ? n.sd : rel < 0, hy = n.eg ? 10 : 0;
            if(!sd && n.sx + 12 + w2 > mw - 2 - hy){ sd = true; n.eg = 1; }
            else if(sd && n.sx - 12 - w2 < 2 + hy){ sd = false; n.eg = 1; }
            else { n.eg = 0; }
            n.bx = clamp(n.kind === 'track' ? n.sx - w2 / 2 : sd ? n.sx - 12 - w2 : n.sx + 12, 2, Math.max(2, mw - w2 - 2));
            if(n.sd !== sd){
              // changing sides: the name slides across its dot when the way is clear, and jumps when another name is in it
              var had = n.sd !== undefined && n.dx !== undefined; n.sd = sd; n.ex = 0;
              if(had){
                var x0 = Math.min(n.dx, n.bx), x1 = Math.max(n.dx, n.bx) + w2, clear = true;
                for(a = 0; a < L.length; a++){
                  A = L[a];
                  if(A !== n && A.dx !== undefined && A.dx < x1 + 4 && A.dx + A.bw > x0 - 4 && A.dy < n.dy + h2 + 3 && A.dy + A.bh > n.dy - 3){ clear = false; break; }
                }
                if(clear){ n.ex = n.dx - n.bx; }
              }
            }
            n.by = n.kind === 'track' ? n.sy - 1.9 * h2 : n.sy - h2 / 2;
          }
          // Group names keep their place. Project names are then set down one at a time, top to bottom:
          // each takes the free spot nearest its dot, just above or below whatever is already in the way,
          // so no two names can share a spot. A name prefers the side it was on, so it does not hop about.
          var placed = [], order = [];
          for(i = 0; i < L.length; i++){ n = L[i]; if(n.kind === 'track'){ n.fy = n.by; placed.push(n); } else { order.push(n); } }
          order.sort(function(p1, p2){ return p1.by - p2.by; });
          for(i = 0; i < order.length; i++){
            n = order[i];
            var nb = clamp(n.by, 2, Math.max(2, mh - n.bh - 2)), blk = [], cands = [nb], best = null, bc = 1e9, c, ci;
            for(a = 0; a < placed.length; a++){
              A = placed[a]; A.gx = Math.max(n.bx - (A.bx + A.bw), A.bx - (n.bx + n.bw));
              if(A.gx < 10){ blk.push(A); cands.push(A.fy - n.bh - 3, A.fy + A.bh + 3); }
            }
            for(ci = 0; ci < cands.length; ci++){
              c = cands[ci]; if(c < 2 || c > mh - n.bh - 2){ continue; }
              var free = true;
              for(b = 0; b < blk.length; b++){ B = blk[b]; if(c + n.bh + 2.9 > B.fy && c < B.fy + B.bh + 2.9){ free = false; break; } }
              if(!free){ continue; }
              var cost = ci ? Math.abs(c - nb) : -1e6;          // its own spot beside the dot always wins when free
              if(n.ps && (c - nb) * n.ps > 0){ cost -= 40; }
              if(cost < bc){ bc = cost; best = c; }
            }
            n.fy = best === null ? nb : best; n.ty = n.fy - n.by; n.ps = Math.abs(n.fy - nb) < 1 ? 0 : n.fy > nb ? 1 : -1;
            // if getting there would mean sliding across a name it sits beside, it jumps instead
            var cur = n.by + (n.oy || 0), lo = Math.min(cur, n.fy), hi = Math.max(cur, n.fy) + n.bh;
            for(b = 0; b < blk.length; b++){ B = blk[b]; if(B.gx < 0 && B.fy + B.bh > lo + 2 && B.fy < hi - 2){ flip = true; break; } }
            placed.push(n);
          }
          var ezl = flip ? 1 : Math.min(1, dt * 12);
          for(i = 0; i < L.length; i++){
            n = L[i]; var on2 = hot && onBranch(n);
            n.oy = (n.oy || 0) + (n.ty - (n.oy || 0)) * ezl;
            n.ex = Math.abs(n.ex || 0) < 0.5 ? 0 : n.ex * (1 - Math.min(1, dt * 9));
            var yy = clamp(n.by + n.oy, 2, Math.max(2, mh - n.bh - 2));
            if(n.kind === 'project' && Math.abs(yy - n.by) > 4){
              c2.strokeStyle = 'rgba(' + n.col[0] + ',' + n.col[1] + ',' + n.col[2] + ',' + ((on2 ? 0.9 : 0.4) * n.a).toFixed(3) + ')';
              c2.lineWidth = 1; c2.beginPath(); c2.moveTo(n.sx, n.sy);
              c2.lineTo(n.sd ? n.bx + n.ex + n.bw : n.bx + n.ex, yy + n.bh / 2); c2.stroke();
            }
            n.dx = n.bx + n.ex; n.dy = yy;
            n.el.style.transform = 'translate(' + n.dx.toFixed(1) + 'px,' + yy.toFixed(1) + 'px)';
            n.el.style.opacity = (on2 ? 1 : clamp(n.a * 1.25 - 0.1, 0.22, 1)).toFixed(2);
            n.el.style.zIndex = String(1000 - Math.round(n.z));
            if(n.el._on !== !!on2){ n.el._on = !!on2; n.el.classList.toggle('is-hot', !!on2); }
          }
        }
        var want = compact ? null : (hot && hot.kind === 'project' && !drag ? hot : null);
        if(want !== tipN){
          tipN = want;
          if(want){ fillTip(want); }
          tip.classList.toggle('is-on', !!want);
        }
        if(tipN){
          var ty = tipN.sy + 26;
          if(ty + tipH > mh - 4){ ty = tipN.sy - tipH - 22; }
          tip.style.transform = 'translate(' + clamp(tipN.sx - tipW / 2, 6, Math.max(6, mw - tipW - 6)).toFixed(1) + 'px,' + Math.max(4, ty).toFixed(1) + 'px)';
        }
      }
    };
  }
  var sprW = null, sprV = null;
  if(home){
    map = buildMap([].slice.call(grid.querySelectorAll('.project-card')), null);
    // arriving from a case study's map with #project-...: the ids are made above, so go there now
    var want0 = /^#project-/.test(window.location.hash) ? document.getElementById(window.location.hash.slice(1)) : null;
    if(want0){ window.setTimeout(function(){ want0.scrollIntoView({ block: 'start' }); want0.classList.add('fx-ping'); window.setTimeout(function(){ want0.classList.remove('fx-ping'); }, 2200); }, 60); }
  } else if(window.fetch && window.DOMParser && document.querySelector('footer')){
    // case-study page: read the project list from the home page, so the two never drift apart
    var homeUrl = new URL('../index.html', window.location.href).href;
    window.fetch(homeUrl, { cache: 'no-cache' }).then(function(r){ return r.ok ? r.text() : ''; }).then(function(txt){
      if(!txt){ return; }
      var doc = new DOMParser().parseFromString(txt, 'text/html');
      map = buildMap([].slice.call(doc.querySelectorAll('#projectGrid .project-card')), { home: homeUrl.replace(/index\.html$/, '') });
      if(map && on){ map.resize(); }            // also when the tab is hidden, so the map is there on return
    }).catch(function(){});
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
  var NC = home ? (small ? 20 : 44) : (small ? 14 : 30);
  var clusters = [], nodes = [], edges = [], links = [];
  (function build(){
    for(var i = 0; i < NC; i++){
      var ang = rnd() * Math.PI * 2, rad = 280 + rnd() * 900;
      var c = { z: (i / NC) * DEPTH + rnd() * 100, x: Math.cos(ang) * rad * 1.3, y: Math.sin(ang) * rad * 0.74, ci: (rnd(), i % 3), keep: i % 4 === 0, rel: 0 };   // colours take turns, so the three stay even
      clusters.push(c);
      var hub = { c: c, x: c.x, y: c.y, dz: 0, r: 5.2, hub: true, ph: rnd() * 6.28 };
      nodes.push(hub);
      // a small dendrimer: a core, three branches, two or three tips on each
      var a0 = rnd() * 6.28;
      for(var k = 0; k < 3; k++){
        var a = a0 + k * 2.094 + (rnd() - 0.5) * 0.4, b = (rnd() - 0.5) * 1.4;
        var g1 = { c: c, x: c.x + Math.cos(a) * Math.cos(b) * 85, y: c.y + Math.sin(b) * 85, dz: Math.sin(a) * Math.cos(b) * 85, r: 2.4, hub: false, ph: rnd() * 6.28 };
        nodes.push(g1); edges.push([hub, g1]);
        var kids = 2 + (rnd() < 0.5 ? 1 : 0);
        for(var q = 0; q < kids; q++){
          var a2 = a + (q - (kids - 1) / 2) * 0.7 + (rnd() - 0.5) * 0.2, b2 = b + (rnd() - 0.5) * 0.9;
          var g2 = { c: c, x: g1.x + Math.cos(a2) * Math.cos(b2) * 75, y: g1.y + Math.sin(b2) * 75, dz: g1.dz + Math.sin(a2) * Math.cos(b2) * 75, r: 1.6, hub: false, ph: rnd() * 6.28 };
          nodes.push(g2); edges.push([g1, g2]);
        }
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
      var dc = { z: rnd() * DEPTH, x: 0, y: 0, ci: (rnd(), m % 3), keep: m % 4 === 0, rel: 0 };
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
  var AMBER = [232, 163, 61], TEAL = [92, 196, 207], VIOLET = [187, 166, 255], tintCol = TEAL, COLS = [AMBER, VIOLET, TEAL];
  var sprA = sprite(232, 163, 61), sprT = sprite(92, 196, 207);
  sprW = sprite(231, 235, 239); sprV = sprite(187, 166, 255);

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
    if(map){ map.resize(); }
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
  var filterT = 'all', flashTimer = 0;
  function setTint(t){
    tintT = (t === 'fs' || t === 'data' || t === 'identity') ? 1 : 0;
    if(tintT){ tintCol = t === 'data' ? VIOLET : t === 'fs' ? TEAL : AMBER; }
  }
  // a short wash of one track's colour, then back to whatever the filter says
  function flash(t){
    setTint(t); kick += 520;
    window.clearTimeout(flashTimer);
    flashTimer = window.setTimeout(function(){ setTint(filterT); }, 2400);
  }
  // A case-study page leans toward its own group's colour (read from the page's accent):
  // three clusters in four take it, the rest keep theirs so the sky is not one flat colour.
  var pageCol = null;
  if(!home){
    var acc = (window.getComputedStyle(document.documentElement).getPropertyValue('--accent') || '').trim().toUpperCase();
    pageCol = acc === '#5CC4CF' ? TEAL : acc === '#BBA6FF' ? VIOLET : AMBER;
  }
  function rgb(n){ return tint > 0.6 ? tintCol : (pageCol && !n.c.keep) ? pageCol : COLS[n.c.ci]; }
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
        ctx.drawImage(colr === TEAL ? sprT : colr === VIOLET ? sprV : sprA, n.sx - g, n.sy - g, g * 2, g * 2);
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
    if(map){ map.draw(time, dt); }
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
      filterT = b.getAttribute('data-track');
      window.clearTimeout(flashTimer);
      setTint(filterT);                     // the scene takes the selected track's colour
      kick += 520;                          // a short burst forward when the track changes
      if(map){ map.focus(filterT); }
    });
  });
  // Coming back with the Back button can restore this page as it was left. The filter restarts on
  // "All" (see index.html), so the map and colours do too, and a 3D choice made elsewhere is applied.
  window.addEventListener('pageshow', function(e){
    if(!e.persisted){ return; }
    filterT = 'all'; window.clearTimeout(flashTimer); setTint('all');
    if(map){ map.focus('all'); }
    var now = null;
    try{ now = window.localStorage.getItem('fx3d'); }catch(err){}
    if(now && (now === 'on') !== on){ on = !on; label(); if(on){ start(); } else { stop(); } }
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
