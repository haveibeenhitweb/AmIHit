# Decisions

- **No Web Push.** It needs a server that stores an address for each subscriber. Alerts appear while the site is open, and Atom feeds cover the rest.
- **Atom feeds are by country and sector only.** A feed per bank would reveal the reader's bank.
- **The headline decides who is affected.** Article descriptions name too many bystanders.
- **Banks and phone companies bring their home country with them; other companies do not.** A breach at a Swiss food company is not news about Switzerland.
- **CISA's exploited flaws are read from its GitHub copy.** It is the same catalogue and easier for GitHub Actions to reach.
- **SEC filings under Item 8.01 are not read yet.** Some companies report attacks there, but it means opening every filing. Item 1.05 only for now.
- **Indices match by name.** Following the FTSE 100 does not follow its 100 members, because no free, licensed list of members is available.
- **Severity never drops when reports are joined.** The highest rating wins, and the reasons are listed.
- **The live feed is the only store of history.** It is verified, extended and published again. If it fails its check, the run stops.
- **Password check** is the one feature that contacts another service, and only when the button is pressed.
- **Three answers, with narrow rules.** *Hit* means a named thing on the list was reported as attacked in the last 30 days. Countries, topics, older attacks, unconfirmed claims, scams that borrow a company's name and software flaws are a *near miss*. The answer describes reports, never the visitor's own account, and the page says so.
- **Out-of-date reports never say "You're good".** If the feed is old or fails its check, the site says it cannot tell yet.
- **Dark only.** The background and the colour of the answer are the design, and they need a near-black page.

## 25 December 2026: readable alerts

- Flaws from the CISA list are titled by what to do ("Update Mitel MiCollab: attackers are using 7 flaws"). Flaws in one product listed within three weeks are one item. Each CVE stays listed under Sources.
- A leak's country comes from the headline, then the opening sentence of the description, then the web address, then where the company is based. Flaws and scams get no country, because they reach everyone.
- Advice for a leak follows what was exposed. It only says to change a password when passwords leaked or the report does not say.
- Have I Been Pwned descriptions are quoted with credit, under CC BY 4.0. News articles are still never copied.
- Keywords match headlines only.
- Until the first real public key is pinned, publishing runs end quietly without deploying.
