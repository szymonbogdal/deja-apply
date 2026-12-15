# AGENTS.md

Instructions for anyone working on this repository, human or coding agent.

DejaApply is a Chrome extension (Manifest V3) that marks the job offers and companies you have already applied to,
on any job board. All data stays in the browser (IndexedDB), with no backend. Built with [WXT](https://wxt.dev),
Vue 3, TypeScript and Dexie. The reasons behind the rules below are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md):
read it before changing matching, site configs or permissions.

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
| `npm test` | Unit tests (Vitest), or `npm run test:watch` |
| `npm run test:e2e` | End-to-end test in Chromium (needs `npx playwright install chromium` once) |
| `npm run icons` | Render the PNG icons in `public/icon/` from `assets/logo.svg` |
| `node scripts/reload-extension.mjs` | Load or reload `.output/chrome-mv3` in your running Chrome |

`npm run dev` opens a fresh browser profile, configured in `web-ext.config.ts` (git-ignored). The reload script
needs remote debugging allowed in `chrome://inspect/#remote-debugging`. Before a pull request, everything above
from lint to build must pass. CI runs it all, plus the end-to-end test.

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
  platform/           thin adapters of browser APIs: storage, messages, permissions, content scripts, i18n
  entrypoints/
    background/       service worker
    content/          UI injected into pages: marks/, pill/, pending/, navigator/, hint/, picker/
    popup/            the toolbar menu
    options/          extension pages (*View.vue), their parts in applications/, companies/, sites/,
                      and domain-free elements in ui/
  components/         Vue components and helpers used by several entrypoints
  assets/             styles shared by extension pages and injected UI
public/_locales/      UI texts, en and pl
tests/                split like src/lib/, plus fixtures/ (HTML of real job boards) and e2e/
```

- A new feature is a new folder in `src/lib/` or a file in an existing module, and a component goes to the folder
  of its area. Only code shared by several modules sits at the top of `src/lib/`.
- Types live with their module (`matching/types.ts`). No global `types.ts`, no `utils/`, no re-exporting
  `index.ts`.

## Code conventions

- TypeScript in strict mode, Vue 3 with `<script setup lang="ts">`.
- WXT runs with `imports: false`: import everything explicitly, `browser` from `wxt/browser`.
- `src/lib/` is pure logic, tested in Vitest. DOM is fine there, browser APIs are not: they belong in
  `src/entrypoints/` and `src/platform/`.
- Identifiers, comments and commit messages are in English.
- Every UI text goes to both `public/_locales/en/messages.json` and `public/_locales/pl/messages.json`, read
  through `t()` and `tn()` from `platform/i18n.ts`. Plural keys use the `Intl.PluralRules` suffixes (`_one`,
  `_few`, `_many`, `_other`), and a test checks that both catalogs match.
- Prettier formats the code (single quotes, 120 columns). Markdown is wrapped by hand.
- Comments say why, never what: a browser quirk, a domain decision, a magic number. One or two lines, no links to
  documentation, nothing on code whose name already says it. A better name beats a comment.
- Export only what another file in `src/` uses. Nothing only for tests and no API "for later". Class members are
  `private` unless used outside.
- Log unexpected errors with `console.warn('[DejaApply]', error)`.
- A new dependency needs a reason in the pull request description.

## Domain rules

- An offer is identified by its normalized company and job title, not by its URL. A URL only gives a link and an
  exact hit on a page seen before, unless the page names a different company.
- Every match needs a matching company, except that exact hit on a page that names no company.
- A false match is worse than none. When in doubt, mark less.
- Never save wrong or guessed data. When a selector finds nothing, the field stays empty and the card is skipped.
- Selectors never use generated class names (`css-1abc`, `sc-…`, `Card_title__x7Yq2`). Prefer `data-*` and ARIA
  attributes, ids, the structure and the `closest:` prefix.
- Injected UI lives in a Shadow DOM whose host carries `data-deja-apply` (`UI_ATTR`), and card reading and the
  `MutationObserver` skip it.
- Content scripts never open IndexedDB: they ask the background.
- Data never leaves the browser: no network requests, no telemetry, no analytics.

### Chrome Web Store requirements

- No remote code and no `eval`. A site config always passes `config/validate.ts` before it is used or saved.
- No static `host_permissions` and no `content_scripts` matches in the manifest. Every domain goes through
  `optional_host_permissions` and the single dynamic registration in `platform/content-scripts.ts`, any other page
  only through `activeTab`.
- A site works when it is not `disabled` and Chrome granted its domain. There is no separate "enabled" flag.
- Never register a content script on `<all_urls>`. With optional access to all sites, the script goes only to tabs
  opened from an offer (`askInTab`).

## Tests

We test where a bug is silent: the logic in `src/lib/` that could mark the wrong offer or miss the right one, the
i18n catalogs, and one end-to-end scenario. No tests for Vue components, entrypoints, `platform/`, types or simple
helpers, and none for coverage's sake. Fewer test files, each thorough:

- table-driven (`it.each`), preferably with real job titles and company names from job boards,
- always with negative cases (what must **not** match) and edge cases (empty values, names made only of a legal
  form, diacritics, letter case, unusual separators),
- every fixed bug gets a test that reproduces it.

A test that needs the DOM starts with `// @vitest-environment happy-dom`. Vitest runs with `TZ=Europe/Warsaw` to
catch date shifts around midnight. Fixtures are HTML of real job boards kept as captured (Prettier skips them),
without scripts, styles or personal data. The end-to-end test loads a `--mode e2e` build with a static host
permission for the test board, because Playwright cannot click Chrome's permission prompt.

## Commits, branches and pull requests

- [Conventional Commits](https://www.conventionalcommits.org) in English, with an imperative title of up to 72
  characters: `feat(matching): match companies by name prefix`.
- Types: `feat`, `fix`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `docs`, `style`. Scopes: `core`,
  `matching`, `db`, `config`, `extract`, `detect`, `selectors`, `platform`, `content`, `background`, `popup`,
  `options`, `picker`, `i18n`, `release`. Add a new one only when none fits.
- Every commit builds, passes the tests and does one thing, with its tests in the same commit.
- Branches are named after the change: `feat/offer-matching`, `fix/justjoin-selectors`.
- One topic per pull request. Describe what changes, why, and how you checked it, naming the sites you tried in
  Chrome for UI or content script changes.
- When a change makes `README.md`, `AGENTS.md` or `docs/ARCHITECTURE.md` wrong, update them in the same pull
  request.
