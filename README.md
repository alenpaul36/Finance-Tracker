# Finance Tracker

A Windows desktop app for tracking spending, income, investments, credit cards and bank balances in Indian rupees, US dollars, euros and UAE dirhams. Everything stays on your own computer in an encrypted file. There is no account to create, no password to remember, no cloud sign-in and no server: the app opens with your Windows sign-in and never connects to the internet.

![Finance Tracker opening, the dashboard, adding an entry, switching to US dollars and changing themes](docs/demo.gif)

*The app opening, the dashboard, adding an entry, switching the main currency and changing themes. The GIF and all screenshots use made-up sample data.*

## Contents

- [Features](#features)
- [How your data is stored](#how-your-data-is-stored)
- [Install](#install)
- [First start](#first-start)
- [Moving to a new computer](#moving-to-a-new-computer)
- [Build from source](#build-from-source)
- [Security](#security)
- [Windows SmartScreen and antivirus](#windows-smartscreen-and-antivirus)
- [Tech stack](#tech-stack)
- [Project layout](#project-layout)
- [Third-party licences](#third-party-licences)

## Features

- **Dashboard:** income, spending, savings rate, money invested and cash left for any month, with charts by day, by category and by month.
- **Budgets:** a monthly limit per category, with bars that turn red when you go over. Edit the limits in the app.
- **Credit card:** amount owed, available credit, how much of the limit is used (with a 30% warning level) and the next due date. Log bill payments in the app.
- **Accounts:** up to five bank or cash accounts, with the latest balance against what your entries say it should be, so unlogged spending shows up. Transfers between your own accounts are logged separately so they don't count as spending.
- **Currencies:** each account, entry and the credit card has its own currency: Indian rupee (₹), US dollar ($), euro (€) or UAE dirham (AED). Pick a main currency for totals, limits and charts in **Settings > Currency**. You set the exchange rates yourself; the app never goes online to fetch them, so change them when rates move. Existing entries stay in rupees.
- **Statements:** bring in a savings or current account statement (including its debit card) or a credit card statement, as PDF, Excel or CSV. Choose which account it belongs to, or add a new one. Debits become spending and credits income; moves to your own accounts become transfers, card bill payments go to the card's bill log, and SIP or other investment debits go to Investments. You review each line before anything is added, rows already in your tracker are skipped, and the dashboard and monthly summary update straight away. Account numbers, UPI ids, card numbers and reference numbers are stripped from the text before it is saved.
- **Excel copy:** the app keeps an up-to-date `.xlsx` copy of your tracker in a folder you choose, for example a Google Drive or OneDrive folder. It follows the tracker layout: a **Dashboard** with a month picker, tiles and four charts, a **Monthly summary**, the **Spending**, **Income**, **Credit card**, **Investments**, **Accounts** and **Categories** tabs, and **How to use**. Totals are live Excel formulas, so they update when you add rows in Excel, and every log has a currency column.
- **Excel import:** bring an existing Excel or CSV log into your tracker from Settings. Each tab can go to Spending, Income or Investments, and duplicates are left out. A file in the tracker layout (like the Excel copy, or the earlier Google Sheet downloaded as Excel) also brings in its bank accounts, transfers, card details, card bill payments, monthly limits, exchange rates and main currency; you choose **Bring in** or **Leave out** for each.
- **Several trackers:** separate trackers on one computer (for example Personal and Business), each with its own entries.
- **Looks:** light and dark mode, five colour themes, and an animated logo on start.
- **Delete your data:** from Settings, delete your statement history, one tracker, or everything the app keeps.

| Setup | Recovery key | Transactions |
| --- | --- | --- |
| ![Setup](docs/screenshots/01-setup.png) | ![Recovery key](docs/screenshots/02-recovery-key.png) | ![Transactions](docs/screenshots/07-transactions.png) |

| Budgets | Accounts | Statement review |
| --- | --- | --- |
| ![Budgets](docs/screenshots/07-budgets.png) | ![Accounts](docs/screenshots/06-accounts.png) | ![Statement review](docs/screenshots/09-statement-review.png) |

| Excel import | Backup and Excel copy | Dark mode |
| --- | --- | --- |
| ![Excel import](docs/screenshots/08-import.png) | ![Backup settings](docs/screenshots/10-settings-backup.png) | ![Dark mode](docs/screenshots/12-dashboard-dark.png) |

| Bank statement review | Importing a file in the tracker layout | Dashboard in US dollars |
| --- | --- | --- |
| ![Bank statement review](docs/screenshots/09b-bank-review.png) | ![Importing a tracker-layout file](docs/screenshots/08b-import-layout.png) | ![Dashboard in US dollars](docs/screenshots/07b-dashboard-usd.png) |

## How your data is stored

1. **The data file:** your entries are kept in one file, `data.ftd`, under `%APPDATA%\Finance Tracker\data`. It is encrypted with AES-256-GCM using a random key that only the app knows.
2. **Your Windows sign-in unlocks it:** that key is protected with Windows data protection (DPAPI, through Electron's `safeStorage`), which ties it to your Windows user account on this computer. When you are signed in to Windows, the app opens straight away. Another Windows user, or someone who copies the file to another computer, can't open it.
3. **The recovery key:** at setup the app shows a one-time recovery key, like `ABCD-EFGH-…` in 8 groups. It is a second way to unlock the same key. You need it if Windows is reinstalled, your Windows account changes, or you move to a new computer. The app never shows it again, but you can make a new one in **Settings > Recovery key**, which stops the old one from working.
4. **The backup and Excel copy (optional):** choose a folder in **Settings > Backup and Excel copy**. After each change the app saves two files there:
   - `Finance Tracker backup.ftbackup`: an encrypted backup that opens only with your recovery key.
   - `Finance Tracker - <tracker name>.xlsx`: a normal Excel copy of your tracker in the tracker layout, with real dates and numbers, live formulas and dashboard charts, so you can open, filter or share it.

   If the folder is inside Google Drive, OneDrive or Dropbox, their own app syncs both files to the cloud. Finance Tracker itself never uploads anything.

> **The Excel copy is not encrypted.** Anyone who can open that folder can read it. If that matters to you, keep only the backup in a synced folder, or keep the folder private. The app writes the Excel copy but never reads it back, so changes you make in Excel are not brought into the app. To bring rows in, use **Bring in an Excel or CSV file** in Settings.

**Windows Hello:** the app does not use Windows Hello (face, fingerprint or PIN prompts), because Electron has no built-in support for it. It relies on your Windows sign-in through DPAPI instead, so it opens without a prompt while you are signed in. Lock your screen when you step away.

## Install

1. Download `Finance Tracker Setup 1.3.0.exe` (or the `.zip` that holds it) from the [Releases](../../releases) page.
2. Double-click it. If Windows shows **Windows protected your PC**, choose **More info**, then **Run anyway** (see [why](#windows-smartscreen-and-antivirus)).
3. Click through the installer. It installs for your Windows account only, needs no administrator rights, and adds a desktop shortcut and a **Finance Tracker** folder in the Start menu with the app and **Uninstall Finance Tracker**.

To update, run the newer installer; your data is kept. Close Finance Tracker first, or the installer asks you to.

If your browser saves the download with a `.bin` ending, download the `.zip` instead and take the installer out of it.

## Uninstall

1. Close Finance Tracker.
2. Open **Start > Finance Tracker > Uninstall Finance Tracker**, or **Settings > Apps > Installed apps**, then the **...** next to **Finance Tracker**, then **Uninstall**.
3. The uninstaller removes the app and its shortcuts, then asks whether to also delete your data from this computer:
   - **No** (the default): your encrypted accounts stay in `%APPDATA%\Finance Tracker`. If you install Finance Tracker again on this Windows account, they open as before.
   - **Yes**: your accounts and entries on this computer are deleted for good. The only way to get them back is a backup file from your backup folder together with your recovery key, so check you have both before you choose Yes.

Your backup folder and Excel copy are never touched. A silent uninstall (`"Uninstall Finance Tracker.exe" /S`) always keeps your data.

## First start

1. Open Finance Tracker and give your tracker a name, then choose **Create my tracker**.
2. The app shows your **recovery key**. Copy it, or save it as a text file, and keep it somewhere away from this computer, for example in a password manager or printed. Tick **I've saved it** to go on.
3. Choose a folder for the backup and Excel copy, or choose **Not now** and set it later in Settings.
4. Add your accounts, card details and budget limits from their pages, then start adding entries.

If you used the earlier Google Sheets version, download your sheet as Excel (in Google Sheets: **File > Download > Microsoft Excel**) and bring it in from **Settings > Bring in an Excel or CSV file**.

## Moving to a new computer

1. Install Finance Tracker on the new computer.
2. Copy `Finance Tracker backup.ftbackup` from your backup folder (or let Google Drive or OneDrive sync it).
3. On the first screen choose **Restore from a backup**, pick the file and enter your recovery key.

The same steps work after Windows is reinstalled: the app sees that it can't open its data with the new Windows sign-in and asks for the recovery key.

**If you lose both** your Windows sign-in on that computer and the recovery key, the data can't be opened by anyone, including you. That is the point of the encryption.

## Build from source

You need [Node.js](https://nodejs.org/) 20 or newer and, for the installer, [NSIS](https://nsis.sourceforge.io/) 3 (`winget install NSIS.NSIS` on Windows, `sudo apt install nsis` on Ubuntu, `brew install makensis` on macOS).

```bash
npm ci                # install pinned dependencies
npm test              # unit tests
npm start             # run the app from source
npm run dist          # build dist/win-unpacked and "dist/Finance Tracker Setup <version>.exe"
```

`npm run dist` works on Windows, macOS or Linux and needs no Wine. If `makensis` isn't on your PATH, set the `MAKENSIS` environment variable to its full path.

`npm run smoke` runs the whole app with sample data in a temporary folder (setup, recovery key, entries, currencies, bank and card statements, Excel imports, the Excel copy, restore) and saves screenshots to `smoke-out/`. On Linux it needs a display, for example `xvfb-run -a npm run smoke`. Windows data protection isn't available on Linux, so the smoke test stands in a test version of it.

`npx electron test/demo.js demo-out` records the frames for `docs/demo.gif` from the real app with made-up data; the comment at the top of `test/demo.js` gives the ffmpeg command that turns them into the GIF.

Nothing secret is needed to build: there are no API keys, client IDs or tokens.

## Security

The app is built to keep your data on your own computer and to give an attacker as little as possible to work with.

**Your data**
- Entries are encrypted with AES-256-GCM using a random 256-bit key. That key is protected by Windows DPAPI and, separately, by the recovery key through scrypt (N = 32768, r = 8, p = 1).
- The recovery key holds 160 random bits. It is shown once and kept only in memory while it is on screen.
- The backup file uses the same encryption and opens only with the recovery key.
- Every change is written to a new file first and then swapped in, so a crash can't leave half a file.
- Statement and Excel reading runs in a separate worker, with size and page limits. Text from statements is stored as text, never as a formula, in the Excel copy too, and account numbers, UPI ids, card numbers, IFSC codes and reference numbers are removed from it first.

**The app window**
- The page runs in a sandboxed renderer with context isolation and no Node.js access, served from a private `app://` scheme with a strict Content Security Policy.
- The app makes no network requests at all: every web request from the window is blocked, and Chromium's background update checks are switched off.
- Permissions (camera, location and so on), downloads, new windows and navigation away from the app are blocked. Links open in your browser only for github.com.
- Only a short allow-list of operations can be called from the page, with input checks on every one.
- Electron fuses: `RunAsNode` off, `NODE_OPTIONS` and `--inspect` off, ASAR integrity on, load app only from ASAR, cookie encryption on.

**Self-assessment summary**

An earlier review of this app against OWASP ASVS 5.0, the OWASP Top 10 (2021), ISO 27001 Annex A, the NIST Cybersecurity Framework and India's DPDP Act found and fixed 8 issues. That review covered the earlier Google Sheets version; this local version has not been re-assessed yet. PCI DSS and SOC 2 don't apply, because the app stores no card numbers and runs no service. This is a self-assessment, **not** a certification or an independent audit.

**Known limits**
- The installer and app are not code-signed yet (see below).
- Anyone who can sign in to your Windows account can open the app. Use a Windows password and lock your screen.
- Malware running as your Windows user could ask DPAPI to unlock the key, as it could for any app that uses DPAPI.
- The Excel copy in your chosen folder is not encrypted.

## Windows SmartScreen and antivirus

This installer is **not code-signed**, because signing needs a paid certificate. Unsigned installers are often flagged, so you may see:

- **SmartScreen:** "Windows protected your PC". Choose **More info**, then **Run anyway**.
- **Antivirus (for example Bitdefender):** a warning or quarantine based on the file's reputation, not on anything the app does.

The build avoids what usually triggers these false positives: no packers or obfuscation, no self-updater that downloads code, no network access, no admin rights, no services or drivers, a per-user install, and full version and publisher information in both files. That lowers the risk but cannot guarantee that every antivirus accepts an unsigned file.

The real fixes:

1. **Sign the code.** An OV or EV code-signing certificate from a certificate authority, or [Azure Trusted Signing](https://learn.microsoft.com/azure/trusted-signing/), lets Windows and antivirus tools recognise the publisher. electron-builder can sign during the build once a certificate is set up.
2. **Report a false positive.** If Bitdefender flags the installer, submit it through Bitdefender's false-positive form on its website. Other vendors have similar forms.
3. **Build it yourself.** Building from source on your own computer avoids the downloaded-file warning.

## Tech stack

| Part | What |
| --- | --- |
| Desktop shell | [Electron](https://www.electronjs.org/) 45 |
| Installer | [NSIS](https://nsis.sourceforge.io/) 3 with Modern UI 2 (`build/installer.nsi`) |
| Packaging | [electron-builder](https://www.electron.build/) 26 (unpacked app, icon, version info, fuses) |
| Interface | Plain HTML, CSS and JavaScript, no framework |
| Storage | One local file, AES-256-GCM, key protected by Windows DPAPI (`safeStorage`) and a scrypt recovery key |
| Excel and PDF | [ExcelJS](https://github.com/exceljs/exceljs) 4.4, [JSZip](https://stuk.github.io/jszip/) 3.10 (for the Excel copy's charts) and [PDF.js](https://mozilla.github.io/pdf.js/) 3.11, in a worker |
| Font | [Onest](https://fonts.google.com/specimen/Onest), bundled |
| Tests | Node's built-in test runner, plus an Electron smoke test with sample data |

## Project layout

```
app/                 the interface (index.html, app.js, parser-worker.js); app/vendor is filled by the build
app/xlsx-layout.js   the Excel copy's tabs, formulas and formatting
app/xlsx-charts.js   the charts on the Excel copy's Dashboard
src/main.js          Electron main process: window, app:// scheme, security settings, IPC
src/preload.js       the small bridge the page may call
src/store.js         the encrypted data file, recovery key, backup and Excel copy
src/book.js          the tracker's tabs and the figures worked out from them
src/tracker-template.js  the tabs and starting rows of a new tracker
build/               icon, installer sidebar image and installer.nsi
scripts/             vendor copy and installer build scripts
test/unit/           unit tests (npm test)
test/smoke.js        end-to-end smoke test with sample data (npm run smoke)
test/demo.js         records the README GIF with sample data
docs/                demo GIF and screenshots, all with sample data
```

## Third-party licences

Finance Tracker bundles Electron (MIT), ExcelJS (MIT), JSZip (MIT, under its MIT or GPLv3 dual licence), PDF.js (Apache 2.0) and the Onest font (SIL Open Font License 1.1). Their licence files are copied into `app/vendor` at build time and ship inside the app.
