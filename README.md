# Deadline Desk

A Forge app that exposes Brazilian court deadline rules as **MCP tools** (`rovo:mcp`), so Rovo agents and any MCP client (Claude, ChatGPT, IDEs) can compute a legal due date and audit a legal team's Jira project without guessing.

Built for Codegeist 2026, category **Apps for Specialized Industries** (legal), bonus **Best app with Atlassian MCP**.

## Why

In Brazil a missed procedural deadline loses the case. An audit that stops after the first hundred labeled issues used to report a clean project while an overdue issue sat on the next page. That search is now followed to the last page, and an unfinished read returns an error instead of a verdict. The count is not calendar math: only business days count (CPC art. 219), the start day is excluded (art. 224), national movable holidays move every year (Carnaval, Good Friday, Corpus Christi), the Dec 20 - Jan 20 recess suspends the count (art. 220) while the gazette still publishes from Jan 7 on (Resolução CNJ 244/2016, arts. 2-3: an act made available on Jan 8 is published on the next court day and its term starts Jan 21, not one day later), an act in the electronic gazette is only "published" the business day after it appears (Lei 11.419/2006, art. 4), and public entities get double the term (arts. 180, 183, 186, 229). LLMs get this wrong with confidence. This app makes the rule a deterministic tool and lets the model only explain the result.

**December 19 fix, the last evening of a term:** a lawyer opening the audit at 21:30 in Brasilia on the due date saw `OVERDUE`, because "today" was the UTC date, with two and a half hours still left to file (CPC art. 213: electronic filing is on time until 24:00 of the last day, on the court's clock). The audit now uses Brasilia time. `test/court-day.test.js` covers 21:30, 23:59 and midnight; the first two failed before the fix. Limit: courts in states one or two hours behind Brasilia turn overdue that much early.

## Tools

| Tool | Input | Output |
|---|---|---|
| `compute-deadline` | `startDate` (YYYY-MM-DD), `days`, `djeAvailability?`, `doubled?`, `federal?` | `dueDate`, `firstDay`, `publication`, every skipped day with its legal reason |
| `audit-deadlines` | `projectKey` | for each issue labeled `prazo<N>` + `intimacao-YYYY-MM-DD` (optional `dje`, `dobro`, `jf`): `OK`, `DUE_DATE_TOO_LATE`, `MISSING_DUE_DATE`, `DUE_DATE_EARLY`, `OVERDUE` or `INCOMPLETE`, Jira due date vs legal due date. The search is followed to the last page. If a later page fails, or another page remains after 1,000 issues, the tool returns an error and no row list. |

`federal` (label `jf`) adds the Justiça Federal closures of Lei 5.010/1966 art. 62: Holy Week Wednesday and Thursday, Aug 11, Nov 1 and Dec 8.

Example: intimation on Thu 2026-10-29, 15 business days → first day 2026-10-30, due **2026-11-23** (skips Finados 11/02, weekends and Consciência Negra 11/20).

## Project page (for teams without Rovo)

Every Jira project gets a **Deadline Desk** page in its sidebar (UI Kit `jira:projectPage`): one row per deadline issue, worst first, with a status lozenge (Overdue, Jira date too late, No due date, Missing labels, Jira date early, OK), the term as the law reads it (business days, doubled, DJe, federal court), the Jira due date next to the legal due date with the days left or overdue, and the smallest fix. Its resolver calls the same `audit-deadlines` function as the MCP tool, so the page and the agent cannot disagree (`src/view.js`, covered by `test/view.test.js`).

## Install

Open the [installation link](https://developer.atlassian.com/console/install/70055465-241f-4a2a-ac0d-dd864dea7178?signature=AYABeI5gab3gzOsH%2Bk0xnVVhJ0QAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBPzDnOKXLfF4ePUZ3YE%2FWuAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDGLSJRxYtM6N59U2lwIBEIA7TDGO92gGfUw9TJ76nlEbKUXQXLeA2pVLKG8RhlCuHTdf3Wj%2BzcYr1KE3yg3BQB8sZ90bKL1Afb9YZJ0AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgF8D518p0NAvEBWAJ923p1HAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMzoW8NyV4tB8cfHoWAgEQgDuEgo9w%2F%2F6deWP7xVW%2BBupR0%2FWug%2F0lBklqxYQ6REeWCCwaZCiYKobsGxx72K%2FUU1G57l4onKxy70CnwgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAS3eZbCZF6gMwW5cxQCZcFAAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwEPvUwj1JT6HLa8CACARCAO54RPgBO9lGBbeDS8si%2F2nu7MoHJO7LibHg1Mhf6SMOdKjVjbxFXVZe7AecpiplGk9EgBjxcPu3OXDncAgAAAAAMAAAQAAAAAAAAAAAAAAAAAGSw5qnvqAoTHk57M%2BZgbRr%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJLAyWSan2fyvTPfScN3w%2Bcs5C%2FRF2Ba0x1IzQkW3kfyjlL7Bnq%2F6GpPBS3vWkbyGRo7i5LUSG0SXbm3IesSP1jqOo%3D&product=jira) and install Deadline Desk on a Jira Cloud site (production, Runs on Atlassian). Label issues `prazo15` + `intimacao-2026-10-29` (optional `dje`, `dobro`) and ask Rovo, or any MCP client, to audit the project.

## Connect

MCP endpoint: `https://mcp.atlassian.com/forge/70055465-241f-4a2a-ac0d-dd864dea7178`. A site admin enables external exposure in Atlassian Administration > Apps > Sites > your site > Connected apps.

### Use the MCP tools in a Rovo agent (no code)

1. Rovo Studio > Tools > Connected apps > **deadline-desk**: both tools are listed (Audit deadlines in a Jira project, Compute a Brazilian court deadline).
2. Create an agent with only these two tools and a read-only instruction ("never compute a date yourself, always call the tool; never state a date, key or status that is not in the result").
3. Ask: `Audit the deadlines in project LEG`.

On our test site the agent invokes `Audit deadlines in a Jira project` and answers from the tool result: 3 OK, 1 MISSING_DUE_DATE (LEG-6), 1 DUE_DATE_TOO_LATE (LEG-2, Jira 2026-11-30 vs legal 2026-11-27), 2 DUE_DATE_EARLY (LEG-4, LEG-5), 1 INCOMPLETE (LEG-8), each with the smallest fix.

![Rovo Studio agent auditing LEG with the Deadline Desk MCP tool](docs/rovo-studio-audit-leg.png)

## Checked against the STJ's own decisions

The Superior Tribunal de Justiça publishes the full text of its decisions as open data ([Íntegras de decisões, Diário da Justiça](https://dadosabertos.web.stj.jus.br/dataset/integras-de-decisoes-terminativas-e-acordaos-do-diario-da-justica)). `scripts/stj-sample.mjs` reads the 40 most recent daily files (97,194 decisions published Oct 1 - Dec 9, 2026), keeps civil decisions on timeliness where the court wrote the intimation or DJe date, the term in business days and the last day of the term in the same passage (criminal terms, which run in calendar days, are left out), and runs `computeDeadline` on each. Result in `docs/stj-sample.json`, every row with the quoted passage and the decision id:

- **33 decisions, 20 exact matches** of the due date the STJ stated, including all 4 that cross the Dec 20 - Jan 20 recess (e.g. intimation on 2026-01-07, term from Jan 21, due 2026-02-10) and Consciência Negra (intimation 2025-11-07, due 2025-12-01).
- **4 where our date is earlier** than the court's. In 2 the origin court was closed on days only a state calendar knows (the decision names them, e.g. TJMG suspended Feb 16-18, 2026); passing those days as `extraClosures` gives the court's date, and an earlier date is the safe side. The other 2 are passages our extractor misread.
- **9 where our date is later.** 5 by one business day: in 3 the STJ counted Corpus Christi 2025 or Carnaval 2026 as working days because the party had not proved the local closure (CPC art. 1.003 §6), in 1 it started the count on the DJe publication day, and 1 gives no reason in the text. Corpus Christi and Carnaval appear in our `skipped` list with their reason, so the lawyer sees which day the court may not accept. The other 4 are passages our extractor misread (a different term or a start date that is not the intimation).

Three of the matched cases are pinned in `test/deadline.test.js`. To re-run: download the daily zip files from the link above, unzip into one folder, `node scripts/stj-sample.mjs <folder>`.

## Demo video

[Deadline Desk running live in Jira, 2:00](https://youtu.be/04N4DOFwLF8): screen recording of the Forge app on the demo site, issue LEG-9, the project page audit, then the Deadline Desk Rovo agent auditing project LEG live (file: `video/live3/demo-live-full.mp4`; recording `video/live3/raw.mp4`, narration `video/live3/narration.txt`). Page-only cut, [0:57](https://youtu.be/HFfqzPOJoCc). Earlier walkthrough, [2:34](https://youtu.be/2X5Co6pk_dU): live audit of project LEG, the Rovo agent calling the MCP tool, and the test suite (file: `docs/demo.mp4`, built by `video/make.py` from live Jira data).

## Develop

```
npm install
npm test            # rules are pure and covered by node:test
forge deploy -e development
forge install --site <site>.atlassian.net --product jira
```

Scope: `read:jira-work` only. No data leaves Atlassian.

## Status

Working rules + tests. Production v2.0.0 (Runs on Atlassian), shared by public installation link. Demo project LEG (9 real-shaped deadlines; LEG-9 is the recess case: DJe on Jan 8, published Jan 11, term from Jan 21, legal due date 2027-02-12 where counting Jan 7 - 20 as closed for publication gives Feb 15, `npm run seed`/`scripts/seed-demo.mjs`) on the test site: live audit returns OK, DUE_DATE_TOO_LATE, DUE_DATE_EARLY, MISSING_DUE_DATE and INCOMPLETE. Rovo Studio agent built on the two MCP tools answers the LEG audit from the tool result (docs/rovo-studio-audit-leg.png). Demo video (live screen recording in Jira, page + Rovo agent) https://youtu.be/04N4DOFwLF8. Justiça Federal closures (Lei 5.010/1966) via `federal`/`jf`. Project page with the same audit for every project (UI Kit). Submitted to Codegeist 2026. Next: state holidays per court.

MIT license.
