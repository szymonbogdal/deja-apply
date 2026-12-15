# Architecture

The decisions behind DejaApply that the code alone does not explain. The rules that follow from them are in
[AGENTS.md](../AGENTS.md).

## Data flow

- A content script runs in the page's origin, where IndexedDB would be the job board's own database. So content
  scripts send every read and write to the background, while the popup and the options page open the database
  directly.
- Every write sets `dataVersion` in `storage.local` to a new random value, and all open pages and tabs refresh on
  its `onChanged` event.
- Site configs and settings live in `storage.local`. Open "Did you apply?" questions and tab hints live in
  `storage.session`, so they do not outlive the browser session.

## Offer identity and matching

An offer is its normalized company and job title. A URL cannot be the identity: the same offer has a different
address on every job board, and slugs such as `mid-php-developer-remote` are shared by many employers. A URL is
only a link, and an exact hit when the same page is seen again, unless the page names a different company. On a
page that names no company, such as an offer page the extension cannot read, the address alone finds the offer.

Normalization lowercases, removes diacritics, drops legal forms from company names ("sp. z o.o.", "GmbH & Co. KG")
and gender markers from titles. Page vocabulary covers Polish and English at once, whatever the UI language.
Saved records keep the keys computed when they were written, so a change to normalization after a release needs a
migration of saved applications and aliases.

Two companies agree when their keys are equal, when aliases link them (union-find, in either direction), or when
one name is the other's beginning, word by word, with at least 3 characters. A matching company is required for
every mark. The Jaccard similarity of title words then sets the level:

| Level | Condition |
|---|---|
| same offer | similarity ≥ 0.8 and no seniority conflict ("Mid" vs "Senior"), or a URL hit |
| possibly the same | similarity ≥ 0.6 |
| same company | any other title at that company |
| not interested | the same offer as a record marked "not interested" |

A false match is worse than none: a wrong mark makes the user skip an offer they never applied to, and nothing
shows the mistake, while a missing mark costs one look at the offer. Hence the required company, the thresholds,
the seniority rule and skipping cards with missing fields. For the same reason, JSON-LD describing several offers
is ignored (single-page apps keep that of offers opened earlier), and configured selectors never fall back to it.

## Site configs

Supporting a site is data, not code: per domain, CSS selectors for the offer cards of a list (title, company, link,
the board's "applied" marker) and for an offer page (title, company, "Apply" buttons). Without title and company
selectors, an offer page is read from its JSON-LD `JobPosting`. `closest:` builds cards around offer links on
boards without stable card markup, and `own:` reads an element's own text. Every config is validated before use,
which keeps it data and keeps the Chrome Web Store rule against remote code.

Built-in configs ship in `builtin-portals.json`. The user's sites and overrides live in `storage.local`. A local
entry replaces the built-in one whole, because merged fields could mix two page layouts. `{ "disabled": true }`
turns a built-in site off, and `basedOn` keeps a hash of the entry an override started from, so an update asks
whether to keep the user's version.

Users add sites by clicking on the page. The detector (`lib/detect`) proposes the list and its fields, and the
selector generator (`lib/selectors`) turns the picked elements into selectors that avoid generated class names.
Job boards change their HTML without notice, so a list fails on a page when fewer than half of its cards are
complete, and after two different pages fail, the badge offers to fix it.

## Permissions

The manifest asks only for `storage`, `scripting` and `activeTab`, so installing shows no warning. Every domain
is an optional host permission the user grants, and a site works when it is not disabled and Chrome has granted
its domain. With no separate on/off flag, nothing can disagree with Chrome. One dynamic content script
registration covers exactly those domains. Any other site gets the script only through `activeTab`.

Optional access to all sites spares a prompt per new site and lets "Did you apply?" reach the employer's form. Even
then the script is never registered on all URLs: the background injects it only into tabs opened from a tab with
an open question (`askInTab`).

## Application lifecycle

- A click on "Apply" creates an open question, not an application, because it does not mean the form was sent. The
  click is read in the capture phase, before the page leaves, and the question expires after a day.
- "Not interested" is stored like an application, so other boards see it too, but it matches only the same offer,
  never the company.
- A board's own "applied" marker is imported on every scan and deduplicated by the matcher. A deleted imported
  record comes back while the board still shows the marker.
- An application still at "applied" after 30 days is shown as unanswered, since the offer may have been posted
  again.
- The shortcut that marks an offer as not interested acts only on the offer the panel jumped to, never one guessed
  from the pointer. A mistake is undone, not prevented by a question.
- The badge counts everything waiting for the user, not the matches on the page.

## Languages and tests

UI texts are Chrome `_locales` catalogs in English and Polish. Chrome's i18n has no plurals, so plural texts are
separate keys picked with `Intl.PluralRules`.

Tests cover where a bug would be silent: matching, dates, backups, config layers, and reading real job boards from
captured HTML. One end-to-end test runs the built extension in Chromium with pages served from fixtures.
