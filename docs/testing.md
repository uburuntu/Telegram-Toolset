# Browser testing

## Automated checks

The Playwright suites use isolated browser contexts and synthetic accounts. They need no Telegram
API ID, API hash, phone, code, password, session string or bot token. Run these commands with
the repository's Node and npm versions from [the README](../README.md#run-locally).

```sh
npm ci
npx playwright install --with-deps chromium firefox webkit
npm run test:e2e
npm run build
npm run test:e2e:dist
```

Use the injected Telegram mock for MTProto flows and intercept Bot API requests. Keep scans, sends,
deletions, exports and subscription changes on test fixtures. The ordinary runner can record traces
or screenshots on failure. Never point it at a signed-in browser or import a real storage state.

## Optional live sign-in and restore

Use this only when the account owner explicitly wants a live check and trusts the checkout and
machine. A successful login creates a real authorization in Telegram. Choose a dedicated test
account with no sensitive content. To check that the page opens without signing in, run
`npm run test:e2e:live -- --dry-run`. This headless check blocks external requests and stops
at the login dialog.

1. Install dependencies and Chromium as above. From an interactive terminal with a graphical
   desktop run `npm run test:e2e:live`. Keep CI and debug logging off. The command builds the
   app, starts a loopback-only preview on port 4174 and opens a fresh Chromium context.
2. The account owner enters the app ID and API hash from [my.telegram.org](https://my.telegram.org),
   phone number, Telegram login code and optional two-step verification password directly into
   Toolset. The terminal takes only a blank Enter. Close the browser to cancel.
3. After Backups appears, press Enter in the terminal. The check verifies the active user session,
   reloads once and waits up to a minute for Telegram session restoration. It checks the route and
   a readiness flag. It never opens a chat, downloads a backup or triggers a message operation.
   Normal account activation may fetch your profile and avatar.
4. The command closes the temporary browser and server. **Revoke the new session in Telegram
   Settings → Devices** on your trusted device, including after a failed check. Closing a browser
   or removing an account locally does not revoke a server authorization.

The script saves no screenshots, video, traces or storage-state files. A browser process still
handles the session while it is open. Use a trusted OS account and avoid screen sharing or recording
during login. If Telegram blocks the sign-in or requests a wait, stop and follow Telegram's guidance.

## Working with an agent

For a supervised check, have the agent start the command in a terminal with a TTY on the shared
desktop. The owner takes control for login. The agent must pause input, observation, snapshots
and logging during that handoff. The owner returns control and confirms readiness before the agent
presses Enter. A preview opened on another device uses a separate browser profile and cannot
sign in the temporary test window. Share only a pass/fail result or a redacted symptom.

Do not put Telegram credentials in chat, shell arguments, repository secrets, environment variables
or `.env` files for this workflow. The app has no Telegram credential environment inputs.
`VITE_*` variables referenced by frontend code become readable in the browser bundle.
Use the mock suites for unattended runs. Any further live read requires a specific agreed scope.
