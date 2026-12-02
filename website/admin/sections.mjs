/* What the admin can edit, and how each section maps onto the site's data (window.RRPL_DATA / RRPL_TOOLS).
 * Shared by the admin page (browser), the Netlify functions and the build script (scripts/pull-content.mjs),
 * so all three agree. No imports: plain ES module.
 *
 * Field types: text, textarea, number, bool, select (options), lines (one value per line -> array),
 *              pairs (one "a | b" per line -> [[a, b]]).
 * Section kinds: list (array of items), object (one item), strings (array of strings).
 * live: true  -> the site reads it straight from the database (no publish needed).
 */
const REGIONS = [["mumbai", "Mumbai & Navi Mumbai"], ["konkan", "Konkan (Sindhudurg)"], ["goa", "Goa"], ["gujarat", "Gujarat"]];

export const SECTIONS = [
  /* ---------------- Chatbot ---------------- */
  { key: "qa", group: "Chatbot", title: "Questions and answers", live: true, kind: "list",
    help: "Ask RRPL matches a visitor's question to the closest question here, including the other ways people ask it. Tick 'Show on FAQs page' to list it on the FAQs page too (after Publish).",
    summary: "question", search: ["question", "alternates", "answer", "keywords"],
    fields: [
      { k: "question", label: "Question", type: "text", required: true },
      { k: "alternates", label: "Other ways people ask (one per line)", type: "lines", rows: 4 },
      { k: "answer", label: "Answer", type: "textarea", required: true, rows: 4 },
      { k: "linkHref", label: "Link (optional)", type: "text", placeholder: "e.g. tools.html#eway or https://…" },
      { k: "linkText", label: "Link text", type: "text", placeholder: "e.g. Check your shipment" },
      { k: "keywords", label: "Keywords that point to this answer", type: "text", placeholder: "e.g. tbb paid to pay freight payment" },
      { k: "category", label: "Category (FAQs page)", type: "text", placeholder: "e.g. Booking" },
      { k: "showOnFaq", label: "Show on FAQs page", type: "bool" },
      { k: "active", label: "Active", type: "bool", default: true }
    ],
    target: ["D", "faqs"],
    toSite: function (v) {
      return v.filter(function (x) { return x.active !== false && x.showOnFaq; })
        .map(function (x) { return { cat: x.category || "General", q: x.question, a: x.answer, k: [x.keywords || ""].concat(x.alternates || []).join(" ").toLowerCase() }; });
    },
    fromSite: function (D) {
      return (D.faqs || []).map(function (f) { return { question: f.q, alternates: [], answer: f.a, linkHref: "", linkText: "", keywords: f.k || "", category: f.cat, showOnFaq: true, active: true }; });
    }
  },
  { key: "alerts", group: "Chatbot", title: "Route and monsoon alerts", live: true, kind: "list",
    help: "Shown on the Tools page and the home page as soon as you save. Delete an alert when it is over.",
    summary: "title",
    fields: [
      { k: "kind", label: "Kind", type: "select", options: [["route", "Route alert"], ["monsoon", "Monsoon alert"], ["holiday", "Holiday"], ["service", "Service change"], ["news", "News"]] },
      { k: "severity", label: "Severity", type: "select", options: [["info", "Info"], ["caution", "Caution"], ["closed", "Closed"]] },
      { k: "date", label: "Date shown", type: "text", placeholder: "e.g. 4 December 2026" },
      { k: "title", label: "Title", type: "text", required: true },
      { k: "text", label: "Details", type: "textarea" },
      { k: "url", label: "Link (optional)", type: "text" }
    ],
    target: ["T", "alerts"],
    toSite: function (v) { return v; },
    fromSite: function (D, T) { return (T.alerts || []).map(function (a) { return Object.assign({ url: "" }, a); }); }
  },

  /* ---------------- Company ---------------- */
  { key: "settings", group: "Company", title: "Site settings", kind: "object",
    help: "The WhatsApp Business number used by every WhatsApp button, and whether the yellow Sample tags show.",
    fields: [
      { k: "whatsappNumber", label: "WhatsApp Business number (country code, digits only, e.g. 919800000000)", type: "text", pattern: "^(\\d{10,15})?$" },
      { k: "showSampleNotes", label: "Show yellow Sample tags on figures still to confirm", type: "bool" }
    ],
    target: ["C", "settings"], merge: "root",
    /* An empty number in the admin keeps the one in config.js rather than switching WhatsApp off. */
    toSite: function (v) { var o = { showSampleNotes: !!v.showSampleNotes }; if (v.whatsappNumber) o.whatsappNumber = v.whatsappNumber; return o; },
    fromSite: function (D, T, C) { return { whatsappNumber: (C && C.whatsappNumber) || "", showSampleNotes: !!(C && C.showSampleNotes) }; }
  },
  { key: "contact", group: "Company", title: "Phone, email and hours", kind: "object",
    fields: [
      { k: "phone", label: "Main phone (as shown)", type: "text" },
      { k: "phoneE164", label: "Main phone for links (+91…)", type: "text" },
      { k: "email", label: "Main email", type: "text" },
      { k: "address", label: "Corporate office address", type: "textarea", rows: 2 },
      { k: "mapsUrl", label: "Google Maps link", type: "text" },
      { k: "hours", label: "Office hours (one per line: days | time)", type: "pairs", rows: 3 }
    ],
    target: ["D", "company"], merge: true,
    toSite: function (v) { return v; },
    fromSite: function (D) { var c = D.company; return { phone: c.phone, phoneE164: c.phoneE164, email: c.email, address: c.address, mapsUrl: c.mapsUrl, hours: c.hours }; }
  },
  { key: "offices", group: "Company", title: "Offices", kind: "list", summary: "name",
    fields: [{ k: "name", label: "Name", type: "text", required: true }, { k: "address", label: "Address", type: "textarea", rows: 2 }, { k: "phones", label: "Phones (one per line)", type: "lines" }, { k: "email", label: "Email", type: "text" }],
    target: ["D", "company", "offices"],
    toSite: function (v) { return v; }, fromSite: function (D) { return D.company.offices; } },
  { key: "factSheet", group: "Company", title: "Fact sheet (About page)", kind: "list", summary: "label",
    help: "The official facts about RRPL. 'Still to confirm' shows a yellow Sample tag while sample notes are on.",
    fields: [{ k: "label", label: "Label", type: "text", required: true }, { k: "value", label: "Value", type: "textarea", rows: 2 }, { k: "href", label: "Link (optional)", type: "text" }, { k: "confirm", label: "Still to confirm (note)", type: "text" }],
    target: ["D", "factSheet"], toSite: function (v) { return v; }, fromSite: function (D) { return D.factSheet; } },
  { key: "stats", group: "Company", title: "Figures (home page)", kind: "list", summary: "label",
    fields: [{ k: "label", label: "Label", type: "text" }, { k: "value", label: "Figure", type: "text" }],
    target: ["D", "stats"], toSite: function (v) { return v; }, fromSite: function (D) { return D.stats; } },
  { key: "news", group: "Company", title: "News", kind: "list", summary: "title",
    fields: [{ k: "date", label: "Date", type: "text" }, { k: "title", label: "Title", type: "text", required: true }, { k: "text", label: "Text", type: "textarea" }, { k: "url", label: "Link", type: "text" }],
    target: ["D", "news"], toSite: function (v) { return v; }, fromSite: function (D) { return D.news; } },

  /* ---------------- Network and services ---------------- */
  { key: "branches", group: "Network and services", title: "Branches", kind: "list", summary: "town", search: ["town", "address"],
    fields: [
      { k: "town", label: "Town", type: "text", required: true },
      { k: "region", label: "Region", type: "select", options: REGIONS },
      { k: "kind", label: "Type", type: "select", options: [["office", "Branch"], ["area-office", "Area office"], ["corporate", "Corporate office"], ["doorstep", "Door-step delivery"], ["representative", "Representative"]] },
      { k: "phones", label: "Phones (one per line)", type: "lines" },
      { k: "address", label: "Address", type: "textarea", rows: 2 },
      { k: "email", label: "Email", type: "text" }
    ],
    target: ["D", "branches"], toSite: function (v) { return v; }, fromSite: function (D) { return D.branches.map(function (b) { return Object.assign({ email: "" }, b); }); } },
  { key: "services", group: "Network and services", title: "Services", kind: "list", summary: "title",
    fields: [
      { k: "id", label: "Page anchor (no spaces)", type: "text", required: true },
      { k: "title", label: "Title", type: "text", required: true },
      { k: "icon", label: "Icon", type: "select", options: [["haz", "Hazard"], ["1", "Forklift"], ["2", "Warehouse"], ["3", "Truck"], ["4", "Map"], ["5", "Truck with rupee"], ["6", "Network"]] },
      { k: "summary", label: "Summary", type: "textarea", rows: 2 },
      { k: "who", label: "Who it is for", type: "textarea", rows: 2 },
      { k: "cargo", label: "Cargo (one per line)", type: "lines" },
      { k: "coverage", label: "Coverage", type: "text" },
      { k: "coverageConfirm", label: "Coverage still to confirm (note)", type: "text" },
      { k: "process", label: "How it works (one step per line)", type: "lines" },
      { k: "safety", label: "Safety and controls (one per line)", type: "lines" },
      { k: "toolHref", label: "Button link", type: "text" },
      { k: "toolLabel", label: "Button text", type: "text" }
    ],
    target: ["D", "serviceDetails"],
    toSite: function (v) { return v.map(function (s) { var o = Object.assign({}, s); o.icon = /^\d$/.test(String(s.icon)) ? +s.icon : s.icon; o.tool = { href: s.toolHref || "contact.html#quote", label: s.toolLabel || "Ask for a quote" }; delete o.toolHref; delete o.toolLabel; return o; }); },
    fromSite: function (D) { return D.serviceDetails.map(function (s) { var o = Object.assign({ coverageConfirm: "" }, s); o.icon = String(s.icon); o.toolHref = s.tool.href; o.toolLabel = s.tool.label; delete o.tool; return o; }); } },
  { key: "pickupAreas", group: "Network and services", title: "Pickup areas", kind: "strings", help: "One area per line.",
    target: ["T", "pickupAreas"], toSite: function (v) { return v; }, fromSite: function (D, T) { return T.pickupAreas; } },

  /* ---------------- Tools ---------------- */
  { key: "lanes", group: "Tool data", title: "Cut-offs and transit days", kind: "list", summary: ["origin", "destination"],
    help: "Book-by time at the origin hub (24-hour, IST) and working days in transit. Used by the Book-by countdown, Deliver here?, the dealer map and Ask RRPL.",
    fields: [
      { k: "origin", label: "From", type: "select", options: REGIONS },
      { k: "destination", label: "To", type: "select", options: REGIONS },
      { k: "cutoff", label: "Cut-off (HH:MM)", type: "text", pattern: "^\\d{1,2}:\\d{2}$" },
      { k: "days", label: "Transit days", type: "number" }
    ],
    target: ["T", "lanes"],
    toSite: function (v) { return v.map(function (l) { return [l.origin, l.destination, l.cutoff, +l.days]; }); },
    fromSite: function (D, T) { return T.lanes.map(function (l) { return { origin: l[0], destination: l[1], cutoff: l[2], days: l[3] }; }); } },
  { key: "hazmat", group: "Tool data", title: "Hazardous goods list", kind: "list", summary: ["un", "name"], search: ["un", "name"],
    fields: [
      { k: "un", label: "UN number (4 digits)", type: "text", required: true, pattern: "^\\d{4}$" },
      { k: "name", label: "Product", type: "text", required: true },
      { k: "cls", label: "Class", type: "text" },
      { k: "pg", label: "Packing group", type: "text" },
      { k: "status", label: "Status", type: "select", options: [["accepted", "Carried"], ["conditional", "Carried with conditions"], ["refused", "Refused"]] },
      { k: "conditions", label: "Conditions", type: "text" }
    ],
    target: ["T", "hazmat"], toSite: function (v) { return v; },
    fromSite: function (D, T) { return T.hazmat.map(function (h) { return Object.assign({ pg: "", conditions: "" }, h); }); } },
  { key: "trucks", group: "Tool data", title: "Trucks (load planner)", kind: "list", summary: "name",
    help: "Inside body size in feet and payload in kg.",
    fields: [{ k: "id", label: "ID (no spaces)", type: "text", required: true }, { k: "name", label: "Name", type: "text", required: true }, { k: "l", label: "Length (ft)", type: "number" }, { k: "w", label: "Width (ft)", type: "number" }, { k: "h", label: "Height (ft)", type: "number" }, { k: "kg", label: "Payload (kg)", type: "number" }],
    target: ["T", "trucks"], toSite: function (v) { return v; }, fromSite: function (D, T) { return T.trucks; } },
  { key: "packages", group: "Tool data", title: "Package presets (load planner)", kind: "list", summary: "name",
    fields: [{ k: "name", label: "Name", type: "text", required: true }, { k: "l", label: "Length (cm)", type: "number" }, { k: "w", label: "Width (cm)", type: "number" }, { k: "h", label: "Height (cm)", type: "number" }, { k: "kg", label: "Weight (kg)", type: "number" }, { k: "stackable", label: "Others can sit on top", type: "bool" }],
    target: ["T", "packages"], toSite: function (v) { return v; }, fromSite: function (D, T) { return T.packages; } },
  { key: "eway", group: "Tool data", title: "E-way bill limits", kind: "object",
    fields: [{ k: "interState", label: "Inter-state limit (₹)", type: "number" }, { k: "intraMH", label: "Within Maharashtra (₹)", type: "number" }, { k: "intraGA", label: "Within Goa, notified goods (₹)", type: "number" }, { k: "intraGJ", label: "Within Gujarat, specified goods (₹)", type: "number" }, { k: "eInvoiceTurnoverCr", label: "E-invoice turnover limit (₹ crore)", type: "number" }],
    target: ["T", "eway"], toSite: function (v) { return v && v.interState ? v : null; }, fromSite: function (D, T) { return T.eway; } },

  { key: "refusedClasses", group: "Tool data", title: "Hazard classes never carried", kind: "strings",
    help: "One class per line, as on the MSDS (for example 1, 6.2, 7). Anything in these classes is shown as refused.",
    target: ["T", "refusedClasses"], toSite: function (v) { return v; }, fromSite: function (D, T) { return T.refusedClasses; } },

  /* ---------------- Credentials ---------------- */
  { key: "certificates", group: "Credentials", title: "Certificates", kind: "list", summary: "title",
    help: "Current certificates for the Certifications page: name, issuer and validity. Images of certificates are added to the website by the web team, not here.",
    fields: [{ k: "title", label: "Certificate", type: "text", required: true }, { k: "issuer", label: "Issued by", type: "text" }, { k: "valid", label: "Valid until", type: "text" }],
    target: ["D", "certificates"], toSite: function (v) { return v; }, fromSite: function (D) { return D.certificates || []; } },
  { key: "testimonials", group: "Credentials", title: "Customer testimonials", kind: "list", summary: ["name", "company"],
    help: "Named quotes, only with the customer's written permission.",
    fields: [{ k: "name", label: "Name", type: "text", required: true }, { k: "company", label: "Company and role", type: "text" }, { k: "text", label: "What they said", type: "textarea", required: true }],
    target: ["D", "testimonials"], toSite: function (v) { return v; }, fromSite: function (D) { return D.testimonials || []; } },

  /* ---------------- Careers ---------------- */
  { key: "roles", group: "Careers", title: "Open roles", kind: "list", summary: "title",
    fields: [{ k: "title", label: "Role", type: "text", required: true }, { k: "place", label: "Where", type: "text" }, { k: "type", label: "Type", type: "text", default: "Full time" }, { k: "text", label: "Description", type: "textarea" }, { k: "confirm", label: "Example only (shows Sample tag)", type: "bool" }],
    target: ["D", "careers", "roles"], toSite: function (v) { return v; }, fromSite: function (D) { return D.careers.roles; } }
];

export const SECTION_KEYS = SECTIONS.map(function (s) { return s.key; });
export const LIVE_KEYS = SECTIONS.filter(function (s) { return s.live; }).map(function (s) { return s.key; });
export function section(key) { return SECTIONS.filter(function (s) { return s.key === key; })[0] || null; }

/* True when a value has nothing in it worth importing. */
export function isEmpty(v) {
  if (v == null) return true;
  if (Array.isArray(v)) return v.length === 0;
  return Object.keys(v).every(function (k) { var x = v[k]; return x == null || x === "" || x === false || x === 0 || (Array.isArray(x) && !x.length); });
}

/* Light validation before saving. Returns an error message or null. */
export function validate(key, value) {
  var s = section(key);
  if (!s) return "Unknown section";
  if (s.kind === "strings") return Array.isArray(value) && value.every(function (x) { return typeof x === "string"; }) ? null : "Expected a list of text lines";
  var items = s.kind === "object" ? [value] : value;
  if (!Array.isArray(items)) return "Expected a list";
  if (items.length > 2000) return "Too many items";
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    if (!it || typeof it !== "object" || Array.isArray(it)) return "Item " + (i + 1) + " is not valid";
    for (var j = 0; j < s.fields.length; j++) {
      var f = s.fields[j], v = it[f.k];
      if (f.required && (v == null || String(v).trim() === "")) return (s.kind === "list" ? "Item " + (i + 1) + ": " : "") + f.label + " is required";
      if (f.pattern && v && !new RegExp(f.pattern).test(String(v))) return (s.kind === "list" ? "Item " + (i + 1) + ": " : "") + f.label + " is not in the right format";
    }
  }
  return null;
}

/* JavaScript for website/assets/content.js: applies saved sections over the defaults in data.js and tools-data.js. */
export function contentJs(saved, stamp) {
  var out = [];
  SECTIONS.forEach(function (s) {
    if (saved[s.key] == null) return;
    out.push({ target: s.target, merge: s.merge || false, value: s.toSite(saved[s.key]) });
  });
  return "/* Generated by scripts/pull-content.mjs from the admin database" + (stamp ? " on " + stamp : "") + ". Do not edit: change it in /admin and Publish. */\n" +
    "(function () {\n  var roots = { D: window.RRPL_DATA, T: window.RRPL_TOOLS, C: window.RRPL_CONFIG };\n  var apply = " + JSON.stringify(out) + ";\n" +
    "  apply.forEach(function (a) {\n    if (a.merge === \"root\") { Object.assign(roots[a.target[0]], a.value); return; }\n    var o = roots[a.target[0]];\n    for (var i = 1; i < a.target.length - 1; i++) o = o[a.target[i]];\n    var k = a.target[a.target.length - 1];\n" +
    "    if (a.merge) Object.assign(o[k], a.value); else o[k] = a.value;\n  });\n" +
    "  window.RRPL_DATA.qa = " + JSON.stringify((saved.qa || null) && saved.qa.filter(function (x) { return x.active !== false; })) + " || window.RRPL_DATA.qa;\n})();\n";
}
