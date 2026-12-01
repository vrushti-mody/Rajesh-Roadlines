/* RRPL site core: shared helpers, language, navigation, galleries and the photo viewer.
 * Every page loads this first. Page features live in widgets.js, planner.js and chat.js.
 */
(function () {
  "use strict";
  var D = window.RRPL_DATA, T = window.RRPL_TOOLS, C = window.RRPL_CONFIG || {}, I = window.RRPL_I18N;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } },
    json: function (k, fallback) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; } },
    setJson: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
  };
  var norm = function (s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim(); };
  function telHref(p) {
    var d = String(p).replace(/\D/g, "");
    return "+91" + (d.length === 10 && /^[6-9]/.test(d) ? d : d.replace(/^0/, ""));
  }
  function waUrl(text) {
    var n = C.whatsappNumber ? String(C.whatsappNumber).replace(/\D/g, "") : "";
    return "https://wa.me/" + n + "?text=" + encodeURIComponent(text);
  }
  function openWa(text) { window.open(waUrl(text), "_blank", "noopener"); }
  var inr = function (n) { return "₹" + Math.round(n).toLocaleString("en-IN"); };
  var langListeners = [];

  function currentLang() { return document.documentElement.lang || "en"; }
  function t(k) { var L = I[currentLang()] || I.en; return L[k] || I.en[k] || k; }
  function translate(root) {
    var L = I[currentLang()] || I.en;
    $$("[data-i18n]", root).forEach(function (el) {
      var k = el.getAttribute("data-i18n"), v = L[k] || I.en[k];
      if (v) el.textContent = v;
    });
    $$("[data-i18n-ph]", root).forEach(function (el) {
      var k = el.getAttribute("data-i18n-ph"); el.placeholder = L[k] || I.en[k] || el.placeholder;
    });
  }
  function applyLang(code) {
    document.documentElement.lang = I[code] ? code : "en";
    translate(document);
    langListeners.forEach(function (fn) { try { fn(code); } catch (e) { /* keep going */ } });
  }

  window.RRPL = {
    D: D, T: T, C: C, I: I, $: $, $$: $$, esc: esc, store: store, norm: norm, telHref: telHref, waUrl: waUrl, openWa: openWa, inr: inr,
    t: t, translate: translate, onLang: function (fn) { langListeners.push(fn); }, lang: currentLang
  };

  /* ---------- Photo viewer ---------- */
  var lb = $("#lightbox"), lbSet = [], lbIdx = 0;
  function lbShow(i) {
    if (!lbSet.length) return;
    lbIdx = (i + lbSet.length) % lbSet.length;
    $("#lb-img").src = lbSet[lbIdx].src; $("#lb-img").alt = lbSet[lbIdx].alt || "";
    $("#lb-cap").textContent = lbSet[lbIdx].cap || "";
  }
  function lbOpen(set, i) {
    lbSet = set; lbShow(i);
    if (lb.showModal) { if (!lb.open) lb.showModal(); } else lb.setAttribute("open", "");
  }
  function lbClose() { if (lb.close) lb.close(); else lb.removeAttribute("open"); }
  if (lb) {
    $("#lb-close").addEventListener("click", lbClose);
    $("#lb-prev").addEventListener("click", function () { lbShow(lbIdx - 1); });
    $("#lb-next").addEventListener("click", function () { lbShow(lbIdx + 1); });
    lb.addEventListener("click", function (e) { if (e.target === lb) lbClose(); });
    document.addEventListener("keydown", function (e) {
      if (!lb.open) return;
      if (e.key === "ArrowLeft") lbShow(lbIdx - 1);
      if (e.key === "ArrowRight") lbShow(lbIdx + 1);
    });
  }
  RRPL.lightbox = lbOpen;

  /* Live content from the admin database (chatbot Q&A and alerts), fetched once per page. */
  var livePromise = null;
  RRPL.liveContent = function () {
    if (!livePromise) {
      livePromise = (!C.contentEndpoint || location.protocol === "file:") ? Promise.resolve(null)
        : fetch(C.contentEndpoint, { headers: { Accept: "application/json" } }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    }
    return livePromise;
  };

  /* Hide a frame whose photo is missing */
  document.addEventListener("error", function (e) {
    var el = e.target;
    if (!el || el.tagName !== "IMG" || el.closest(".lightbox")) return;
    var fig = el.closest("figure, .g-item, .pillar-mini img"); if (fig) fig.hidden = true; else el.hidden = true;
  }, true);

  /* ---------- Galleries ---------- */
  function gallery(el, items, capFn, limit) {
    var set = items.map(function (p, i) { return { src: p.src, alt: capFn(p, i), cap: capFn(p, i) }; });
    var shown = Math.min(limit, items.length);
    function draw() {
      el.innerHTML = items.slice(0, shown).map(function (p, i) {
        return '<button class="g-item" type="button" data-i="' + i + '"><img loading="lazy" decoding="async" src="' + esc(p.thumb) + '" alt="' + esc(set[i].alt) + '"></button>';
      }).join("") + (shown < items.length ? '<button class="btn btn-ghost-dark btn-sm g-more" type="button">Show all ' + items.length + " photos</button>" : "");
    }
    el.onclick = function (e) {
      if (e.target.closest(".g-more")) { shown = items.length; draw(); return; }
      var b = e.target.closest(".g-item"); if (b) lbOpen(set, +b.getAttribute("data-i"));
    };
    draw();
  }
  var fg = $("#fleet-gallery");
  if (fg) {
    var photos = JSON.parse(fg.getAttribute("data-photos")), cats = JSON.parse(fg.getAttribute("data-cats")), cat = "all";
    var drawFleet = function () {
      var items = photos.filter(function (p) { return cat === "all" || p.cat === cat; });
      gallery(fg, items, function (p) { return "RRPL " + cats[p.cat].replace(/s$/, "").toLowerCase(); }, window.innerWidth < 640 ? 8 : 15);
    };
    $("#fleet-tabs").addEventListener("click", function (e) {
      var b = e.target.closest(".tab"); if (!b) return;
      cat = b.getAttribute("data-cat");
      $$("#fleet-tabs .tab").forEach(function (x) { x.setAttribute("aria-selected", x === b); });
      drawFleet();
    });
    drawFleet();
  }
  var tg = $("#team-gallery");
  if (tg) gallery(tg, JSON.parse(tg.getAttribute("data-photos")), function () { return "RRPL team"; }, +(tg.getAttribute("data-limit") || (window.innerWidth < 640 ? 6 : 10)));

  var ag = $("#awards-grid");
  if (ag) {
    var awardSet = D.awards.map(function (a) { return { src: "assets/awards/" + a.img + ".jpg", alt: a.title, cap: [a.title, a.text].filter(Boolean).join(": ") }; });
    ag.addEventListener("click", function (e) { var b = e.target.closest(".award"); if (b) lbOpen(awardSet, +b.getAttribute("data-i")); });
  }
  var lt = $("#letters");
  if (lt) {
    var letterSet = D.letters.map(function (l) { return { src: "assets/awards/" + l.img + ".jpg", alt: l.from, cap: l.from + ": " + l.title }; });
    lt.addEventListener("click", function (e) { var b = e.target.closest(".letter-img"); if (b) lbOpen(letterSet, +b.getAttribute("data-i")); });
  }

  /* ---------- Home hero photos ---------- */
  var hb = $("#hero-bg");
  if (hb && !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) {
    var imgs = $$("img", hb), cur = 0;
    if (imgs.length > 1) setInterval(function () { imgs[cur].classList.remove("is-on"); cur = (cur + 1) % imgs.length; imgs[cur].classList.add("is-on"); }, 6000);
  }
  if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) $$(".corridor .truck").forEach(function (x) { x.remove(); });

  /* ---------- Navigation ---------- */
  var mb = $(".menu-btn"), mn = $("#mobile-nav");
  if (mb && mn) mb.addEventListener("click", function () {
    var open = mb.getAttribute("aria-expanded") === "true";
    mb.setAttribute("aria-expanded", String(!open)); mn.hidden = open;
  });
  document.addEventListener("click", function (e) {
    $$("details.more[open]").forEach(function (d) { if (!d.contains(e.target)) d.removeAttribute("open"); });
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") $$("details.more[open]").forEach(function (d) { d.removeAttribute("open"); d.querySelector("summary").focus(); });
  });

  /* ---------- Tab sets (Tools page) with deep links: tools.html#eway opens that tab ---------- */
  function selectTab(set, id, focus) {
    $$("[role=tab]", set).forEach(function (b) {
      var on = b.getAttribute("data-tab") === id;
      b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1;
      if (on && focus) b.focus();
    });
    $$(":scope > .tabpanel", set).forEach(function (p) { p.hidden = p.id !== id; });
    document.dispatchEvent(new CustomEvent("rrpl:tab", { detail: { id: id } }));
  }
  $$("[data-tabset]").forEach(function (set) {
    var tabs = $$("[role=tab]", set);
    tabs.forEach(function (b) {
      var panel = document.getElementById(b.getAttribute("data-tab"));
      b.id = "tab-" + panel.id; b.setAttribute("aria-controls", panel.id); panel.setAttribute("aria-labelledby", b.id);
    });
    set.addEventListener("click", function (e) {
      var b = e.target.closest("[role=tab]"); if (!b || !set.contains(b)) return;
      selectTab(set, b.getAttribute("data-tab"));
      if (history.replaceState) history.replaceState(null, "", "#" + b.getAttribute("data-tab"));
    });
    set.addEventListener("keydown", function (e) {
      var b = e.target.closest("[role=tab]"); if (!b) return;
      var i = tabs.indexOf(b), n = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : null;
      if (n == null) return;
      e.preventDefault(); n = (n + tabs.length) % tabs.length; selectTab(set, tabs[n].getAttribute("data-tab"), true);
    });
    selectTab(set, tabs[0].getAttribute("data-tab"));
  });
  RRPL.openTab = function (id, scroll) {
    var panel = document.getElementById(id);
    if (!panel) return false;
    var set = panel.closest("[data-tabset]");
    if (set && panel.classList.contains("tabpanel")) selectTab(set, id);
    if (scroll !== false) {
      var target = set ? set.closest("section") || panel : panel;
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    return true;
  };
  function fromHash() {
    var id = decodeURIComponent(location.hash.slice(1));
    if (!id) return;
    var el = document.getElementById(id);
    if (el && el.classList.contains("tabpanel")) { RRPL.openTab(id); }
  }
  window.addEventListener("hashchange", fromHash);

  /* Sub-navigation highlights the group in view */
  var sub = $$(".subnav a");
  if (sub.length && "IntersectionObserver" in window) {
    var map = {};
    sub.forEach(function (a) { var el = document.getElementById(a.getAttribute("href").slice(1)); var sec = el && el.closest("section"); if (sec) map[sec.id] = a; });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting && map[en.target.id]) { sub.forEach(function (a) { a.classList.remove("is-on"); }); map[en.target.id].classList.add("is-on"); } });
    }, { rootMargin: "-40% 0px -55% 0px" });
    Object.keys(map).forEach(function (id) { io.observe(document.getElementById(id)); });
  }

  /* ---------- Shared bits ---------- */
  document.addEventListener("click", function (e) {
    var w = e.target.closest("[data-wa]");
    if (w) { e.preventDefault(); openWa(w.getAttribute("data-wa")); }
  });
  $$(".wa-link").forEach(function (a) { a.href = waUrl(a.getAttribute("data-wa") || "Hello RRPL"); a.target = "_blank"; a.rel = "noopener"; });

  /* Town lists for inputs */
  var branchTowns = D.branches.filter(function (b) { return b.kind !== "corporate"; }).map(function (b) { return b.town.replace(/ \(.*\)$/, ""); })
    .filter(function (v, i, a) { return a.indexOf(v) === i; });
  var opt = function (v) { return '<option value="' + esc(v) + '">'; };
  $$("#towns, #branch-towns").forEach(function (dl) { dl.innerHTML = branchTowns.map(opt).join(""); });
  var placeNames = T.places.map(function (p) { return p[0]; }).filter(function (v) { return ["Mulund", "Sakinaka", "Katha Bazar", "Aslali", "Narol"].indexOf(v) === -1; }).sort();
  $$("datalist#places").forEach(function (dl) { dl.innerHTML = placeNames.map(opt).join(""); });
  RRPL.branchTowns = branchTowns;

  var soc = $("#social");
  if (soc) {
    var s = [];
    if (D.social.facebook) s.push('<a href="' + esc(D.social.facebook) + '" target="_blank" rel="noopener">Facebook</a>');
    if (D.social.linkedin) s.push('<a href="' + esc(D.social.linkedin) + '" target="_blank" rel="noopener">LinkedIn</a>');
    soc.innerHTML = s.join(" ");
  }
  var yr = $("#year"); if (yr) yr.textContent = new Date().getFullYear();
  if (C.showSampleNotes) document.documentElement.classList.add("show-samples");

  /* ---------- Language (applied after every script has rendered) ---------- */
  var lang = $("#lang");
  if (lang) {
    Object.keys(I).forEach(function (code) { var o = document.createElement("option"); o.value = code; o.textContent = I[code]._name; lang.appendChild(o); });
    lang.addEventListener("change", function () { store.set("rrpl-lang", lang.value); applyLang(lang.value); });
  }
  document.addEventListener("DOMContentLoaded", function () {
    var saved = store.get("rrpl-lang");
    var start = saved && I[saved] ? saved : "en";
    if (lang) lang.value = start;
    applyLang(start);
    fromHash();
  });
})();
