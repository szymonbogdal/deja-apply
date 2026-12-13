# Architecture

The decisions behind DejaApply that the code alone does not explain. The rules that follow from them are in
[AGENTS.md](../AGENTS.md).

## Data flow

- A content script runs in the page's origin, so IndexedDB there would be the job board's own, empty database.
  Content scripts send every read and write to the background. The popup and the options page share the
  extension's origin and open the database directly.
- A content script cannot observe the extension's database either. Every write sets `dataVersion` in
  `storage.local` to a new random value, and all open pages and tabs refresh on its `onChanged` event.
- Site configs and small settings live in `storage.local`. Open "Did you apply?" questions and tab hints live in
  `storage.session`, opened to content scripts: they should not outlive the browser session.

## Offer identity and matching

An offer is its company and job title, both normalized. A URL cannot be the identity: the same offer has a
different address on every job board, some addresses carry no company name at all, and slugs such as
`mid-php-developer-warszawa` are shared by many employers. A URL is kept only as a link and for an exact hit when
the same page is seen again, unless the page names a different company: a list may give many offers one address.
A page that names no company at all, such as an offer page the extension cannot read, still finds its saved offer
by the address.

Normalization lowercases, removes diacritics and splits on punctuation. Company names also lose legal forms: long,
unambiguous ones anywhere ("spółka z ograniczoną odpowiedzialnością"), short ones only at the end, repeatedly
("GmbH & Co. KG"). A name made only of a legal form keeps it, as an empty key would never match. Titles lose
gender markers ("(k/m)", "m/f/d") and keep C++, C# and .NET as words. Page vocabulary (legal forms, seniority
words, "Apply" buttons, "applied" markers, relative dates) covers Polish and English at once, whatever the UI
language, because people browse job boards in both. Saved records keep the keys computed when they were written,
and only importing a backup computes them again. A change to normalization after a release therefore needs a
migration that recomputes the keys of saved applications and aliases.

Two companies agree when their keys are equal, when aliases link them (union-find, so any chain of aliases is one
company in whichever direction it was recorded), or when one name is the other's beginning, word by word, with at
least 3 characters ("Acme Software" and "Acme"). Aliases from a backup are linked one by one, like those linked by
hand, so they never overwrite a link or close a cycle. A matching company is required for every mark, except the
exact address on a page that names no company. Then the Jaccard similarity of title words sets the level:

| Level | Condition |
|---|---|
| same offer | similarity ≥ 0.8 and no seniority conflict ("Mid" and "Senior" are different offers), or a URL hit |
| possibly the same | any other title with similarity ≥ 0.6 |
| same company | any other title at that company |
| not interested | the same offer as a record marked "not interested" |

A false match is worse than none. A wrong mark makes the user skip an offer they never applied to, and nothing
shows the mistake. A missing mark costs only one look at the offer. Hence the required company, the thresholds, the
seniority rule, and skipping cards whose fields a selector did not find instead of guessing them. On offer pages,
JSON-LD that describes several offers is ignored (single-page apps keep the JSON-LD of offers opened earlier), and
configured offer selectors never fall back to JSON-LD, so two offers are never mixed into one.

## Site configs

Supporting a site is data, not code: per domain, a site config (a `PortalEntry` in the code) holds CSS selectors
for the offer cards of a list, their title, company, link and the board's own "applied" marker, and for an offer
page its title, company and "Apply" buttons.
Without title and company selectors an offer page is read from its JSON-LD `JobPosting`. Two prefixes cover what
CSS cannot: `closest:` builds cards around offer links on boards without stable card markup, and `own:` reads an
element's own text without the labels nested in it. Every config is validated before it is used or saved, which
keeps it data and keeps the Chrome Web Store rule against remote code.

Configs come in two layers. Built-in ones ship in `builtin-portals.json`. The local layer in `storage.local` holds
the user's sites and overrides, and goes into backups. A local entry replaces the built-in one whole: merging
fields could read the title of one page layout with the company selector of another. `{ "disabled": true }` turns
a built-in site off, and `basedOn` keeps a hash of the built-in entry an override started from, so an update that
changes it asks the user whether to keep their version.

Users add sites with the picker, by clicking on the page. The detector (`lib/detect`) proposes the list from
repeated links to offers and job vocabulary, and the title, company and marker inside it. On an offer page it
proposes the title, the company and the "Apply" button. The selector generator (`lib/selectors`) turns the picked
elements into selectors that read the same field in every card and avoid generated class names.

Job boards change their HTML without notice, so the extension watches its own results. A list that used to be read
fails on a page when fewer than half of its cards are complete. With fewer than three cards, it fails only if the
detector still sees a list there. After it fails on two different pages, the badge and the menu offer to fix it in
the picker. A list without a marker selector, on which the detector finds an "Applied"-like marker, gets the same
kind of hint.

## Permissions

The manifest asks for `storage`, `scripting` and `activeTab` only, so installing shows no warning. Every domain,
built-in or added by the user, is an optional host permission the user grants. A site works when its config is not
disabled and Chrome has granted its domain. There is no separate on/off flag that could disagree with Chrome, so
removing access in Chrome's settings turns the site off. The background keeps one dynamic content script
registration for exactly those domains and updates it when configs or permissions change. On any other site,
`activeTab` lets the menu inject the content script into the current tab for the picker, without lasting access.

Access to all sites (`*://*/*`) is optional and off by default. It spares a prompt for every new site and lets the
"Did you apply?" question reach the application form, which often opens on the employer's own site. Even then the
content script is never registered on all URLs: the background follows the tabs opened from a tab with an open
question and injects the script only into those (`askInTab`).

## Application lifecycle

- **"Did you apply?"** A click on a configured "Apply" button is read in the capture phase, before the page leaves,
  and creates an open question, not an application: clicking "Apply" does not mean the form was sent. The
  question shows in that tab and in tabs opened from it (in every tab once those are closed), and in the menu. It
  expires after a day. The answer saves the offer as applied or not interested, or saves nothing.
- **Not interested** is stored like an application, so the same offer is marked as decided on other boards too.
  It matches only the same offer, never the company: it is about one offer, not the employer. When a board later
  shows its own "applied" marker for that offer, the record becomes an application.
- **Native markers.** A board's own "applied" marker on a list is imported as an application on every scan,
  deduplicated by the matcher. The date comes from the marker text, marked as approximate when the board
  rounds it to weeks, months or years ("2 weeks ago"). A deleted imported record comes back while the board still
  shows the marker.
- **No reply.** An application still at "applied" after 30 days is shown as unanswered rather than as done: the
  offer may have expired and been posted again, so its mark offers "Applied again" and "Not interested".
- **Undecided offers.** Cards marked as the same offer or not interested are dimmed. The others, unanswered
  applications included, are undecided: the list pill counts them and jumps between them (also with keyboard
  shortcuts). Another shortcut marks the offer it jumped to as not interested, and only that one, never a card
  guessed from the pointer or the scroll position. A mistake is undone from the pill, not prevented by a question.
- **The badge** is a notification center: the number counts everything waiting for the user, open questions from
  all tabs plus the hints of the current tab, not the matches on the page.

## Languages and tests

UI texts are Chrome `_locales` catalogs in English and Polish, chosen by the browser's language. Chrome's i18n has
no plural forms, so plural texts are separate keys picked with `Intl.PluralRules`.

Tests cover the places where a bug would be silent: normalization, matching, dates, backups, config layers, and
reading real job boards from captured HTML. The detector and the selector generator are measured against expected
results for those pages. The UI has no unit tests, but one end-to-end test runs the built extension in Chromium, from
the list to the offer page and back, with the pages served from fixtures.
