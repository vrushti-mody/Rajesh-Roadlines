/* 3D load planner. A small orthographic renderer on <canvas> (no libraries): the truck body with RRPL
 * logos, the packed load, drag to turn, and "Play loading" to watch it fill from the rear door.
 * Packing comes from logic.js (same rules as the platform's load planner).
 */
(function () {
  "use strict";
  var R = window.RRPL, L = R.logic, T = R.T, $ = R.$, esc = R.esc;
  var root = $("#pl"); if (!root) return;
  var canvas = $("#pl-canvas"), ctx = canvas.getContext("2d"), view = canvas.parentNode;
  var trucks = L.trucksCm();
  if (!trucks.length) {
    root.innerHTML = '<div class="pl-empty"><h3>Truck sizes are not set up yet</h3><p>Once RRPL adds its trucks (inside body size and payload) in the admin, this planner packs your load in 3D and picks the smallest truck. Until then, call <a href="tel:+912262284444">022-6228 4444</a> and we will suggest the vehicle.</p></div>';
    return;
  }
  var COLORS = ["#e2a65e", "#5aa9e6", "#7cc87a", "#e9779f", "#b49cf0", "#f2cf52", "#4fbfb2", "#ff8f66"];
  var items = [], nextId = 1, truck = trucks[2], result = null;
  var cam = { yaw: 0.62, pitch: 0.42, zoom: 1 }, bodyClosed = false, anim = null;
  var logo = new Image(); logo.src = "assets/brand/logo.png"; logo.onload = function () { draw(); };
  var qs = new URLSearchParams(location.search);

  /* ---------- items ---------- */
  function addItem(p, qty) {
    items.push({ id: "i" + nextId++, name: p.name, l: p.l, w: p.w, h: p.h, kg: p.kg, qty: qty || 1, stackable: p.stackable !== false, color: COLORS[(nextId - 2) % COLORS.length] });
  }
  var presetSel = $("#pl-preset");
  presetSel.innerHTML = T.packages.map(function (p, i) { return '<option value="' + i + '">' + esc(p.name) + "</option>"; }).join("") + '<option value="custom">Custom box</option>';
  $("#pl-truck").innerHTML = trucks.map(function (t, i) { return '<option value="' + i + '">' + esc(t.name) + "</option>"; }).join("");

  function itemsHtml() {
    return items.map(function (it) {
      var f = function (k, lab, max) { return '<label>' + lab + '<input type="number" min="1" max="' + max + '" inputmode="numeric" data-k="' + k + '" value="' + it[k] + '"></label>'; };
      return '<div class="pl-item" data-id="' + it.id + '"><div class="pl-item-head"><span class="pl-swatch" style="background:' + it.color + '"></span>' +
        '<input aria-label="Name" data-k="name" value="' + esc(it.name) + '"><button class="rm" type="button" aria-label="Remove ' + esc(it.name) + '">✕</button></div>' +
        '<div class="pl-dims">' + f("l", "L cm", 1300) + f("w", "W cm", 260) + f("h", "H cm", 300) + f("kg", "kg each", 30000) + f("qty", "Qty", 500) + "</div>" +
        '<label class="pl-stack"><input type="checkbox" data-k="stackable"' + (it.stackable ? " checked" : "") + "> Other packages can sit on top</label></div>";
    }).join("") || '<p class="muted">Add a package below.</p>';
  }
  function renderItems() { $("#pl-items").innerHTML = itemsHtml(); }
  $("#pl-items").addEventListener("input", function (e) {
    var row = e.target.closest(".pl-item"), k = e.target.getAttribute("data-k"); if (!row || !k) return;
    var it = items.filter(function (x) { return x.id === row.getAttribute("data-id"); })[0];
    if (k === "name") it.name = e.target.value;
    else if (k === "stackable") it.stackable = e.target.checked;
    else { var v = Math.max(0, Math.min(+e.target.max, Math.round(+e.target.value || 0))); if (!v) return; it[k] = v; }
    schedule();
  });
  $("#pl-items").addEventListener("change", function (e) { if (e.target.getAttribute("data-k") === "stackable") { var row = e.target.closest(".pl-item"); items.filter(function (x) { return x.id === row.getAttribute("data-id"); })[0].stackable = e.target.checked; schedule(); } });
  $("#pl-items").addEventListener("click", function (e) {
    var b = e.target.closest(".rm"); if (!b) return;
    var id = b.closest(".pl-item").getAttribute("data-id");
    items = items.filter(function (x) { return x.id !== id; }); renderItems(); repack();
  });
  $("#pl-add").addEventListener("click", function () {
    var v = presetSel.value;
    addItem(v === "custom" ? { name: "Custom box", l: 100, w: 80, h: 80, kg: 100, stackable: true } : T.packages[+v], v === "custom" ? 1 : 4);
    renderItems(); repack();
  });
  $("#pl-truck").addEventListener("change", function () { truck = trucks[+this.value]; repack(); });
  $("#pl-smallest").addEventListener("click", function () {
    var s = L.smallestTruck(items);
    if (s) { truck = trucks.filter(function (t) { return t.id === s.truck.id; })[0]; $("#pl-truck").value = trucks.indexOf(truck); repack(); play(); }
    else { truck = trucks[trucks.length - 1]; $("#pl-truck").value = trucks.length - 1; repack(); }
  });
  var timer = null;
  function schedule() { clearTimeout(timer); timer = setTimeout(repack, 250); }

  /* ---------- packing and stats ---------- */
  function repack() {
    anim = null;
    result = L.pack(truck, items);
    var byId = {}; items.forEach(function (i) { byId[i.id] = i; });
    var totalKg = items.reduce(function (s, i) { return s + i.kg * i.qty; }, 0), pieces = items.reduce(function (s, i) { return s + i.qty; }, 0);
    var meter = function (label, pct, txt) {
      return '<div class="pl-meter' + (pct > 100 ? " over" : "") + '"><div><span>' + label + "</span><strong>" + txt + '</strong></div><div class="bar"><span style="width:' + Math.min(100, pct) + '%"></span></div></div>';
    };
    var reasons = { space: "no room left", weight: "over the payload", "too-big": "too big for this body" };
    var un = result.unplaced.map(function (u) { return "<li>" + u.count + " × " + esc(byId[u.itemId].name) + ": " + reasons[u.reason] + "</li>"; }).join("");
    var ft = function (cm) { return (cm / 30.48).toFixed(1).replace(/\.0$/, ""); };
    var msg = !items.length ? "" : result.fitsAll
      ? '<p class="pl-msg ok">Everything fits: ' + pieces + " packages, " + totalKg.toLocaleString("en-IN") + " kg.</p>"
      : '<p class="pl-msg bad">' + result.unplaced.reduce(function (s, u) { return s + u.count; }, 0) + " packages do not fit.</p><ul class=\"muted\">" + un + "</ul>";
    $("#pl-stats").innerHTML = msg +
      '<p class="muted">' + esc(truck.name) + ": body " + ft(truck.l) + " × " + ft(truck.w) + " × " + ft(truck.h) + " ft, payload " + truck.payloadKg.toLocaleString("en-IN") + " kg</p>" +
      meter("Space used", result.usedVolumePct, result.usedVolumePct + "%") +
      meter("Payload used", result.usedWeightPct, result.usedKg.toLocaleString("en-IN") + " kg") +
      meter("Floor length used", result.floorUsed / truck.l * 100, (result.floorUsed / 100).toFixed(1) + " of " + (truck.l / 100).toFixed(1) + " m") +
      (items.length ? '<button class="btn btn-primary btn-sm btn-block" type="button" data-wa="' + esc("Hello RRPL, I need a " + truck.name + " for: " + items.map(function (i) { return i.qty + " × " + i.name; }).join(", ") + " (" + totalKg.toLocaleString("en-IN") + " kg).") + '">Ask for this truck on WhatsApp</button>' : "");
    draw();
  }

  /* ---------- camera ---------- */
  var dpr = 1, W = 0, H = 0;
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = view.clientWidth; H = view.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    draw();
  }
  function basis() {
    var cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    var d = [cp * sy, sp, cp * cy], r = [cy, 0, -sy];
    var u = [d[1] * r[2] - d[2] * r[1], d[2] * r[0] - d[0] * r[2], d[0] * r[1] - d[1] * r[0]];
    return { d: d, r: r, u: u };
  }
  var B, center, scale, ox, oy;
  function setupProjection() {
    B = basis();
    var cab = cabDims();
    center = [(truck.l - cab.l) / 2, truck.h * 0.2, truck.w / 2];
    var pts = [], xs = [-cab.l - 20, truck.l + 20], ys = [-130, truck.h + 10], zs = [-10, truck.w + 10];
    xs.forEach(function (x) { ys.forEach(function (y) { zs.forEach(function (z) { pts.push(raw([x, y, z])); }); }); });
    var minX = Math.min.apply(null, pts.map(function (p) { return p[0]; })), maxX = Math.max.apply(null, pts.map(function (p) { return p[0]; }));
    var minY = Math.min.apply(null, pts.map(function (p) { return p[1]; })), maxY = Math.max.apply(null, pts.map(function (p) { return p[1]; }));
    var top = 56, pad = 24;
    scale = Math.min((W - pad * 2) / (maxX - minX), (H - top - pad * 2) / (maxY - minY)) * cam.zoom;
    ox = W / 2 - (minX + maxX) / 2 * scale; oy = top + (H - top) / 2 + (minY + maxY) / 2 * scale;
  }
  function raw(p) { var x = p[0] - center[0], y = p[1] - center[1], z = p[2] - center[2]; return [x * B.r[0] + y * B.r[1] + z * B.r[2], x * B.u[0] + y * B.u[1] + z * B.u[2], -(x * B.d[0] + y * B.d[1] + z * B.d[2])]; }
  function proj(p) { var q = raw(p); return [ox + q[0] * scale, oy - q[1] * scale, q[2]]; }
  function cabDims() { return { l: Math.min(200, Math.max(140, truck.l * 0.22)), top: Math.min(truck.h, 210) * 0.95 }; }

  /* ---------- drawing ---------- */
  var LIGHT = (function () { var v = [0.45, 0.85, 0.3], n = Math.hypot(v[0], v[1], v[2]); return [v[0] / n, v[1] / n, v[2] / n]; })();
  function shade(hex, f) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    return "rgb(" + Math.round(Math.min(255, r * f)) + "," + Math.round(Math.min(255, g * f)) + "," + Math.round(Math.min(255, b * f)) + ")";
  }
  var FACES = [
    { n: [1, 0, 0], c: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] }, { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
    { n: [0, 1, 0], c: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]] }, { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
    { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] }, { n: [0, 0, -1], c: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]] }
  ];
  /* box: {x0,y0,z0,x1,y1,z1,color,alpha,stroke,decor(faceIndex, corners)} */
  function corner(b, c) { return [c[0] ? b.x1 : b.x0, c[1] ? b.y1 : b.y0, c[2] ? b.z1 : b.z0]; }
  function drawBox(b) {
    FACES.forEach(function (f, fi) {
      var dot = f.n[0] * B.d[0] + f.n[1] * B.d[1] + f.n[2] * B.d[2];
      if (dot <= 1e-6) return;
      var pts = f.c.map(function (c) { return proj(corner(b, c)); });
      var lit = 0.62 + 0.42 * Math.max(0, f.n[0] * LIGHT[0] + f.n[1] * LIGHT[1] + f.n[2] * LIGHT[2]);
      ctx.globalAlpha = b.alpha == null ? 1 : b.alpha;
      ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.closePath();
      ctx.fillStyle = shade(b.color, lit); ctx.fill();
      if (b.stroke) { ctx.globalAlpha = b.strokeAlpha == null ? 1 : b.strokeAlpha; ctx.strokeStyle = b.stroke; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.globalAlpha = 1;
      if (b.decor) b.decor(fi, f, b);
    });
  }
  /* Painter's order for non-overlapping boxes: along any axis that separates two boxes, the one on the
     camera's side is drawn later. Topological sort of those constraints. */
  function order(boxes) {
    var n = boxes.length, after = [], indeg = new Array(n).fill(0), d = B.d;
    var rect = boxes.map(function (b) {
      var xs = [], ys = [];
      [[0, 0, 0], [1, 1, 1], [1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, 0, 1], [0, 1, 1]].forEach(function (c) { var p = proj(corner(b, c)); xs.push(p[0]); ys.push(p[1]); });
      return [Math.min.apply(null, xs), Math.max.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, ys)];
    });
    for (var i = 0; i < n; i++) after.push([]);
    for (i = 0; i < n; i++) for (var j = i + 1; j < n; j++) {
      var a = rect[i], c = rect[j];
      if (a[1] <= c[0] || c[1] <= a[0] || a[3] <= c[2] || c[3] <= a[2]) continue;
      var A = boxes[i], Bx = boxes[j], front = null;
      var axes = [["x0", "x1", d[0]], ["y0", "y1", d[1]], ["z0", "z1", d[2]]];
      for (var k = 0; k < 3 && front == null; k++) {
        var lo = axes[k][0], hi = axes[k][1], s = axes[k][2];
        if (Math.abs(s) < 1e-6) continue;
        if (A[hi] <= Bx[lo] + 0.01) front = s > 0 ? j : i;
        else if (Bx[hi] <= A[lo] + 0.01) front = s > 0 ? i : j;
      }
      if (front == null) continue;
      var back = front === i ? j : i;
      after[back].push(front); indeg[front]++;
    }
    var depth = boxes.map(function (b) { return proj([(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2])[2]; });
    var ready = [], out = [];
    for (i = 0; i < n; i++) if (!indeg[i]) ready.push(i);
    while (out.length < n) {
      if (!ready.length) { /* cycle: fall back to depth for the rest */
        var rest = []; for (i = 0; i < n; i++) if (indeg[i] > 0) rest.push(i);
        rest.sort(function (p, q) { return depth[q] - depth[p]; }); rest.forEach(function (r) { indeg[r] = -1; out.push(r); }); break;
      }
      ready.sort(function (p, q) { return depth[q] - depth[p]; });
      var cur = ready.shift(); out.push(cur);
      after[cur].forEach(function (m) { if (--indeg[m] === 0) ready.push(m); });
    }
    return out.map(function (k2) { return boxes[k2]; });
  }

  function logoOn(face, b, flip) {
    /* Draw the logo on an outer side face; flip mirrors it so it reads correctly from that side. */
    if (!logo.complete || !logo.naturalWidth) return;
    var Lx = b.x1 - b.x0 - 40, iw = logo.naturalWidth, ih = logo.naturalHeight;
    var w = Math.min(Lx * 0.82, (truck.h * 0.42) * iw / ih), h = w * ih / iw;
    var xm = (b.x0 + b.x1) / 2, ym = truck.h * 0.56, z = face.n[2] > 0 ? b.z1 : b.z0;
    var xl = flip ? xm + w / 2 : xm - w / 2, xr = flip ? xm - w / 2 : xm + w / 2;
    var s0 = proj([xl, ym + h / 2, z]), s1 = proj([xr, ym + h / 2, z]), s3 = proj([xl, ym - h / 2, z]);
    ctx.save();
    ctx.globalAlpha = bodyClosed ? 1 : 0.28;
    ctx.setTransform((s1[0] - s0[0]) / iw * dpr, (s1[1] - s0[1]) / iw * dpr, (s3[0] - s0[0]) / ih * dpr, (s3[1] - s0[1]) / ih * dpr, s0[0] * dpr, s0[1] * dpr);
    ctx.drawImage(logo, 0, 0);
    ctx.restore();
  }
  function stripe(face, b) {
    var z = face.n[2] > 0 ? b.z1 : b.z0, y0 = truck.h * 0.12, y1 = truck.h * 0.17;
    var pts = [[b.x0 + 4, y0, z], [b.x1 - 4, y0, z], [b.x1 - 4, y1, z], [b.x0 + 4, y1, z]].map(proj);
    ctx.globalAlpha = bodyClosed ? 1 : 0.3;
    ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.closePath(); ctx.fillStyle = "#e31b23"; ctx.fill();
    ctx.globalAlpha = 1;
  }

  function sceneBoxes(now) {
    var Lb = truck.l, Wb = truck.w, Hb = truck.h, cab = cabDims(), out = [];
    var wall = bodyClosed ? { color: "#f4f3fb", alpha: 1, stroke: "#9b98c4" } : { color: "#d9d7f0", alpha: 0.12, stroke: "#cfcdf0", strokeAlpha: 0.7 };
    out.push({ x0: 0, x1: Lb, y0: -10, y1: 0, z0: -5, z1: Wb + 5, color: "#9a9aa6", stroke: "#5c5c68", decor: function (fi) {
      if (fi !== 2) return; ctx.strokeStyle = "rgba(255,255,255,.18)"; ctx.lineWidth = 1;
      for (var x = 100; x < Lb; x += 100) { var a = proj([x, 0, 0]), c = proj([x, 0, Wb]); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); }
    } });
    out.push({ x0: -6, x1: 0, y0: 0, y1: Hb, z0: -5, z1: Wb + 5, color: wall.color, alpha: bodyClosed ? 1 : 0.35, stroke: wall.stroke, strokeAlpha: wall.strokeAlpha });
    [[-5, 0, false], [Wb, Wb + 5, true]].forEach(function (s) {
      out.push({ x0: 0, x1: Lb, y0: 0, y1: Hb, z0: s[0], z1: s[1], color: wall.color, alpha: wall.alpha, stroke: wall.stroke, strokeAlpha: wall.strokeAlpha, decor: function (fi, f, b) {
        if (f.n[2] === 0) return;
        var outer = (s[2] && f.n[2] > 0) || (!s[2] && f.n[2] < 0);
        if (!outer) return;
        stripe(f, b); logoOn(f, b, !s[2]);
      } });
    });
    if (bodyClosed) {
      out.push({ x0: -6, x1: Lb, y0: Hb, y1: Hb + 5, z0: -5, z1: Wb + 5, color: "#ecebf7", stroke: "#9b98c4" });
      out.push({ x0: Lb, x1: Lb + 5, y0: 0, y1: Hb, z0: -5, z1: Wb + 5, color: "#e7e6f4", stroke: "#9b98c4", decor: function (fi, f, b) {
        if (fi !== 0) return; var a = proj([b.x1, 4, Wb / 2]), c = proj([b.x1, Hb - 4, Wb / 2]); ctx.strokeStyle = "#9b98c4"; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke();
      } });
    }
    /* cab */
    out.push({ x0: -cab.l - 8, x1: -14, y0: -70, y1: cab.top, z0: 0, z1: Wb, color: "#d7232b", stroke: "#7d0f14", decor: function (fi, f, b) {
      var g;
      if (fi === 1) g = [[b.x0, cab.top * 0.5, 12], [b.x0, cab.top * 0.5, Wb - 12], [b.x0, cab.top - 14, Wb - 18], [b.x0, cab.top - 14, 18]];
      else if (fi === 4 || fi === 5) { var z = fi === 4 ? b.z1 : b.z0; g = [[b.x0 + 16, cab.top * 0.5, z], [b.x0 + cab.l * 0.45, cab.top * 0.5, z], [b.x0 + cab.l * 0.45, cab.top - 16, z], [b.x0 + 26, cab.top - 16, z]]; }
      if (g) { var p = g.map(proj); ctx.beginPath(); p.forEach(function (q, i) { if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }); ctx.closePath(); ctx.fillStyle = "#9fc3e6"; ctx.globalAlpha = 0.9; ctx.fill(); ctx.globalAlpha = 1; }
      if (fi === 1) { var a = proj([b.x0, -40, 10]), c = proj([b.x0, -40, Wb - 10]); ctx.strokeStyle = "#f8c808"; ctx.lineWidth = 3 * scale / 2; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); ctx.lineWidth = 1; }
    } });
    /* cargo */
    if (result) {
      var byId = {}; items.forEach(function (i) { byId[i.id] = i; });
      var n = result.placements.length, step = anim ? anim.step : 0, dur = anim ? anim.dur : 0;
      result.placements.forEach(function (p, k) {
        var x = p.x;
        if (anim) {
          var t = (now - anim.start - k * step) / dur;
          if (t < 0) return;
          if (t < 1) { var e = 1 - Math.pow(1 - t, 3); x = Lb + 60 + (p.x - Lb - 60) * e; }
        }
        out.push({ x0: x, x1: x + p.l, y0: p.y, y1: p.y + p.h, z0: p.z, z1: p.z + p.w, color: byId[p.itemId] ? byId[p.itemId].color : "#ccc", stroke: "rgba(20,16,60,.45)" });
      });
      if (anim && now - anim.start > (n - 1) * step + dur) anim = null;
    }
    return out;
  }

  function wheel(x, z, r) {
    var pts = [];
    for (var i = 0; i < 20; i++) { var a = i / 20 * Math.PI * 2; pts.push(proj([x + Math.cos(a) * r, -70 - r * 0.15 + Math.sin(a) * r, z])); }
    ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.closePath();
    ctx.fillStyle = "#16161c"; ctx.fill(); ctx.strokeStyle = "#a9a9b8"; ctx.lineWidth = 1.5; ctx.stroke(); ctx.lineWidth = 1;
  }
  function draw(now) {
    if (!W || !H) return;
    now = now || performance.now();
    setupProjection();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    var cab = cabDims(), Lb = truck.l, Wb = truck.w, r = 48;
    /* ground shadow */
    var g = [[-cab.l - 40, -125, -30], [Lb + 40, -125, -30], [Lb + 40, -125, Wb + 30], [-cab.l - 40, -125, Wb + 30]].map(proj);
    ctx.beginPath(); g.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.closePath(); ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.fill();
    /* wheels and chassis, far side first */
    var axles = [-cab.l + 60, Lb * 0.62, Lb * 0.62 + (Lb > 700 ? 110 : 0)];
    if (Lb > 900) axles.push(Lb * 0.82);
    var farZ = B.d[2] > 0 ? 8 : Wb - 8, nearZ = B.d[2] > 0 ? Wb - 8 : 8;
    axles.forEach(function (x) { wheel(x, farZ, r); });
    drawBox({ x0: -cab.l, x1: Lb - 20, y0: -75, y1: -10, z0: 30, z1: Wb - 30, color: "#4a4a55", stroke: "#26262e" });
    axles.forEach(function (x) { wheel(x, nearZ, r); });
    order(sceneBoxes(now)).forEach(drawBox);
    if (anim) requestAnimationFrame(draw);
  }
  function play() {
    if (!result || !result.placements.length) return;
    var n = result.placements.length, step = Math.max(25, Math.min(320, 7000 / n));
    anim = { start: performance.now() + 200, step: step, dur: Math.min(600, step * 3) };
    requestAnimationFrame(draw);
  }

  /* ---------- controls ---------- */
  $("#pl-play").addEventListener("click", play);
  $("#pl-body").addEventListener("click", function () {
    bodyClosed = !bodyClosed; this.setAttribute("aria-pressed", bodyClosed); this.textContent = bodyClosed ? "Open the body" : "Close the body"; draw();
  });
  var VIEWS = { side: [0, 0.12], rear: [Math.PI / 2, 0.22], top: [0, 1.52], iso: [0.62, 0.42] };
  R.$$("[data-view]").forEach(function (b) { b.addEventListener("click", function () { var v = VIEWS[b.getAttribute("data-view")]; cam.yaw = v[0]; cam.pitch = v[1]; cam.zoom = 1; draw(); }); });
  var pointers = {}, lastDist = 0;
  canvas.addEventListener("pointerdown", function (e) { canvas.setPointerCapture(e.pointerId); pointers[e.pointerId] = [e.clientX, e.clientY]; });
  canvas.addEventListener("pointermove", function (e) {
    if (!pointers[e.pointerId]) return;
    var ids = Object.keys(pointers);
    if (ids.length === 2) {
      pointers[e.pointerId] = [e.clientX, e.clientY];
      var a = pointers[ids[0]], b = pointers[ids[1]], dist = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (lastDist) cam.zoom = Math.max(0.5, Math.min(3, cam.zoom * dist / lastDist));
      lastDist = dist; draw(); return;
    }
    var p = pointers[e.pointerId], dx = e.clientX - p[0], dy = e.clientY - p[1];
    pointers[e.pointerId] = [e.clientX, e.clientY];
    cam.yaw -= dx * 0.01; cam.pitch = Math.max(0.02, Math.min(1.55, cam.pitch + dy * 0.01));
    if (!anim) draw();
  });
  var up = function (e) { delete pointers[e.pointerId]; lastDist = 0; };
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("wheel", function (e) { e.preventDefault(); cam.zoom = Math.max(0.5, Math.min(3, cam.zoom * (e.deltaY > 0 ? 0.92 : 1.08))); if (!anim) draw(); }, { passive: false });
  canvas.tabIndex = 0;
  canvas.addEventListener("keydown", function (e) {
    var k = { ArrowLeft: [0.15, 0], ArrowRight: [-0.15, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key];
    if (!k) return; e.preventDefault(); cam.yaw += k[0]; cam.pitch = Math.max(0.02, Math.min(1.55, cam.pitch + k[1])); draw();
  });
  if ("ResizeObserver" in window) new ResizeObserver(resize).observe(view); else window.addEventListener("resize", resize);

  /* ---------- start ---------- */
  var pk = qs.get("pkg"), q = +qs.get("qty");
  if (pk != null && T.packages[+pk]) addItem(T.packages[+pk], Math.max(1, Math.min(400, q || 10)));
  else { addItem(T.packages[0], 6); addItem(T.packages[1], 10); addItem(T.packages[4], 40); }
  var s = L.smallestTruck(items);
  truck = s ? trucks.filter(function (t) { return t.id === s.truck.id; })[0] : trucks[trucks.length - 1];
  $("#pl-truck").value = trucks.indexOf(truck);
  renderItems(); resize(); repack();
  var played = false;
  if ("IntersectionObserver" in window) new IntersectionObserver(function (en, obs) { if (en[0].isIntersecting && !played) { played = true; play(); obs.disconnect(); } }, { threshold: 0.4 }).observe(view);
})();
