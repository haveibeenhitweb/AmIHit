# Am I Hit?

Cyber attack alerts for the places, banks and accounts you choose. It runs on GitHub Pages and GitHub Actions, costs nothing, and never learns what its visitors follow.

- **Everyone downloads the same feed.** Matching happens in the browser.
- **Every feed has two signatures**, ML-DSA-65 (post-quantum, FIPS 204) and Ed25519. The browser needs both.
- **Every alert links to its source** and says whether it is official, reported or only claimed.

To put it online, follow [SETUP.md](SETUP.md).

## Check the feed yourself

You can confirm from your own computer that the live alerts were signed by us and not altered. You need Git and Node 22 or newer.

```
git clone https://github.com/haveibeenhitweb/AmIHit.git
cd AmIHit
npm ci --ignore-scripts
npm run verify-feed -- https://haveibeenhitweb.github.io/AmIHit trust/public-keys.json
```

Both signatures should pass. The public keys the site trusts are in [trust/public-keys.json](trust/public-keys.json). They are meant to be seen. The matching secret key is never in this repository.

## Work on it

```
npm ci --ignore-scripts
npm run keygen -- --preview --force   # throwaway keys for your computer; do not commit the changed trust/public-keys.json
npm run collect                       # reads the real sources into out/collected.json
npm run build && npx tsx e2e/fixture.ts
npm test
npm run test:browser
npx vite preview --outDir out/e2e     # test headlines, not live news
```

| Folder | What it holds |
|---|---|
| `registry/` | Everything people can follow, plus `corrections.json` |
| `pipeline/` | Collecting, matching, scoring and signing |
| `src/shared/` | Schema, signature checks and matching, used by both sides |
| `src/app/` | The site |

**Fix a wrong alert:** add `{ "match": "<source link>", "status": "withdrawn", "note": "Why" }` to `registry/corrections.json`. Use `corrected` to keep it visible with a note.

**Add a bank or company:** add a line to the right file in `registry/`. If its name is also an ordinary word, add `needs`: words that must also appear in the headline. Then add a tricky headline to `tests/headlines.ts`.

See also [DECISIONS.md](DECISIONS.md), [SOURCES.md](SOURCES.md), [SECURITY.md](SECURITY.md) and [THREAT-MODEL.md](THREAT-MODEL.md).
