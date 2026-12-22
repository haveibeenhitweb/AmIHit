# Threat model

| Threat | Defence | What remains |
|---|---|---|
| Someone learns what a visitor follows | One feed for everyone, matching in the browser, no outside scripts, a browser test that inspects every request | GitHub sees IP addresses. Anyone using the same device can open the watchlist |
| The feed is altered after signing | ML-DSA-65 and Ed25519, both required, with keys and algorithms fixed in the code | Atom feeds for feed readers are not signed |
| An old feed is replayed | Rising number and 24-hour expiry inside the signed data | A first-time visitor can be shown a feed up to 24 hours old |
| A news source sends hostile content | Size, time and redirect limits, no XML entities, tags stripped, https links only, strict schema, text-only rendering, Content Security Policy, Trusted Types | A source can publish a false story. Labels and corrections limit the harm |
| A dependency is compromised | Exact versions, lockfile, no install scripts, actions pinned to commits, 7-day delay on updates | A bad package in the signing job could read the key |
| The key leaks | It is readable only by the signing job, on `main`. A next key is already built in | Alerts could be forged until keys are changed |
| The GitHub account is taken over | Two-step login and branch rules | The attacker controls the site and its keys. Signatures do not help here |
| A quantum computer breaks Ed25519 | ML-DSA-65 must also pass | GitHub controls the HTTPS connection. We make no post-quantum claim about it |
| A flaw in ML-DSA or its library | Ed25519 must also pass | `@noble/post-quantum` is not independently audited and does not promise constant-time signing. Signing runs on short-lived GitHub machines |
| The site is framed by another page | No sensitive action depends on a single click | GitHub Pages cannot send `frame-ancestors` |
