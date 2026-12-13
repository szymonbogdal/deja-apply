<div align="center">

<img src="assets/logo.svg" width="96" height="96" alt="DejaApply logo">

# DejaApply

A Chrome extension that shows, right on job boards, which offers and companies you have already applied to.

[![CI][ci-badge]][ci] [![License: MIT][license-badge]](LICENSE)

</div>

[ci]: https://github.com/szymonbogdal/deja-apply/actions/workflows/ci.yml
[ci-badge]: https://github.com/szymonbogdal/deja-apply/actions/workflows/ci.yml/badge.svg
[license-badge]: https://img.shields.io/badge/license-MIT-blue.svg

## Why

The same offer is often posted on several job boards, and each board marks only the applications sent through it.
After you apply on one, the offer looks new on the next: you open it again, or apply to the same company twice. A
few weeks into a job search, it is hard to remember where you applied, when, and to which companies.

DejaApply remembers your applications and shows them right on the job boards, on the lists of offers you browse,
before you even open an offer.

## Features

- **Marks on lists of offers.** When you browse search results on a job board, every offer you have already applied
  to gets a label such as "Applied 12 Nov", even if you applied on another job board. Offers you have applied to
  are greyed out, so the new ones stand out.
- **Offer pages.** When you open a single offer, a small label in the corner of the page tells whether you have
  applied to it, when, and how your application is going.
- **"Did you apply?"** Clicking an offer's "Apply" button usually opens an application form, on the job board or on
  the employer's own site. DejaApply cannot see whether you actually filled it in and sent it, so it asks: a small
  "Did you apply?" card waits on the job board and in the DejaApply menu until you answer. Confirm it once you have
  sent the form, and the offer is saved. If you gave up, just close it. With access to all sites, the card also
  shows up on the employer's page with the form.
- **Not interested.** Skipping an offer? Mark it as not interested, and it is greyed out wherever it shows up again,
  on any job board.
- **New offers first.** A small panel on the list counts the offers you have neither applied to nor marked as not
  interested, and takes you to the next one, also with <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>J</kbd>
  (<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>K</kbd> goes back). <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>X</kbd> marks the
  offer you were taken to as not interested, and the panel lets you undo that for a few seconds.
- **No reply after a month.** Applications without a reply for 30 days are flagged. When such an offer shows up
  again, perhaps posted anew, you can record that you applied again. In your list, you can close them all at once.
- **The job boards' own "Applied" labels.** Many job boards label the offers you applied to through them, but only
  on that board. When DejaApply sees such a label on a list, it saves that application, so the offer gets marked on
  every other job board too.
- **One company, many names.** The same employer may be "Acme Software sp. z o.o." on one job board and "Acme" on
  another, or hide behind a recruitment agency. DejaApply treats names like the first two as one company, points
  out names that look alike, and lets you link any names yourself.
- **All your applications in one place.** A page lists every application: change its status (interview, task,
  offer, rejected…), add the salary and notes, add applications sent by email or through a recruiter, and undo
  changes. The DejaApply menu answers "Have I applied to…?" for any company or job title.
- **Any job board.** A site that is not supported yet? Open it, start the step-by-step guide from the DejaApply
  menu and follow it. If a site changes later and DejaApply stops finding offers there, it tells you, and the same
  guide helps you fix it.
- **Backup.** Export all your data to a file and import it back, on this computer or another one.
- **English and Polish**, following the language of your browser.

## Supported job boards

| Job board | Lists of offers | Offer pages | The board's "Applied" labels |
|---|:-:|:-:|:-:|
| pracuj.pl | ✓ | ✓ | ✓ |
| justjoin.it | ✓ | ✓ | ✓ |
| nofluffjobs.com | ✓ | ✓ | ✓ |
| theprotocol.it | ✓ | ✓ | ✓ |
| solid.jobs | ✓ | ✓ | |
| bulldogjob.pl, bulldogjob.com | ✓ | ✓ | |
| indeed.com | ✓ | ✓ | |
| linkedin.com | ✓ | ✓ | ✓ |

**Lists of offers:** marks on search results. **Offer pages:** the label on a single offer, and the "Did you
apply?" question after its "Apply" button. **The board's "Applied" labels:** applications the board shows as
applied are saved as well.

Subdomains are included, such as it.pracuj.pl or pl.indeed.com. You can set up any other job board yourself, as
described in [Usage](#usage).

## Installation

**Chrome Web Store:** coming soon.

**From a release:**

1. Download `deja-apply-<version>-chrome.zip` from [Releases](https://github.com/szymonbogdal/deja-apply/releases)
   and unzip it.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose the unzipped folder.
   Leave Developer mode on: Chrome may turn unpacked extensions off without it.

A release installed this way does not update itself. To update, replace the files in the same folder and click the
reload button on the extension's card. Loaded from another folder, it is a new extension without your data.

**From source:** see [Development](#development), then load `.output/chrome-mv3` the same way.

## Usage

1. **First run.** After installation, a welcome page opens. Pin DejaApply to the toolbar: the number on its icon
   shows how many things wait for you, such as "Did you apply?" questions. Then choose your job boards, and Chrome
   asks once for permission to access them.
2. **Browsing offers.** Open a list of offers on one of those job boards. Offers and companies you have applied to
   are labelled, and pointing at a label shows the details. Point at any other offer to mark it **✓ Applied** or
   **Not interested** straight from the list.
3. **Applying.** Open an offer and click its "Apply" button as usual. Once you have sent the application form,
   answer the "Did you apply?" card with **✓ Applied**, on the job board or in the DejaApply menu.
4. **Your applications.** Open them from the DejaApply menu, or from **Options** in the extension's menu. There you
   change statuses, link company names, turn job boards on and off (**Sites**), and export a backup.
5. **Another job board.** Open a list of offers on that site and click the DejaApply icon in the toolbar. Allow
   access to the site, and the menu shows what is left to set up: its lists of offers and its offer pages. Each
   starts a step-by-step guide on the page. If you know CSS selectors, you can also write the setup by hand in
   **Sites** → **Add a site**.
6. **All sites (optional).** **Sites** → **Enable on all sites** saves you the permission prompt for every new site
   and lets DejaApply ask "Did you apply?" on employers' own sites.

## Privacy

DejaApply has no server, no account, no analytics and no telemetry. Its code makes no network requests and loads
no remote code. Your data stays in your browser:

- applications and company names in IndexedDB,
- site configs and settings in `chrome.storage.local`,
- open "Did you apply?" questions in `chrome.storage.session`, cleared when the browser closes.

On the sites you turn on, DejaApply reads the page to find offers: their job title, company, link and the site's
own "Applied" label, and it notices your clicks on "Apply" buttons. It stores the applications you save or it takes
from those labels (company, job title, links, date, status, and the salary and notes you add), the company names
you link, and the addresses of a few list pages where it stopped finding offers, to tell you about it.

What each permission is for:

- `storage`: site configs, settings and open questions.
- `scripting`: running DejaApply on the job boards you turn on, in the current tab when you set up a site, and,
  with access to all sites, in tabs opened from an offer.
- `activeTab`: setting up the site in the current tab when you click the DejaApply icon, without lasting access.
- Access to a job board (optional): asked for when you turn the job board on. Without it, DejaApply does nothing
  there.
- Access to all sites (optional, off by default): no prompt for each new site, and the "Did you apply?" question on
  employers' application forms, only in tabs opened from an offer.

**Export** all data in **Backup** on the options page. **Delete** single applications in **Applications**.
Removing the extension deletes all its data from the browser.

## Development

You need Node.js 26 and Chrome.

```sh
npm ci            # install
npm run dev       # open Chrome with the extension, reload on change
npm test          # unit tests
npm run test:e2e  # end-to-end test (first: npx playwright install chromium)
npm run build     # production build in .output/chrome-mv3
```

To try a build in your own Chrome, load `.output/chrome-mv3` with **Load unpacked**. After the next build,
`node scripts/reload-extension.mjs` reloads it. Commands, project structure and conventions are in
[AGENTS.md](AGENTS.md).

Built with [WXT](https://wxt.dev), Vue 3, TypeScript and [Dexie](https://dexie.org), and tested with Vitest,
happy-dom and Playwright. The design decisions are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## License

[MIT](LICENSE)
