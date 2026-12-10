# Hisaab Book

A simple Android app for keeping income and expense records, made to replace the
family Excel sheet (Mumtaz tab). Everything is stored on the phone only.
There's no login and no server.

## What it does
- **Accounts** (one per person/purpose, like the blocks in the Excel sheet), each with an optional phone number and note.
- **Entries** with Date, Particulars, Bill No., Money In / Money Out, Note. Running balance like the Excel BALANCE column.
- Month-by-month view, search, newest/oldest first.
- Suggests earlier "Particulars" so repeat entries (Rent, Gulzar, Ammi…) are one tap.
- **Save to Excel**: one .xlsx file, one sheet per account, with real formulas; opens the share menu (WhatsApp, Drive…).
- **Open Excel file**: reads the old sheet layout (DATE | PARTICULARS | BILL NO. | INCOME | EXPENSES | BALANCE,
  several blocks per sheet, side by side, titles, tenant lists without headers, phone numbers),
  fixes day/month dates that Excel swapped, and lets you tick which accounts to bring in.
  A `=SUM` totals row ends a ledger; rows after it become a separate account ("… from Dec 2025").
  Password-locked files must be unlocked in Excel first.

## Run on your phone (Expo Go)
```
npm install
npx expo start
```
Scan the QR code with the Expo Go app (phone and PC on the same Wi-Fi).
To try importing, send `test-data/Mumtaz (unlocked).xlsx` to the phone and use **Excel & Backup → Choose Excel file**.

## Make the APK for WhatsApp
```
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview
```
Use a `preview` profile with `"android": { "buildType": "apk" }` in `eas.json` (EAS asks to create it the first time).

## Tests (parser / export)
```
node scripts/test-parse.mjs "path/to/file.xlsx" [SheetName]
node scripts/test-roundtrip.mjs "in.xlsx" "out.xlsx"
```
