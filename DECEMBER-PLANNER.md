# December planner

The hosted homepage opens /december-2026. A local homepage keeps opening the independent preview via npm run preview:december. Private Desk remains local and separate.

## Review before publishing

The calendar is unlisted but visible to anyone with the URL. Google Sheets data requires a private setup link in each browser. The API targets only December Priorities. The existing Google service account has wider access, including the finance workbook. Configuring it in Vercel gives the hosting environment that same access. If that is unsuitable, keep this local or use a separate workbook and service account for the hosted planner.

Run the following from the website directory on the Mac that already has the Sheets connection.

```sh
node scripts/december-access.cjs setup
```

This creates private files in the Git-ignored .secrets directory. Keep the signing key private. Never commit or share the files. In the correct Vercel project, add these three Production environment variables before manually publishing. Copy each file's entire contents into the matching variable. Use the raw JSON for the Google credentials. On macOS, use the commands below individually, pasting after each one.

```sh
pbcopy < .secrets/DECEMBER_SIGNING_KEY
pbcopy < .secrets/DECEMBER_SPREADSHEET_ID
pbcopy < .secrets/DECEMBER_GOOGLE_CREDENTIALS_JSON
```

Clear the clipboard after entering the values. Keep the local .secrets/december-signing-key file for generating links. The three uppercase files are only needed for configuration.

## Manual publication

Use the planner-only patch from the chat on the original checkout at f71e783. Check that the index is empty first. If you have other staged changes, stop and review them before committing.

```sh
git diff --cached --quiet && git apply --cached /private/tmp/december-hosted.patch
git diff --cached --stat
```

After reviewing the staged files, commit and push manually.

```sh
git commit -m "Serve the December planner on the website with private browser access"
git push origin main
```

## Use on phone and laptop

After deployment, run this locally to create a private link.

```sh
node scripts/december-access.cjs link
```

Open the full URL in your preferred browser on each device. Anyone with this link can read and edit the planner if they open it within 15 minutes. The browser stays authorized for 30 days or until its cookie is cleared. To revoke all browsers, rotate the signing key locally and in production and republish. Keep the link out of chat and screenshots.

Use https://www.wyassine.com/ and tap the logo five times. Daily Planner should open https://www.wyassine.com/december-2026 and show Connected to Google Sheets. Verify in a separate private window that the ordinary URL shows the calendar without your lists. Avoid simultaneous edits on multiple devices. Refresh to see changes from another device.
