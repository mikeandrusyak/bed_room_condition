(function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var C = { blue: '#4c8dff', green: '#3ddc84', red: '#ff5c5c', amber: '#ffb648', dim: '#6b7688', line: '#232a36' };

  function el(name, attrs, text) {
    var n = document.createElementNS(NS, name);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return n;
  }
  function svg(w, h) {
    var s = el('svg', { viewBox: '0 0 ' + w + ' ' + h, preserveAspectRatio: 'xMidYMid meet', role: 'img' });
    return s;
  }
  function nice(v) { return v.toLocaleString('en-US'); }

  // Linear scale factory
  function scale(d0, d1, r0, r1) {
    var span = (d1 - d0) || 1;
    return function (v) { return r0 + (v - d0) / span * (r1 - r0); };
  }

  // Y axis with horizontal gridlines
  function yAxis(g, y, ticks, x0, x1, fmt) {
    ticks.forEach(function (t) {
      var py = y(t);
      g.appendChild(el('line', { x1: x0, x2: x1, y1: py, y2: py, class: 'gl' }));
      g.appendChild(el('text', { x: x0 - 8, y: py + 4, 'text-anchor': 'end', class: 'ax' }, fmt ? fmt(t) : t));
    });
  }

  function path(points, stroke, width, fill) {
    var d = points.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
    return el('path', { d: d, fill: fill || 'none', stroke: stroke || 'none', 'stroke-width': width || 2,
                        'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
  }

  function legend(host, items) {
    var l = document.createElement('div');
    l.className = 'lg';
    items.forEach(function (it) {
      var s = document.createElement('span');
      var i = document.createElement('i');
      i.style.background = it.c;
      if (it.h) { i.style.height = '10px'; i.style.width = '10px'; i.style.borderRadius = '2px'; }
      s.appendChild(i);
      s.appendChild(document.createTextNode(it.t));
      l.appendChild(s);
    });
    host.appendChild(l);
  }

  // ---------- stats ----------
  function stats() {
    var m = DATA.meta;
    document.getElementById('stat-n').textContent = nice(m.n);
    document.getElementById('stat-from').textContent = m.from;
    document.getElementById('stat-to').textContent = m.to;

    var cards = [
      { k: 'readings', v: nice(m.n), r: m.days + ' days logged' },
      { k: 'avg CO₂', v: Math.round(m.co2.avg) + ' ppm', r: m.co2.min + '–' + m.co2.max + ' ppm observed' },
      { k: 'avg temp', v: m.temp.avg + ' °C', r: m.temp.min + '–' + m.temp.max + ' °C' },
      { k: 'avg humidity', v: m.hum.avg + ' %', r: m.hum.min + '–' + m.hum.max + ' %' },
      { k: 'time above 1000 ppm', v: (DATA.bands.red || 0) + ' %', r: 'RGB LED showing red' },
      { k: 'humidity in band', v: (DATA.humBands.ok || 0) + ' %', r: 'within 40–60 % comfort range' }
    ];
    var host = document.getElementById('stats');
    cards.forEach(function (c) {
      var d = document.createElement('div');
      d.className = 'stat';
      d.innerHTML = '<div class="k"></div><div class="v"></div><div class="r"></div>';
      d.querySelector('.k').textContent = c.k;
      d.querySelector('.v').textContent = c.v;
      d.querySelector('.r').textContent = c.r;
      host.appendChild(d);
    });
  }

  // ---------- hourly profile ----------
  function hourly() {
    var host = document.getElementById('c-hourly');
    var W = 900, H = 320, L = 56, R = 56, T = 18, B = 34;
    var d = DATA.hourly;
    var s = svg(W, H);

    var x = scale(0, 23, L, W - R);
    var y = scale(640, 810, H - B, T);
    var yl = scale(0, 50000, H - B, T);

    yAxis(s, y, [650, 700, 750, 800], L, W - R);

    // light as a filled area (secondary)
    var lp = d.map(function (r) { return [x(r.h), yl(r.light)]; });
    var area = lp.slice();
    area.push([x(23), H - B]); area.unshift([x(0), H - B]);
    s.appendChild(path(area, null, 0, 'rgba(255,182,72,.13)'));
    s.appendChild(path(lp, 'rgba(255,182,72,.55)', 1.5));

    // CO2 line
    s.appendChild(path(d.map(function (r) { return [x(r.h), y(r.co2)]; }), C.blue, 2.5));
    d.forEach(function (r) {
      s.appendChild(el('circle', { cx: x(r.h), cy: y(r.co2), r: 2.6, fill: C.blue }));
    });

    // x labels
    d.forEach(function (r) {
      if (r.h % 3) return;
      s.appendChild(el('text', { x: x(r.h), y: H - 12, 'text-anchor': 'middle', class: 'ax' },
        (r.h < 10 ? '0' : '') + r.h + ':00'));
    });
    s.appendChild(el('text', { x: L - 8, y: T + 4, 'text-anchor': 'end', class: 'ax' }, 'ppm'));
    s.appendChild(el('text', { x: W - R + 8, y: T + 4, class: 'ax' }, 'light'));

    host.appendChild(s);
    legend(host, [{ c: C.blue, t: 'CO₂ (ppm)' }, { c: 'rgba(255,182,72,.7)', t: 'ambient light (raw)' }]);
  }

  // ---------- one night ----------
  function night() {
    var host = document.getElementById('c-night');
    var W = 900, H = 340, L = 56, R = 20, T = 18, B = 34;
    var d = DATA.night;
    var s = svg(W, H);

    var x = scale(0, d.length - 1, L, W - R);
    var lo = 620, hi = 1100;
    var y = scale(lo, hi, H - B, T);

    // CO2 bands as background
    [[lo, 650, 'rgba(76,141,255,.10)'], [650, 1000, 'rgba(61,220,132,.08)'], [1000, hi, 'rgba(255,92,92,.10)']]
      .forEach(function (b) {
        s.appendChild(el('rect', { x: L, y: y(b[1]), width: W - R - L, height: y(b[0]) - y(b[1]), fill: b[2] }));
      });
    [650, 1000].forEach(function (t) {
      s.appendChild(el('line', { x1: L, x2: W - R, y1: y(t), y2: y(t),
        stroke: t === 650 ? 'rgba(76,141,255,.45)' : 'rgba(255,92,92,.45)', 'stroke-width': 1, 'stroke-dasharray': '4 4' }));
    });
    yAxis(s, y, [700, 800, 900, 1000, 1100], L, W - R);

    // sound as faint bars along the bottom
    var smax = 0;
    d.forEach(function (r) { if (r.snd > smax) smax = r.snd; });
    var ys = scale(0, smax, H - B, H - B - 62);
    var bw = Math.max(1.5, (W - R - L) / d.length - 1.2);
    d.forEach(function (r, i) {
      s.appendChild(el('rect', { x: x(i) - bw / 2, y: ys(r.snd), width: bw, height: (H - B) - ys(r.snd),
        fill: 'rgba(147,160,180,.30)' }));
    });

    // CO2 line
    s.appendChild(path(d.map(function (r, i) { return [x(i), y(Math.min(r.co2, hi))]; }), C.blue, 2.4));

    // x labels every 2h (data is 10-min buckets -> every 12 points)
    d.forEach(function (r, i) {
      if (i % 12) return;
      s.appendChild(el('text', { x: x(i), y: H - 12, 'text-anchor': 'middle', class: 'ax' }, r.t));
    });
    s.appendChild(el('text', { x: L - 8, y: T + 4, 'text-anchor': 'end', class: 'ax' }, 'ppm'));

    host.appendChild(s);
    legend(host, [{ c: C.blue, t: 'CO₂' }, { c: 'rgba(147,160,180,.5)', t: 'sound amplitude', h: 1 },
                  { c: 'rgba(255,92,92,.5)', t: '1000 ppm — ventilate' }]);
  }

  // ---------- daily ----------
  function daily() {
    var host = document.getElementById('c-daily');
    var d = DATA.daily;
    var W = 900, H = 300, L = 56, R = 20, T = 18, B = 54;
    var s = svg(W, H);

    var max = 0;
    d.forEach(function (r) { if (r.co2max > max) max = r.co2max; });
    var y = scale(0, Math.ceil(max / 200) * 200, H - B, T);
    yAxis(s, y, [0, 400, 800, 1200, 1600], L, W - R);

    var step = (W - R - L) / d.length;
    var bw = Math.max(3, step * 0.62);
    d.forEach(function (r, i) {
      var cx = L + step * (i + 0.5);
      var fill = r.co2 <= 650 ? C.blue : (r.co2 <= 1000 ? C.green : C.red);
      s.appendChild(el('rect', { x: cx - bw / 2, y: y(r.co2), width: bw, height: (H - B) - y(r.co2),
        fill: fill, opacity: .8, rx: 2 }));
      s.appendChild(el('line', { x1: cx - bw / 2, x2: cx + bw / 2, y1: y(r.co2max), y2: y(r.co2max),
        stroke: 'rgba(230,235,242,.55)', 'stroke-width': 1.6 }));
      if (i % 4 === 0) {
        s.appendChild(el('text', { x: cx, y: H - 20, 'text-anchor': 'end', class: 'ax',
          transform: 'rotate(-45 ' + cx + ' ' + (H - 20) + ')' }, r.d.slice(5)));
      }
    });
    s.appendChild(el('text', { x: L - 8, y: T + 4, 'text-anchor': 'end', class: 'ax' }, 'ppm'));

    host.appendChild(s);
    legend(host, [{ c: C.blue, t: 'daily mean ≤650', h: 1 }, { c: C.green, t: 'daily mean 651–1000', h: 1 },
                  { c: 'rgba(230,235,242,.6)', t: 'daily peak' }]);
  }

  // ---------- bands ----------
  function bands() {
    var host = document.getElementById('c-bands');
    var W = 460, H = 210, L = 14, R = 14, T = 24;
    var s = svg(W, H);
    var rows = [
      { t: 'Blue · ≤ 650 ppm', v: DATA.bands.blue || 0, c: C.blue },
      { t: 'Green · 651–1000 ppm', v: DATA.bands.green || 0, c: C.green },
      { t: 'Red · > 1000 ppm', v: DATA.bands.red || 0, c: C.red }
    ];
    var w = W - L - R;
    rows.forEach(function (r, i) {
      var yy = T + i * 60;
      s.appendChild(el('text', { x: L, y: yy, class: 'ax' }, r.t));
      s.appendChild(el('rect', { x: L, y: yy + 8, width: w, height: 16, rx: 8, fill: 'rgba(147,160,180,.12)' }));
      s.appendChild(el('rect', { x: L, y: yy + 8, width: Math.max(3, w * r.v / 100), height: 16, rx: 8, fill: r.c }));
      s.appendChild(el('text', { x: L, y: yy + 42, class: 'ax', fill: '#e6ebf2' }, r.v + ' % of all readings'));
    });
    host.appendChild(s);
  }

  // ---------- histogram ----------
  function hist() {
    var host = document.getElementById('c-hist');
    var d = DATA.hist.filter(function (r) { return r.b >= 400 && r.b <= 1300; });
    var W = 460, H = 250, L = 20, R = 12, T = 16, B = 34;
    var s = svg(W, H);
    var max = 0;
    d.forEach(function (r) { if (r.n > max) max = r.n; });
    var y = scale(0, max, H - B, T);
    var step = (W - L - R) / d.length;
    d.forEach(function (r, i) {
      var fill = r.b < 650 ? C.blue : (r.b < 1000 ? C.green : C.red);
      s.appendChild(el('rect', { x: L + step * i, y: y(r.n), width: Math.max(1, step - 1),
        height: (H - B) - y(r.n), fill: fill, opacity: .75 }));
    });
    s.appendChild(el('line', { x1: L, x2: W - R, y1: H - B, y2: H - B, class: 'gl' }));
    [400, 600, 800, 1000, 1200].forEach(function (v) {
      var i = d.findIndex(function (r) { return r.b >= v; });
      if (i < 0) return;
      s.appendChild(el('text', { x: L + step * i, y: H - 12, 'text-anchor': 'middle', class: 'ax' }, v));
    });
    host.appendChild(s);
    legend(host, [{ c: C.blue, t: 'fresh', h: 1 }, { c: C.green, t: 'normal', h: 1 }, { c: C.red, t: 'ventilate', h: 1 }]);
  }

  stats(); hourly(); night(); daily(); bands(); hist();
})();
