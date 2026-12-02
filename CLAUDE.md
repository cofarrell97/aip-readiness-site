# AIP readiness assessment (client-facing) — working notes for Claude

This repo is **public**, and it is the site prospects and clients use. Keep internal sales
material, internal URLs and any secrets out of it entirely. Internal tooling lives in a separate
private repo with its own CLAUDE.md.

- Netlify site: `aip-readiness` → https://aip-readiness.netlify.app (production is public).
- Pages:
  - `index.html` — title `AIP readiness assessment — IFS Copperleaf`. Version in `APP_VERSION`
    and the `#ver` footer element; bump both on every change.
  - `data/index.html` — title `Data readiness assessment — IFS Copperleaf`. Version in
    `DAPP_VERSION` and `#ver`.
  - `data-request.html` / `data-request.pdf` — title `Data request — IFS Copperleaf`. The
    prospect-facing request for sample data, sent after the EO (before the data readiness
    questions). The PDF is generated from the HTML: edit the HTML, then rebuild with
    `node tools/build-data-request.js data-request.html data-request.pdf` (setup in the script's
    header comment) and commit both. `?c=<company>` personalises the page, `?p=<token>` loads the
    pursuit's logo, `?print=1` opens the print dialog once the logo is in. The committed PDF stays
    generic.
- `netlify/functions/logo.js` — `GET /.netlify/functions/logo?t=<token>` serves a pursuit's logo
  (PNG) from this site's `logos` blob store, or 404. `POST` with header `X-Team-Key` and body
  `{token, png}` saves one (PNG data URL, max 512 KB, signature checked; empty `png` deletes); the
  Hub's logo function forwards uploads here. Both pages show the logo when the link's `p` has one.
- `netlify/functions/record.js` — both pages POST their submission body here as well as to Netlify
  Forms. It keeps this site's own copy in the `submissions` blob store, key
  `<form>/<token>/<ISO time>`, value `{created_at, fields}`. It bypasses the spam filter on
  purpose (genuine submissions get caught there). Netlify Forms stays the record of submissions.
- `netlify/functions/lookup.js` — `GET ?token=` with header `X-Team-Key`: the newest submission per
  form for that token, read from `submissions`. The Hub's status function forwards here. This is
  why the Hub needs no Netlify API token. Submissions from before v2.7 / d1.3 were copied in once
  (backfill, with `spam: true` on those from the spam folder).
- `package.json` pins `@netlify/blobs` for these functions; `netlify.toml` sets `publish = "."` and
  the functions folder.
- Environment variable (Netlify site settings, never in code): `TEAM_KEY`, the same value as on
  the Hub site. Without it `lookup` and logo uploads return 401.
- `benchmarks.json` — the **public** peer figures shown on both results pages and in the Hub
  (since v2.10 / d1.6). Generated, never hand-edited: the source data and the converter live in
  the private Hub repo (`benchmarks/`, run `node build-public.js <path to this file>`). It holds
  only figures that pass the display rules (n ≥ 8, confidence high or medium) and priorities from
  medium or high mappings; nothing with an organization name. The source is named to clients
  neutrally ("IFS Copperleaf peer survey, 2026"). The overall AIP figure is a self-placement and
  always carries its caveat. `_headers` lets the Hub (another site) read this one file.
- `narrative.json` — **the results narrative** (since v2.14), the owner's copy file used as is and keyed by ID
  (`LVLVAL.N`, `DOM.<key>.value`, `have[]` levels 1 to 5, `risk[]` levels 1 to 4, `cl`, `SUSTAIN_RISK`,
  `LABELS`, `COPY.aip.results.intro`). Edit the wording there; the AIP results page and the Hub both read it.
  The headline gets "What this level gives you", and each card reads: value under the name, strip, in place
  at level N, the risk of staying here (at level 5, the risk at the leading edge), what leading organizations
  do next (the existing `pathN` or `SUSTAIN`, word for word), then the peer line and votes. One product block
  (`SHOW_PRODUCT_BLOCK`) lists the three lowest areas by unrounded mean, ties in domain order, with their
  `cl` sentence: the only product mention in the results body, a deliberate change from earlier versions,
  requested by the owner. Any missing key drops its line; if the file fails to load the page falls back to
  the old "Moving to level N+1" cards. No question, scoring or form field changed. `_headers` lets the Hub
  read it. The data assessment has no narrative yet.
- `viz.js` — **the results charts** (since v2.11 / d1.7), shared with the Hub, which loads it from
  this site so both draw identically. Pure functions returning SVG: `overallStrip` (V1, you vs
  peer overall on the 1 to 5 scale; a self-placed peer figure is a dashed diamond with a bracket
  back to `areas_mean`), `levelRows` (V2/V5 dot plot per area, `compact` for the card strip,
  `stacked` below 520px), `priorityBars` (V4, average share of 100 points, drawn on the full 0 to 100 scale so a bar matches its "N of 100" label),
  `valuesTable` (the text alternative), `legend`, `cardParts`. Colours come from the page tokens
  through `.vz` classes it injects; no literals in the drawing code. It draws peer marks only when
  `benchmarks.json` has `meta.viz_contract` equal to its `CONTRACT` (1.0); bump both together when
  the file shape changes (`VERSION`, now 1.2, is the file's own version and the Hub's cache key).
  **Areas with no peer score** (since v2.12 / d1.8): no mark and no per-row text. The chart's
  footnote says once where peer means appear (the data page: peers rated data readiness as a
  whole), the card has no "no peer score" caption, and the peer votes show as "Where peers would
  invest next": thin HTML bars, "N of 100", and the basis "Average share of 100 points, N peer
  submissions". Never reintroduce "No peer data yet" on rows: repeated, it reads as a thin
  benchmark. `levelRows` also draws V6 spread pips from a row's `dist`; only the Hub passes it. If `viz.js` or `benchmarks.json` fails to load, results still render with
  the text levels and pathways, and no peer claim is made. The radar is retired.
- **PDF** ("Save as PDF" is the browser's print): page 1 is the summary (print-only header with
  client, assessment and version, completed and printed dates; the overall strip; the area
  chart), then the area cards two per row, then methodology. The running footer and "N of M" page
  numbers live in `@page` margin boxes (`--pdf-foot` is set by `printMeta()`), so they never
  overlap content. Checked on Letter and A4 by printing with headless Edge.
- **Deploy previews** (any host containing `--`, e.g. `deploy-preview-N--aip-readiness.netlify.app`)
  never touch production data: the pages skip the Netlify Forms post (`PREVIEW`), and `record`,
  `lookup` and `logo` use `submissions-preview` and `logos-preview` instead of the live stores, so a
  reviewer can run the whole flow end to end. Keep this guard whenever these files change.
- `_redirects` — stops this file, `tools/`, `.gitignore`, `netlify.toml`, `netlify/` and the
  package files being served (the site publishes the repo root). Keep it.
- Never commit test output (screenshots etc.). Two test screenshots slipped into v2.2 and were
  removed in v2.5; they contained only made-up test data.

## Hard rules

1. **Deploy only by git commit to `main`.** No drag-and-drop deploys in the Netlify dashboard.
2. **Before every commit, check each file's `<title>`.** An internal page must never be committed
   here; it has happened before via manual deploys.
3. **Never delete or rename form fields** without coordinating with the internal tooling that
   reads the submissions. Never delete form submissions.
4. **No secrets, keys or tokens** in this repo, ever. It is public.

## Forms (Netlify Forms, detected at deploy time from the hidden `<form>` in each page)

- `aip-assessment` (root page): `bot-field`, `token`, `sector`, `overall`, `domainLevels`,
  `answers`, `startedAt`, `durationSec`, `appVersion`, `owner`, and since v2.0 `respondentName`,
  `respondentTitle`, `respondentOrg`, `respondentUnit`, `respondentDate`, `comment1` … `comment14`.
  `respondentEmail` existed in v2.0–v2.1 only and was removed in v2.2 (we already hold the
  contact's email; don't collect it again). Comments and respondent fields are collapsed to one line before submit
  (the Hub parses `field: value` lines).
- `data-assessment` (`/data/`): `bot-field`, `token`, `owner`, `overallData`, `dataDomainLevels`,
  `dataAnswers`, `startedAt`, `durationSec`, `dataAppVersion`.

The hidden form and the JavaScript submission payload must list the same field names. The same
payload goes to `record` (see above), so a field change reaches the Hub's lookup automatically.

## Couplings

- Sector keys: `elec_na`, `gas_na`, `water_na`, `elec`, `gas`, `water`, `transport`, `other`.
  Adding, removing or renaming one needs the matching change in the internal tooling.
- Answers are decoded by question position. Changing questions, their order or option wording
  is a question-bank change: bump `APP_VERSION` and update the internal decoder in step.
- Question bank v2.0 (14 questions, 8 areas = groups G1–G8 of the detailed maturity assessment) is
  word for word the 14 core (◆) questions of the detailed assessment, so the Hub can pre-fill it.
  Exception: v2.3 reworded Q6 (G3.3) to "How are alternatives, such as replace and refurbish, and a
  do-nothing option evaluated for each investment?"; the detailed assessment document needs the
  same wording. Answer options are unchanged. Each option shows its level ("Level 1" … "Level 5").
  Do not reword a question or option, or add per-sector option text, without changing the detailed
  assessment too. `domainLevels` keys: `strategy_value`, `risk_quant`, `inv_governance`,
  `portfolio_mgmt`, `budget_funding`, `plan_defence`, `asset_risk`, `asset_strategy`.
- Level names (Ad hoc, Emerging, Defined, Integrated, Optimized) match the detailed assessment, on
  both pages.
- Links arrive as `?p=<token>&o=<owner>&s=<sector key>&c=<company name>`; `p`, `o` and `s` are
  submitted with the form. `c` (since v2.4) only personalises the page: headline, intro, the
  question wording (`PSTEMS`, or "the organization" swapped for the name) and the pre-filled
  Organization field. `QUESTIONS` itself stays canonical, so decoding is unaffected.
  Since v2.3 the prospect is not asked for their sector: it comes from `s` (set by the Hub when the
  link is minted). Without a valid `s`, `sector` is submitted blank and the results use the
  generic (`other`) framing.

## After every deploy, verify

1. Netlify shows a new ready deploy for the commit.
2. Live root and `/data/` pages show the expected `<title>` and footer version, and **no**
   "internal" banner.
3. `aip-assessment` and `data-assessment` are still registered with the fields above, and their
   submission counts have not dropped.
4. `https://aip-readiness.netlify.app/CLAUDE.md` returns 404.
5. `/.netlify/functions/lookup?token=test` without `X-Team-Key` returns 401, and `GET`
   `/.netlify/functions/record` returns 405.

## Look and behaviour (v2.8 / d1.4 polish)

- Colours and fonts go through the `:root` tokens on each page (`--ifs-*` from the IFS Brand Book
  v6.1, plus `--ink`, `--ink-2`, `--paper` and friends). No colour literals in rules below `:root`.
  `--ink-2` (#4a4a4a) is the muted text colour: `--ifs-grey-2` fails contrast as text on white.
- Body text is 16px; every control has a visible `:focus-visible` ring; reduced motion is honoured.
- Progress is kept in `sessionStorage` (`aipProgress:<token>`, `dataProgress:<token>`) so a refresh
  or an accidental Back resumes where the respondent was. Tab only, never `localStorage`, so
  details don't linger on a shared computer; cleared on submit and ignored if the version changed.
- Each page's CSS opens with a Hallmark check stamp (a design lint's record); keep it at the top.
- Motion (v2.13 / d1.9), one job each: the results arrive in four staged steps (headline, chart,
  pathway, call to action; `stageIn()`, 90ms apart, under 0.8s, once, screen only); Back is a 44px
  target and Next fills the row on phones. Tokens `--dur-short`, `--dur-long`, `--ease-out`.
  Reduced motion switches all of it off. Most screens should stay still: add motion only with a job.

## Known issues

- The brand face, Euclid Circular A, is named but never loaded (it is a licensed font and no files
  are in the repo), so visitors see Century Gothic, or a generic sans without Office. Self-host the
  licensed WOFF2 files with `@font-face` if IFS brand supplies them.

- `record` is a public endpoint, like Netlify Forms itself: anyone can store a submission for a
  token. Each is capped at 32 KB and must name one of the two forms and a well-formed token.
  shortcut: no rate limit; add one if junk shows up in the `submissions` store.
