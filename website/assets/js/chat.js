/* Ask RRPL. With RRPL_CONFIG.chatEndpoint set, questions go to the platform's assistant (Claude API,
 * answering only from CMS data). Without it, this answers from the site's own data: branches and towns,
 * FAQs, the hazardous list, e-way bill limits, cut-offs and contact details. It never invents rates or LR status.
 */
(function () {
  "use strict";
  var R = window.RRPL, L = R.logic, D = R.D, T = R.T, C = R.C, esc = R.esc;
  if (R.liveContent) R.liveContent().then(function (c) { if (c && c.qa) D.qa = c.qa; });
  var mount = document.getElementById("ask-rrpl");
  var history = [], open = false;
  var REGION = {}; D.regions.forEach(function (r) { REGION[r.id] = r.label; });

  /* matching engine and answers are defined below; the widget is only built when the page has a mount point */
  if (mount) buildWidget();
  function buildWidget() {
  mount.innerHTML =
    '<button class="chat-fab" type="button" aria-expanded="false" aria-controls="chat-panel"><span class="bubble" aria-hidden="true"></span><span class="label" data-i18n="ask_rrpl">Ask RRPL</span></button>' +
    '<section class="chat-panel" id="chat-panel" role="dialog" aria-label="Ask RRPL" hidden>' +
    '<header class="chat-head"><div><strong data-i18n="ask_rrpl">Ask RRPL</strong><span>Branches, cut-offs, documents, hazardous goods</span></div><button type="button" class="chat-close" aria-label="Close">✕</button></header>' +
    '<div class="chat-log" id="chat-log" aria-live="polite"></div>' +
    '<div class="chat-sugg" id="chat-sugg"></div>' +
    '<div><form class="chat-form" id="chat-form"><label class="sr-only" for="chat-in">Your question</label><input id="chat-in" autocomplete="off" maxlength="500" placeholder="e.g. Do you deliver to Kasal?"><button class="btn btn-ink btn-sm" type="submit">Send</button></form>' +
    '<p class="chat-foot">' + (C.chatEndpoint ? "Answers come from RRPL's own information. " : "") + "For rates or an LR status, we point you to the right form. Call 022-6228 4444 any time.</p></div></section>";
  R.translate(mount);
  var fab = mount.querySelector(".chat-fab"), panel = mount.querySelector(".chat-panel");
  log = document.getElementById("chat-log"); input = document.getElementById("chat-in");
  var SUGG = ["Do you deliver to Kasal?", "Cut-off for Goa today?", "Is UN1830 allowed?", "Do I need an e-way bill for ₹85,000?", "How do I track my LR?", "Phone number for Vapi"];
  document.getElementById("chat-sugg").innerHTML = SUGG.map(function (s) { return '<button type="button">' + esc(s) + "</button>"; }).join("");

  function toggle(on) {
    open = on == null ? !open : on;
    panel.hidden = !open; fab.setAttribute("aria-expanded", open);
    if (open) {
      if (!log.children.length) add("bot", "Namaste! I'm the RRPL assistant. Ask me about towns we deliver to, booking cut-offs, e-way bills, hazardous goods or a branch phone number.");
      setTimeout(function () { input.focus(); }, 50);
    }
  }
  fab.addEventListener("click", function () { toggle(); });
  mount.querySelector(".chat-close").addEventListener("click", function () { toggle(false); fab.focus(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && open) { toggle(false); fab.focus(); } });
  document.addEventListener("click", function (e) { if (e.target.closest("[data-open-chat]")) toggle(true); });
  document.getElementById("chat-sugg").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) ask(b.textContent); });
  document.getElementById("chat-form").addEventListener("submit", function (e) { e.preventDefault(); var q = input.value.trim(); if (q) { input.value = ""; ask(q); } });

  }
  var log, input;
  function add(who, html, isHtml) {
    var d = document.createElement("div");
    d.className = "msg " + who;
    if (isHtml) d.innerHTML = html; else d.textContent = html;
    log.appendChild(d); log.scrollTop = log.scrollHeight;
    return d;
  }
  function ask(q) {
    add("me", q);
    history.push({ role: "user", content: q });
    if (C.chatEndpoint) {
      var wait = add("bot typing", "Thinking…");
      fetch(C.chatEndpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: history.slice(-12), locale: R.lang() }) })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          wait.remove();
          if (!res.ok || !res.j.reply) throw new Error();
          add("bot", res.j.reply); history.push({ role: "assistant", content: res.j.reply });
        })
        .catch(function () { wait.remove(); reply(q); });
      return;
    }
    setTimeout(function () { reply(q); }, 250);
  }
  function reply(q) {
    var a = answer(q);
    add("bot", a, true);
    history.push({ role: "assistant", content: a.replace(/<[^>]+>/g, "") });
  }

  /* ---------- local answers ---------- */
  var link = function (href, text) { return '<a href="' + href + '">' + esc(text) + "</a>"; };

  /* ---------- Matching a question to the admin's questions and answers ----------
   * Words are normalised (lower case, simple stemming, a few synonyms), then each saved question and its
   * "other ways people ask" is scored: how much of the saved question the visitor's words cover (65%) and how
   * much of the visitor's question is covered (35%), plus a bonus for the entry's keywords. Close spellings
   * (one letter off in longer words) still count. */
  var STOP = "a an the to of in on at for from by and or is are am be was were do does did can could will would should shall i me my we our you your it its this that these those there here what which who whom when where why how any some please tell know want need get have has had about with as if not no yes ok hi rrpl".split(" ");
  var SYN = { price: "rate", cost: "rate", charge: "rate", tariff: "rate", fare: "rate", freight: "rate", lorry: "truck", vehicle: "truck", tempo: "truck", godown: "warehouse", paper: "document", paperwork: "document", docs: "document", parcel: "package",
    consignment: "shipment", bilty: "lr", docket: "lr", delivery: "deliver", delivered: "deliver", deliveries: "deliver", dispatch: "send", ship: "send", courier: "send", timing: "hour", time: "hour", open: "hour",
    contact: "phone", mobile: "phone", number: "phone", call: "phone", whatsapp: "phone", complaint: "problem", issue: "problem", damage: "problem", job: "career", vacancy: "career", hiring: "career" };
  function stem(w) {
    if (w.length > 5 && /ing$/.test(w)) return w.slice(0, -3);
    if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + "y";
    if (w.length > 4 && /(ches|shes|sses|xes)$/.test(w)) return w.slice(0, -2);
    if (w.length > 6 && /(ance|ence)$/.test(w)) return w.slice(0, -4);
    if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1);
    if (w.length > 4 && /ed$/.test(w)) return w.slice(0, -2);
    return w;
  }
  function tokens(text) {
    return R.norm(text).replace(/\bpick up\b/g, "pickup").replace(/\be way\b/g, "eway").replace(/\bto pay\b/g, "topay").split(" ")
      .filter(function (w) { return w.length > 1 && STOP.indexOf(w) === -1; })
      .map(function (w) { var x = SYN[w] || stem(w); return SYN[x] || x; });
  }
  function lev1(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    var i = 0, j = 0, edits = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++edits > 1) return false;
      if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
    }
    return edits + (a.length - i) + (b.length - j) <= 1;
  }
  function similar(a, b) { return a === b || (a.length >= 6 && b.length >= 6 && lev1(a, b)) || (a.length >= 6 && b.length >= 6 && (a.indexOf(b) === 0 || b.indexOf(a) === 0)); }
  /* Everyday freight words say little about which answer is meant, so they count less. */
  var GENERIC = ["shipment", "send", "deliver", "goods", "cargo", "truck", "rate", "contact", "rrpl", "company", "service", "need", "want", "get"];
  var weight = function (w) { return GENERIC.indexOf(w) === -1 ? 1 : 0.35; };
  function scorePhrase(qt, pt) {
    if (!pt.length || !qt.length) return 0;
    var cover = function (list, other) {
      var all = 0, hit = 0;
      list.forEach(function (w) { var x = weight(w); all += x; if (other.some(function (o) { return similar(w, o); })) hit += x; });
      return all ? hit / all : 0;
    };
    return 0.65 * cover(pt, qt) + 0.35 * cover(qt, pt);
  }
  function qaList() {
    if (D.qa && D.qa.length) return D.qa;
    return (D.faqs || []).map(function (f) { return { question: f.q, alternates: [], answer: f.a, keywords: f.k }; });
  }
  function matchQA(q, list) {
    var qt = tokens(q), best = null;
    if (!qt.length) return null;
    (list || qaList()).forEach(function (e) {
      var phrases = [e.question].concat(e.alternates || []).filter(Boolean), s = 0, which = e.question;
      phrases.forEach(function (p) { var v = scorePhrase(qt, tokens(p)); if (v > s) { s = v; which = p; } });
      var kw = tokens(e.keywords || ""), hits = kw.filter(function (k) { return qt.some(function (w) { return similar(w, k); }); }).length;
      s = Math.min(1, s + Math.min(0.3, hits * 0.15));
      if (!best || s > best.score) best = { entry: e, score: Math.round(s * 100) / 100, phrase: which };
    });
    return best;
  }
  var STRONG = 0.7, WEAK = 0.42;
  function safeHref(h) { h = String(h || "").trim(); return /^(https?:\/\/|mailto:|tel:|[a-z0-9-]+\.html|#|\/)/i.test(h) ? h : ""; }
  function qaHtml(e) {
    var href = safeHref(e.linkHref);
    return esc(e.answer) + (href ? " " + link(esc(href), e.linkText || "More") + "." : "");
  }
  var lastSource = null, lastTown = false;
  function townIn(q) {
    var words = R.norm(q).split(" "), best = null;
    for (var n = 3; n >= 1; n--) for (var i = 0; i + n <= words.length; i++) {
      var phrase = words.slice(i, i + n).join(" ");
      if (phrase.length < 3 || /^(the|for|and|you|your|from|what|when|with|can|how|goa today)$/.test(phrase)) continue;
      var p = L.findPlace(phrase);
      if (p && (R.norm(p.name).indexOf(phrase.split(" ")[0]) === 0 || T.placeAliases[phrase] || D.aliases[phrase])) { best = best || p; }
    }
    if (!best && /\bgoa\b/.test(R.norm(q))) best = L.findPlace("Panjim");
    return best;
  }
  function faqMatch(q) {
    var words = R.norm(q).split(" ").filter(function (w) { return w.length > 2 && ["the", "and", "for", "you", "your", "what", "how", "can", "does", "with", "are", "rrpl"].indexOf(w) === -1; });
    var best = null, score = 0;
    D.faqs.forEach(function (f) {
      var hay = R.norm(f.q + " " + f.k), keys = " " + R.norm(f.k) + " ", s = 0;
      words.forEach(function (w) { if (keys.indexOf(" " + w + " ") !== -1) s += 2; else if (hay.indexOf(w) !== -1) s += w.length > 4 ? 2 : 1; });
      if (s > score) { score = s; best = f; }
    });
    return score >= 2 ? best : null;
  }
  function answer(q) {
    var m = matchQA(q);
    /* 1. specific facts (an LR or UN number, an amount, a town, a price question) from the site's data,
       2. a close match in the admin's questions and answers, 3. general topic rules, 4. a looser match. */
    lastSource = { source: "built-in", match: m };
    var a = builtIn(q, "specific");
    if (a && !(m && m.score >= 0.85 && lastTown)) return a;
    lastSource = { source: "qa", match: m };
    if (m && m.score >= STRONG) return qaHtml(m.entry);
    lastSource = { source: "built-in", match: m };
    a = builtIn(q, "generic");
    if (a) return a;
    if (m && m.score >= WEAK) { lastSource = { source: "qa", match: m }; return qaHtml(m.entry); }
    lastSource = { source: "none", match: m };
    logMiss(q);
    return "I'm not sure about that one. Please call 022-6228 4444 or email info@rajeshrpl.in, or browse the " + link("faqs.html", "FAQs") + ".";
  }
  function logMiss(q) {
    if (!C.chatMissEndpoint || location.protocol === "file:" || R.isAdmin) return;
    try { fetch(C.chatMissEndpoint, { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q: q, page: location.pathname, lang: R.lang() }) }).catch(function () {}); } catch (e) { /* ignore */ }
  }
  function builtIn(q, mode) {
    var n = R.norm(q), raw = String(q);
    /* LR tracking */
    var lr = /\b(?:lr|track|tracking|consignment|bilty)\b/.test(n) && (raw.match(/\b\d{4,10}\b/) || [])[0];
    if (lr && mode === "specific") {
      return "I can't see LR statuses here. Open " + link("tracking.html?lr=" + encodeURIComponent(lr), "Track LR " + lr) + " and add the branch code from your consignment note.";
    }
    if (mode === "generic" && /\b(track|tracking|where is my|status)\b/.test(n)) return "Enter the branch code and LR number from your consignment note on " + link("tracking.html", "Track LR") + ". You can ask for WhatsApp alerts there too.";
    /* Hazardous */
    var un = (raw.match(/\b(?:UN|un)\s*-?\s*(\d{4})\b/) || raw.match(/\b(1\d{3}|2\d{3}|3\d{3})\b(?=.*\b(un|haz|allowed|carry))/i) || [])[1];
    if (un && mode === "specific") {
      var h = L.checkHazmat(un);
      return esc(h.message) + (h.status !== "refused" ? " Keep the MSDS, TREM card and labels ready. " : " ") + link("tools.html#hazmat", "Hazardous pre-check") + ".";
    }
    var hz = T.hazmat.filter(function (x) { var nm = R.norm(x.name.split(/[ ,(]/)[0]); return nm.length > 3 && new RegExp("\\b" + nm).test(n); })[0];
    if (hz && mode === "specific" && /carry|allow|accept|transport|ship|take|book|hazard|class|refuse/.test(n)) { var r1 = L.checkHazmat(hz.un); return esc(r1.message) + " " + link("tools.html#hazmat", "Check another") + "."; }
    if (mode === "generic" && /hazard|dangerous|chemical|msds|acid|solvent|flammable|corrosive/.test(n)) {
      return "Yes, we carry hazardous chemicals in packs (drums, carboys, IBCs, cartons) with the MSDS, TREM card and labels." + (T.refusedClasses.length ? " We never carry classes " + esc(T.refusedClasses.join(", ")) + "." : "") + " Check your UN number in the " + link("tools.html#hazmat", "hazardous pre-check") + ", or send the MSDS to our hazmat desk.";
    }
    /* E-way bill */
    if (/e ?way|eway|ewb/.test(n)) {
      var val = +(raw.replace(/,/g, "").match(/(\d{4,8})/) || [])[1] || 0;
      var lakh = raw.match(/(\d+(?:\.\d+)?)\s*(lakh|lac)/i); if (lakh) val = +lakh[1] * 100000;
      if (val && mode === "specific" && L.ready.eway()) {
        var inter = !/within|intra|same state/.test(n);
        var e = L.checkEway({ from: inter ? "MH" : "MH", to: inter ? "GA" : "MH", value: val, purpose: /job/.test(n) ? "job-work" : "sale" });
        return (e.required ? "Yes" : "No") + ": " + esc(e.reason) + (inter ? " (I assumed an inter-state move.)" : "") + " Confirm with your CA. Try other cases in the " + link("tools.html#eway", "e-way bill check") + ".";
      }
      if (mode === "generic") return (L.ready.eway() ? "Usually needed above " + R.inr(T.eway.interState) + " for inter-state moves and above " + R.inr(T.eway.intraMH) + " within Maharashtra; inter-state job work needs one at any value. " + link("tools.html#eway", "Check your shipment") : "It depends on the value, the states and the goods") + ". Confirm with your CA.";
    }
    /* Rates */
    if (mode === "specific" && /\b(rate|rates|price|cost|charges|tariff|how much|freight)\b/.test(n)) return "Rates depend on the lane, weight and cargo, so I can't quote here. Send the details for a " + link("contact.html#quote", "quote") + ", ask on " + link(R.waUrl("Hello RRPL, I would like a rate."), "WhatsApp") + ", or ask for a " + link("tools.html#rate", "contract rate") + " for regular shipments.";
    /* Town questions */
    var place = mode === "specific" && townIn(q);
    lastTown = !!place;
    if (place && /\b(pick ?up|collect)\b/.test(n)) {
      var pc = L.coverage(place.name);
      return "Send a " + link("tools.html#pickup", "pickup request") + " for " + esc(place.name) + ": choose the date and a time slot and it goes to our team on WhatsApp. " +
        (pc.status === "branch" ? "Our " + esc(pc.via.town) + " branch is there." : "The nearest RRPL point is " + esc(pc.via.town) + (pc.km ? " (about " + pc.km + " km)" : "") + ".");
    }
    if (place) {
      var c = L.coverage(place.name, /from (gujarat|ahmedabad|vapi|ankleshwar)/.test(n) ? "gujarat" : /from goa/.test(n) ? "goa" : "mumbai");
      if (/cut ?off|book by|latest|tonight|today|dispatch|when.*(book|reach)|reach|deliver.*(when|day)|how long/.test(n)) {
        var lane = c.lane;
        if (!lane) return "Cut-off times for " + esc(place.name) + " are not on the site yet. Please call 022-6228 4444 or the nearest branch, " + esc(c.via.town) + ".";
        var r = L.nextBookBy(lane, new Date(), c.extraDays);
        return "From " + esc(REGION[lane.origin]) + " to " + esc(place.name) + ": book by <strong>" + L.istTime(r.cutoffIst) + ", " + esc(L.istDayLabel(r.cutoffIst)) + "</strong>; it should reach <strong>" + esc(L.istDayLabel(r.delivery)) + "</strong>. " +
          "Times are indicative. " + link("tools.html#bookby", "Live countdown") + ".";
      }
      if (/phone|number|contact|call|address|office|branch|email/.test(n) || c.status === "branch" || c.status === "representative") {
        var b = c.via;
        var phones = b.phones.length ? b.phones.map(function (p) { return '<a href="tel:' + R.telHref(p) + '">' + esc(p) + "</a>"; }).join(", ") : "022-6228 4444";
        return (c.status === "branch" || c.status === "representative" ? "Our " + esc(place.name) + " office" : "The nearest RRPL point to " + esc(place.name) + " is " + esc(b.town)) +
          ": " + phones + (b.address ? ". " + esc(b.address) : "") + (b.email ? ". " + esc(b.email) : "") + ". " + link("branches.html?q=" + encodeURIComponent(b.town.replace(/ \(.*\)$/, "")), "Branch directory") + ".";
      }
      var how = { doorstep: "Yes, door-step delivery from our " + esc(c.via.town) + " branch", partner: "Yes, through a partner carrier from our " + esc(c.via.town) + " branch" }[c.status];
      return how + "." + (c.days != null ? " Usually " + c.days + " working day" + (c.days > 1 ? "s" : "") + " after dispatch from Mumbai." : "") + " " + link("tools.html#bookby", "See the book-by time") + " or " + link("contact.html?to=" + encodeURIComponent(place.name) + "#quote", "get a quote") + ".";
    }
    /* Other intents */
    if (mode !== "generic") return null;
    if (/pick ?up|collect/.test(n)) return "Send a " + link("tools.html#pickup", "pickup request") + ": choose the date and a time slot and it goes to our team on WhatsApp.";
    if (/\b(damaged?|short|shortage|missing|complain|complaint|problem|broken|leak|leaking|claim)\b/.test(n)) return "Sorry about that. Note it on the delivery receipt, take photos, and " + link("report-a-problem.html", "report the problem") + " with the LR number. We will call you.";
    if (/\b(jobs?|careers?|vacanc(y|ies)|hiring|work with)\b/.test(n)) return "We hire drivers, branch staff and technicians. See " + link("careers.html", "Careers") + " and apply on WhatsApp.";
    if (/\b(truck|trucks|vehicle|vehicles|fleet|capacity|tonne|tonnes|ton|tons|trailer|trailers|load plan)\b/.test(n)) return "Our fleet runs from 1 t pick-ups to 40 ft trailers and gas tankers. The " + link("tools.html#planner", "3D load planner") + " shows the smallest truck that takes your load.";
    if (/\b(monsoon|rain|rains|ghat|ghats|road|roads|closure|closed|alert|alerts|holiday|holidays)\b/.test(n)) return "Route, monsoon and holiday notices are on " + link("tools.html#alerts", "Route and monsoon alerts") + ". In the monsoon, allow an extra day for Konkan and Goa on heavy-rain days.";
    if (/\b(hours?|timings?|open|sunday|saturday)\b/.test(n)) return "Office hours: Monday to Friday 8 am to 7 pm, Saturday 10 am to 5 pm. No dispatch on Sundays.";
    if (/\b(phone|call|contact|email|whatsapp|address|head office|mulund)\b/.test(n)) return "Call 022-6228 4444, email info@rajeshrpl.in, or visit 1002, 360 Degree Business Park, Mulund West, Mumbai 400080. " + link("contact.html", "All contact details") + ".";
    if (/\b(since|founded|history|1969|1988|owner|owners|director|directors|founder)\b/.test(n)) return "Rajesh Roadlines began in 1969, carrying on the legacy of Rajesh Roadways, founded by Late Shri N.D. Somaiya. Chandresh Somaiya is Managing Director and Jigar Somaiya is Director. " + link("about.html#facts", "Company facts") + ".";
    if (/^(hi|hello|hey|namaste|namaskar|good (morning|afternoon|evening))\b/.test(n)) return "Hello! Ask me which towns we deliver to, today's book-by time, whether we carry a UN number, or a branch phone number.";
    return null;
  }
  R.chatAnswer = answer;
  R.chatMatch = matchQA;
  R.chatExplain = function (q) { var html = answer(q); return { html: html, source: lastSource.source, match: lastSource.match }; };
})();
