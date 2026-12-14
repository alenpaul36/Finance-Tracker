# Finance Tracker: technical notes

The details behind the [README](../README.md): how data is stored, security, building, testing and the code layout.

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

## Credit cards and statements

- **Several cards:** up to 8, each with its own limit, statement and due days, currency and balance date. What a card owes is the amount owed on its balance date, plus purchases after that date, minus bill payments after it. Older purchases and payments stay in your logs but don't change the balance, so paying a bill for spending from before you started logging can't push a card below zero. A card that is still paid ahead shows as "paid ahead", with a note to set its balance date.
- **Card statements:** matched to a card by its last 4 digits and bank, or offered as a new card. The statement's total due on its statement date becomes the card's balance, when it is newer than the one the card has. The last 4 digits are kept only inside the encrypted file and never written to the Excel copy.
- **Bank statements:** every amount is read with its paise, and the debit and credit totals are checked against the statement's own summary where it has one. Transfers between accounts in your own name become moves (to one of your accounts, or "Not in tracker"), so they aren't counted as income and spending.
- **Undo:** each statement in the history has an Undo that takes out only its own entries. Statements added before 1.5.1 are matched by their account and dates instead.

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
- The app window makes no network requests: every web request from it is blocked, and Chromium's background update checks and spell-check downloads are switched off. The app's only connections are the update check and exchange rates described below, which run in the main process.
- Permissions (camera, location and so on), downloads, new windows and navigation away from the app are blocked. Links open in your browser only for github.com.
- Only a short allow-list of operations can be called from the page, with input checks on every one.
- Electron fuses: `RunAsNode` off, `NODE_OPTIONS` and `--inspect` off, ASAR integrity on, load app only from ASAR, cookie encryption on.

**Updates** (`src/updater.js`)
- The app asks `github.com/alenpaul36/Finance-Tracker/releases/latest/download/latest.yml` whether a newer version is published, once when it opens (unless switched off in Settings) and when you press **Check for updates**. GitHub's "latest" link skips drafts and pre-releases.
- The check runs in its own session with no cookies or cache. Every address, redirects included, must be HTTPS on `github.com` or GitHub's download hosts; anything else is stopped before it is followed.
- `latest.yml` must name a higher version and an installer called `Finance-Tracker-Setup-<version>.exe`. Nothing downloads until you press **Install now**.
- The downloaded installer must match the size and SHA-512 in `latest.yml`, or it is refused and not kept. It then runs silently (`/S /RELAUNCH`), waits for the app to close, installs over it and opens it again. Data in `%APPDATA%\Finance Tracker` isn't touched.
- Trust rests on the GitHub account that publishes releases, so protect it with two-factor sign-in. There is no separate release signature.

**Exchange rates** (`src/rates.js`)
- Only on **Refresh rates**, or once a day when the app opens if **Refresh rates once a day** is on (off by default).
- One request: `https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR,INR`, in a session of its own that can reach that host only. It carries nothing about the user. Frankfurter serves the European Central Bank's daily reference rates.
- Rupees per dollar and per euro come from the answer, which must be in range; the dirham is worked out from the dollar at its fixed 3.6725. Each rate shows its source and date. A failed or odd answer leaves the rates as they were.
- A rate typed in **Change currency and rates** is marked as typed by you. The daily refresh leaves it alone; the button replaces it.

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

The build avoids what usually triggers these false positives: no packers or obfuscation, no background downloads, no admin rights, no services or drivers, a per-user install, and full version and publisher information in both files. That lowers the risk but cannot guarantee that every antivirus accepts an unsigned file.

The real fixes:

1. **Sign the code.** An OV or EV code-signing certificate from a certificate authority, or [Azure Trusted Signing](https://learn.microsoft.com/azure/trusted-signing/), lets Windows and antivirus tools recognise the publisher. electron-builder can sign during the build once a certificate is set up.
2. **Report a false positive.** If Bitdefender flags the installer, submit it through Bitdefender's false-positive form on its website. Other vendors have similar forms.
3. **Build it yourself.** Building from source on your own computer avoids the downloaded-file warning.

## Build from source

You need [Node.js](https://nodejs.org/) 20 or newer and, for the installer, [NSIS](https://nsis.sourceforge.io/) 3 (`winget install NSIS.NSIS` on Windows, `sudo apt install nsis` on Ubuntu, `brew install makensis` on macOS).

```bash
npm ci                # install pinned dependencies
npm test              # unit tests
npm start             # run the app from source
npm run dist          # build dist/win-unpacked, dist/Finance-Tracker-Setup-<version>.exe and dist/latest.yml
```

`npm run dist` works on Windows, macOS or Linux and needs no Wine. If `makensis` isn't on your PATH, set the `MAKENSIS` environment variable to its full path.

`npm run smoke` runs the whole app with sample data in a temporary folder (setup, recovery key, entries, currencies, bank and card statements, Excel imports, the Excel copy, restore) and saves screenshots to `smoke-out/`. On Linux it needs a display, for example `xvfb-run -a npm run smoke`. Windows data protection isn't available on Linux, so the smoke test stands in a test version of it.

`node test/qa/run.js A <folder>` then `B <folder>` run the full QA check on the packaged app (`dist/linux-unpacked`, built with `npx electron-builder --linux dir`): first start, recovery key, folder, statements (including two cards, own-account transfers and Undo), entries, limits, cards, transfers, currencies, themes, the Excel copy, restart, a new computer, backup restore, Excel import and the delete options. It needs a desktop session with a keyring and `xdotool`, for example `dbus-run-session -- xvfb-run -a`, and writes `results-A.json`, `results-B.json` and screenshots. All statements it uses are made up.

`node test/qa/run.js U <folder>` checks updates and exchange rates against a made-up feed on 127.0.0.1. For updates: the prompt on start, Later, Install now with download and checksum, refusals of a bad checksum, a wrong-form file, a redirect elsewhere and older versions, the start-check switch, and that nothing else is contacted. For rates: nothing is fetched unless asked, Refresh rates with date and source, a service that's down or sends odd data, a rate typed by hand, and the daily refresh. Installing itself can only be tested on Windows.

`npx electron test/demo.js demo-out` records the frames for `docs/demo.gif` from the real app with made-up data; the comment at the top of `test/demo.js` gives the ffmpeg command that turns them into the GIF.

Nothing secret is needed to build: there are no API keys, client IDs or tokens.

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
src/updater.js       the update check, download and checksum
src/rates.js         exchange rates from the European Central Bank, through Frankfurter
src/online.js        the app's only way online: GET requests to a fixed list of hosts
src/book.js          the tracker's tabs and the figures worked out from them
src/tracker-template.js  the tabs and starting rows of a new tracker
build/               icon, installer sidebar image and installer.nsi
scripts/             vendor copy and installer build scripts
test/unit/           unit tests (npm test)
test/smoke.js        end-to-end smoke test with sample data (npm run smoke)
test/qa/             QA run on the packaged app, with made-up statements
test/demo.js         records the README GIF with sample data
docs/                demo GIF and screenshots, all with sample data
```

## Third-party licences

Finance Tracker bundles Electron (MIT), ExcelJS (MIT), JSZip (MIT, under its MIT or GPLv3 dual licence), PDF.js (Apache 2.0) and the Onest font (SIL Open Font License 1.1). Their licence files are copied into `app/vendor` at build time and ship inside the app.
