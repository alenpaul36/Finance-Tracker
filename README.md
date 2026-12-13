# Finance Tracker

**A private money tracker for Windows.** Log spending, income, investments, credit cards and bank balances in ₹, $, € or AED. Your data stays on your computer, encrypted, and the app never goes online.

![Windows 10 and 11](https://img.shields.io/badge/Windows-10%20%7C%2011-0f8a7f) ![Works offline](https://img.shields.io/badge/works-offline-0f8a7f) ![Encrypted](https://img.shields.io/badge/data-AES--256%20encrypted-0f8a7f)

![Finance Tracker opening, the dashboard, adding an entry, switching to US dollars and changing themes](docs/demo.gif)

## What it does

- **Dashboard:** income, spending, savings rate and cash left for any month, with charts.
- **Statements in, accounts set up:** add a bank, debit card or credit card statement (PDF, Excel or CSV). The app works out the bank and account type, creates the account, sets its balance, and lets you check every line before it's added.
- **Budgets and card:** monthly limits per category, credit used, available credit and the due date.
- **Accounts:** up to five bank or cash accounts, with transfers between them kept out of spending.
- **Four currencies:** rupees, US dollars, euros and UAE dirhams, with rates you set.
- **Excel copy:** an up-to-date `.xlsx` with a dashboard and live formulas, in a folder you choose.
- **Light and dark mode**, five colour themes, and several separate trackers on one PC.

| Dashboard | Adding a statement |
| --- | --- |
| ![Dashboard](docs/screenshots/07-dashboard.png) | ![A bank statement ready to add, with its new account worked out](docs/screenshots/09-statement-review.png) |
| **Accounts and card** | **Dark mode** |
| ![Accounts](docs/screenshots/06-accounts.png) | ![Dark mode](docs/screenshots/12-dashboard-dark.png) |

<sub>The GIF and screenshots use made-up sample data.</sub>

## Install

1. Download `Finance Tracker Setup <version>.exe` from [Releases](../../releases).
2. Run it. If Windows says **Windows protected your PC**, choose **More info**, then **Run anyway**. The installer isn't code-signed yet, so SmartScreen or an antivirus may warn about it ([why](docs/TECHNICAL.md#windows-smartscreen-and-antivirus)).
3. It installs for your Windows account only, with no admin rights, and adds a Start menu folder.

## First start

1. Name your tracker and choose **Create my tracker**.
2. Save the **recovery key** it shows, away from this PC. You need it on a new computer or after reinstalling Windows.
3. Pick a folder for the backup and Excel copy (a Google Drive or OneDrive folder works well), or choose **Not now**.
4. Add a statement on the **Statements** page, or an account on the **Accounts** page, and start logging.

## Your data

- Everything is in one encrypted file on your PC (AES-256-GCM). Your Windows sign-in opens it, so there's no app password.
- The app makes no internet connections at all.
- Account, card, UPI and reference numbers are removed from statement text before anything is saved.
- **New computer:** install the app, choose **Restore from a backup**, pick the `.ftbackup` file and enter your recovery key.
- **Delete:** Settings can delete your statement history, one tracker, or everything.
- The Excel copy is **not** encrypted, so keep its folder private.

Lose both your Windows sign-in and the recovery key, and nobody can open the data, including you.

## Uninstall

Open **Start > Finance Tracker > Uninstall Finance Tracker**. It asks whether to delete your data too; the default keeps it. Your backup folder is never touched.

## More

[Technical notes](docs/TECHNICAL.md) cover how the data is stored, security, building from source, testing and the code layout.
