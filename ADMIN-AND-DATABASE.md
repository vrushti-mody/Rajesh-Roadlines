# Admin and database (MongoDB on Netlify)

The website now has an admin at **/admin** where RRPL staff edit the chatbot's questions and answers and all the other site information. Everything is stored in MongoDB Atlas and served by Netlify Functions. There is no separate server.

## How it fits together

```
Visitor ──> rajeshrpl.in (static pages on Netlify)
              │  /api/content    chatbot Q&A + alerts, live from MongoDB
              │  /api/chat-miss  questions the bot could not answer
Staff  ──> rajeshrpl.in/admin ──> /api/admin/*  (sign-in, save, publish)
                                        │
                                   MongoDB Atlas  (database "rrpl")
                                        │
              Publish ──> Netlify build hook ──> npm run build
                              scripts/pull-content.mjs  writes website/assets/content.js from MongoDB
                              site-src/build.py         rebuilds every page with the new content
```

- **Live sections** (Questions and answers, Route and monsoon alerts) change on the site as soon as staff press Save.
- **Everything else** (branches, services, fact sheet, cut-offs, hazardous list, trucks, jobs, contact details and more) goes into the page text when staff press **Publish site**, so search engines and AI assistants read the current facts. A publish takes about a minute.
- If the database is unreachable, the site still works from the last published content and the defaults in `data.js`.

## Inbox: forms sent from the website

The website's forms save straight into MongoDB and appear in the admin under **Inbox → Requests and applications**:

| Form | Where on the site | Reference |
|---|---|---|
| Quote | Contact page | QT-yymmdd-nnnn |
| Pickup | Contact page (Pickup) and Tools → Pickup request | PU-… |
| Contract rate | Tools → Contract rate | CR-… |
| Problem report | Report a problem page | PR-… |
| Job application | Careers page | AP-… |

- The visitor sees their reference number on screen. Every form also has a **Send on WhatsApp** button as an alternative.
- **Text only.** No photos, CVs or other files are accepted or stored anywhere. Certificates in the admin are text too (name, issuer, validity); certificate images are added to the website by the web team.
- In the Inbox, filter by type and status. Open an entry to see every field, then call, WhatsApp or email the person with one click. Set it to **New**, **In progress** or **Done**, and add notes for the team. The menu shows how many are new.
- Spam guards: a hidden field that people never fill in, and at most 10 forms per visitor connection in 10 minutes. Form data goes into the `submissions` collection.

## LR tracking

Tracking no longer depends on the old WordPress site. Staff enter LRs in the admin under **Shipments → LR tracking**, and customers look them up on **Track LR** with the branch code and LR number. Changes show at once; no Publish needed.

- **Fields** are the same ones the old tracking page showed: branch code, LR number, LR date, LR type (Paid, To pay, TBB), party invoice no., from station, to station, number of packages, total weight, status and delivery branch address.
- **Status** is one of Booked, Loaded, Dispatched, In transit, At delivery branch, Out for delivery, Delivered, On hold or Returned. Each change adds a line to the LR's history with the date and time, and the history becomes the step-by-step timeline customers see. Staff can also edit the history lines (date and time | status | place).
- **Many at once:** **Paste from Excel** takes rows copied from Excel or Google Sheets (branch code, LR number, LR date, LR type, party invoice no., from, to, packages, weight, status, delivery branch address). An existing LR is updated, so a daily paste of changed LRs works too. Rows with mistakes are listed and skipped.
- **Lookup rules:** the branch code and LR number must both match. An LR number alone works only if exactly one LR has it. Each visitor connection can make 60 lookups in 10 minutes.
- Data lives in the `lrs` collection. Customers never see who edited a record.

## What the admin can edit

| Group | Sections |
|---|---|
| Chatbot | Questions and answers (with "other ways people ask", keywords, link, show on FAQs page), Route and monsoon alerts, **Unanswered questions**, **Test the bot** |
| Company | Site settings (WhatsApp number, Sample tags); Phone, email and hours; Offices; Fact sheet; Figures; News |
| Network and services | Branches; Services; Pickup areas |
| Tool data | Cut-offs and transit days; Hazardous goods list; Hazard classes never carried; Trucks; Package presets; E-way bill limits |
| Credentials | Certificates; Customer testimonials |
| Careers | Open roles |
| Account | **Import site data**; Team (give or remove access), change password |

**Moving the data into MongoDB in one go:** sign in, open **Account → Import site data** and press **Import**. Every section that has data on the site today is copied into the database; sections already there are left alone. Then press **Publish site** so the website is built from the database.

**Sections that start empty, for RRPL to fill in:** Cut-offs and transit days, Hazardous goods list, Hazard classes never carried, Trucks, E-way bill limits, Certificates, Customer testimonials. Until each is filled in, the related tool says it is not set up yet and gives the phone number: the Book-by countdown, the hazardous pre-check, the 3D load planner and the e-way bill check.

Each save keeps the previous version in the `section_history` collection, so a mistake can be undone from Atlas.

## How the chatbot picks an answer

1. **Specific facts first:** an LR number, a UN number or chemical name, an e-way bill amount, a price question (it never quotes rates), or a town name (delivery days, cut-off, branch phone). These come from the site data.
2. **Close match in Questions and answers** (score 0.7 or more). Words are normalised: lower case, plurals and "-ing" removed, a few synonyms such as price → rate and godown → warehouse, and one-letter typos in longer words. Each saved question and each "other way people ask" is compared with the visitor's words, and keywords add a bonus.
3. **General topics:** tracking, pickups, damage, jobs, trucks, monsoon, hours, contact, company history.
4. **Looser match** in Questions and answers (score 0.42 or more).
5. **No answer:** the bot gives the phone and email, and the question is added to **Unanswered questions** in the admin, counted once per wording. Press **Answer it** to turn it into a new Q&A. Saving removes it from the list.

Use **Test the bot** in the admin to see which answer a question gets and its score. If a customer's wording misses, add it under "Other ways people ask" on the right question.

## One-time setup

### 1. MongoDB Atlas

1. In Atlas, open the **rajesh-roadlines** cluster → **Database Access** and make sure your database user has *Read and write to any database* (or to the `rrpl` database).
2. **Network Access** → *Add IP address* → **Allow access from anywhere (0.0.0.0/0)**. Netlify Functions don't have fixed IP addresses, so this is needed. The password protects the database.
3. You don't need to create the database or collections. They are created on the first save.

### 2. Netlify

The site has to be deployed from **Git** (GitHub) or the Netlify CLI, because functions and the build don't run on drag-and-drop deploys.

1. Push the RR folder to a GitHub repository and choose **Add new site → Import from Git** in Netlify. `netlify.toml` already sets the build command (`npm run build`), the publish folder (`website`) and the functions folder.
2. **Site configuration → Environment variables**, add:

| Name | Value |
|---|---|
| `MONGODB_URI` | your Atlas connection string, `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority`, with the real user, password and cluster (Atlas → Connect → Drivers) |
| `MONGODB_DB` | `rrpl` (optional, this is the default) |
| `SESSION_SECRET` | a long random text, at least 32 characters (signs admin sign-ins) |
| `ADMIN_EMAIL` | the first admin's email |
| `ADMIN_PASSWORD` | the first admin's password, at least 8 characters (used only for the very first sign-in) |
| `NETLIFY_BUILD_HOOK` | from step 3 |

   If the password contains `@ : / ? # [ ]` or `%`, URL-encode those characters in `MONGODB_URI` (for example `@` becomes `%40`).
3. **Site configuration → Build & deploy → Build hooks → Add build hook** (name it "Admin publish", branch `main`). Copy the URL into `NETLIFY_BUILD_HOOK`.
4. Trigger a deploy. Then open `https://<your-site>/admin`, sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`, go to **Team and password** and change the password. After that, the `ADMIN_PASSWORD` variable is no longer used and you can delete it.

Never commit the connection string or passwords to Git. They belong only in Netlify's environment variables.

## Try it on your computer first

```bash
npm install          # only needed to use a real database
npm test             # 14 tests: sign-in, cookie session, CSRF, logout, lockout, saving, validation, content API, unanswered questions, team, content.js, forms and Inbox, LR tracking
npm run dev          # reads local-settings.env (MONGODB_URI, ADMIN_EMAIL, ADMIN_PASSWORD, SESSION_SECRET)
# open http://localhost:8888 and http://localhost:8888/admin/
```

`local-settings.env` in the RR folder holds your local settings and is kept out of Git. Without `MONGODB_URI`, the preview uses an in-memory database that empties when you stop it. Publish only works on Netlify; locally, run `node --env-file=local-settings.env scripts/pull-content.mjs && python3 site-src/build.py` to rebuild the pages from the database.

## Files

```
netlify/functions/admin.mjs       admin API (sign-in, sections, publish, unanswered questions, team)
netlify/functions/content.mjs     GET /api/content: live Q&A and alerts for the site
netlify/functions/chat-miss.mjs   POST /api/chat-miss: records questions the bot missed
netlify/functions/submit.mjs      POST /api/submit: saves website forms to the Inbox (text only)
netlify/functions/track.mjs       GET /api/track: LR lookup for Track LR
netlify/functions/_lib/           MongoDB connection, sign-in (scrypt passwords, signed tokens, lockout), helpers
website/admin/                    the admin page; sections.mjs defines every editable section and how it maps onto the site
scripts/pull-content.mjs          build step: MongoDB -> website/assets/content.js
tests/                            tests, in-memory database, local preview server
```

## Security notes

- Passwords are stored only as scrypt hashes (salted), never as plain text.
- The session is an **HttpOnly cookie** (`rrpl_admin`, `SameSite=Strict`, `Secure` on https, path `/api/admin`), signed with `SESSION_SECRET`. Page JavaScript can't read it. Every change also needs the `X-RRPL-Admin` header, which other websites can't send.
- Sessions last 8 hours. **Sign out** ends that person's sessions on every device, and changing a password signs out all their other sessions. Removing a person from Team ends their access at once.
- An email is locked for 15 minutes after 5 wrong passwords.
- **Other users:** any signed-in admin can add people under **Team and password** (email plus a starting password of 10 or more characters), and each person should change their password after signing in.
- Only `/api/content`, `/api/chat-miss`, `/api/submit` and `/api/track` are public. `/api/content` returns active Q&A and alerts only. `/api/submit` accepts text fields only and drops anything else.
- Unanswered questions store the question text, page and language, with no names or IP addresses. The list is capped at 5,000 entries.
- The admin is marked `noindex`, so search engines don't list it.
