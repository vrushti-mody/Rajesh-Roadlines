#!/usr/bin/env python3
"""Builds the RRPL website pages from one layout and the data files.

    python3 site-src/build.py

Reads  website/assets/data.js, tools-data.js and content.js (what the admin published; through Node, so the JS files stay
the single source of truth) and writes every page into website/. Run it after you edit data.js,
tools-data.js, or anything in site-src/. The output is plain HTML: the site itself has no build step,
and all company facts, services, FAQs and branches are in the page text where search engines and AI
assistants can read them.
"""
import html
import json
import os
import subprocess
import sys
from datetime import date, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "website")
SRC = os.path.dirname(os.path.abspath(__file__))
SITE = "https://rajeshrpl.in/"
ASSET_VERSION = datetime.now().strftime("%Y%m%d%H%M")


def e(s):
    return html.escape("" if s is None else str(s), quote=True)


def load_data():
    js = (
        "global.window={};"
        "require(process.argv[4]);require(process.argv[1]);require(process.argv[2]);require(process.argv[3]);"
        "process.stdout.write(JSON.stringify({d:window.RRPL_DATA,t:window.RRPL_TOOLS}))"
    )
    out = subprocess.run(
        ["node", "-e", js, os.path.join(WEB, "assets", "data.js"), os.path.join(WEB, "assets", "tools-data.js"), os.path.join(WEB, "assets", "content.js"), os.path.join(WEB, "assets", "config.js")],
        check=True, capture_output=True, text=True,
    ).stdout
    j = json.loads(out)
    return j["d"], j["t"]


D, T = load_data()
C = D["company"]


def sample(text):
    """Yellow tag shown while RRPL_CONFIG.showSampleNotes is true."""
    return '<span class="sample">Sample: %s</span>' % e(text)


def tel(p):
    d = "".join(ch for ch in p if ch.isdigit())
    if len(d) == 10 and d[0] in "6789":
        return "+91" + d
    return "+91" + d.lstrip("0")


def ticks(items):
    return '<ul class="ticks">' + "".join("<li>%s</li>" % e(x) for x in items) + "</ul>"


def read(name):
    with open(os.path.join(SRC, name), encoding="utf-8") as f:
        return f.read()


# ---------------------------------------------------------------- layout

NAV = [
    ("about.html", "nav_about", "About"),
    ("services.html", "nav_services", "Services"),
    ("tracking.html", "nav_track", "Track LR"),
    ("tools.html", "nav_tools", "Tools"),
    ("branches.html", "nav_branches", "Branches"),
    ("contact.html", "nav_contact", "Contact"),
]
MORE = [
    ("faqs.html", "nav_faqs", "FAQs"),
    ("certifications.html", "nav_certs", "Certifications"),
    ("careers.html", "nav_careers", "Careers"),
    ("report-a-problem.html", "nav_report", "Report a problem"),
]


def nav_link(href, key, label, current):
    cur = ' aria-current="page"' if href == current else ""
    return '<a href="%s" data-i18n="%s"%s>%s</a>' % (href, key, cur, e(label))


def header(current):
    main = "".join(nav_link(h, k, l, current) for h, k, l in NAV)
    more_cur = any(h == current for h, _, _ in MORE)
    more = "".join(nav_link(h, k, l, current) for h, k, l in MORE)
    mobile = nav_link("index.html", "nav_home", "Home", current) + "".join(nav_link(h, k, l, current) for h, k, l in NAV + MORE)
    return f"""<a class="skip" href="#main">Skip to content</a>
<div class="utility">
  <div class="wrap utility-inner">
    <a href="tel:{C['phoneE164']}" class="u-phone">022-6228 4444</a>
    <a href="mailto:{C['email']}" class="u-hide-sm">{C['email']}</a>
    <span class="u-hide-md">Mon to Fri 8 am to 7 pm · Sat 10 am to 5 pm</span>
    <a href="report-a-problem.html" class="u-push u-hide-sm" data-i18n="nav_report">Report a problem</a>
    <label class="lang-wrap"><span class="lang-globe" aria-hidden="true"></span><span class="sr-only" data-i18n="lang_label">Language</span><select id="lang" class="lang"></select></label>
  </div>
</div>
<header class="topbar">
  <div class="wrap topbar-inner">
    <a class="brand" href="index.html" aria-label="Rajesh Roadlines Pvt. Ltd., home">
      <img src="assets/brand/logo.png" alt="Rajesh Roadlines Pvt. Ltd." width="216" height="36">
    </a>
    <nav class="mainnav" aria-label="Main">
      {main}
      <details class="more{' is-current' if more_cur else ''}"><summary data-i18n="nav_more">More</summary><div class="more-menu">{more}</div></details>
    </nav>
    <div class="topbar-actions">
      <a class="btn btn-primary btn-sm" href="contact.html#quote" data-i18n="cta_quote">Get a quote</a>
      <button class="menu-btn" type="button" aria-expanded="false" aria-controls="mobile-nav"><span class="menu-icon" aria-hidden="true"></span><span data-i18n="nav_menu">Menu</span></button>
    </div>
  </div>
  <nav class="mobile-nav" id="mobile-nav" aria-label="Main" hidden><div class="wrap">{mobile}</div></nav>
</header>"""


def footer():
    return f"""<footer class="footer">
  <div class="wrap">
    <div class="footer-grid">
      <div class="footer-brand">
        <img src="assets/brand/logo.png" alt="Rajesh Roadlines Pvt. Ltd." width="180" height="30" loading="lazy">
        <p>Road freight from Gujarat to Goa since 1969. Full and part loads, hazardous chemicals in packs, distribution and warehousing.</p>
        <p><a href="tel:{C['phoneE164']}"><strong>022-6228 4444</strong></a><br><a href="mailto:{C['email']}">{C['email']}</a></p>
      </div>
      <nav aria-label="Company"><h2>Company</h2>
        <a href="about.html" data-i18n="nav_about">About</a><a href="services.html" data-i18n="nav_services">Services</a>
        <a href="certifications.html" data-i18n="nav_certs">Certifications</a><a href="careers.html" data-i18n="nav_careers">Careers</a>
        <a href="assets/RRPL-company-profile.pdf" target="_blank" rel="noopener">Company profile (PDF)</a></nav>
      <nav aria-label="Shippers"><h2>Shippers</h2>
        <a href="tracking.html" data-i18n="nav_track">Track LR</a><a href="tools.html#bookby" data-i18n="bookby_title">Book-by countdown</a>
        <a href="tools.html#eway" data-i18n="eway_title">E-way bill and documents</a><a href="tools.html#hazmat" data-i18n="haz_title">Hazardous pre-check</a>
        <a href="tools.html#planner" data-i18n="planner_title">3D load planner</a><a href="report-a-problem.html" data-i18n="nav_report">Report a problem</a></nav>
      <nav aria-label="Help"><h2>Help</h2>
        <a href="branches.html" data-i18n="nav_branches">Branches</a><a href="faqs.html" data-i18n="nav_faqs">FAQs</a>
        <a href="tools.html#alerts" data-i18n="alerts_title">Route and monsoon alerts</a><a href="contact.html" data-i18n="nav_contact">Contact</a>
        <span id="social"></span></nav>
    </div>
    <p class="copy">© <span id="year">{date.today().year}</span> Rajesh Roadlines Pvt. Ltd. · Corporate office: 360 Degree Business Park, Mulund West, Mumbai 400080</p>
  </div>
</footer>"""


LIGHTBOX = """<dialog class="lightbox" id="lightbox" aria-label="Photo viewer">
  <button class="lb-close" type="button" id="lb-close" aria-label="Close">✕</button>
  <button class="lb-nav lb-prev" type="button" id="lb-prev" aria-label="Previous photo">‹</button>
  <figure><img id="lb-img" alt=""><figcaption id="lb-cap"></figcaption></figure>
  <button class="lb-nav lb-next" type="button" id="lb-next" aria-label="Next photo">›</button>
</dialog>"""

ORG = {
    "@context": "https://schema.org",
    "@type": ["MovingCompany", "Organization"],
    "@id": SITE + "#org",
    "name": C["name"],
    "legalName": C["name"],
    "alternateName": "RRPL",
    "url": SITE,
    "logo": SITE + "assets/brand/logo.png",
    "image": SITE + "assets/photos/hero-1.jpg",
    "foundingDate": "1969",
    "description": "Road freight company serving Mumbai, Konkan, Goa and Gujarat since 1969: full and part loads, hazardous chemicals in packs, distribution, warehousing and EXIM.",
    "telephone": "+91-22-62284444",
    "email": C["email"],
    "address": {"@type": "PostalAddress", "streetAddress": "1002, 10th Floor, 360 Degree Business Park, Next to R Mall, LBS Road, Mulund West",
                "addressLocality": "Mumbai", "postalCode": "400080", "addressRegion": "Maharashtra", "addressCountry": "IN"},
    "openingHours": ["Mo-Fr 08:00-19:00", "Sa 10:00-17:00"],
    "areaServed": ["Mumbai", "Navi Mumbai", "Konkan", "Goa", "Gujarat"],
    "founder": {"@type": "Person", "name": "N.D. Somaiya"},
}


def page(file, title, desc, body, h1=None, current=None, schema=None, scripts=(), og_image="assets/photos/hero-1.jpg", body_class=""):
    current = current or file
    canonical = SITE + ("" if file == "index.html" else file)
    ld = [ORG] + list(schema or [])
    ld_html = "\n".join('<script type="application/ld+json">%s</script>' % json.dumps(x, ensure_ascii=False) for x in ld)
    hero = ""
    if h1:
        key, text, lede, crumb_extra = h1
        hero = f"""<section class="page-hero">
  <div class="wrap">
    <p class="crumbs"><a href="index.html" data-i18n="nav_home">Home</a><span aria-hidden="true">/</span><span>{e(crumb_extra or text)}</span></p>
    <h1 data-i18n="{key}">{e(text)}</h1>
    {('<p class="lede">' + lede + '</p>') if lede else ''}
  </div>
</section>"""
    extra = "".join('\n<script src="assets/js/%s?v=%s" defer></script>' % (s, ASSET_VERSION) for s in scripts)
    v = ASSET_VERSION
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{canonical}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Rajesh Roadlines (RRPL)">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{canonical}">
<meta property="og:image" content="{SITE}{og_image}">
<meta name="theme-color" content="#1b1846">
<link rel="icon" href="assets/brand/favicon.png" type="image/png">
<link rel="apple-touch-icon" href="assets/brand/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=IBM+Plex+Sans:wght@400;500;600&family=Noto+Sans+Devanagari:wght@400;600&family=Noto+Sans+Gujarati:wght@400;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="assets/styles.css?v={v}">
{ld_html}
</head>
<body class="{body_class}">
{header(current)}
<main id="main">
{hero}
{body}
</main>
{LIGHTBOX}
{footer()}
<div id="ask-rrpl"></div>
<script src="assets/config.js?v={v}" defer></script>
<script src="assets/data.js?v={v}" defer></script>
<script src="assets/tools-data.js?v={v}" defer></script>
<script src="assets/content.js?v={v}" defer></script>
<script src="assets/i18n.js?v={v}" defer></script>
<script src="assets/js/core.js?v={v}" defer></script>
<script src="assets/js/logic.js?v={v}" defer></script>
<script src="assets/js/widgets.js?v={v}" defer></script>{extra}
<script src="assets/js/chat.js?v={v}" defer></script>
</body>
</html>
"""


# ---------------------------------------------------------------- shared blocks

KIND = {"office": "Branch", "area-office": "Area office", "corporate": "Corporate office", "doorstep": "Door-step delivery", "representative": "Representative"}
REGION = {r["id"]: r["label"] for r in D["regions"]}


def quote_form():
    return read("partials/quote-form.html")


def office_card():
    offices = "".join(
        '<div class="office"><h3>%s</h3><p>%s</p><p class="office-links">%s · <a href="mailto:%s">%s</a></p></div>'
        % (e(o["name"]), e(o["address"]), " · ".join('<a href="tel:%s">%s</a>' % (tel(p), e(p)) for p in o["phones"]), e(o["email"]), e(o["email"]))
        for o in C["offices"]
    )
    hours = "".join("<div><dt>%s</dt><dd>%s</dd></div>" % (e(a), e(b)) for a, b in C["hours"])
    return f"""<aside class="contact-card" id="contact" aria-labelledby="contact-title">
  <h2 id="contact-title" data-i18n="contact_title">Talk to us</h2>
  {offices}
  <h3 class="hours-title">Office hours</h3>
  <dl class="hours">{hours}</dl>
  <div class="contact-links">
    <a class="btn btn-ghost-dark btn-sm" href="{e(C['mapsUrl'])}" target="_blank" rel="noopener">Open in Maps</a>
    <a class="btn btn-ghost-dark btn-sm wa-link" href="#" data-wa="Hello RRPL, I have a question.">WhatsApp</a>
    <a class="btn btn-ghost-dark btn-sm" href="assets/RRPL-company-profile.pdf" target="_blank" rel="noopener">Company profile (PDF)</a>
  </div>
</aside>"""


def branch_card(b):
    phones = (
        '<div class="phones">' + "".join('<a href="tel:%s">%s</a>' % (tel(p), e(p)) for p in b["phones"]) + "</div>"
        if b["phones"] else '<p class="addr">No office here. Book on <a href="tel:+912262284444">022-6228 4444</a>.</p>'
    )
    maps = ""
    if b.get("address"):
        maps = '<a class="b-map" href="https://www.google.com/maps/search/?api=1&amp;query=%s" target="_blank" rel="noopener">Map</a>' % e(
            (b["address"] + ", " + b["town"].split(" (")[0]).replace(" ", "+"))
    hay = " ".join([b["town"], b.get("address", ""), REGION[b["region"]]] + [a for a, t in D["aliases"].items() if t == b["town"]]).lower()
    return (
        '<article class="branch" data-region="%s" data-search="%s"><div class="meta"><span class="region-tag">%s</span><span class="kind kind-%s">%s</span></div>'
        '<h3>%s</h3>%s%s%s%s</article>'
        % (b["region"], e(hay), e(REGION[b["region"]]), b["kind"], KIND[b["kind"]], e(b["town"]),
           ('<p class="addr">%s</p>' % e(b["address"])) if b.get("address") else "", phones,
           ('<p class="b-mail"><a href="mailto:%s">%s</a></p>' % (e(b["email"]), e(b["email"]))) if b.get("email") else "", maps)
    )


def award_cards(limit=None):
    items = D["awards"][:limit] if limit else D["awards"]
    return "".join(
        '<button class="award" type="button" data-i="%d"><span class="award-img"><img src="assets/awards/%s.jpg" alt="%s" loading="lazy"></span><strong>%s</strong>%s</button>'
        % (i, a["img"], e(a["title"]), e(a["title"]), ('<span>%s</span>' % e(a["text"])) if a["text"] else "")
        for i, a in enumerate(items)
    )


def letter_cards():
    return "".join(
        '<figure class="letter"><button class="letter-img" type="button" data-i="%d"><img src="assets/awards/%s.jpg" alt="%s: %s" loading="lazy"></button>'
        '<figcaption><strong>%s</strong><p>%s</p></figcaption></figure>' % (i, l["img"], e(l["from"]), e(l["title"]), e(l["from"]), e(l["text"]))
        for i, l in enumerate(D["letters"])
    )


def news_items(items):
    tag = {"news": "News", "route": "Route alert", "monsoon": "Monsoon alert", "holiday": "Holiday", "service": "Service change"}
    out = []
    for n in items:
        t = ('<span class="news-tag sev-%s">%s</span>' % (e(n.get("severity", "info")), tag.get(n.get("kind"), "News"))) if n.get("kind") else ""
        title = ('<a href="%s" target="_blank" rel="noopener">%s</a>' % (e(n["url"]), e(n["title"]))) if n.get("url") else e(n["title"])
        out.append('<li class="news-item"><p class="news-date">%s%s</p><h3>%s</h3>%s</li>' % (t, e(n.get("date", "")), title, ("<p>%s</p>" % e(n["text"])) if n.get("text") else ""))
    return "".join(out)


def svc_icon(s):
    if s["icon"] == "haz":
        return '<span class="svc-icon"><span class="ti ti-haz" aria-hidden="true"></span></span>'
    return '<span class="svc-icon"><img src="assets/icons/service-%s.svg" alt="" loading="lazy"></span>' % s["icon"]


def gallery_data(items, kind):
    return e(json.dumps([{"src": p["src"], "thumb": p["thumb"], "cat": p.get("cat", "")} for p in items]))


# ---------------------------------------------------------------- pages

def home():
    stats = "".join("<div><dt>%s</dt><dd>%s</dd></div>" % (e(s["label"]), e(s["value"])) for s in D["stats"] if s.get("value"))
    services = "".join(
        f"""<a class="svc-card" href="services.html#{s['id']}">{svc_icon(s)}
<h3>{e(s['title'])}</h3><p>{e(s['summary'])}</p><span class="more-link">Details</span></a>"""
        for s in D["serviceDetails"]
    ) + """<a class="svc-card svc-card-cta" href="contact.html#quote"><h3>Not sure which service?</h3><p>Tell us what is moving and where. We will suggest the vehicle, the lane and the documents.</p><span class="more-link">Ask us</span></a>"""
    tools = [
        ("bookby", "bookby_title", "Book-by countdown", "Live clock to tonight's cut-off, and the day it will reach.", "clock"),
        ("eway", "eway_title", "E-way bill and documents", "Do you need an e-way bill? Which papers travel with the goods?", "doc"),
        ("hazmat", "haz_title", "Hazardous pre-check", "Enter a UN number: carried, carried with conditions, or refused.", "haz"),
        ("planner", "planner_title", "3D load planner", "See your load packed in our truck, and the smallest truck that takes it.", "cube"),
        ("pickup", "pickup_title", "Pickup request", "Fill it in, send it on WhatsApp. No calls needed.", "pin"),
        ("track", "nav_track", "Track LR", "Status of your consignment with the branch code and LR number.", "list"),
        ("dealers", "dealer_title", "Dealer map", "Paste your dealer towns: see which we cover and the delivery days.", "map"),
        ("alerts", "alerts_title", "Route and monsoon alerts", "Ghat closures, monsoon delays and holiday dispatch notices.", "alert"),
    ]
    tool_cards = "".join(
        f'<a class="tool-card" href="{"tracking.html" if a == "track" else "tools.html#" + a}"><span class="ti ti-{ic}" aria-hidden="true"></span><h3 data-i18n="{k}">{e(t)}</h3><p>{e(d)}</p></a>'
        for a, k, t, d, ic in tools
    )
    hero_imgs = "".join(
        '<img src="%s" alt="" %s>' % (e(h["src"]), 'class="is-on" fetchpriority="high"' if i == 0 else 'loading="lazy"') for i, h in enumerate(D["hero"])
    )
    pillars = "".join(
        f"""<article class="pillar-mini"><img src="{e(a['image']['src'])}" alt="{e(a['image']['alt'])}" loading="lazy"><div><p class="pillar-label">{e(a['label'])}</p>
<h3 data-i18n="{a['key']}">{e(a['title'])}</h3><p>{e(', '.join(a['points'][:4]))}.</p></div></article>"""
        for a in D["approach"]
    )
    letter = D["letters"][0]
    body = f"""<section class="hero" aria-labelledby="hero-title">
  <div class="hero-bg" id="hero-bg" aria-hidden="true">{hero_imgs}</div>
  <div class="wrap hero-grid">
    <div class="hero-copy">
      <p class="eyebrow">Best partner of choice · Since 1969</p>
      <h1 id="hero-title" data-i18n="hero_title">Road freight from Gujarat to Goa, on time since 1969.</h1>
      <p class="lede" data-i18n="hero_sub">Full and part loads, hazardous chemicals in packs and distribution across Mumbai, Konkan, Goa and Gujarat. One phone number, 32 offices and delivery points.</p>
      <div class="hero-ctas">
        <a class="btn btn-primary" href="contact.html#quote" data-i18n="cta_quote">Get a quote</a>
        <a class="btn btn-ghost" href="tel:{C['phoneE164']}"><span data-i18n="cta_call">Call</span>&nbsp;022-6228 4444</a>
      </div>
      <p class="motto">“First time &amp; every time.”</p>
    </div>
    {read('partials/hero-desk.html')}
  </div>
</section>

<section class="facts-band" aria-label="RRPL in numbers">
  <div class="wrap">
    <dl class="facts">
      <div><dt>In business since</dt><dd>1969</dd></div>
      <div><dt>Offices and delivery points</dt><dd>32</dd></div>
      <div><dt>States: Maharashtra, Goa, Gujarat</dt><dd>3</dd></div>
      <div><dt>Fleet</dt><dd>1 t to 40 ft</dd></div>
    </dl>
    <dl class="facts stats">{stats}</dl>
    <p class="facts-note">{sample("counters from the old homepage; confirm current figures")}</p>
  </div>
</section>

<section class="section" aria-labelledby="svc-title">
  <div class="wrap">
    <div class="section-head">
      <div><p class="eyebrow eyebrow-dark">Services</p><h2 id="svc-title" data-i18n="svc_title">Our services</h2></div>
      <a class="btn btn-ghost-dark btn-sm" href="services.html">All services</a>
    </div>
    <div class="svc-cards">{services}</div>
  </div>
</section>

<section class="section section-alt" aria-labelledby="tools-title">
  <div class="wrap">
    <div class="section-head">
      <div><p class="eyebrow eyebrow-dark">For shippers</p><h2 id="tools-title" data-i18n="tools_h1">Shipper tools</h2></div>
      <p class="section-note">Answers before you pick up the phone. Free to use, no login.</p>
    </div>
    <div class="tool-grid">{tool_cards}</div>
  </div>
</section>

<section class="section" aria-labelledby="net-title">
  <div class="wrap net-band">
    <div class="corridor-box">{read('partials/corridor.svg')}</div>
    <div class="net-copy">
      <p class="eyebrow eyebrow-dark">Network</p>
      <h2 id="net-title" data-i18n="network_title">Network and infrastructure</h2>
      <p>{e(D['hubs'])} {sample("hub counts from the old site; the branch list has 32 locations")}</p>
      <ul class="region-list">
        {''.join('<li><strong>%d</strong> %s</li>' % (sum(1 for b in D['branches'] if b['region'] == r['id']), e(r['label'])) for r in D['regions'])}
      </ul>
      <div class="hero-ctas"><a class="btn btn-ink" href="branches.html" data-i18n="branches_h1">Branch directory</a><a class="btn btn-ghost-dark" href="tools.html#dealers" data-i18n="dealer_title">Dealer map</a></div>
    </div>
  </div>
</section>

<section class="section section-alt" aria-labelledby="safety-title">
  <div class="wrap">
    <div class="section-head">
      <div><p class="eyebrow eyebrow-dark">Man, machine, terrain</p><h2 id="safety-title" data-i18n="safety_title">How we keep it safe</h2></div>
      <a class="btn btn-ghost-dark btn-sm" href="about.html#approach">How we work</a>
    </div>
    <div class="pillars-mini">{pillars}</div>
  </div>
</section>

<section class="section" aria-labelledby="awards-title">
  <div class="wrap">
    <div class="section-head">
      <div><p class="eyebrow eyebrow-dark">Recognition</p><h2 id="awards-title" data-i18n="awards_title">Awards and recognitions</h2></div>
      <a class="btn btn-ghost-dark btn-sm" href="certifications.html" data-i18n="certs_h1">Certifications and testimonials</a>
    </div>
    <div class="home-awards">
      <div class="awards-grid awards-4" id="awards-grid">{award_cards(4)}</div>
      <figure class="home-letter"><blockquote>{e(letter['text'])}</blockquote><figcaption><strong>{e(letter['from'])}</strong><span>{e(letter['title'])}</span></figcaption></figure>
    </div>
  </div>
</section>

<section class="section section-alt" id="news" aria-labelledby="news-title">
  <div class="wrap">
    <div class="section-head">
      <div><p class="eyebrow eyebrow-dark">Updates</p><h2 id="news-title" data-i18n="news_title">News and updates</h2></div>
      <p class="section-note">Company news, route and monsoon alerts, holiday dispatch notices.</p>
    </div>
    <ul class="news" id="news-list" data-feed="news">{news_items(D['news'] + T['alerts'][:2])}</ul>
  </div>
</section>

<section class="cta-band">
  <div class="wrap cta-inner">
    <h2>Moving something this week?</h2>
    <div class="hero-ctas">
      <a class="btn btn-primary" href="contact.html#quote" data-i18n="cta_quote">Get a quote</a>
      <a class="btn btn-ghost wa-link" href="#" data-wa="Hello RRPL, I would like a rate."><span data-i18n="cta_whatsapp">WhatsApp</span></a>
      <a class="btn btn-ghost" href="tel:{C['phoneE164']}">022-6228 4444</a>
    </div>
  </div>
</section>"""
    return page("index.html", "Rajesh Roadlines (RRPL) · Road freight across Gujarat, Mumbai, Konkan and Goa since 1969",
                "Rajesh Roadlines Pvt. Ltd. has moved full and part loads, hazardous chemicals in packs and distribution cargo across Gujarat, Mumbai, Konkan and Goa since 1969. Track your LR, check cut-offs, plan a load or ask for a quote.",
                body, current="index.html", body_class="home")


def about():
    facts = "".join(
        '<div><dt>%s</dt><dd>%s%s</dd></div>' % (
            e(f["label"]), ('<a href="%s">%s</a>' % (e(f["href"]), e(f["value"]))) if f.get("href") else e(f["value"]),
            (" " + sample(f["confirm"])) if f.get("confirm") else "")
        for f in D["factSheet"]
    )
    people = "".join(
        f'<figure class="leader"><img src="assets/leaders/{m["photo"]}.jpg" alt="{e(m["name"])}" loading="lazy"><blockquote>{e(m["text"])}</blockquote>'
        f'<figcaption><strong>{e(m["name"])}</strong><span>{e(m["role"])}</span></figcaption></figure>' for m in D["messages"]
    )
    pillars = "".join(
        f"""<article class="pillar"><figure class="pillar-photo"><img src="{e(a['image']['src'])}" alt="{e(a['image']['alt'])}" loading="lazy"></figure>
<p class="pillar-label">{e(a['label'])}</p><h3 data-i18n="{a['key']}">{e(a['title'])}</h3><ul>{''.join('<li>%s</li>' % e(p) for p in a['points'])}</ul></article>"""
        for a in D["approach"]
    )
    fleet = "".join(
        '<li><span class="f-name">%s</span><span class="f-bar"><span style="width:%.1f%%"></span></span><span class="f-cap">%s</span></li>'
        % (e(f["name"]), max(4, f["t"] / 40 * 100), e(f["capacity"])) for f in D["fleet"]
    )
    cats = [("all", "All", len(D["fleetPhotos"]))] + [(c, l, sum(1 for p in D["fleetPhotos"] if p["cat"] == c)) for c, l in D["fleetCats"].items()]
    tabs = "".join('<button class="tab" role="tab" type="button" data-cat="%s" aria-selected="%s">%s<span class="n">%d</span></button>' % (c, "true" if c == "all" else "false", e(l), n) for c, l, n in cats)
    body = f"""<section class="section" aria-labelledby="about-title">
  <div class="wrap">
    <div class="about-grid">
      <div class="about-copy">
        <p class="eyebrow eyebrow-dark">Since 1969</p>
        <h2 id="about-title">{e(D['about']['heading'])}</h2>
        <p class="about-tag">{e(D['about']['tagline'])}</p>
        <p>Rajesh Roadlines began in 1969, taking ahead the legacy of its parent company, Rajesh Roadways, which was built to carry on the business of surface transport. The business was later incorporated as Rajesh Roadlines Pvt. Ltd. {sample("incorporation year to confirm")}</p>
        <p>Today we run scheduled lanes between Gujarat, Mumbai, the Konkan coast and Goa, with our own garage, GPS-enabled vehicles and drivers trained for hazardous chemicals in packs.</p>
        <blockquote class="founder-quote">{e(D['about']['founderVision'])}</blockquote>
        <p class="experience"><strong>50+</strong><span>years of experience in field transportation</span></p>
      </div>
      <div class="about-photos">
        <figure class="ph ph-a"><img src="assets/photos/about-since-1969.jpg" alt="Archive photo of an early Rajesh public carrier truck" loading="lazy"></figure>
        <figure class="ph ph-b"><img src="assets/team/team-01.jpg" alt="RRPL drivers and staff lined up in front of Rajesh Roadlines trucks" loading="lazy"></figure>
      </div>
    </div>
  </div>
</section>

<section class="section section-alt" id="facts" aria-labelledby="facts-title">
  <div class="wrap facts-layout">
    <div>
      <p class="eyebrow eyebrow-dark">Fact sheet</p>
      <h2 id="facts-title" data-i18n="facts_title">Company facts</h2>
      <p class="section-note">The official, current facts about RRPL. If another listing says something different, this page is the one we keep up to date.</p>
    </div>
    <dl class="fact-sheet">{facts}</dl>
  </div>
</section>

<section class="section" aria-labelledby="vmv-title">
  <div class="wrap">
    <h2 id="vmv-title" class="sr-only">Vision, mission and value</h2>
    <div class="vmv">
      <article><h3>Vision</h3>{''.join('<p>%s</p>' % e(v) for v in D['about']['vision'])}</article>
      <article><h3>Mission</h3><p>{e(D['about']['mission'])}</p></article>
      <article><h3>Value</h3>{''.join('<p>%s</p>' % e(v) for v in D['about']['values'])}</article>
    </div>
  </div>
</section>

<section class="section section-dark" id="leadership" aria-labelledby="lead-title">
  <div class="wrap">
    <p class="eyebrow">Words from leadership</p>
    <h2 id="lead-title" data-i18n="leadership_title">Leadership</h2>
    <div class="leaders">{people}</div>
  </div>
</section>

<section class="section" id="approach" aria-labelledby="safety-title">
  <div class="wrap">
    <div class="section-head">
      <h2 id="safety-title" data-i18n="safety_title">How we keep it safe</h2>
      <p class="section-note">Man, machine and terrain: the person driving, the truck, and the road it takes.</p>
    </div>
    <div class="pillars">{pillars}</div>
    <div class="features">
      <div><h3>Our features</h3>{ticks(D['features']['operations'])}</div>
      <div><h3>For our customers</h3>{ticks(D['features']['customers'])}</div>
      <div class="hsseq-box"><h3>HSSEQ</h3><p class="muted-sm">Health, safety, security, environment and quality</p>{ticks(D['hsseq'])}</div>
    </div>
  </div>
</section>

<section class="section section-alt" id="fleet" aria-labelledby="fleet-title">
  <div class="wrap">
    <div class="section-head">
      <h2 id="fleet-title" data-i18n="fleet_title">Fleet, from 1 tonne to 40 ft trailers</h2>
      <p class="section-note">{e(D['garage'])}</p>
    </div>
    <div class="fleet-grid">
      <ol class="fleet">{fleet}</ol>
      <div class="makes"><h3>Makes and sizes</h3>{ticks(D['fleetMakes'])}</div>
    </div>
    <div class="gallery-head"><h3>Our fleet</h3><div class="tabs" role="tablist" id="fleet-tabs" aria-label="Fleet type">{tabs}</div></div>
    <div class="gallery" id="fleet-gallery" data-photos="{gallery_data(D['fleetPhotos'], 'fleet')}" data-cats="{e(json.dumps(D['fleetCats']))}"></div>
  </div>
</section>

<section class="section" id="team" aria-labelledby="team-title">
  <div class="wrap">
    <div class="section-head">
      <h2 id="team-title">Backbone of RRPL</h2>
      <p class="section-note">Drivers, staff and training days across our branches.</p>
    </div>
    <div class="gallery gallery-team" id="team-gallery" data-photos="{gallery_data(D['teamPhotos'], 'team')}"></div>
  </div>
</section>"""
    return page("about.html", "About Rajesh Roadlines (RRPL): since 1969, company facts, leadership and fleet",
                "Rajesh Roadlines began in 1969 and runs road freight between Gujarat, Mumbai, Konkan and Goa. Company fact sheet, leadership, safety approach, fleet and team.",
                body, h1=("about_h1", "About Rajesh Roadlines", "Road freight from Gujarat to Goa since 1969: who we are, the facts, and how we work.", None))


def services():
    jump = "".join('<a href="#%s">%s</a>' % (s["id"], e(s["title"])) for s in D["serviceDetails"])
    blocks = []
    for i, s in enumerate(D["serviceDetails"]):
        cov = e(s["coverage"]) + ((" " + sample(s["coverageConfirm"])) if s.get("coverageConfirm") else "")
        blocks.append(f"""<article class="svc-detail" id="{s['id']}" aria-labelledby="{s['id']}-h">
  <div class="svc-detail-head">
    {svc_icon(s)}
    <div><p class="num">{i + 1:02d}</p><h2 id="{s['id']}-h">{e(s['title'])}</h2><p class="svc-summary">{e(s['summary'])}</p></div>
  </div>
  <div class="svc-detail-grid">
    <div><h3>Who it is for</h3><p>{e(s['who'])}</p><h3>Coverage</h3><p>{cov}</p><h3>Cargo</h3><ul class="chips">{''.join('<li>%s</li>' % e(c) for c in s['cargo'])}</ul></div>
    <div><h3>How it works</h3><ol class="steps">{''.join('<li>%s</li>' % e(p) for p in s['process'])}</ol></div>
    <div><h3>Safety and controls</h3>{ticks(s['safety'])}<p class="svc-cta"><a class="btn btn-ink btn-sm" href="{s['tool']['href']}">{e(s['tool']['label'])}</a></p></div>
  </div>
</article>""")
    schema = [{
        "@context": "https://schema.org", "@type": "Service", "serviceType": s["title"], "description": s["summary"],
        "provider": {"@id": SITE + "#org"}, "areaServed": ["Mumbai", "Konkan", "Goa", "Gujarat"], "url": SITE + "services.html#" + s["id"],
    } for s in D["serviceDetails"]]
    fleet_rows = "".join("<tr><td>%s</td><td>%s</td></tr>" % (e(f["name"]), e(f["capacity"])) for f in D["fleet"])
    body = f"""<section class="section section-tight">
  <div class="wrap">
    <div class="expertise"><span>Our expertise</span><ul class="chips">{''.join('<li>%s</li>' % e(c) for c in D['cargo'])}</ul></div>
    <nav class="jump" aria-label="Services on this page">{jump}</nav>
  </div>
</section>
<section class="section section-flush">
  <div class="wrap svc-details">{''.join(blocks)}</div>
</section>
<section class="section section-alt" aria-labelledby="fleet-sizes">
  <div class="wrap fleet-grid">
    <div><h2 id="fleet-sizes" data-i18n="fleet_title">Fleet, from 1 tonne to 40 ft trailers</h2>
      <p class="section-note">Not sure which size? The 3D load planner packs your load and picks the smallest truck that takes it.</p>
      <p class="svc-cta"><a class="btn btn-primary" href="tools.html#planner" data-i18n="planner_title">3D load planner</a></p></div>
    <table class="table"><thead><tr><th>Vehicle</th><th>Capacity</th></tr></thead><tbody>{fleet_rows}</tbody></table>
  </div>
</section>"""
    return page("services.html", "Services: hazardous chemicals in packs, FTL, part loads, distribution, warehousing, EXIM | RRPL",
                "Road freight services from Rajesh Roadlines: hazardous chemicals in packs, full truck loads, part loads and parcels, primary and secondary distribution, warehousing and C&F, forwarding, EXIM and ISO tanks.",
                body, h1=("services_h1", "What we move, and how", "Seven services on one corridor, from Ahmedabad to Margao. Each one below says who it is for, what we carry, where, and how we keep it safe.", "Services"),
                schema=schema)


def tracking():
    body = f"""<section class="section section-tight">
  <div class="wrap track-page">
    {read('partials/track-card.html')}
    <aside class="track-help">
      <h2>Where to find your LR</h2>
      <p>The branch code and LR number are printed on the consignment note we give you at booking. Ask the consignor if you are the receiver.</p>
      <h3>What the steps mean</h3>
      <ol class="steps steps-sm"><li><strong>Booked</strong>: LR issued at the branch</li><li><strong>Loaded</strong>: goods on the vehicle</li><li><strong>Dispatched</strong>: vehicle has left</li><li><strong>In transit</strong>: on the road, GPS-monitored</li><li><strong>At delivery branch</strong>: ready for collection or door-step delivery</li><li><strong>Delivered</strong>: proof of delivery recorded</li></ol>
      <p class="help-links"><a href="report-a-problem.html" data-i18n="nav_report">Report a problem</a> · <a href="branches.html">Call the branch</a> · <a href="faqs.html#tracking">Tracking FAQs</a></p>
    </aside>
  </div>
</section>"""
    return page("tracking.html", "Track your LR | Rajesh Roadlines (RRPL)",
                "Track an RRPL consignment with the branch code and LR number from your consignment note, and get WhatsApp updates.",
                body, h1=("track_title", "Track your LR", "Status, step by step, from booking to delivery.", "Track LR"))


def tools():
    body = read("partials/tools.html")
    return page("tools.html", "Shipper tools: book-by countdown, e-way bill check, hazardous pre-check, 3D load planner | RRPL",
                "Free tools for shippers: countdown to tonight's cut-off and delivery day, e-way bill and document check, UN number hazardous pre-check, WhatsApp pickup request, 3D load planner, dealer coverage map and route alerts.",
                body, h1=("tools_h1", "Shipper tools", "Plan, check and book without waiting on the phone. Free, no login.", "Tools"), scripts=("planner.js",), body_class="tools-page")


def branches():
    tabs = '<button class="tab" role="tab" type="button" data-region="all" aria-selected="true"><span data-i18n="all_regions">All</span><span class="n">%d</span></button>' % len(D["branches"])
    tabs += "".join('<button class="tab" role="tab" type="button" data-region="%s" aria-selected="false">%s<span class="n">%d</span></button>'
                    % (r["id"], e(r["label"]), sum(1 for b in D["branches"] if b["region"] == r["id"])) for r in D["regions"])
    cards = "".join(branch_card(b) for b in D["branches"])
    body = f"""<section class="section section-tight">
  <div class="wrap">
    <div class="deliver-check">
      <div><h2 data-i18n="desk_deliver">Deliver here?</h2><p class="section-note">Type a town to see the branch that serves it and the delivery day. {sample("hub list and transit days")}</p></div>
      <form class="inline-form" id="dir-deliver" novalidate>
        <label class="sr-only" for="dir-town">Town</label>
        <input id="dir-town" class="search" list="places" placeholder="e.g. Kasal, Curchorem, Valsad" autocomplete="off">
        <button class="btn btn-ink" type="submit" data-i18n="check_btn">Check</button>
      </form>
      <div class="deliver-out" id="dir-deliver-out" aria-live="polite"></div>
    </div>
  </div>
</section>
<section class="section section-flush" aria-labelledby="branches-title">
  <div class="wrap">
    <h2 class="subhead" id="branches-title">Branches and delivery points</h2>
    <div class="net-controls">
      <div class="tabs" role="tablist" id="region-tabs" aria-label="Region">{tabs}</div>
      <label class="sr-only" for="net-search">Search town</label>
      <input id="net-search" class="search" type="search" placeholder="Search town, e.g. Verna, Kudal, Vapi" data-i18n-ph="search_ph">
    </div>
    <p class="net-count" id="net-count" aria-live="polite">{len(D['branches'])} locations</p>
    <div class="branches" id="branches">{cards}</div>
    <div class="empty" id="branches-empty" hidden>No office in that town yet. We may still deliver there from a nearby branch: call <a href="tel:+912262284444">022-6228 4444</a> or <a href="contact.html#quote">send a request</a>.</div>
    <p class="legend"><span class="kind kind-doorstep">Door-step delivery</span> towns have no office: we deliver to your door from the nearest branch. <span class="kind kind-representative">Representative</span> locations are served through an official RRPL representative.</p>
  </div>
</section>
<section class="section section-alt" aria-labelledby="net-title">
  <div class="wrap">
    <div class="section-head"><h2 id="net-title" data-i18n="network_title">Network and infrastructure</h2><p class="section-note">{e(D['hubs'])}</p></div>
    <div class="network-maps">
      <div class="corridor-box">{read('partials/corridor.svg')}</div>
      <figure class="region-map"><img src="assets/network/gujarat.png" alt="Map of Gujarat with RRPL locations: Ahmedabad, Dahej, Ankleshwar, Hazira and Vapi" loading="lazy"><figcaption>Gujarat</figcaption></figure>
      <figure class="region-map"><img src="assets/network/maharashtra.png" alt="Map of Maharashtra with RRPL locations from Vasai and Bhiwandi to Kudal and Sawantwadi" loading="lazy"><figcaption>Maharashtra</figcaption></figure>
      <figure class="region-map"><img src="assets/network/goa.png" alt="Map of Goa with RRPL locations from Bicholim and Mapusa to Margao and Vasco" loading="lazy"><figcaption>Goa</figcaption></figure>
    </div>
  </div>
</section>
<datalist id="places"></datalist>"""
    return page("branches.html", "Branch directory: RRPL offices in Mumbai, Konkan, Goa and Gujarat",
                "Addresses, phone numbers and emails for all 32 Rajesh Roadlines offices and delivery points in Mumbai, Navi Mumbai, Konkan, Goa and Gujarat. Check if we deliver to your town.",
                body, h1=("branches_h1", "Branch directory", "32 offices and delivery points from Ahmedabad to Margao. Search a town, call the branch.", "Branches"))


def faqs():
    cats = []
    for f in D["faqs"]:
        if f["cat"] not in cats:
            cats.append(f["cat"])
    groups = []
    for c in cats:
        items = "".join(
            '<details class="faq" data-k="%s"><summary>%s</summary><div class="faq-a"><p>%s</p></div></details>' % (e((f["q"] + " " + f["a"] + " " + f.get("k", "")).lower()), e(f["q"]), e(f["a"]))
            for f in D["faqs"] if f["cat"] == c
        )
        groups.append('<section class="faq-group" id="%s"><h2>%s</h2>%s</section>' % (c.lower().replace(" ", "-"), e(c), items))
    schema = [{"@context": "https://schema.org", "@type": "FAQPage",
               "mainEntity": [{"@type": "Question", "name": f["q"], "acceptedAnswer": {"@type": "Answer", "text": f["a"]}} for f in D["faqs"]]}]
    body = f"""<section class="section section-tight">
  <div class="wrap faq-layout">
    <aside class="faq-side">
      <label class="sr-only" for="faq-search">Search questions</label>
      <input id="faq-search" class="search" type="search" placeholder="Search, e.g. e-way bill, cut-off, damage">
      <nav class="faq-cats" aria-label="Topics">{''.join('<a href="#%s">%s</a>' % (c.lower().replace(' ', '-'), e(c)) for c in cats)}</nav>
      <div class="ask-box"><h2 data-i18n="ask_rrpl">Ask RRPL</h2><p>Not here? Ask our assistant, or call 022-6228 4444.</p><button class="btn btn-ink btn-sm" type="button" data-open-chat data-i18n="ask_rrpl">Ask RRPL</button></div>
    </aside>
    <div class="faq-list" id="faq-list">{''.join(groups)}<p class="empty" id="faq-empty" hidden>No question matches. Try Ask RRPL, or call 022-6228 4444.</p></div>
  </div>
</section>"""
    return page("faqs.html", "FAQs: tracking, cut-offs, e-way bills, hazardous goods and claims | RRPL",
                "Answers to common questions about Rajesh Roadlines: tracking an LR, booking cut-offs and delivery days, e-way bills, hazardous chemicals, coverage, door-step delivery and damage reports.",
                body, h1=("faqs_h1", "Frequently asked questions", "Tracking, booking, documents, hazardous goods and claims.", "FAQs"), schema=schema)


def certifications():
    certs = D.get("certificates") or []
    if certs:
        cert_html = '<div class="awards-grid">' + "".join(
            '<figure class="cert">%s<figcaption><strong>%s</strong><span>%s%s</span></figcaption></figure>'
            % (('<img src="%s" alt="%s" loading="lazy">' % (e(c["image"]), e(c["title"]))) if c.get("image") else "", e(c["title"]), e(c.get("issuer", "")), (", valid until " + e(c["valid"])) if c.get("valid") else "") for c in certs) + "</div>"
    else:
        cert_html = """<div class="placeholder-grid">
  <div class="placeholder"><strong>Quality and safety certificates</strong><span>For example ISO 9001, ISO 45001 or Responsible Care, if held: the name, who issued it and how long it is valid.</span></div>
  <div class="placeholder"><strong>Hazardous-goods compliance</strong><span>Driver hazardous-goods training, vehicle fitness and emergency response plan, in a form RRPL is happy to publish.</span></div>
  <div class="placeholder"><strong>Registrations</strong><span>GSTIN, CIN and transport registrations customers ask for during vendor onboarding.</span></div>
</div>"""
    testi = D.get("testimonials") or []
    testi_html = ""
    if testi:
        testi_html = '<div class="testi">' + "".join(
            '<figure class="card-quote"><blockquote>%s</blockquote><figcaption><strong>%s</strong> <span>%s</span></figcaption></figure>' % (e(t["text"]), e(t["name"]), e(t.get("company", ""))) for t in testi) + "</div>"
    body = f"""<section class="section" aria-labelledby="cert-title">
  <div class="wrap">
    <div class="section-head"><div><p class="eyebrow eyebrow-dark">Credentials</p><h2 id="cert-title">Certificates and compliance</h2></div>
      <p class="section-note">Current certificates, with what they cover and how long they are valid. {'' if certs else sample('add the certificates RRPL holds; this section shows what to publish')}</p></div>
    {cert_html}
  </div>
</section>
<section class="section section-alt" aria-labelledby="awards-title">
  <div class="wrap">
    <div class="section-head"><h2 id="awards-title" data-i18n="awards_title">Awards and recognitions</h2><p class="section-note">Tap any certificate to see it full size.</p></div>
    <div class="awards-grid" id="awards-grid">{award_cards()}</div>
  </div>
</section>
<section class="section" aria-labelledby="testi-title">
  <div class="wrap">
    <div class="section-head"><h2 id="testi-title" data-i18n="testi_title">What customers say</h2>
      <p class="section-note">Letters from customers, published with their permission. {'' if testi else sample('add named quotes approved by customers')}</p></div>
    <div class="letters" id="letters">{letter_cards()}</div>
    {testi_html}
  </div>
</section>"""
    return page("certifications.html", "Certifications, awards and customer letters | Rajesh Roadlines (RRPL)",
                "Rajesh Roadlines safety commendations, IndianOil Logistics Awards, Mahindra Mpower recognition and customer letters from BASF India and others.",
                body, h1=("certs_h1", "Certifications and testimonials", "Recognition for safety and service, and what customers have written about us.", "Certifications"))


def careers():
    car = D["careers"]
    roles = "".join(
        f"""<article class="role"><div class="meta"><span class="region-tag">{e(r['place'])}</span><span class="kind">{e(r['type'])}</span></div>
<h3>{e(r['title'])}</h3><p>{e(r['text'])}</p>{sample('example opening; HR to confirm') if r.get('confirm') else ''}
<button class="btn btn-ghost-dark btn-sm" type="button" data-apply="{e(r['title'])}" data-i18n="apply_title">Apply</button></article>"""
        for r in car["roles"]
    )
    options = "".join('<option>%s</option>' % e(r["title"]) for r in car["roles"]) + "<option>Other</option>"
    body = f"""<section class="section">
  <div class="wrap careers-intro">
    <div><p class="eyebrow eyebrow-dark">Work with us</p><h2>Drive, plan and grow with RRPL</h2><p class="lede-dark">{e(car['intro'])}</p></div>
    <div class="hsseq-box"><h3>Why people stay</h3>{ticks(car['why'])}</div>
  </div>
</section>
<section class="section section-alt" aria-labelledby="roles-title">
  <div class="wrap">
    <div class="section-head"><h2 id="roles-title" data-i18n="roles_title">Open roles</h2><p class="section-note">Don't see your role? Apply anyway and tell us where you want to work.</p></div>
    <div class="roles">{roles}</div>
  </div>
</section>
<section class="section" id="apply" aria-labelledby="apply-title">
  <div class="wrap quote-grid">
    <div>
      <h2 id="apply-title" data-i18n="apply_title">Apply</h2>
      <p class="section-note">Send your details and our HR team will call you. To share your CV, email it to <a href="mailto:{e(C['email'])}?subject=Job%20application">{e(C['email'])}</a> with the role in the subject.</p>
      <form class="form" id="apply-form" novalidate>
        <div class="row2"><div class="field"><label for="a-name">Your name</label><input id="a-name" name="name" required autocomplete="name"></div>
          <div class="field"><label for="a-phone">Mobile</label><input id="a-phone" name="phone" type="tel" required inputmode="tel" autocomplete="tel"></div></div>
        <div class="row2"><div class="field"><label for="a-role">Role</label><select id="a-role" name="role">{options}</select></div>
          <div class="field"><label for="a-town">Town you want to work in</label><input id="a-town" name="town" list="branch-towns"></div></div>
        <div class="row2"><div class="field"><label for="a-exp">Years of experience</label><input id="a-exp" name="experience" type="number" min="0" max="50" inputmode="numeric"></div>
          <div class="field"><label for="a-lic">Driving licence (drivers)</label><select id="a-lic" name="licence"><option value="">Not applicable</option><option>Heavy (HTV)</option><option>Heavy with hazardous endorsement</option><option>Light (LMV)</option></select></div></div>
        <div class="field"><label for="a-msg">About you</label><textarea id="a-msg" name="message" rows="3"></textarea></div>
        <div class="hp" aria-hidden="true"><label for="a-website">Leave empty</label><input id="a-website" name="website" tabindex="-1" autocomplete="off"></div>
        <div class="form-actions"><button class="btn btn-primary" type="submit" data-i18n="send_btn">Send request</button><button class="btn btn-ghost-dark" type="button" id="a-wa" data-i18n="send_wa">Send on WhatsApp</button><button class="btn btn-ghost-dark" type="button" id="a-mail">Email with CV</button></div>
        <p class="form-status" id="a-status" role="status"></p>
      </form>
    </div>
    <div class="careers-photos gallery gallery-team" id="team-gallery" data-photos="{gallery_data(D['teamPhotos'][1:7], 'team')}" data-limit="6"></div>
  </div>
</section>
<datalist id="branch-towns"></datalist>"""
    schema = [{"@context": "https://schema.org", "@type": "JobPosting", "title": r["title"], "description": r["text"], "employmentType": "FULL_TIME",
               "hiringOrganization": {"@id": SITE + "#org", "name": C["name"]}, "datePosted": date.today().isoformat(),
               "jobLocation": {"@type": "Place", "address": {"@type": "PostalAddress", "addressLocality": r["place"], "addressCountry": "IN"}}}
              for r in car["roles"] if not r.get("confirm")]
    return page("careers.html", "Careers at Rajesh Roadlines: drivers, branch operations, maintenance | RRPL",
                "Jobs at Rajesh Roadlines: heavy vehicle drivers, branch operations, fleet maintenance and accounts across Mumbai, Konkan, Goa and Gujarat. Apply on WhatsApp or email.",
                body, h1=("careers_h1", "Careers at RRPL", "Drivers, branch staff and technicians from Ahmedabad to Margao.", "Careers"), schema=schema)


def contact():
    body = f"""<section class="section" id="quote" aria-labelledby="quote-title">
  <div class="wrap quote-grid">
    <div>
      <h2 id="quote-title" data-i18n="quote_title">Ask for a quote or a pickup</h2>
      <p class="section-note" data-i18n="quote_sub">Tell us what is moving and where. Our team will call you back.</p>
      {quote_form()}
    </div>
    {office_card()}
  </div>
</section>
<section class="section section-alt" aria-label="Other ways to reach us">
  <div class="wrap tool-grid tool-grid-3">
    <a class="tool-card" href="tracking.html"><span class="ti ti-list" aria-hidden="true"></span><h3 data-i18n="nav_track">Track LR</h3><p>Status of a consignment, with WhatsApp updates.</p></a>
    <a class="tool-card" href="branches.html"><span class="ti ti-pin" aria-hidden="true"></span><h3 data-i18n="branches_h1">Branch directory</h3><p>Phone numbers and addresses for all 32 locations.</p></a>
    <a class="tool-card" href="report-a-problem.html"><span class="ti ti-alert" aria-hidden="true"></span><h3 data-i18n="nav_report">Report a problem</h3><p>Damage, shortage or delay: tell us with the LR number.</p></a>
    <a class="tool-card" href="careers.html"><span class="ti ti-cube" aria-hidden="true"></span><h3 data-i18n="nav_careers">Careers</h3><p>Drivers, branch staff and technicians.</p></a>
  </div>
</section>"""
    return page("contact.html", "Contact Rajesh Roadlines (RRPL): quote, pickup, offices and hours",
                "Ask Rajesh Roadlines for a quote or a pickup. Corporate office in Mulund West, Mumbai; registered office in Katha Bazar; area office in Ponda, Goa. Phone 022-6228 4444.",
                body, h1=("contact_h1", "Contact us", "A quote, a pickup or a question: tell us here, call 022-6228 4444, or message us on WhatsApp.", "Contact"))


def report():
    body = f"""<section class="section section-tight">
  <div class="wrap quote-grid">
    <div>{read('partials/report-form.html')}</div>
    <aside class="contact-card">
      <h2>Before you sign for the goods</h2>
      {ticks(["Count the packages against the LR", "Write any damage or shortage on the delivery receipt", "Take photos of the packages and the label", "Keep the damaged goods and packing until we have seen them"])}
      <h3 class="hours-title">Urgent?</h3>
      <p>Call the delivery branch (see the <a href="branches.html">branch directory</a>) or 022-6228 4444.</p>
    </aside>
  </div>
</section>"""
    return page("report-a-problem.html", "Report a problem with a consignment | Rajesh Roadlines (RRPL)",
                "Report damage, shortage, delay, wrong delivery or a billing issue with an RRPL consignment, with the LR number.",
                body, h1=("report_h1", "Report a problem", "Damage, shortage, delay or a billing question. Tell us the LR number and what happened, and we will call you.", "Report a problem"))


PAGES = [home, about, services, tracking, tools, branches, faqs, certifications, careers, contact, report]


def main():
    written = []
    for fn in PAGES:
        out = fn()
        name = {"home": "index.html", "report": "report-a-problem.html"}.get(fn.__name__, fn.__name__ + ".html")
        with open(os.path.join(WEB, name), "w", encoding="utf-8") as f:
            f.write(out)
        written.append(name)
    urls = "".join(
        "  <url><loc>%s%s</loc><lastmod>%s</lastmod></url>\n" % (SITE, "" if n == "index.html" else n, date.today().isoformat()) for n in written
    )
    with open(os.path.join(WEB, "sitemap.xml"), "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls + "</urlset>\n")
    print("Wrote", ", ".join(written), "and sitemap.xml")


if __name__ == "__main__":
    sys.exit(main())
