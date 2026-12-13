# AGENTS.md

Instructions for anyone working on this repository, human or coding agent.

DejaApply is a Chrome extension (Manifest V3) that marks the job offers and companies you have already applied to,
on lists of offers and on offer pages, whichever job board you applied on. All data stays in the browser
(IndexedDB), and there is no backend. Built with [WXT](https://wxt.dev), Vue 3, TypeScript and Dexie.

The reasons behind the rules below are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Read it before changing
matching, site configs or permissions.

## Commands

Node.js 26, the version CI uses.

| Command | What it does |
|---|---|
| `npm ci` | Install dependencies (also generates WXT types in `.wxt/`) |
| `npm run dev` | Build into `.output/chrome-mv3-dev`, open Chrome with it, reload on change |
| `npm run build` | Production build into `.output/chrome-mv3` |
| `npm run zip` | Release archive in `.output/` |
| `npm run lint` | ESLint |
| `npm run knip` | Unused files, exports and dependencies, and exports used only by tests |
| `npx prettier --check .` | Formatting check (`npm run format` fixes it) |
| `npm run compile` | Type check (`vue-tsc`) |
| `npm test` | Unit tests (Vitest), or `npm run test:watch` in watch mode |
| `npm run test:e2e` | End-to-end test in Chromium (needs `npx playwright install chromium` once) |
| `npm run icons` | Render the PNG icons in `public/icon/` from `assets/logo.svg` |
| `node scripts/reload-extension.mjs` | Load or reload `.output/chrome-mv3` in your running Chrome |

`npm run dev` opens a fresh browser profile, so the welcome page appears and you turn on a job board there first.
Configure that browser in `web-ext.config.ts` (git-ignored). The reload script needs remote debugging allowed in
`chrome://inspect/#remote-debugging`.

Before you open a pull request, lint, knip, the format check, the type check, the tests and the build must pass. CI
runs all of them and the end-to-end test.

## Project structure

```
src/
  lib/                pure logic without browser APIs, one folder per domain module
    matching/         normalization, title similarity, company aliases, the Matcher
    db/               Dexie schema, applications, company aliases, imported markers, JSON backups
    config/           site config format, validation, layers, builtin-portals.json
    extract/          reading offer cards and offer pages (selectors, JSON-LD)
    detect/           heuristics that find lists, titles, companies, markers and "Apply" buttons
    selectors/        selector generator for what the user picks on a page
    health/           telling when a site's list selectors stopped working
    pending/          "Did you apply?" questions after an "Apply" click
    companies/        grouping applications by company, search
    vocabulary/       words read on pages, per language: legal forms, seniority, buttons, dates
    dates.ts          calendar dates (only code shared by several modules lives at this level)
  platform/           thin adapters of browser APIs: storage, messages, permissions, content scripts, i18n
  entrypoints/
    background/       service worker
    content/          UI injected into pages: marks/, pill/, pending/, navigator/, hint/, picker/
    popup/            the toolbar menu
    options/          extension pages (*View.vue) at the top level, their parts in applications/, companies/
                      and sites/, and in ui/ only elements that know nothing about the domain
  components/         Vue components and helpers used by several entrypoints
  assets/             styles shared by the extension pages and the UI injected into pages
public/_locales/      UI texts, en and pl
tests/
  <module>/           tests split like src/lib/, e.g. tests/matching/matcher.test.ts
  fixtures/           HTML of real job boards, *.expected.json for detection
  e2e/                end-to-end test of the built extension
```

- A new feature is a new folder in `src/lib/` or a file in an existing module, not another file in a flat
  directory. The same goes for `entrypoints/`: a component goes to the folder of the area it belongs to.
- Types live with their module (`matching/types.ts`). There is no global `types.ts` and no `utils/` folder.
- No `index.ts` files that re-export a folder: import from the file itself.

## Code conventions

- TypeScript in strict mode. Vue 3 with `<script setup lang="ts">`.
- WXT runs with `imports: false`: import everything explicitly, `browser` from `wxt/browser`, helpers from
  `wxt/utils/…`.
- `src/lib/` holds pure logic, testable in Vitest. DOM is fine there (tests use happy-dom), browser APIs are not.
  Browser APIs are only in `src/entrypoints/` and in the thin adapters of `src/platform/`.
- Identifiers, comments and commit messages are in English.
- Every UI text goes to both `public/_locales/en/messages.json` and `public/_locales/pl/messages.json`, read
  through `t()` and `tn()` from `platform/i18n.ts`. Plural texts are keys with `_one`, `_few`, `_many` and `_other`
  suffixes, as `Intl.PluralRules` names them for each language. A test checks that both catalogs have the same keys,
  the plural forms each language needs and the same substitutions.
- Prettier formats the code (single quotes, 120 columns). Markdown is wrapped by hand.
- Comments explain why, never what. Add one only where a reviewer would otherwise get it wrong or ask "why like
  this": a browser quirk, a domain decision, a magic number. No links to documentation, no comments on obvious
  config settings. Short functions, fields and types whose name says what
  they do get no comment, JSDoc included. Keep a comment to one or two lines and say it in one place only. A better
  name beats a comment.
- Export only what another file in `src/` uses. Don't export or add anything only for tests: tests use the public
  API. No API "for later": the change that first needs it adds it. Class fields and methods are `private` unless
  something outside uses them.
- Log unexpected errors with `console.warn('[DejaApply]', error)`.
- A new dependency needs a reason in the pull request description.

## Domain rules

Never break these. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains them.

- An offer is identified by its normalized company and job title, not by its URL. A URL only helps: an exact hit
  on a page seen before (unless the page names a different company) and a link to the offer.
- A matching company is required for every match. The only exception is that exact hit on a page that names no
  company, such as an offer page the extension cannot read.
- A false match is worse than none. When in doubt, mark less.
- Never save wrong or guessed data silently. When a selector finds nothing, the field stays empty and the card is
  skipped.
- In selectors, never use class names generated by CSS-in-JS or CSS modules (`css-1abc`, `mui-12tfvi9`, `sc-…`,
  `Card_title__x7Yq2`). Prefer `data-*` and ARIA attributes, ids, the structure, and the `closest:` prefix.
- UI injected into pages lives in a Shadow DOM, its hosts carry the `data-deja-apply` attribute (`UI_ATTR`), and
  both card reading and the `MutationObserver` skip it.
- Content scripts never open IndexedDB (they would get the site's database): they ask the background.
- Data never leaves the browser: no network requests, no telemetry, no analytics.

### Chrome Web Store requirements

- No remote code and no `eval`. A site config is data, and it always passes validation (`config/validate.ts`)
  before it is used or saved.
- Minimal permissions: no static `host_permissions` and no `content_scripts` matches in the manifest. Every domain,
  built-in or added by the user, goes through `optional_host_permissions` granted by the user, with a single
  dynamic content script registration (`platform/content-scripts.ts`). Any other page only through `activeTab`.
- A site works when it has no `disabled` entry and the extension has access to its domain. The Chrome permission
  is the state, with no separate "enabled" flag.
- Optional access to all sites (`*://*/*`, turned on by the user) only spares a permission prompt per new site and
  lets the "Did you apply?" question show on the employer's application form. The content script then goes only
  to tabs opened from an offer (`askInTab` in the background).
- Never register a content script on `<all_urls>`, not even with access to all sites.

## Tests

We test where a bug is silent: the extension seems to work, but marks the wrong offer or misses the right one, and
normal use would not show it. That means the pure logic in `src/lib/` where it can fail silently (`tests/` mirrors
its folders), the i18n catalogs, and one end-to-end scenario. We don't test Vue components, entrypoints, the
adapters in `platform/`, types or simple helpers. No tests for coverage's sake. Fewer test files, each one
thorough:

- table-driven (`it.each`) with many cases, preferably real company names and job titles from job boards,
- always with negative cases: what must **not** match (a false match is worse than none),
- with edge cases: empty values, names made only of a legal form, diacritics, letter case, unusual separators,
- every fixed bug gets a test that reproduces it.

A test that needs the DOM starts with `// @vitest-environment happy-dom`. Vitest runs with `TZ=Europe/Warsaw`, so
date tests catch shifts around midnight. Fixtures are HTML captured from real job boards and kept as they were
(Prettier skips them), cleaned of scripts, styles and any personal data.

The end-to-end test loads a build made with `--mode e2e`, which adds a static host permission for the test job
board, because Playwright cannot click Chrome's permission prompt. Pages come from fixtures through `context.route`.

## Commits, branches and pull requests

- [Conventional Commits](https://www.conventionalcommits.org) in English, with a short imperative title of up to
  72 characters: `feat(matching): match companies by name prefix`.
- Types: `feat`, `fix`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `docs`, `style`.
- Scopes: `core`, `matching`, `db`, `config`, `extract`, `detect`, `selectors`, `platform`, `content`,
  `background`, `popup`, `options`, `picker`, `i18n`, `release`. Add a new one only when none fits.
- Every commit builds, passes the tests and does one logical thing. Tests go into the commit of the code they test.
  The order tells a story: first what the rest builds on, then its use.
- Branches are named after the change: `feat/offer-matching`, `fix/justjoin-selectors`, `ci/release`.
- One topic per pull request. Describe what changes and why, and how you checked it. For UI or content script
  changes, name the sites where you tried it in Chrome.
- When a change makes `README.md`, `AGENTS.md` or `docs/ARCHITECTURE.md` wrong, update them in the same pull
  request.
