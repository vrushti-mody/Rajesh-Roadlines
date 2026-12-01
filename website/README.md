# RRPL website

The public site for rajeshrpl.in: 11 static pages with the shipper tools built in. No database or plugins, and no build step on the server. You can upload it to any web host.

## Pages

| Page | File | What's on it |
|---|---|---|
| Home | `index.html` | Hero desk (Deliver here? / Plan load / Rate / Track), figures, services, tools, network, safety, awards, news and alerts |
| About Us | `about.html` | Story, **company fact sheet** (legal name, 1969 start and 1988 incorporation, CIN, offices, figures), vision, leadership, man–machine–terrain, fleet and team galleries |
| Services | `services.html` | Seven detailed service sections (hazardous, FTL, part load/parcel, distribution, warehousing/C&F, forwarding, EXIM/ISO tanks) with who, cargo, coverage, process and safety |
| Tracking | `tracking.html` | LR lookup with a 6-step timeline and WhatsApp alerts. LRs are entered by staff in the admin (Shipments → LR tracking) |
| Tools | `tools.html` | Shipper tools, 3D load planner, Grow (dealer map and alerts) |
| Branch Directory | `branches.html` | Deliver-here check, all 32 locations with search and region tabs, maps. Reworked from the old network section |
| FAQs | `faqs.html` | 18 answers with search; published as FAQPage structured data |
| Certifications and Testimonials | `certifications.html` | Certificate slots, awards, customer letters, named testimonials once approved |
| Careers | `careers.html` | Why RRPL, roles, an application that goes to WhatsApp or email |
| Contact Us | `contact.html` | Quote and pickup form, offices, hours |
| Report a Problem | `report-a-problem.html` | LR, issue, description (text only) |

Every tool can be deep-linked, for example `tools.html#eway`, `#hazmat`, `#pickup`, `#rate`, `#planner`, `#dealers` or `#alerts`.

## Features

| Feature | Where | Sample data still to confirm |
|---|---|---|
| Language switch (EN, मराठी, ગુજરાતી, हिन्दी, कोंकणी) | Top bar on every page | Navigation, headings and buttons only; a native speaker must check `i18n.js` |
| Book-by countdown | Tools → Shipper tools | Cut-offs and transit days: entered in the admin (empty until then) |
| E-way bill and document check | Tools → Shipper tools | Limits entered in the admin after RRPL's CA confirms them (empty until then) |
| Hazardous pre-check (UN number) and MSDS checklist | Tools → Shipper tools | Product list and refused classes entered by the hazmat desk in the admin (empty until then) |
| Pickup request with time slot, contract rate | Tools → Shipper tools | Pickup areas. Saved to the admin Inbox with a reference number, or sent on WhatsApp |
| 3D load planner | Tools | Truck sizes entered in the admin (empty until then). Drag to turn, Play loading, closed body shows the RRPL logo |
| Dealer map | Tools → Grow | Coverage and days; paste towns to see RRPL-covered (green) and partner (red) |
| Route and monsoon alerts, news feed | Tools → Grow, Home | Posted by staff in the admin (live, no Publish needed) |
| Ask RRPL chatbot | Every page, bottom right | Answers from the admin's questions and answers plus the site's data; unanswered questions show up in the admin |

While `showSampleNotes` is `true` in `assets/config.js`, a small yellow **Sample** tag marks every figure, list or rule that still needs RRPL's confirmation. Set it to `false` for launch.

## Admin and database

Staff edit the chatbot's questions and answers, alerts and all the site information at **/admin**, backed by MongoDB on Netlify. Setup and how it works: [`../ADMIN-AND-DATABASE.md`](../ADMIN-AND-DATABASE.md). The files below are the defaults the admin starts from.

## Editing content

```
website/
  *.html                generated pages: do not edit by hand
  assets/
    data.js             company facts, fact sheet, branches, services, FAQs, careers, awards  <- edit content here
    tools-data.js       lanes and cut-offs, trucks, packages, hazmat list, e-way limits, towns, alerts
    config.js           tracking, forms, WhatsApp, chatbot and sample tags  <- edit settings here
    i18n.js             translations
    styles.css          design (colours and fonts at the top in :root)
    js/core.js          language, navigation, galleries, tabs
    js/logic.js         business rules: e-way, book-by, hazmat, packing, coverage
    js/widgets.js       tracking, forms, every tool except the planner
    js/planner.js       3D load planner
    js/chat.js          Ask RRPL
site-src/               (one level up) page templates and the generator
```

After editing `data.js`, `tools-data.js` or anything in `site-src/`, rebuild the pages:

```bash
python3 site-src/build.py
```

It needs Python 3 and Node (Node only reads the data files). The generator puts company facts, services, FAQs and branches into the page text, so search engines and AI assistants can read them without running JavaScript. It also writes the structured data (Organization, Service, FAQPage) and `sitemap.xml`.

## Deploy

- **Netlify or Cloudflare Pages.** `netlify.toml` already publishes `website/`. `_redirects` sends the old WordPress addresses to the new pages.
- **cPanel or FTP.** Back up WordPress first, then upload the contents of `website/` (not `_work_old/`) to `public_html/`.

## Before launch

1. **WhatsApp.** Set `whatsappNumber` in `config.js`. Until then WhatsApp buttons open WhatsApp with the message ready and the visitor picks the contact.
2. **Fact sheet.** Confirm the incorporation date and add the CIN; confirm fleet, staff, warehouse and branch counts (About page). This settles the 1969/1988 and counter conflicts the AI-visibility audit found.
3. **Tool data.** Operations to check cut-offs and transit days, truck sizes, pickup areas; the hazmat desk to check the product list.
4. **Careers.** Replace the four example roles with real openings.
5. **Certificates and testimonials.** Add current certificates and approved named quotes in `data.js`.
6. **Translations.** Native-speaker check, especially Konkani.
7. **Launch switch.** Set `showSampleNotes: false`, rebuild, deploy.

