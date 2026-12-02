# Billpay SPEI, Payments Mexico

**The dashboard says BillPay retention falls at month five and half of our older customers
are inactive. Most of that is not churn, and the part that is, is not about price.**

---

## Open the two deliverables

| | | |
|---|---|---|
| 📄 **Decision memo** | What is happening, what it is worth, and the two-quarter bet | **[One-page memo (PDF)](decision-memo.pdf) · [Web version](decision-memo.html) · [Detailed analysis](billpay-explained.html)** |
| 🔎 **Retention app** | The tool a CS or Product reviewer uses to work a flagged account | **[Open the app →](https://christoferarceg-source.github.io/clara-billpay-case/billpay-app/output/index.html)** |

They link to each other, so you can start from either one.

Served by GitHub Pages from this repository, so anyone with the link can open them — no
sign-in, no install. Everything runs in the browser; nothing is sent anywhere.

### A five-minute tour

**In the memo**, the *Case walkthrough* tab explains how BillPay works and why one
"inactive" label hides three different customer stories, then shows how often each one
actually occurs. The *Decision memo* tab is the answer: the diagnosis, the money, what we
fund and what we do not.

While you are there, click any of the interviews named in *What is happening* — **E12**,
**E10**, **E11**, **E06**. Each one opens that customer's account in the app, so you can
check the claim rather than take it.

**In the app**, set *Companies to include* and press **Inactive companies**. Pick an
account to see its bills, where they were actually paid, whether we still have invoice
coverage, and the next step the evidence supports. [CMP-10041](https://christoferarceg-source.github.io/clara-billpay-case/billpay-app/output/index.html?company=CMP-10041)
is the worked example: 18 bills paid outside BillPay and three settled bulk transfers
still without an invoice link.

Every export works from the hosted site: the account outcomes, the proposed invoice links
and the audit history all download as CSV. The five-column deliverable is there too —
[`company_review.csv`](https://christoferarceg-source.github.io/clara-billpay-case/billpay-app/output/company_review.csv).

---

## The answer, in brief

**Three findings.**

1. **The month-five cliff is our own entry offer expiring at day 120.** It shows up in all
   four cohorts that received FIN0_120 and in none of the thirteen before or after it at
   the same tenure. January 2026 — the first cohort after Finance paused the offer — holds
   84.4% where December sits at 47.7%.
2. **The dashboard overstates churn by 89%.** Of 454 companies flagged, 90 had almost
   nothing due, 30 had broken invoice coverage, 94 were still paying. 240 are real.
3. **What is left is share of wallet, not retention.** Our 540 active companies paid
   MXN 238.8M of last quarter's bills outside BillPay, at a 73.7% median share. The
   240 lapsed are at 0.3% — abandonment, not decay.

**What we are not losing to.** 99.2% of revenue is the financing fee: MXN 10.43M
against MXN 0.08M of SPEI fees. On an average payment of MXN 94,354 the MXN 9 is 0.01% of
the amount. The offer cohort averages MXN 3,241 of lifetime contribution against
MXN 10,667 forgiven each.

**The bet.** Option F, measurement and a retention experiment — MXN 264k, 8 of 36
engineer-weeks in Q1. The one thing the packet cannot answer is whether matching friction
*causes* the switch: share declines at similar rates with and without repeated match gaps.
That is what the experiment buys, before committing 24–32 engineer-weeks to a build.

Full reasoning, the cost comparison against the collections pilot, and the triggers that
would change course are in the memo.

---

## Who the app is for

| Role | What they do with it | What it saves |
|---|---|---|
| **Customer Success** | Open a flagged account, see the evidence, record what the customer confirms | No longer guessing why an account went quiet before calling |
| **Product** | Recruit accounts for the pilot on matching evidence rather than on a hunch | A treatment group chosen from data |
| **Finance** | Read contribution per account against the cost of the intervention | The same measure on both sides of the decision |

The core move is that it never shows a number without the evidence underneath it. Every
suggested next step names what it is based on, and says so plainly when the evidence is
inconclusive rather than inventing a recommendation.

---

## How the case was analysed

**The five required columns are the analytical spine, not a side task.** `retention_state`,
`billpay_share_3m`, `not_auto_matched_share_3m` and `contribution_3m_mxn` come straight
from Annex 1 with the rule order applied literally, and every claim above traces back to
them. No model sits in that path, so the numbers reproduce.

**Decompose the dashboard before trying to explain it.** 454 flagged becomes 90 + 30 + 94 +
240 once each company is classified. Half the reported churn turned out to be measurement.

**Validate the classifier against something it was not built from.** All twelve customer
interviews land in the state the rules assign them — the lost SAT connection as
`INSUFFICIENT_DATA`, the construction and school cycles as `NOT_DUE`, the customer still
paying but linking by hand as `ACTIVE` with the highest unmatched share of the twelve.

**Look for the natural experiment before proposing a new one.** The offer cohorts against
the non-offer cohorts at identical tenure is a cleaner comparison than anything we could
have designed, and it was already in `dashboard_snapshot.csv`.

**Put every option in one unit.** A 0.93% contribution yield on settled volume means a
percentage point of BillPay share on the MXN 647.9M paid outside BillPay is worth about
MXN 60k per quarter. Every Annex 7 option is priced in those points, including the
collections pilot.

**Publish the result that weakens the argument.** Match-gap frequency does not separate
declining customers. That is in the memo, up front, because it is the reason the
recommendation is to measure rather than to build.

Where the packet cannot answer something — survey response bias, the offer cohort being
confounded with acquisition channel, matching time existing only for consented customers,
due dates partly inferred — the memo says so instead of working around it.

---

## How the app was built

**Spec first, acceptance test before the feature.** Each surface began as a one-page
product spec: problem and user story, numbered requirements, an explicit scope boundary,
success measures, and a demo acceptance test naming the exact company and payment to walk
through. The spec is the contract and the build is finished when its acceptance test
passes — which also makes the specs reviewable on their own, before any code exists.

| Spec | What it defines |
|---|---|
| [Retention investigation](billpay-retention-product-spec.pdf) | Dashboard → flagged accounts → company evidence → a suggested next step |
| [Customer Success handoff](billpay-customer-success-handoff-spec.pdf) | Account review → the exact transfer → back, with the draft intact |

Two constraints held throughout. **The five columns never depend on a model** — AI was used
freely for building and analysis, but the deliverable is deterministic. And **one command,
offline, on data it has not seen** — no dependencies, no network calls, any folder with the
same schema.

### Where the build diverged from the spec

The handoff spec routed the reviewer into a separate reconciliation page and back. The
build replaces that round trip with an inline invoice check on the transfer row.

The spec's goal was to review the exact payment and return with the draft intact. Not
leaving the account achieves that with fewer steps and no state to restore, so the round
trip was dropped rather than implemented. The separate page survives as the **bulk
reconciliation** surface, where batch import, the open-invoice browser and the audit trail
live — work that genuinely needs its own screen. The spec text still describes the original
flow, kept as written so the change is visible rather than tidied away.

---

## Running it yourself

Node.js 20+. No packages, no network, no credentials.

```sh
git clone https://github.com/christoferarceg-source/clara-billpay-case
cd clara-billpay-case/billpay-app

# the eight case CSVs are not in this repo — they are Clara's to hand out
mkdir -p data && cp /path/to/packet/*.csv data/

node review.mjs        # writes output/company_review.csv and the app pages
node --test            # 2 tests
```

Against a folder it has never seen:

```sh
node review.mjs /path/to/data /path/to/output
```

Then open `../billpay-explained.html` and `output/index.html`. Run it with no `data/`
folder and it tells you what to do rather than throwing a stack trace.

### How the site is published

GitHub Pages serves this repository from `main` at the root, so the published layout and
the repository layout are the same one. The memo and the app find each other by the plain
relative paths they already use — no deploy-specific URLs anywhere in the source.

```
/                                        -> opens the memo
/billpay-explained.html                  the memo
/billpay-app/output/index.html           the app
/billpay-app/output/company_review.csv   the five-column deliverable
```

`billpay-app/output/` is committed for this reason. After changing anything in
`retention.html`, `operator.html` or the pipeline, rebuild and push:

```sh
cd billpay-app && node review.mjs && cd ..
git add billpay-app/output && git commit -m "Rebuild site" && git push
```

If you ever host the two pages in **different** places, each side can resolve the other
through one constant — `APP_BASE` in `billpay-explained.html`, `MEMO_URL` in
`retention.html` and `operator.html`. Either edit them, or pass the address once in the
URL and the tab remembers it:

```
.../billpay-explained.html?app=https://your-app-host/output/
.../output/index.html?memo=https://your-memo-host/billpay-explained.html
```

The side holding an override passes its own address to the other, so one link wires up the
round trip. Anything that is not `http`, `https` or `file` is rejected in favour of the
relative default.

---

## Layout

```
billpay-explained.html                       memo, case walkthrough, retention funnel
billpay-retention-product-spec.pdf           spec: retention investigation
billpay-customer-success-handoff-spec.pdf    spec: account → transfer handoff
billpay-app/
  review.mjs                                 8 CSVs → company_review.csv + the app pages
  investigation.mjs                          per-account evidence and suggested next step
  review.test.mjs                            rule order, boundaries, CSV edge cases
  retention.html                             template → output/index.html
  operator.html                              template → output/reconciliation.html
  inline-match.js, external-review.js        invoice check, external-payment review
  data/                                      the case packet (git-ignored)
  output/                                    generated (git-ignored)
```

The state submitted to Clara is tagged **`submitted`**. `main` may move after that.
