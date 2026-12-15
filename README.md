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
After you apply on one, the offer looks new on the next, and a few weeks into a job search it is hard to remember
where you applied and to which companies. DejaApply remembers your applications and marks them on every job board,
right on the lists of offers you browse.

## Features

- **Marks on lists of offers.** Offers you have applied to get a label such as "Applied 12 Nov" and are greyed out,
  even if you applied on another job board.
- **Offer pages.** A small label in the corner tells whether you have applied to the offer and how it is going.
- **"Did you apply?"** Clicking "Apply" usually opens a form, and DejaApply cannot see whether you sent it. So it
  asks, and saves the offer once you confirm.
- **Not interested.** Skipped offers are greyed out wherever they show up again.
- **New offers first.** A panel on the list counts the offers you have not decided on yet and takes you to the
  next one, also with <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>J</kbd>.
- **No reply after a month.** Old applications without a reply are flagged, and you can record that you applied
  again.
- **The job boards' own "Applied" labels** are saved as applications, so those offers are marked on other boards
  too.
- **One company, many names.** "Acme Software sp. z o.o." and "Acme" count as one company, and you can link any
  other names yourself.
- **All your applications in one place**, with statuses, salary, notes and undo. Applications sent by email can be
  added by hand.
- **Any job board.** A step-by-step guide sets up a site that is not supported yet, and helps again if the site
  changes.
- **Backup** to a file, and **English and Polish**.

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

Subdomains are included, such as it.pracuj.pl. Any other job board you can set up yourself.

## Installation

**Chrome Web Store:** coming soon.

**From a release:** download `deja-apply-<version>-chrome.zip` from
[Releases](https://github.com/szymonbogdal/deja-apply/releases) and unzip it. Open `chrome://extensions`, turn on
**Developer mode**, click **Load unpacked** and choose the folder. Keep Developer mode on, and to update, replace
the files in the same folder: loaded from another folder, it is a new extension without your data.

## Usage

1. After installation, a welcome page opens. Pin DejaApply to the toolbar and choose your job boards. The number on
   the icon shows how many things wait for you.
2. Browse offers as usual. Point at an offer to mark it **✓ Applied** or **Not interested** straight from the list.
3. After you send an application form, answer the "Did you apply?" card with **✓ Applied**.
4. Your applications, job boards (**Sites**) and backup are in **Options**.
5. To add another job board, open its list of offers, click the DejaApply icon and follow the guide.

## Privacy

DejaApply has no server, no account, no analytics and no telemetry. Its code makes no network requests and loads
no remote code. Your data stays in your browser: applications and company names in IndexedDB, settings in
`chrome.storage.local`, and open "Did you apply?" questions in `chrome.storage.session` until the browser closes.

On the sites you turn on, DejaApply reads the job title, company and link of offers and the site's own "Applied"
label, and notices clicks on "Apply" buttons. It stores the applications you save, with the salary and notes you
add, the company names you link, and the addresses of list pages where it stopped finding offers.

Permissions:

- `storage`: settings and open questions.
- `scripting`: running DejaApply on the job boards you turn on.
- `activeTab`: setting up a new site in the current tab when you click the icon, without lasting access.
- Access to a job board (optional): asked for when you turn it on.
- Access to all sites (optional, off by default): no prompt for each new site, and the "Did you apply?" question on
  employers' forms, only in tabs opened from an offer.

Export your data in **Backup** on the options page. Removing the extension deletes all its data.

## Development

You need Node.js 26 and Chrome. `npm ci`, then `npm run dev` opens Chrome with the extension and reloads it on
change. The other commands, the project structure and the conventions are in [AGENTS.md](AGENTS.md), and the
design decisions in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## License

[MIT](LICENSE)
