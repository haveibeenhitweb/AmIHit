# Put it online

You need a free GitHub account and Node 22 or newer. Nothing here costs money.

1. **Make the repository public:** [Settings](https://github.com/haveibeenhitweb/AmIHit/settings), Danger Zone, Change visibility. GitHub Pages and unlimited scheduled runs are free only for public repositories.
2. **Push this code** to `main`. The first run fails until step 5 is done. Keep other websites off the `haveibeenhitweb` account: sites under one account share an address, so another site there could read this one's saved watchlists.
3. **Turn on Pages:** [Settings, Pages](https://github.com/haveibeenhitweb/AmIHit/settings/pages), Source: *GitHub Actions*.
4. **Make your own keys** on your own computer:
   ```
   git clone https://github.com/haveibeenhitweb/AmIHit.git
   cd AmIHit
   npm ci --ignore-scripts
   npm run keygen
   ```
   This replaces the preview keys in `trust/public-keys.json` and saves two private keys in `.keys/`, which git ignores.
5. **Store the current key:** [Settings, Environments](https://github.com/haveibeenhitweb/AmIHit/settings/environments), New environment, named `signing`. Under Deployment branches allow only `main`. Add a secret named `AIH_SIGNING_KEY` and paste in the whole file `keygen` printed as *Current private key*. Never paste it anywhere else.
6. **Back up both private key files** offline, for example on a USB stick, then delete `.keys/`.
7. **Commit** `trust/public-keys.json` and push. The site publishes itself. Check the Actions tab.
8. **Protect the account:** turn on two-step login, and in Settings, Rules add a rule that `main` cannot be force-pushed.

Optional: to add SEC company filings, create a mailbox for this project and add it under Settings, Secrets and variables, Actions, Variables as `SEC_CONTACT`. The SEC asks automated readers for a contact. Do not use your personal address.

## Check it worked

- The site says "Feed verified" and the *Preview build* bar is gone.
- Sources and status shows each source as Working.
- `npm run verify-feed -- https://haveibeenhitweb.github.io/AmIHit trust/public-keys.json` says pass twice.

## Look after it

- **Alerts stopped?** GitHub turns off schedules after 60 days without activity. Open Actions, *Publish alerts*, *Enable workflow*. The monthly summary is there to prevent this.
- **Change keys once a year:** put the backed-up files in `.keys/`, run `npm run keygen -- rotate`, store the new current key (its name is printed) as in step 5, then commit both files in `trust/`.
- **If a key may have leaked:** run `npm run keygen -- leaked`, store the new current key as in step 5 and commit. Then open Actions, *Publish alerts*, *Run workflow* and tick *start fresh*. Visitors see a failed check until their browser loads the new version of the site.
