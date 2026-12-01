/* Business rules behind the tools. Ported from the platform (platform/src/lib), so the website and the
 * app give the same answers: e-way bill check, book-by clock, hazardous pre-check, load packing and coverage.
 */
(function () {
  "use strict";
  var R = window.RRPL, D = R.D, T = R.T;

  /* ---------- E-way bill (CGST Rule 138 and state notifications) ---------- */
  function validityDays(km, odc) {
    if (!isFinite(km) || km <= 0) return 1;
    return Math.ceil(km / (odc ? 20 : 200));
  }
  function checkEway(i, th) {
    th = th || T.eway;
    if (!th || !th.interState) return null;
    var inr = R.inr, value = Math.max(0, Number(i.value) || 0);
    var inter = i.from !== i.to || i.from === "OTHER";
    var required = false, reason = "", warnings = [];
    if (inter) {
      if (i.purpose === "job-work") { required = true; reason = "Inter-state movement to or from a job worker needs an e-way bill whatever the value."; }
      else if (value > th.interState) { required = true; reason = "Inter-state consignment above " + inr(th.interState) + "."; }
      else reason = "Inter-state consignment of " + inr(value) + " is within the " + inr(th.interState) + " limit.";
    } else if (i.from === "MH") {
      required = value > th.intraMH;
      reason = required ? "Within Maharashtra, consignments above " + inr(th.intraMH) + " need an e-way bill." : "Within Maharashtra, the limit is " + inr(th.intraMH) + ".";
    } else if (i.from === "GA") {
      required = !!i.notifiedGoods && value > th.intraGA;
      reason = required ? "Within Goa, notified goods above " + inr(th.intraGA) + " need an e-way bill."
        : i.notifiedGoods ? "Within Goa, notified goods need one only above " + inr(th.intraGA) + "."
        : "Within Goa, an e-way bill is needed only for the state's notified goods (tick More options if yours are on the list).";
    } else if (i.from === "GJ") {
      if (i.intraCity) reason = "No e-way bill is needed for movement within one city in Gujarat.";
      else {
        required = !!i.notifiedGoods && value > th.intraGJ;
        reason = required ? "Within Gujarat, specified goods above " + inr(th.intraGJ) + " need an e-way bill." : "Within Gujarat, an e-way bill is needed only for the state's specified goods above " + inr(th.intraGJ) + ".";
      }
    }
    var docs = [];
    docs.push(i.purpose === "sale" ? "Tax invoice" : i.purpose === "return" ? "Credit note or delivery challan for the return" : "Delivery challan (no sale)");
    if (required) {
      docs.push("E-way bill Part A, filled by the consignor before pickup");
      docs.push("E-way bill Part B (vehicle number), updated by RRPL at loading");
    }
    if (i.supplierAboveEInvoiceLimit && i.b2b && i.purpose === "sale") docs.push("E-invoice with IRN and QR code (supplier turnover above ₹" + th.eInvoiceTurnoverCr + " crore)");
    docs.push("GSTIN of consignor and consignee on every document");
    if (i.hazardous) {
      docs.push("Material Safety Data Sheet (MSDS), 16 sections");
      docs.push("TREM card (transport emergency card) for each product");
      docs.push("Class label and UN number on every package");
    }
    if (value === 0) warnings.push("Enter the consignment value including GST.");
    if (required && !i.distance) warnings.push("Enter the distance to see how long the e-way bill stays valid.");
    if (i.purpose === "job-work" && inter) warnings.push("Either the principal or the registered job worker may generate it.");
    return { required: required, reason: reason, validityDays: required ? validityDays(Number(i.distance) || 0, i.overDimensional) : null, documents: docs, warnings: warnings };
  }

  /* ---------- Book-by clock (all times IST, UTC+05:30) ---------- */
  var IST = 330 * 60000;
  function laneFor(o, d) {
    for (var k = 0; k < T.lanes.length; k++) if (T.lanes[k][0] === o && T.lanes[k][1] === d) return { origin: o, destination: d, cutoff: T.lanes[k][2], transitDays: T.lanes[k][3] };
    return null;
  }
  function addOpenDays(day, n, closed) {
    var d = new Date(day.getTime()), left = n;
    while (left > 0) { d.setUTCDate(d.getUTCDate() + 1); if (closed.indexOf(d.getUTCDay()) === -1) left--; }
    return d;
  }
  /* Returns the next cut-off instant and the delivery date (as an IST-shifted Date: read its UTC fields). */
  function nextBookBy(lane, now, extraDays) {
    now = now || new Date();
    var hm = lane.cutoff.split(":"), closed = T.closedDays;
    var ist = new Date(now.getTime() + IST);
    var day = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), +hm[0], +hm[1], 0));
    var rolled = false;
    while (closed.indexOf(day.getUTCDay()) !== -1 || day.getTime() <= ist.getTime()) { day.setUTCDate(day.getUTCDate() + 1); rolled = true; }
    var delivery = addOpenDays(day, Math.max(0, lane.transitDays) + (extraDays || 0), closed);
    var cutoffAt = new Date(day.getTime() - IST);
    return { cutoffAt: cutoffAt, cutoffIst: day, msLeft: cutoffAt.getTime() - now.getTime(), delivery: delivery, rolledOver: rolled };
  }
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function istDayLabel(d, now) {
    now = now || new Date();
    var today = new Date(now.getTime() + IST);
    var diff = Math.round((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())) / 86400000);
    var base = DAYS[d.getUTCDay()] + " " + d.getUTCDate() + " " + MONTHS[d.getUTCMonth()];
    return diff === 0 ? "today, " + base : diff === 1 ? "tomorrow, " + base : base;
  }
  function istTime(d) {
    var h = d.getUTCHours(), m = d.getUTCMinutes(), ap = h >= 12 ? "pm" : "am";
    h = h % 12 || 12;
    return h + (m ? ":" + String(m).padStart(2, "0") : ":00") + " " + ap;
  }

  /* ---------- Hazardous pre-check ---------- */
  function normaliseUn(q) { var m = /^\s*(?:UN|NA)?\s*-?\s*(\d{4})\s*$/i.exec(q); return m ? m[1] : null; }
  function checkHazmat(q) {
    var un = normaliseUn(q), s = String(q || "").trim().toLowerCase(), list = T.hazmat;
    var g = un ? list.filter(function (x) { return x.un === un; })[0] : s.length >= 3 ? list.filter(function (x) { return x.name.toLowerCase().indexOf(s) !== -1; })[0] : null;
    if (!g) return { found: false, status: "unknown", message: un ? "UN" + un + " is not on our list yet. Send the MSDS and our hazmat desk will confirm before you book." : "Enter a 4-digit UN number (for example 1263) or a product name." };
    var refused = T.refusedClasses.indexOf(g.cls) !== -1 || T.refusedClasses.indexOf(g.cls.split(".")[0]) !== -1;
    var status = refused ? "refused" : g.status;
    var msg = status === "refused" ? "We do not carry UN" + g.un + " " + g.name + " (class " + g.cls + ")."
      : status === "conditional" ? "We carry UN" + g.un + " " + g.name + " with conditions: " + (g.conditions || "ask the hazmat desk") + "."
      : "We carry UN" + g.un + " " + g.name + " (class " + g.cls + (g.pg ? ", packing group " + g.pg : "") + ") in packs.";
    return { found: true, status: status, good: g, message: msg };
  }
  var ready = { lanes: function () { return T.lanes.length > 0; }, trucks: function () { return T.trucks.length > 0; }, hazmat: function () { return T.hazmat.length > 0 || T.refusedClasses.length > 0; }, eway: function () { return !!(T.eway && T.eway.interState); } };

  /* ---------- Load packing (extreme-point heuristic, cm and kg) ---------- */
  var EPS = 0.001;
  function overlaps(a, x, y, z, l, h, w) {
    return x < a.x + a.l - EPS && x + l > a.x + EPS && y < a.y + a.h - EPS && y + h > a.y + EPS && z < a.z + a.w - EPS && z + w > a.z + EPS;
  }
  function pack(truck, items) {
    var pieces = [];
    items.forEach(function (it) { for (var i = 0; i < Math.max(0, Math.floor(it.qty)); i++) pieces.push({ item: it, index: i }); });
    pieces.sort(function (a, b) { return b.item.kg - a.item.kg || b.item.l * b.item.w * b.item.h - a.item.l * a.item.w * a.item.h; });
    var stackable = {}; items.forEach(function (i) { stackable[i.id] = i.stackable !== false; });
    var placements = [], points = [{ x: 0, y: 0, z: 0 }], usedKg = 0, unplaced = {};
    var miss = function (id, reason) { if (unplaced[id]) unplaced[id].count++; else unplaced[id] = { itemId: id, count: 1, reason: reason }; };
    pieces.forEach(function (pc) {
      var it = pc.item;
      var fits = it.h <= truck.h && ((it.l <= truck.l && it.w <= truck.w) || (it.w <= truck.l && it.l <= truck.w));
      if (!fits) { miss(it.id, "too-big"); return; }
      if (usedKg + it.kg > truck.payloadKg + EPS) { miss(it.id, "weight"); return; }
      points.sort(function (a, b) { return a.x - b.x || a.y - b.y || a.z - b.z; });
      var placed = null, used = -1;
      outer: for (var pi = 0; pi < points.length; pi++) {
        var p = points[pi], orients = [[it.l, it.w], [it.w, it.l]];
        for (var o = 0; o < 2; o++) {
          var l = orients[o][0], w = orients[o][1];
          if (p.x + l > truck.l + EPS || p.y + it.h > truck.h + EPS || p.z + w > truck.w + EPS) continue;
          if (p.y > EPS) {
            var s = p.support;
            if (!s || !stackable[s.itemId]) continue;
            if (p.x + l > s.x + s.l + EPS || p.z + w > s.z + s.w + EPS) continue;
          }
          var clash = false;
          for (var q = 0; q < placements.length; q++) if (overlaps(placements[q], p.x, p.y, p.z, l, it.h, w)) { clash = true; break; }
          if (clash) continue;
          placed = { itemId: it.id, index: pc.index, x: p.x, y: p.y, z: p.z, l: l, w: w, h: it.h };
          used = pi; break outer;
        }
      }
      if (!placed) { miss(it.id, "space"); return; }
      placements.push(placed); usedKg += it.kg;
      points.splice(used, 1);
      points.push({ x: placed.x + placed.l, y: placed.y, z: placed.z }, { x: placed.x, y: placed.y, z: placed.z + placed.w }, { x: placed.x, y: placed.y + placed.h, z: placed.z, support: placed });
      points = points.filter(function (pt) { return !placements.some(function (q2) { return overlaps(q2, pt.x, pt.y, pt.z, EPS, EPS, EPS); }); });
    });
    var vol = truck.l * truck.w * truck.h, usedVol = placements.reduce(function (s, p) { return s + p.l * p.w * p.h; }, 0);
    var un = Object.keys(unplaced).map(function (k) { return unplaced[k]; });
    return {
      placements: placements, unplaced: un, usedKg: usedKg,
      usedVolumePct: vol ? Math.round(usedVol / vol * 1000) / 10 : 0,
      usedWeightPct: truck.payloadKg ? Math.round(usedKg / truck.payloadKg * 1000) / 10 : 0,
      floorUsed: placements.reduce(function (m, p) { return Math.max(m, p.x + p.l); }, 0),
      fitsAll: un.length === 0
    };
  }
  var ft = function (f) { return Math.round(f * 30.48); };
  function trucksCm() { return T.trucks.map(function (t) { return { id: t.id, name: t.name, l: ft(t.l), w: ft(t.w), h: ft(t.h), payloadKg: t.kg }; }); }
  function smallestTruck(items) {
    var ts = trucksCm().sort(function (a, b) { return a.l * a.w * a.h - b.l * b.w * b.h || a.payloadKg - b.payloadKg; });
    for (var i = 0; i < ts.length; i++) { var r = pack(ts[i], items); if (r.fitsAll) return { truck: ts[i], result: r }; }
    return null;
  }

  /* ---------- Places, branches and coverage ---------- */
  var placeByName = {};
  T.places.forEach(function (p) { placeByName[R.norm(p[0])] = { name: p[0], lat: p[1], lon: p[2], region: p[3] }; });
  function findPlace(q) {
    var n = R.norm(q).replace(/^(near|at|in)\s+/, "");
    if (!n) return null;
    if (T.placeAliases[n]) n = R.norm(T.placeAliases[n]);
    if (D.aliases[n]) { var b = D.aliases[n]; n = R.norm(T.branchPlace[b] || b.replace(/ \(.*\)$/, "")); }
    if (placeByName[n]) return placeByName[n];
    var keys = Object.keys(placeByName);
    for (var i = 0; i < keys.length; i++) if (keys[i].indexOf(n) === 0 && n.length >= 3) return placeByName[keys[i]];
    return null;
  }
  var branchPts = D.branches.filter(function (b) { return b.kind !== "corporate"; }).map(function (b) {
    var p = placeByName[R.norm(T.branchPlace[b.town] || b.town.replace(/ \(.*\)$/, ""))];
    return p ? { b: b, lat: p.lat, lon: p.lon, place: p.name } : null;
  }).filter(Boolean);
  function km(a, b) {
    var r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
    var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }
  function nearestBranch(p, kinds) {
    var best = null;
    branchPts.forEach(function (bp) {
      if (kinds && kinds.indexOf(bp.b.kind) === -1) return;
      var d = km(p, bp);
      if (!best || d < best.km) best = { branch: bp.b, km: d, place: bp.place };
    });
    return best;
  }
  /* Who serves a town, how, and how many days from an origin region. */
  function coverage(q, origin) {
    origin = origin || "mumbai";
    var p = findPlace(q);
    if (!p) return { found: false, query: q };
    var at = branchPts.filter(function (bp) { return bp.place === p.name; }).map(function (bp) { return bp.b; });
    var near = nearestBranch(p, ["office", "area-office", "representative"]);
    var status, via = near && near.branch, extra = 0;
    var office = at.filter(function (b) { return b.kind === "office" || b.kind === "area-office"; })[0];
    if (office) { status = "branch"; via = office; }
    else if (at.length && at[0].kind === "representative") { status = "representative"; via = at[0]; }
    else if (at.length && at[0].kind === "doorstep") { status = "doorstep"; extra = T.doorstepExtraDays; }
    else if (p.region !== "other" && near && near.km <= T.doorstepRadiusKm) { status = "doorstep"; extra = near.km > 15 ? T.doorstepExtraDays : 0; }
    else { status = "partner"; extra = T.partnerExtraDays; }
    var region = p.region !== "other" ? p.region : via.region;
    var lane = laneFor(origin, region);
    return {
      found: true, place: p, status: status, covered: status !== "partner", via: via, km: near ? Math.round(near.km) : null,
      region: region, lane: lane, days: lane ? lane.transitDays + extra : null, extraDays: extra
    };
  }
  var STATUS = { branch: "RRPL branch", representative: "RRPL representative", doorstep: "Door-step delivery", partner: "Through a partner" };
  function regionOfTown(name) { var c = coverage(name); return c.found ? c.region : null; }

  R.logic = {
    ready: ready, checkEway: checkEway, laneFor: laneFor, nextBookBy: nextBookBy, istDayLabel: istDayLabel, istTime: istTime, IST: IST,
    checkHazmat: checkHazmat, normaliseUn: normaliseUn, pack: pack, smallestTruck: smallestTruck, trucksCm: trucksCm,
    findPlace: findPlace, coverage: coverage, nearestBranch: nearestBranch, km: km, branchPts: branchPts, STATUS: STATUS, regionOfTown: regionOfTown
  };
})();
