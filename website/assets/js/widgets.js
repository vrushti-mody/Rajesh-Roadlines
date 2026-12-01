/* Page features: tracking, the home desk, branch directory, forms, FAQs, news and every shipper tool
 * except the 3D planner (planner.js). Each block runs only when its markup is on the page.
 */
(function () {
  "use strict";
  var R = window.RRPL, L = R.logic, D = R.D, T = R.T, C = R.C, $ = R.$, $$ = R.$$, esc = R.esc;
  var qs = new URLSearchParams(location.search);
  var phoneOk = function (p) { return /^[0-9+ -]{10,15}$/.test(String(p || "").trim()); };
  function mark(el, ok) { if (el) el.setAttribute("aria-invalid", ok ? "false" : "true"); return ok; }
  function status(el, text, kind) { el.className = "form-status" + (kind ? " " + kind : ""); el.textContent = text; }
  function formObj(f) { var o = {}; new FormData(f).forEach(function (v, k) { if (typeof v === "string") o[k] = v.trim(); }); return o; }
  function todayIso() { var d = new Date(Date.now() + L.IST); return d.toISOString().slice(0, 10); }
  var REGION = {}; D.regions.forEach(function (r) { REGION[r.id] = r.label; });

  /* ================= Coverage answer (desk, branch directory, dealer map, chat) ================= */
  function branchLine(b) {
    var ph = b.phones && b.phones.length ? ' · <a href="tel:' + R.telHref(b.phones[0]) + '">' + esc(b.phones[0]) + "</a>" : "";
    return "<strong>" + esc(b.town) + "</strong>" + ph;
  }
  function coverageHtml(c, originLabel) {
    if (!c.found) return '<div class="verdict warn"><h4>We need to check that town</h4><p>It is not in our town list yet. Call <a href="tel:+912262284444">022-6228 4444</a> or <a href="contact.html#quote">send a request</a> and we will tell you how we can deliver there.</p></div>';
    var days = c.days != null ? (c.days === 1 ? "next working day" : c.days + " working days") : "ask us";
    var how = {
      branch: "Our own branch: " + branchLine(c.via),
      representative: "Through our official representative: " + branchLine(c.via),
      doorstep: "Door-step delivery from " + branchLine(c.via) + (c.km ? " (about " + c.km + " km)" : ""),
      partner: "Through a partner carrier from " + branchLine(c.via) + (c.km ? " (about " + c.km + " km)" : "")
    }[c.status];
    var cls = c.covered ? "ok" : "warn";
    var title = c.covered ? "Yes, we deliver to " + esc(c.place.name) : "Yes, with a partner: " + esc(c.place.name);
    var when = c.days != null ? "<p>Usually <strong>" + days + "</strong> after dispatch" + (originLabel ? " from " + esc(originLabel) : "") + (c.extraDays ? ", including " + c.extraDays + " extra day for the last mile" : "") + ".</p>"
      : "<p>Call the branch or 022-6228 4444 for the delivery day.</p>";
    return '<div class="verdict ' + cls + '"><h4>' + title + "</h4><p>" + how + ".</p>" + when +
      '<p class="links"><a href="tools.html#bookby" data-bb-to="' + esc(c.place.name) + '">Book-by time</a><a href="contact.html?to=' + encodeURIComponent(c.place.name) + '#quote">Get a quote</a></p></div>';
  }
  R.coverageHtml = coverageHtml;

  var originOptions = function () {
    return D.regions.map(function (r) { return '<option value="' + r.id + '">' + esc(r.label) + "</option>"; }).join("");
  };

  /* ================= Tracking ================= */
  var STEPS = ["Booked", "Loaded", "Dispatched", "In transit", "At delivery branch", "Delivered"];
  var FIELDS = [["lrNumber", "LR number"], ["lrDate", "LR date"], ["lrType", "LR type"], ["partyInvoiceNumber", "Party invoice no."], ["fromStation", "From"], ["toStation", "To"],
    ["packages", "Packages"], ["weightKg", "Weight (kg)"], ["goods", "Goods"], ["branchAddress", "Delivery branch"]];
  function stepIndex(s) {
    s = String(s || "").toLowerCase();
    if (/delivered/.test(s) && !/out for/.test(s)) return 6;
    if (/out for/.test(s)) return 5;
    if (/arriv|delivery branch|destination/.test(s)) return 4;
    if (/transit|on the way|crossed/.test(s)) return 3;
    if (/dispatch|depart/.test(s)) return 2;
    if (/load/.test(s)) return 1;
    return 0;
  }
  function fmtIst(d) {
    var x = new Date(d.getTime() + L.IST);
    return x.getUTCDate() + " " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][x.getUTCMonth()] + ", " + L.istTime(x);
  }
  function timelineHtml(d) {
    var idx = d.current != null ? d.current : stepIndex(d.status);
    if (/hold|return/i.test(d.status || "")) idx = (d.events || []).reduce(function (m, e) { return /hold|return/i.test(e.label) ? m : Math.max(m, stepIndex(e.label)); }, 0);
    var evs = d.events || [];
    var labels = STEPS.slice(); if (idx === 5 || (d.sample && idx === 4)) labels[5] = "Out for delivery";
    return '<ol class="timeline">' + labels.map(function (lab, i) {
      var ev = evs.filter(function (e) { return stepIndex(e.label) === i || e.label === lab; })[0] || (i < evs.length && d.sample ? evs[i] : null);
      var cls = i < idx || idx === 6 ? "done" : i === idx ? "now" : "";
      if (i === idx && ev) cls = "done now";
      return '<li class="' + cls + '"><span class="dot"></span><strong>' + esc(lab) + "</strong>" + (ev ? "<span>" + esc(ev.place || "") + "</span><span>" + esc(ev.at || "") + "</span>" : "<span>&nbsp;</span>") + "</li>";
    }).join("") + "</ol>";
  }
  function statusClass(s) { s = String(s || "").toLowerCase(); if (/deliver/.test(s) && !/out for|next/.test(s)) return "ok"; if (/hold|short|damage|return|undeliver/.test(s)) return "bad"; return "warn"; }
  function trackResultHtml(d, branch) {
    var grid = FIELDS.filter(function (f) { return d[f[0]] != null && d[f[0]] !== ""; }).map(function (f) { return "<div><dt>" + f[1] + "</dt><dd>" + esc(d[f[0]]) + "</dd></div>"; }).join("");
    var waText = "Please send me WhatsApp updates for LR " + d.lrNumber + (branch ? " (branch " + branch + ")" : "") + ".";
    return '<div class="result-box"><div class="result-head"><span class="pill ' + statusClass(d.status) + '">' + esc(d.status || "In transit") + "</span>" +
      (d.updatedAt ? '<span class="note">Updated ' + esc(d.updatedAt) + "</span>" : "") + (d.sample ? '<span class="sample">Sample LR</span>' : "") + "</div>" +
      timelineHtml(d) + '<dl class="result-grid" style="margin-top:24px">' + grid + "</dl>" +
      '<div class="wa-alerts"><p><strong>WhatsApp alerts for this LR.</strong> Get a message when it is dispatched, reaches the branch and is delivered.</p>' +
      '<button class="btn btn-wa btn-sm" type="button" data-wa="' + esc(waText) + '">Get WhatsApp alerts</button></div></div>';
  }
  function runTrack(box) {
    var f = $("[data-track-form]", box), out = $("[data-track-result]", box);
    var branch = f.branch.value.trim().toUpperCase(), lr = f.lr.value.trim();
    if (!mark(f.lr, /^[0-9A-Za-z/-]{3,15}$/.test(lr))) { out.innerHTML = '<div class="result-box"><p class="form-status bad">Enter the LR number from your consignment note.</p></div>'; f.lr.focus(); return; }
    if (!C.trackingEndpoint || location.protocol === "file:") { out.innerHTML = '<div class="result-box"><p class="form-status bad">Online tracking is not available here.</p><p class="note">Call the booking branch or 022-6228 4444 with your LR number.</p></div>'; return; }
    out.innerHTML = '<div class="result-box"><p class="note">Looking up LR ' + esc(lr) + "…</p></div>";
    var ctrl = new AbortController(), timer = setTimeout(function () { ctrl.abort(); }, 12000);
    fetch(C.trackingEndpoint + "?branch=" + encodeURIComponent(branch) + "&lr=" + encodeURIComponent(lr), { signal: ctrl.signal, headers: { Accept: "application/json" } })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (res) {
        clearTimeout(timer);
        if (!res.ok || !res.j || res.j.error) { out.innerHTML = '<div class="result-box"><p class="form-status bad">' + esc((res.j && res.j.error) || "We could not find that LR.") + '</p><p class="note">If it was booked today, it may not be updated yet. Call the booking branch or 022-6228 4444.</p></div>'; return; }
        out.innerHTML = trackResultHtml(res.j, branch);
      })
      .catch(function () { clearTimeout(timer); out.innerHTML = '<div class="result-box"><p class="form-status bad">Tracking is not responding right now.</p><p class="note">Try again in a minute or call 022-6228 4444.</p></div>'; });
  }
  $$("[data-track]").forEach(function (box) {
    var f = $("[data-track-form]", box);
    f.addEventListener("submit", function (e) { e.preventDefault(); runTrack(box); });
    if (box.classList.contains("track-card-page") && qs.get("lr")) { f.lr.value = qs.get("lr"); f.branch.value = qs.get("branch") || ""; runTrack(box); }
  });
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-fill-lr]"); if (!b) return;
    var form = b.closest(".desk-panel, [data-track]");
    var lr = form && $("input[name=lr]", form);
    if (lr) { lr.value = b.getAttribute("data-fill-lr"); lr.focus(); }
  });

  /* ================= Home desk ================= */
  var desk = $("#desk");
  if (desk) {
    var tabs = $$("[role=tab]", desk);
    var pick = function (b, focus) {
      tabs.forEach(function (x) { var on = x === b; x.setAttribute("aria-selected", on); x.tabIndex = on ? 0 : -1; document.getElementById(x.getAttribute("aria-controls")).hidden = !on; });
      if (focus) b.focus();
    };
    desk.addEventListener("click", function (e) { var b = e.target.closest("[role=tab]"); if (b) pick(b); });
    desk.addEventListener("keydown", function (e) {
      var b = e.target.closest("[role=tab]"); if (!b) return;
      var i = tabs.indexOf(b), n = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : null;
      if (n != null) { e.preventDefault(); pick(tabs[(n + tabs.length) % tabs.length], true); }
    });
    $("#dd-from").innerHTML = originOptions();
    $("#desk-deliver").addEventListener("submit", function (e) {
      e.preventDefault();
      var town = $("#dd-town").value.trim();
      if (!mark($("#dd-town"), !!town)) { $("#dd-town").focus(); return; }
      var o = $("#dd-from").value;
      $("#dd-out").innerHTML = coverageHtml(L.coverage(town, o), REGION[o]);
    });
    $("#dl-pkg").innerHTML = T.packages.map(function (p, i) { return '<option value="' + i + '">' + esc(p.name) + " (" + p.kg + " kg)</option>"; }).join("");
    $("#desk-plan").addEventListener("submit", function (e) {
      e.preventDefault();
      if (!L.ready.trucks()) { $("#dl-out").innerHTML = '<div class="verdict warn"><h4>Truck sizes are not set up yet</h4><p>Call <a href="tel:+912262284444">022-6228 4444</a> and we will suggest the vehicle.</p></div>'; return; }
      var i = +$("#dl-pkg").value, n = Math.max(1, Math.min(400, +$("#dl-qty").value || 1)), p = T.packages[i];
      var r = L.smallestTruck([{ id: "a", l: p.l, w: p.w, h: p.h, kg: p.kg, qty: n, stackable: p.stackable }]);
      var link = "tools.html?pkg=" + i + "&qty=" + n + "#planner";
      $("#dl-out").innerHTML = r
        ? '<div class="verdict ok"><h4>' + esc(r.truck.name) + '</h4><p>' + n + " × " + esc(p.name) + ": " + Math.round(n * p.kg).toLocaleString("en-IN") + " kg, " + r.result.usedVolumePct + "% of the body and " + r.result.usedWeightPct + '% of the payload.</p><p class="links"><a href="' + link + '">See it packed in 3D</a><a href="#" data-wa="' + esc("Hello RRPL, I need a " + r.truck.name + " for " + n + " × " + p.name + ".") + '">Ask for this truck</a></p></div>'
        : '<div class="verdict warn"><h4>More than one truck</h4><p>That load does not fit our largest trailer in one go. <a href="' + link + '">Open the planner</a> or call us to plan two vehicles.</p></div>';
    });
    $("#desk-rate").addEventListener("submit", function (e) {
      e.preventDefault();
      var a = $("#dr-from"), b = $("#dr-to");
      var ok = mark(a, !!a.value.trim()) & mark(b, !!b.value.trim());
      if (!ok) return;
      R.openWa("Rate request from rajeshrpl.in\nFrom: " + a.value.trim() + "\nTo: " + b.value.trim() + ($("#dr-goods").value ? "\nGoods: " + $("#dr-goods").value.trim() : "") + ($("#dr-kg").value ? "\nWeight: " + $("#dr-kg").value + " kg" : ""));
    });
  }

  /* ================= Branch directory ================= */
  var branchesEl = $("#branches");
  if (branchesEl) {
    var region = "all";
    var cards = $$(".branch", branchesEl);
    var filter = function () {
      var q = R.norm($("#net-search").value), alias = D.aliases[q], n = 0;
      cards.forEach(function (c) {
        var ok = (region === "all" || c.getAttribute("data-region") === region) && (!q || c.getAttribute("data-search").indexOf(q) !== -1 || (alias && R.norm(c.querySelector("h3").textContent) === R.norm(alias)));
        c.hidden = !ok; if (ok) n++;
      });
      $("#net-count").textContent = n + (n === 1 ? " location" : " locations") + (q ? " match “" + $("#net-search").value.trim() + "”" : "");
      $("#branches-empty").hidden = n > 0;
    };
    $("#region-tabs").addEventListener("click", function (e) {
      var b = e.target.closest(".tab"); if (!b) return;
      region = b.getAttribute("data-region");
      $$("#region-tabs .tab").forEach(function (x) { x.setAttribute("aria-selected", x === b); });
      filter();
    });
    $("#net-search").addEventListener("input", filter);
    if (qs.get("q")) { $("#net-search").value = qs.get("q"); filter(); }
    $("#dir-deliver").addEventListener("submit", function (e) {
      e.preventDefault();
      var town = $("#dir-town").value.trim(); if (!mark($("#dir-town"), !!town)) return;
      $("#dir-deliver-out").innerHTML = coverageHtml(L.coverage(town, "mumbai"), "Mumbai");
    });
  }

  /* Saves a form to the admin Inbox (MongoDB, text only) and shows the reference number. */
  function sendForm(kind, fields, st, done) {
    if (!C.submitEndpoint || location.protocol === "file:") { status(st, "Online requests are not switched on here. Please send it on WhatsApp or call 022-6228 4444.", "bad"); return; }
    status(st, "Sending…");
    fetch(C.submitEndpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: kind, fields: fields, page: location.pathname }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (res) {
        if (!res.ok || !res.j.reference) throw new Error((res.j && res.j.error) || "");
        status(st, "Received. Your reference is " + res.j.reference + ". Our team will call you on " + fields.phone + ".", "ok");
        if (done) done(res.j.reference);
      })
      .catch(function (err) { status(st, (err && err.message ? err.message + " " : "That did not go through. ") + "You can send it on WhatsApp instead, or call 022-6228 4444.", "bad"); });
  }

  /* ================= Quote / pickup form (Contact) ================= */
  var qf = $("#quote-form");
  if (qf) {
    var qst = $("#q-status");
    var syncType = function () { var p = qf.type.value === "Pickup"; $$(".pickup-only", qf).forEach(function (el) { el.hidden = !p; }); };
    qf.addEventListener("change", function (e) { if (e.target.name === "type") syncType(); });
    if (qs.get("type") === "Pickup") $("#q-type-pickup").checked = true;
    ["from", "to", "goods"].forEach(function (k) { if (qs.get(k)) qf[k].value = qs.get(k); });
    syncType();
    $("#q-date").min = todayIso();
    var collect = function () { var o = formObj(qf); o.hazardous = $("#q-haz").checked; return o; };
    var validate = function (o) {
      var bad = [];
      [["q-name", !!o.name], ["q-phone", phoneOk(o.phone)], ["q-from", !!o.from], ["q-to", !!o.to]].forEach(function (p) { var el = document.getElementById(p[0]); if (!mark(el, p[1])) bad.push(el); });
      if (!mark($("#q-email"), !o.email || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(o.email))) bad.push($("#q-email"));
      return bad;
    };
    var message = function (o) {
      var l = [o.type + " request from rajeshrpl.in", "", "Name: " + o.name + (o.company ? " (" + o.company + ")" : ""), "Mobile: " + o.phone];
      if (o.email) l.push("Email: " + o.email);
      l.push("Route: " + o.from + " to " + o.to);
      if (o.goods) l.push("Goods: " + o.goods);
      if (o.weight) l.push("Weight: " + o.weight + " kg");
      if (o.packages) l.push("Packages: " + o.packages);
      if (o.type === "Pickup" && o.date) l.push("Pickup date: " + o.date);
      l.push("Hazardous: " + (o.hazardous ? "Yes" : "No"));
      if (o.notes) l.push("", o.notes);
      return l.join("\n");
    };
    qf.addEventListener("submit", function (e) {
      e.preventDefault();
      var o = collect(), bad = validate(o);
      if (o.website) return;
      if (bad.length) { status(qst, "Please fill in your name, a 10-digit mobile number and both towns.", "bad"); bad[0].focus(); return; }
      sendForm(o.type === "Pickup" ? "pickup" : "quote", o, qst, function () { qf.reset(); syncType(); });
    });
    $("#q-wa").addEventListener("click", function () {
      var o = collect(), bad = validate(o);
      if (bad.length) { status(qst, "Please fill in your name, mobile number and both towns first.", "bad"); bad[0].focus(); return; }
      R.openWa(message(o));
      status(qst, "WhatsApp has opened with your request. Tap send there.", "ok");
    });
  }

  /* ================= FAQs ================= */
  var fs = $("#faq-search");
  if (fs) {
    fs.addEventListener("input", function () {
      var words = R.norm(fs.value).split(" ").filter(function (w) { return w.length > 1; }), any = false;
      $$(".faq-group").forEach(function (g) {
        var shown = 0;
        $$(".faq", g).forEach(function (f) {
          var k = f.getAttribute("data-k"), ok = words.every(function (w) { return k.indexOf(w) !== -1; });
          f.hidden = !ok; if (ok) shown++;
          f.open = !!words.length && ok && shown <= 3;
        });
        g.hidden = !shown; if (shown) any = true;
      });
      $("#faq-empty").hidden = any;
    });
  }

  /* ================= Careers ================= */
  var af = $("#apply-form");
  if (af) {
    var ast = $("#a-status");
    document.addEventListener("click", function (e) {
      var b = e.target.closest("[data-apply]"); if (!b) return;
      af.role.value = b.getAttribute("data-apply");
      $("#apply").scrollIntoView({ behavior: "smooth" }); setTimeout(function () { $("#a-name").focus({ preventScroll: true }); }, 400);
    });
    var amsg = function (o) {
      return ["Job application from rajeshrpl.in", "", "Role: " + o.role, "Name: " + o.name, "Mobile: " + o.phone, o.town ? "Preferred town: " + o.town : "",
        o.experience ? "Experience: " + o.experience + " years" : "", o.licence ? "Licence: " + o.licence : "", o.message ? "\n" + o.message : ""].filter(Boolean).join("\n");
    };
    var acheck = function () { var o = formObj(af); var ok = mark($("#a-name"), !!o.name) & mark($("#a-phone"), phoneOk(o.phone)); if (!ok) status(ast, "Please add your name and a 10-digit mobile number.", "bad"); return ok ? o : null; };
    af.addEventListener("submit", function (e) { e.preventDefault(); var o = acheck(); if (!o || o.website) return; sendForm("apply", o, ast, function () { af.reset(); }); });
    $("#a-wa").addEventListener("click", function () { var o = acheck(); if (!o) return; R.openWa(amsg(o)); status(ast, "WhatsApp has opened with your application. Tap send there.", "ok"); });
    $("#a-mail").addEventListener("click", function () {
      var o = acheck(); if (!o) return;
      location.href = "mailto:" + (C.careersEmail || D.company.email) + "?subject=" + encodeURIComponent("Job application: " + o.role + " - " + o.name) + "&body=" + encodeURIComponent(amsg(o) + "\n\n(Please attach your CV to this email.)");
      status(ast, "Your email app should open with your details filled in. Attach your CV and send it.", "ok");
    });
  }

  /* ================= Report a problem ================= */
  var rf = $("#report-form");
  if (rf) {
    var rst = $("#r-status");
    if (qs.get("lr")) rf.lrNumber.value = qs.get("lr");
    var ISSUE = { damaged: "Goods damaged", short: "Shortage", delay: "Delivery late", wrong: "Wrong delivery", billing: "Billing", other: "Other" };
    var rcheck = function () {
      var o = formObj(rf);
      var ok = mark(rf.lrNumber, /^[0-9A-Za-z/-]{3,15}$/.test(o.lrNumber || "")) & mark(rf.issue, !!o.issue) & mark(rf.description, (o.description || "").length >= 10) &
        mark(rf.name, (o.name || "").length >= 2) & mark(rf.phone, phoneOk(o.phone));
      if (!ok) { status(rst, "Please add the LR number, what went wrong (at least a sentence), your name and mobile.", "bad"); return null; }
      return o;
    };
    var rmsg = function (o) {
      return ["Problem report from rajeshrpl.in", "", "LR: " + o.lrNumber, "Issue: " + ISSUE[o.issue], "", o.description, "", "Name: " + o.name, "Mobile: " + o.phone, o.email ? "Email: " + o.email : ""].filter(Boolean).join("\n");
    };
    rf.addEventListener("submit", function (e) {
      e.preventDefault();
      var o = rcheck(); if (!o || o.website) return;
      o.issue = ISSUE[o.issue] || o.issue;
      sendForm("report", o, rst, function () { rf.reset(); });
    });
    $("#r-wa").addEventListener("click", function () { var o = rcheck(); if (!o) return; R.openWa(rmsg(o)); status(rst, "WhatsApp has opened with your report. Tap send there.", "ok"); });
  }

  /* ================= News and alerts ================= */
  var KIND_LABEL = { news: "News", route: "Route alert", monsoon: "Monsoon alert", holiday: "Holiday", service: "Service change" };
  function newsHtml(items) {
    return items.length ? items.map(function (n) {
      var tag = n.kind ? '<span class="news-tag sev-' + esc(n.severity || "info") + '">' + esc(KIND_LABEL[n.kind] || n.kind) + "</span>" : "";
      var title = n.url ? '<a href="' + esc(n.url) + '" target="_blank" rel="noopener">' + esc(n.title) + "</a>" : esc(n.title);
      return '<li class="news-item" data-kind="' + esc(n.kind || "news") + '"><p class="news-date">' + tag + esc(n.date || "") + "</p><h3>" + title + "</h3>" + (n.text ? "<p>" + esc(n.text) + "</p>" : "") + "</li>";
    }).join("") : '<li class="news-item"><p>No alerts right now. Roads on our lanes are running normally.</p></li>';
  }
  var alList = $("#al-list"), newsList = $("#news-list"), alKind = "all", alItems = T.alerts;
  function drawAlerts() { if (alList) alList.innerHTML = newsHtml(alItems.filter(function (a) { return alKind === "all" || a.kind === alKind; })); }
  drawAlerts();
  if (alList) $("#al-filter").addEventListener("click", function (e) {
    var b = e.target.closest(".chip"); if (!b) return;
    alKind = b.getAttribute("data-kind"); $$("#al-filter .chip").forEach(function (x) { x.classList.toggle("is-on", x === b); }); drawAlerts();
  });
  if (alList || newsList) R.liveContent().then(function (c) {
    if (!c || !c.alerts) return;
    T.alerts = alItems = c.alerts; drawAlerts();
    if (newsList) newsList.innerHTML = newsHtml(D.news.concat(c.alerts.slice(0, 3)));
  });


  /* ================= Tools page ================= */
  if (!$("#shipper")) return;

  /* ---- Book-by countdown ---- */
  var bbFrom = $("#bb-from"), bbTo = $("#bb-to"), bbOut = $("#bb-out"), bbTimer = null;
  bbFrom.innerHTML = D.branches.filter(function (b) { return b.kind === "office" || b.kind === "area-office"; }).map(function (b) {
    return '<option value="' + esc(b.town) + '">' + esc(b.town) + " · " + esc(REGION[b.region]) + "</option>";
  }).join("");
  bbFrom.value = "Bhiwandi";
  if (qs.get("to")) bbTo.value = qs.get("to");
  function bbRender() {
    var fromB = D.branches.filter(function (b) { return b.town === bbFrom.value; })[0];
    var c = L.coverage(bbTo.value, fromB.region);
    if (!c.found) { bbOut.innerHTML = '<p class="bb-label">Book-by</p><p class="bb-cut">We need to check <strong>' + esc(bbTo.value || "that town") + '</strong>. Call 022-6228 4444.</p>'; return; }
    var lane = L.laneFor(fromB.region, c.region);
    if (!lane) { clearInterval(bbTimer); bbOut.classList.remove("late"); bbOut.innerHTML = '<p class="bb-label">Book-by</p><p class="bb-cut">Cut-off times for <strong>' + esc(REGION[fromB.region]) + " to " + esc(REGION[c.region]) + "</strong> are not set up yet.</p><div class=\"bb-arrive\"><p>Call the " + esc(fromB.town) + ' branch for today\'s cut-off: ' + (fromB.phones[0] ? '<a href="tel:' + R.telHref(fromB.phones[0]) + '">' + esc(fromB.phones[0]) + "</a>" : "022-6228 4444") + ".</p></div>"; return; }
    var r = L.nextBookBy(lane, new Date(), c.extraDays);
    var s = Math.max(0, Math.floor(r.msLeft / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    var pct = Math.max(0, Math.min(100, 100 - r.msLeft / (24 * 3600000) * 100));
    var p2 = function (n) { return String(n).padStart(2, "0"); };
    bbOut.classList.toggle("late", r.msLeft < 3600000);
    bbOut.innerHTML = '<p class="bb-label">' + (r.rolledOver ? "Next cut-off" : "Book by tonight's cut-off") + " at " + esc(fromB.town) + "</p>" +
      '<p class="bb-count" role="timer">' + h + "<small>h</small>" + p2(m) + "<small>m</small>" + p2(sec) + "<small>s</small></p>" +
      '<div class="bb-bar"><span style="width:' + pct.toFixed(1) + '%"></span></div>' +
      '<p class="bb-cut">Cut-off <strong>' + L.istTime(r.cutoffIst) + ", " + L.istDayLabel(r.cutoffIst) + "</strong></p>" +
      '<div class="bb-arrive"><p>Reaches ' + esc(c.place.name) + "</p><p class=\"big\">" + esc(L.istDayLabel(r.delivery).replace(/^./, function (x) { return x.toUpperCase(); })) + "</p>" +
      "<p>" + esc(L.STATUS[c.status]) + (c.status !== "branch" ? " from " + esc(c.via.town) : "") + " · " + lane.transitDays + " day" + (lane.transitDays > 1 ? "s" : "") + " in transit" + (c.extraDays ? " + " + c.extraDays + " for the last mile" : "") +
      '</p><p><a href="#pickup" data-open-pickup="' + esc(c.place.name) + '">Request a pickup for this</a></p></div>';
  }
  function bbStart() { clearInterval(bbTimer); bbRender(); bbTimer = setInterval(bbRender, 1000); }
  bbFrom.addEventListener("change", bbStart); bbTo.addEventListener("change", bbStart); bbTo.addEventListener("input", function () { if (L.findPlace(bbTo.value)) bbStart(); });
  $$("[data-bb]").forEach(function (b) { b.addEventListener("click", function () { bbTo.value = b.getAttribute("data-bb"); bbStart(); }); });
  document.addEventListener("click", function (e) {
    var a = e.target.closest("[data-bb-to]"); if (a && $("#bookby")) { e.preventDefault(); bbTo.value = a.getAttribute("data-bb-to"); bbStart(); R.openTab("bookby"); }
  });
  bbStart();

  /* ---- E-way bill and documents ---- */
  var ew = $("#ew-form"), ewOut = $("#ew-out");
  function ewRender() {
    var i = { from: ew.from.value, to: ew.to.value, value: +ew.value.value || 0, purpose: ew.purpose.value, distance: +ew.distance.value || 0, hazardous: ew.hazardous.checked,
      notifiedGoods: $("#ew-notified").checked, intraCity: $("#ew-city").checked, overDimensional: $("#ew-odc").checked, b2b: $("#ew-b2b").checked, supplierAboveEInvoiceLimit: $("#ew-einv").checked };
    var r = L.checkEway(i);
    if (!r) { ewOut.innerHTML = '<div class="verdict warn"><h4>E-way bill limits are not set up yet</h4><p>Ask your CA, or call 022-6228 4444 before you book.</p></div>'; return; }
    ewOut.innerHTML = '<div class="verdict ' + (r.required ? "warn" : "ok") + '"><h4>' + (r.required ? "E-way bill needed" : "No e-way bill needed") + "</h4><p>" + esc(r.reason) + "</p>" +
      (r.validityDays ? "<p>Valid for <strong>" + r.validityDays + " day" + (r.validityDays > 1 ? "s" : "") + "</strong> for " + i.distance + " km" + (i.overDimensional ? " (over-dimensional: 1 day per 20 km)" : " (1 day per 200 km)") + ".</p>" : "") +
      r.warnings.map(function (w) { return '<p class="muted">' + esc(w) + "</p>"; }).join("") + "</div>" +
      '<div class="form-card"><h3>Document check before booking</h3><p class="muted">Tick each one you have ready.</p><ul class="doc-list" id="ew-docs">' +
      r.documents.map(function (d, k) { return '<li><label><input type="checkbox" data-doc="' + k + '"> ' + esc(d) + "</label></li>"; }).join("") +
      '</ul><div class="ready-bar"><span style="width:0"></span></div><p class="check-progress" id="ew-ready">0 of ' + r.documents.length + " ready</p></div>";
  }
  ewOut.addEventListener("change", function () {
    var all = $$("#ew-docs input"), n = all.filter(function (x) { return x.checked; }).length;
    var p = $("#ew-ready"); p.textContent = n === all.length ? "All " + n + " documents ready. You can book." : n + " of " + all.length + " ready";
    p.classList.toggle("ok", n === all.length); $(".ready-bar span", ewOut).style.width = (n / all.length * 100) + "%";
  });
  ew.addEventListener("input", ewRender); ew.addEventListener("change", ewRender); ew.addEventListener("submit", function (e) { e.preventDefault(); });
  $$("[data-ew]").forEach(function (b) {
    b.addEventListener("click", function () {
      var x = JSON.parse(b.getAttribute("data-ew"));
      ew.from.value = x.from; ew.to.value = x.to; ew.value.value = x.value; ew.purpose.value = x.purpose; ew.distance.value = x.distance || ""; ew.hazardous.checked = !!x.hazardous;
      $("#ew-notified").checked = false; $("#ew-city").checked = false;
      $$("[data-ew]").forEach(function (y) { y.classList.toggle("is-on", y === b); });
      ewRender();
    });
  });
  ewRender();

  /* ---- Hazardous pre-check ---- */
  var hz = $("#hz-form"), hzOut = $("#hz-out");
  function hzRun(q) {
    var r = L.checkHazmat(q);
    var cls = { accepted: "ok", conditional: "warn", refused: "bad", unknown: "warn" }[r.status];
    var title = { accepted: "We carry this", conditional: "We carry this, with conditions", refused: "We do not carry this", unknown: "Not on our list yet" }[r.status];
    var g = r.good;
    hzOut.innerHTML = '<div class="verdict ' + cls + '"><h4>' + title + "</h4><p>" + esc(r.message) + "</p>" +
      (g ? '<p class="muted">Class ' + esc(g.cls) + " · " + esc(T.classNames[g.cls] || "") + (g.pg ? " · Packing group " + esc(g.pg) : "") + "</p>" : "") +
      (r.status !== "refused" ? '<p class="links"><a href="#pickup" data-open-pickup="" data-haz="1">Request a pickup</a><a href="#" data-wa="' + esc("Hello RRPL hazmat desk, I want to ship " + (g ? "UN" + g.un + " " + g.name : q) + ". I will share the MSDS.") + '">Send the MSDS on WhatsApp</a></p>' : "") + "</div>";
  }
  hz.addEventListener("submit", function (e) { e.preventDefault(); if ($("#hz-q").value.trim()) hzRun($("#hz-q").value); });
  $$("[data-hz]").forEach(function (b) { b.addEventListener("click", function () { $("#hz-q").value = b.getAttribute("data-hz"); hzRun(b.getAttribute("data-hz")); }); });
  var refusedItems = T.hazmat.filter(function (h) { return h.status === "refused"; });
  if (!T.refusedClasses.length && !refusedItems.length) $("#hz-refused").textContent = "Our hazmat desk has not published this list yet. Send the MSDS and they will confirm.";
  else $("#hz-refused").textContent = (T.refusedClasses.length ? "Classes " + T.refusedClasses.map(function (c) { return c + " (" + (T.classNames[c] || "") + ")"; }).join(", ") + ", and " +
    "" : "") + refusedItems.map(function (h) { return "UN" + h.un + " " + h.name.split(" (")[0].toLowerCase(); }).join(", ") + ".";
  if (!T.hazmat.length) $("#hz-table").closest("details").hidden = true;
  $("#hz-table").innerHTML = "<thead><tr><th>UN</th><th>Product</th><th>Class</th><th>Status</th></tr></thead><tbody>" + T.hazmat.map(function (h) {
    return "<tr><td>UN" + h.un + "</td><td>" + esc(h.name) + "</td><td>" + esc(h.cls) + "</td><td>" + esc(h.status === "conditional" ? "With conditions" : h.status === "accepted" ? "Carried" : "Refused") + "</td></tr>";
  }).join("") + "</tbody>";
  var hzList = $("#hz-checklist");
  hzList.addEventListener("change", function () {
    var all = $$("input", hzList), n = all.filter(function (x) { return x.checked; }).length, p = $("#hz-progress");
    p.textContent = n === all.length ? "All set: send the MSDS with your booking." : n + " of " + all.length + " ready"; p.classList.toggle("ok", n === all.length);
  });

  /* ---- Pickup request (time slot) ---- */
  var pu = $("#pu-form"), pst = $("#pu-status");
  $("#pu-areas").innerHTML = T.pickupAreas.map(function (a) { return "<li>" + esc(a) + "</li>"; }).join("");
  pu.date.min = todayIso(); pu.date.value = todayIso();
  function puHint() {
    var from = L.coverage(pu.town.value), to = L.coverage(pu.to.value), box = $("#pu-bookby");
    if (!from.found || !to.found) { box.innerHTML = ""; return; }
    var lane = L.laneFor(from.region, to.region);
    if (!lane) { box.innerHTML = ""; return; }
    var r = L.nextBookBy(lane, new Date(), to.extraDays);
    box.innerHTML = '<div class="verdict ok"><p>For tonight\'s dispatch from ' + esc(REGION[from.region]) + ", we need the goods by <strong>" + L.istTime(r.cutoffIst) + ", " + esc(L.istDayLabel(r.cutoffIst)) +
      "</strong>. It reaches " + esc(to.place.name) + " <strong>" + esc(L.istDayLabel(r.delivery)) + "</strong>.</p></div>";
  }
  pu.addEventListener("change", puHint);
  function puCheck() {
    var o = formObj(pu);
    var ok = mark(pu.name, !!o.name) & mark(pu.phone, phoneOk(o.phone)) & mark(pu.town, !!o.town) & mark(pu.to, !!o.to) & mark(pu.date, !!o.date);
    if (!ok) { status(pst, "Please add your name, mobile, pickup town, date and destination.", "bad"); return null; }
    o.hazardous = pu.hazardous.checked;
    return o;
  }
  pu.addEventListener("submit", function (e) {
    e.preventDefault();
    var o = puCheck(); if (!o) return;
    sendForm("pickup", o, pst);
  });
  $("#pu-wa").addEventListener("click", function () {
    var o = puCheck(); if (!o) return;
    R.openWa(["Pickup request from rajeshrpl.in", "", "Name: " + o.name + (o.company ? " (" + o.company + ")" : ""), "Mobile: " + o.phone,
      "Pickup: " + (o.address ? o.address + ", " : "") + o.town, "Date: " + o.date + ", " + o.slot, "Deliver to: " + o.to + (o.consignee ? " (" + o.consignee + ")" : ""),
      o.goods ? "Goods: " + o.goods : "", o.packages ? "Packages: " + o.packages : "", o.weight ? "Weight: " + o.weight + " kg" : "", "Hazardous: " + (o.hazardous ? "Yes, MSDS ready" : "No")].filter(Boolean).join("\n"));
    status(pst, "WhatsApp has opened with your pickup request. Tap send there.", "ok");
  });
  function openPickup(fill) {
    Object.keys(fill || {}).forEach(function (k) { if (pu[k] != null && fill[k] != null) { if (pu[k].type === "checkbox") pu[k].checked = !!fill[k]; else pu[k].value = fill[k]; } });
    puHint(); R.openTab("pickup");
    setTimeout(function () { (pu.name.value ? pu.goods : pu.name).focus({ preventScroll: true }); }, 450);
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest("[data-open-pickup]"); if (!a) return;
    e.preventDefault();
    var fill = {}; if (a.getAttribute("data-open-pickup")) fill.to = a.getAttribute("data-open-pickup");
    if (a.getAttribute("data-haz")) fill.hazardous = true;
    if (a.closest("#bookby")) { var fb = D.branches.filter(function (b) { return b.town === bbFrom.value; })[0]; fill.town = fb.town.replace(/ \(.*\)$/, ""); }
    openPickup(fill);
  });

  /* ---- Contract rate ---- */
  var cr = $("#cr-form"), crs = $("#cr-status"), lanesEl = $("#cr-lanes");
  function addLane(a, b) {
    var row = document.createElement("div"); row.className = "lane-row";
    row.innerHTML = '<input aria-label="From" placeholder="From" list="places" value="' + esc(a || "") + '"><span aria-hidden="true">→</span><input aria-label="To" placeholder="To" list="places" value="' + esc(b || "") + '"><button type="button" class="rm" aria-label="Remove lane">✕</button>';
    lanesEl.appendChild(row);
  }
  addLane("Bhiwandi", "Verna"); addLane("", "");
  $("#cr-add").addEventListener("click", function () { addLane(); $$("input", lanesEl).slice(-2)[0].focus(); });
  lanesEl.addEventListener("click", function (e) { if (e.target.closest(".rm") && lanesEl.children.length > 1) e.target.closest(".lane-row").remove(); });
  function crData() {
    var o = formObj(cr);
    var ok = mark(cr.company, !!o.company) & mark(cr.name, !!o.name) & mark(cr.phone, phoneOk(o.phone));
    if (!ok) { status(crs, "Please add the company, your name and mobile.", "bad"); return null; }
    o.lanes = $$(".lane-row", lanesEl).map(function (r) { var i = $$("input", r); return i[0].value.trim() && i[1].value.trim() ? i[0].value.trim() + " → " + i[1].value.trim() : ""; }).filter(Boolean).join("; ");
    o.hazardous = cr.hazardous.checked;
    return o;
  }
  function crMsg(o) {
    return ["Contract rate request from rajeshrpl.in", "", "Company: " + o.company, "Contact: " + o.name + ", " + o.phone + (o.email ? ", " + o.email : ""), o.lanes ? "Lanes: " + o.lanes : "",
      o.volume ? "Shipments a month: " + o.volume : "", o.tonnes ? "Tonnes a month: " + o.tonnes : "", "Mostly: " + o.mode, o.goods ? "Cargo: " + o.goods : "", "Hazardous: " + (o.hazardous ? "Yes" : "No")].filter(Boolean).join("\n");
  }
  cr.addEventListener("submit", function (e) { e.preventDefault(); var o = crData(); if (o) sendForm("rate", o, crs); });
  $("#cr-wa").addEventListener("click", function () { var o = crData(); if (o) { R.openWa(crMsg(o)); status(crs, "WhatsApp has opened with your request. Tap send there.", "ok"); } });

  /* ---- Dealer map ---- */
  var dmFrom = $("#dm-from"), svg = $("#dm-map");
  dmFrom.innerHTML = originOptions();
  var kx = Math.cos(19 * Math.PI / 180), BOX, sc, mapW, mapH;
  function fitBox(pts) {
    var la = pts.map(function (p) { return p[0]; }), lo = pts.map(function (p) { return p[1]; });
    var b = { lat0: Math.min.apply(null, la) - 0.45, lat1: Math.max.apply(null, la) + 0.45, lon0: Math.min.apply(null, lo) - 0.9, lon1: Math.max.apply(null, lo) + 1.6 };
    var minSpan = 2.6;
    if (b.lat1 - b.lat0 < minSpan) { var m = (b.lat0 + b.lat1) / 2; b.lat0 = m - minSpan / 2; b.lat1 = m + minSpan / 2; }
    /* keep the map no wider than 1.1 and no taller than 1.6 times its width */
    var w = (b.lon1 - b.lon0) * kx, h = b.lat1 - b.lat0;
    if (w < h / 1.6) { var c = (b.lon0 + b.lon1) / 2, nw = h / 1.6 / kx; b.lon0 = c - nw / 2; b.lon1 = c + nw / 2; }
    if (w > h * 1.1) { var c2 = (b.lat0 + b.lat1) / 2, nh = w / 1.1; b.lat0 = c2 - nh / 2; b.lat1 = c2 + nh / 2; }
    BOX = b; sc = 520 / ((b.lon1 - b.lon0) * kx); mapW = 520; mapH = (b.lat1 - b.lat0) * sc;
  }
  var P = function (lat, lon) { return [((lon - BOX.lon0) * kx * sc).toFixed(1), ((BOX.lat1 - lat) * sc).toFixed(1)]; };
  /* Schematic west coast: Kutch, Saurashtra, Gulf of Khambhat, Konkan, Goa, Karwar. */
  var coast = [[24.6, 68.0], [23.9, 68.6], [23.6, 68.4], [23.2, 68.6], [22.85, 69.3], [22.85, 69.75], [23.0, 70.2], [22.6, 70.35], [22.45, 70.0], [22.35, 69.05], [21.65, 69.6], [20.9, 70.4], [20.7, 71.0],
    [21.1, 71.7], [21.6, 72.2], [22.25, 72.35], [22.3, 72.62], [21.72, 72.55], [21.1, 72.64], [20.6, 72.86], [20.0, 72.72], [19.4, 72.78], [18.9, 72.8], [18.5, 72.9], [18.0, 73.0],
    [17.5, 73.15], [17.0, 73.27], [16.4, 73.34], [16.05, 73.45], [15.85, 73.62], [15.6, 73.73], [15.4, 73.78], [15.0, 73.98], [14.6, 74.2], [13.5, 74.6], [13.5, 78], [24.6, 78]];
  var landPath = function () { return coast.map(function (c, i) { var p = P(c[0], c[1]); return (i ? "L" : "M") + p[0] + "," + p[1]; }).join("") + "Z"; };
  var states = [[[20.15, 72.75], [20.4, 73.6], [21.0, 74.2], [21.6, 74.5], [21.9, 75.6], [22.0, 78]], [[15.75, 73.66], [15.72, 74.1], [15.45, 74.3], [15.0, 74.3], [14.9, 74.1]], [[15.8, 74.0], [16.2, 74.4], [16.6, 74.6], [17.0, 76], [17.5, 78]]];
  var stateLines = function () { return states.map(function (st) { return '<path class="state" d="' + st.map(function (c, i) { var p = P(c[0], c[1]); return (i ? "L" : "M") + p[0] + "," + p[1]; }).join("") + '"/>'; }).join(""); };
  var label = function (txt, lat, lon) { var p = P(lat, lon); return '<text class="st-label" x="' + p[0] + '" y="' + p[1] + '">' + txt + "</text>"; };
  function dmRender() {
    var origin = dmFrom.value;
    var towns = $("#dm-towns").value.split(/[\n,;]+/).map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 80);
    var seen = {}, rows = [];
    towns.forEach(function (t) { var c = L.coverage(t, origin); var k = c.found ? c.place.name : t; if (!seen[k]) { seen[k] = 1; rows.push({ q: t, c: c }); } });
    var hubs = {}; L.branchPts.forEach(function (bp) { hubs[bp.place] = bp; });
    var oPlace = { mumbai: [19.17, 72.96], konkan: [16.01, 73.69], goa: [15.4, 74.01], gujarat: [22.92, 72.6] }[origin];
    fitBox([oPlace].concat(rows.filter(function (r) { return r.c.found; }).map(function (r) { return [r.c.place.lat, r.c.place.lon]; })));
    var hubDots = Object.keys(hubs).map(function (k) { var p = P(hubs[k].lat, hubs[k].lon); return '<circle class="b-dot" cx="' + p[0] + '" cy="' + p[1] + '" r="3.2"><title>RRPL: ' + esc(hubs[k].b.town) + "</title></circle>"; }).join("");
    var op = P(oPlace[0], oPlace[1]), placed = [];
    var fits = function (x, y, w) { return placed.every(function (q) { return x + w < q[0] || x > q[0] + q[2] || y - 12 > q[1] || y < q[1] - 12; }) && x > 0 && x + w < mapW; };
    var lanes = "", dots = "", labels = "";
    rows.forEach(function (r) {
      if (!r.c.found) return;
      var p = P(r.c.place.lat, r.c.place.lon), ok = r.c.covered;
      lanes += '<path class="lane" d="M' + op[0] + "," + op[1] + " L" + p[0] + "," + p[1] + '"/>';
      dots += '<circle class="' + (ok ? "t-ok" : "t-partner") + '" cx="' + p[0] + '" cy="' + p[1] + '" r="7"><title>' + esc(r.c.place.name) + ": " + esc(L.STATUS[r.c.status]) + (r.c.days != null ? ", " + r.c.days + " day(s)" : "") + '</title></circle>';
      var txt = r.c.place.name + (r.c.days != null ? " · " + r.c.days + "d" : ""), tw = txt.length * 6.6, x = +p[0], y = +p[1] + 4;
      var spots = [[x + 10, y], [x - 10 - tw, y], [x + 10, y + 14], [x + 10, y - 14], [x - 10 - tw, y + 14], [x - 10 - tw, y - 14], [x + 10, y + 28]];
      var spot = spots.filter(function (sp) { return fits(sp[0], sp[1], tw); })[0] || spots[0];
      placed.push([spot[0], spot[1], tw]);
      labels += '<text class="t-label" x="' + spot[0].toFixed(1) + '" y="' + spot[1].toFixed(1) + '">' + esc(txt) + "</text>";
    });
    svg.setAttribute("viewBox", "0 0 " + mapW.toFixed(0) + " " + mapH.toFixed(0));
    svg.innerHTML = '<rect class="sea" width="100%" height="100%"/><path class="land" d="' + landPath() + '"/>' + stateLines() +
      label("GUJARAT", 23.2, 72.9) + label("MAHARASHTRA", 19.0, 74.2) + label("GOA", 15.35, 74.25) + label("KARNATAKA", 14.85, 74.75) + label("ARABIAN SEA", 18.0, 70.0) +
      hubDots + lanes + dots + '<circle class="origin" cx="' + op[0] + '" cy="' + op[1] + '" r="8"><title>Shipping from ' + esc(REGION[origin]) + "</title></circle>" + labels;
    var covered = rows.filter(function (r) { return r.c.found && r.c.covered; }).length;
    $("#dm-table").innerHTML = "<caption class=\"sr-only\">Dealer towns and coverage</caption><thead><tr><th>Town</th><th>How we deliver</th><th>Nearest RRPL point</th><th>Days from " + esc(REGION[origin]) + "</th></tr></thead><tbody>" +
      rows.map(function (r) {
        if (!r.c.found) return "<tr><td>" + esc(r.q) + '</td><td class="st-unknown">Not in our town list: ask us</td><td>–</td><td>–</td></tr>';
        return "<tr><td>" + esc(r.c.place.name) + '</td><td class="' + (r.c.covered ? "st-ok" : "st-partner") + '">' + esc(L.STATUS[r.c.status]) + "</td><td>" + esc(r.c.via.town) + (r.c.km ? " (" + r.c.km + " km)" : "") + "</td><td>" + (r.c.days != null ? r.c.days : "Ask us") + "</td></tr>";
      }).join("") + '</tbody><tfoot><tr><td colspan="4"><strong>' + covered + " of " + rows.length + "</strong> towns covered by RRPL directly.</td></tr></tfoot>";
  }
  $("#dm-form").addEventListener("submit", function (e) { e.preventDefault(); dmRender(); });
  dmFrom.addEventListener("change", dmRender);
  dmRender();
})();
