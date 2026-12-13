# Finance Tracker

A Windows desktop app for tracking spending, income, investments, credit cards and bank balances in Indian rupees. Your data lives in a Google Sheet in your own Google Drive, which the app creates for you the first time you sign in. Nothing about your money is stored on the computer, and there is no server in between: the app talks to Google directly.

![Dashboard](docs/screenshots/04-dashboard.png)

*All screenshots use made-up sample data.*

## Contents

- [Features](#features)
- [How your data is stored](#how-your-data-is-stored)
- [Install](#install)
- [Google sign-in](#google-sign-in)
- [Build from source](#build-from-source)
- [Security](#security)
- [Windows SmartScreen and antivirus](#windows-smartscreen-and-antivirus)
- [Tech stack](#tech-stack)
- [Project layout](#project-layout)
- [Third-party licences](#third-party-licences)

## Features

- **Dashboard:** income, spending, savings rate, money invested and cash left for any month, with charts by day, by category and by month.
- **Budgets:** a monthly limit per category, with bars that turn red when you go over.
- **Credit card:** amount owed, available credit, how much of the limit is used (with a 30% warning level) and the next due date.
- **Accounts:** latest bank balance per account against what your entries say it should be, so unlogged spending shows up.
- **Statements:** bring in a bank statement as PDF, Excel or CSV. You review each line before anything is added, and rows already in the sheet are skipped.
- **Excel import:** bring an existing Excel or CSV log into your sheet from Settings. Each tab can go to Spending, Income or Investments, and duplicates are left out.
- **Several accounts:** separate app accounts (for example Personal and Business), each with its own sheet and its own password.
- **Looks:** light and dark mode, colour themes and festival themes, and an animated logo on start.
- **Delete your data:** from Settings, delete your statement history, one app account, or every app account and the encrypted account file. Your Google Sheet stays in your Drive until you delete it there.

| Setup | Transactions | Budgets |
| --- | --- | --- |
| ![Setup](docs/screenshots/01-setup.png) | ![Transactions](docs/screenshots/05-transactions.png) | ![Budgets](docs/screenshots/05-budgets.png) |

| Excel import | Statement review | Dark mode |
| --- | --- | --- |
| ![Excel import](docs/screenshots/06-import.png) | ![Statement review](docs/screenshots/07-statement-review.png) | ![Dark mode](docs/screenshots/08-dashboard-dark.png) |

## How your data is stored

1. **First sign-in:** the app creates a new Google Sheet called "Finance Tracker (your account name)" in your Drive. It has the Spending, Income, Investments, Credit card, Accounts, Categories and How to use tabs, with formulas, dropdowns and date pickers already set up. You don't need to pick or prepare a sheet.
2. **Existing data (optional):** in Settings, choose **Bring in an Excel or CSV file** to copy rows from an existing workbook into the new sheet. The original file is not changed or uploaded.
3. **App accounts:** the list of app accounts and their password checks are kept, encrypted, in a file called "Finance Tracker app data" in your Drive.
4. **On this computer:** only the Google sign-in (and a Google client, if you entered your own), encrypted with Windows DPAPI (Electron `safeStorage`) under `%APPDATA%\Finance Tracker`.

The app asks Google only for the `drive.file` permission, which means it can see **only the files it created**. It cannot read anything else in your Drive.

> If you used the earlier browser version of Finance Tracker: because of the `drive.file` permission, the desktop app cannot see sheets that the browser version made. Create a new account in the desktop app, then download your old sheet as Excel (File > Download > Microsoft Excel in Google Sheets) and bring it in from Settings.

## Install

1. Download `Finance Tracker Setup 1.0.0.exe` from the [Releases](../../releases) page.
2. Double-click it. If Windows shows **Windows protected your PC**, choose **More info**, then **Run anyway** (see [why](#windows-smartscreen-and-antivirus)).
3. Click through the installer. It installs for your Windows account only, needs no administrator rights, and adds Start menu and desktop shortcuts.
4. Open Finance Tracker and choose **Continue with Google** (see [Google sign-in](#google-sign-in)).

To uninstall, use **Settings > Apps > Installed apps > Finance Tracker > Uninstall**. The uninstaller asks whether to also remove the saved sign-in. Your sheet in Google Drive is never touched.

## Google sign-in

**For people using a release build:** there is nothing to set up. Open the app, choose **Continue with Google**, pick your account in the browser and allow access. The app creates your tracker sheet and you're in.

**For the app's owner:** the release build signs in through one Google OAuth client that you create once in your own Google Cloud project. GitHub Actions builds that client into the installer from two repository secrets, so it is never committed.

### 1. Create the Google client (once, about ten minutes)

1. Open the [Google Cloud console](https://console.cloud.google.com/) and create a project named `Finance Tracker`.
2. Go to **APIs & Services > Library** and enable the **Google Sheets API** and the **Google Drive API**.
3. Open **Google Auth Platform** and click **Get started**:
   - App name: `Finance Tracker`. User support email: your email.
   - Audience: **External**.
   - Contact email: your email.
   - Read and accept Google's user data policy, then click **Create**.
   - Don't upload a logo. A logo makes Google review the app before it can be used.
4. Go to **Data access > Add or remove scopes** and add these four, then **Update** and **Save**:
   - `openid`
   - `.../auth/userinfo.email`
   - `.../auth/userinfo.profile`
   - `.../auth/drive.file`
5. Go to **Audience** and click **Publish app**. While an app is in Testing, only listed test users can sign in and their sign-ins end after 7 days. These four scopes are all non-sensitive, so publishing needs no Google review.
6. Go to **Clients > Create client**, choose **Desktop app**, name it `Finance Tracker desktop` and click **Create**. Keep the dialog open for the next step. If you download the JSON, keep it out of any Git repository.

### 2. Add it to the repository

1. In this repository on GitHub, open **Settings > Secrets and variables > Actions**.
2. Add a repository secret named `FT_GOOGLE_CLIENT_ID` with the client ID.
3. Add a repository secret named `FT_GOOGLE_CLIENT_SECRET` with the client secret.

### 3. Release

Push a version tag that matches `version` in `package.json`, for example:

```bash
git tag v1.0.0
git push origin v1.0.0
```

The **Release** workflow (`.github/workflows/release.yml`) runs the tests, builds the installer on Windows with the client built in, and attaches it to a GitHub release with its SHA-256. You can also run it by hand from the **Actions** tab, which keeps the installer as a build artifact for 7 days.

### Builds without a built-in client

A build made without the two values, for example a plain `npm run dist` on your own computer, asks for a client ID and secret on its first screen instead and keeps them encrypted on that computer. A client entered there takes priority over the built-in one, and **Use the built-in Google sign-in** on the sign-in screen goes back to it.

To build with the client locally, set the two values before building (PowerShell shown):

```powershell
$env:FT_GOOGLE_CLIENT_ID = "<client id>"
$env:FT_GOOGLE_CLIENT_SECRET = "<client secret>"
npm run dist
```

The build writes them to `src/oauth-client.json`, which is git-ignored, and never prints them. `config/google-oauth.example.json` shows the shape of the two values.

## Build from source

You need [Node.js](https://nodejs.org/) 20 or newer and, for the installer, [NSIS](https://nsis.sourceforge.io/) 3 (`winget install NSIS.NSIS` on Windows, `sudo apt install nsis` on Ubuntu, `brew install makensis` on macOS).

```bash
npm ci                # install pinned dependencies
npm test              # unit tests
npm start             # run the app from source
npm run dist          # build dist/win-unpacked and "dist/Finance Tracker Setup <version>.exe"
```

`npm run dist` works on Windows, macOS or Linux and needs no Wine. If `makensis` isn't on your PATH, set the `MAKENSIS` environment variable to its full path.

`npm run smoke` runs the whole app against a fake, in-memory Google with sample data and saves screenshots to `smoke-out/`. On Linux it needs a display, for example `xvfb-run -a npm run smoke`.

## Security

The app is built to keep your data in your own Google account and to give an attacker as little as possible to work with on your computer.

**Sign-in**
- Google's OAuth flow for installed apps: your normal browser, a loopback redirect to `127.0.0.1` on a random port, PKCE (S256), a `state` check and a 5-minute limit.
- Only the `drive.file` scope, so the app sees only files it created.
- The refresh token and client settings are encrypted with Windows DPAPI. The access token is kept in memory only.
- Signing out revokes the token with Google.

**The app window**
- The page runs in a sandboxed renderer with context isolation and no Node.js access, served from a private `app://` scheme with a strict Content Security Policy.
- The page cannot reach the internet. All Google calls go through a small allow-list of operations in the main process, with input checks on every one.
- Permissions (camera, location and so on), downloads, new windows and navigation away from the app are blocked. Links open in your browser only for a short list of Google and GitHub addresses.
- Electron fuses: `RunAsNode` off, `NODE_OPTIONS` and `--inspect` off, ASAR integrity on, load app only from ASAR, cookie encryption on.

**Your data**
- App account passwords are checked with PBKDF2-SHA-256 (600,000 rounds), and the account file is encrypted with AES-GCM-256. Passwords need 12 characters, and repeated wrong tries lock the account for a while.
- Text written to the sheet is cleaned so it can't run as a formula (formula injection).
- Statement and Excel parsing runs in a separate worker, with size and page limits.
- Adding rows is never retried after a network or server error, so a row can't be added twice.

**Self-assessment summary**

An earlier review of this app against OWASP ASVS 5.0, the OWASP Top 10 (2021), ISO 27001 Annex A, the NIST Cybersecurity Framework and India's DPDP Act found and fixed 8 issues. PCI DSS and SOC 2 don't apply, because the app stores no card data and runs no service. This is a self-assessment, **not** a certification or an independent audit.

**Known limits**
- The installer and app are not code-signed yet (see below).
- Anyone who can sign in to your Windows account can open the app while you are signed in to Google. Use a Windows password and lock your screen.
- The Google client secret of a desktop app ships inside the app, so anyone who has the installer can read it. Google's own guidance for installed apps treats it as not secret. PKCE, the loopback redirect and each user's own consent protect the sign-in, and the client can only reach files that each signed-in user's own copy of the app created. It is kept out of the repository and passed to the build as GitHub secrets.

## Windows SmartScreen and antivirus

This installer is **not code-signed**, because signing needs a paid certificate. Unsigned installers are often flagged, so you may see:

- **SmartScreen:** "Windows protected your PC". Choose **More info**, then **Run anyway**.
- **Antivirus (for example Bitdefender):** a warning or quarantine based on the file's reputation, not on anything the app does.

The build avoids what usually triggers these false positives: no packers or obfuscation, no self-updater that downloads code, no admin rights, no services or drivers, a per-user install, and full version and publisher information in both files. That lowers the risk but cannot guarantee that every antivirus accepts an unsigned file.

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
| Storage | Google Sheets API v4 and Google Drive API v3 |
| Excel and PDF reading | [ExcelJS](https://github.com/exceljs/exceljs) 4.4 and [PDF.js](https://mozilla.github.io/pdf.js/) 3.11 in a worker |
| Font | [Onest](https://fonts.google.com/specimen/Onest), bundled |
| Tests | Node's built-in test runner, plus an Electron smoke test with a fake Google |

## Project layout

```
app/                 the interface (index.html, app.js, parser-worker.js); app/vendor is filled by the build
src/main.js          Electron main process: window, app:// scheme, security settings, IPC
src/preload.js       the small bridge the page may call
src/google.js        Google sign-in and the allow-listed Sheets and Drive operations
src/tracker-template.js  the tabs, formulas and formatting of a new tracker sheet
build/               icon, installer sidebar image and installer.nsi
scripts/             vendor copy, built-in sign-in client and installer build scripts
.github/workflows/   the Release workflow that builds and publishes the installer
test/unit/           unit tests (npm test)
test/smoke.js        end-to-end smoke test with sample data (npm run smoke)
config/              example of the Google client values (never real ones)
docs/screenshots/    screenshots with sample data
```

## Third-party licences

Finance Tracker bundles Electron (MIT), ExcelJS (MIT), PDF.js (Apache 2.0) and the Onest font (SIL Open Font License 1.1). Their licence files are copied into `app/vendor` at build time and ship inside the app.
