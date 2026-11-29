# Clara — Product Lead case, Payments Mexico

BillPay retention: what is actually happening, what it is worth, and where the squad
invests for two quarters.

Two deliverables live here:

| | What it is | Where |
|---|---|---|
| **Decision memo** | The diagnosis, the money, and the two-quarter bet | [`billpay-explained.html`](billpay-explained.html) |
| **App** | `company_review.csv` pipeline + the retention investigation tool | [`billpay-app/`](billpay-app/) |

The state submitted to Clara is tagged **`submitted`**. `main` may move after that.

---

## Running it

Node.js 20+. No packages, no network, no credentials.

```sh
git clone https://github.com/christoferarceg-source/clara-billpay-case
cd clara-billpay-case/billpay-app

# the eight case CSVs are not in this repo - they are Clara's to hand out
mkdir -p data && cp /path/to/packet/*.csv data/

node review.mjs          # writes output/company_review.csv + the two app pages
node --test              # 2 tests
```

To point at a folder the tool has never seen:

```sh
node review.mjs /path/to/data /path/to/output
```

Run with no `data/` folder and it tells you what to do instead of throwing a stack trace.

### Opening the two sites

Both are self-contained HTML. No server required — `open` them, or serve the folder.

```sh
open ../billpay-explained.html      # the memo
open output/index.html              # the app
```

They cross-link. From the memo header: **Retention investigation app ↗** and
**company_review.csv ↓**. From the app header: **Decision memo ↗** and
**Retention funnel ↗**.

Deep links work in both directions:

| Link | Opens |
|---|---|
| `billpay-explained.html#decision` | the memo tab |
| `billpay-explained.html#retention` | the walkthrough, scrolled to the funnel |
| `output/index.html?company=CMP-10041` | that account's review |

The memo uses these to make its evidence checkable: every interview it cites opens the
account it is about.

### Hosting the memo and the app separately

The default relative paths assume this repo layout. If the two live in different places,
each side resolves the other through one constant:

| File | Constant | Default |
|---|---|---|
| `billpay-explained.html` | `APP_BASE` | `billpay-app/output/` |
| `billpay-app/retention.html`, `operator.html` | `MEMO_URL` | `../../billpay-explained.html` |

Edit those, **or** pass the location once in the URL and the tab remembers it:

```
https://your-memo-host/billpay-explained.html?app=https://your-app-host/output/
https://your-app-host/output/index.html?memo=https://your-memo-host/billpay-explained.html
```

When one side has an override it passes its own address to the other, so a single link
wires up the round trip. Anything that is not `http`, `https` or `file` is rejected and
the authored relative path is used.

> `output/` is generated and git-ignored, so build it at the destination or publish the
> built folder separately.

---

## How the case was analysed

**The five columns are the spine, not a side quest.** `retention_state`,
`billpay_share_3m`, `not_auto_matched_share_3m` and `contribution_3m_mxn` are computed
straight from Annex 1 with the rule order applied literally, and every claim in the memo
is traced back to them. No model is in that path, so the numbers are reproducible.

**Decompose the dashboard before explaining it.** The dashboard calls 454 of 900 mature
companies inactive. Classifying them shows 90 had a bill due in fewer than two of
April–June, 30 had incomplete invoice coverage, and 94 had paid earlier in the window.
240 are genuine lapses. Roughly half of the reported churn is measurement.

**Validate the classifier against something it was not built from.** All twelve Annex 3
interviews land in the state the rules assign them — the lost SAT connection as
`INSUFFICIENT_DATA`, the construction and school cycles as `NOT_DUE`, the customer still
paying but linking by hand as `ACTIVE` with the highest unmatched share of the twelve.

**Find the natural experiment before running a new one.** The month-five retention cliff
appears in all four cohorts that received the FIN0_120 entry offer (68–75% penetration)
and in none of the thirteen cohorts before or after at the same tenure. Period 5 is days
120–149 — the first window after a 120-day offer expires.

**Price every option in one unit.** April–June contribution over settled BillPay volume
gives a 0.93% yield, so a percentage point of BillPay share on the MXN 647.9M paid outside
BillPay is worth about MXN 60k per quarter. Every Annex 7 option is costed in those points.

**Report the result that undercuts the thesis.** Comparing bulk users with and without
repeated auto-match gaps, BillPay share declines at similar rates. Matching friction is a
mechanism that can be described, not one that has been measured — which is the whole
argument for funding measurement first.

Assumptions and the limits of the packet are stated in the memo rather than buried:
survey response bias, the offer cohort being confounded with acquisition channel, matching
time existing only for consented companies, and due dates being partly inferred.

---

## How the app was built

Spec first, then code, with the acceptance test written before the feature.

Each surface started as a one-page product spec — problem and user story, numbered
requirements, explicit scope boundary, success measures, and a **demo acceptance test**
naming the exact company and payment to walk through. The spec is the contract; the build
is done when the acceptance test passes.

| Spec | Surface it defines |
|---|---|
| [`billpay-retention-product-spec.pdf`](billpay-retention-product-spec.pdf) | Dashboard → flagged accounts → company evidence → a suggested next step |
| [`billpay-customer-success-handoff-spec.pdf`](billpay-customer-success-handoff-spec.pdf) | Account review → the exact transfer → back, with the draft intact |

Two constraints held throughout:

- **The five columns never depend on a model.** AI was used freely for building and
  analysis; the deliverable is deterministic. `review.mjs` and `investigation.mjs` are
  plain data transforms over the CSVs.
- **One command, offline, on unseen data.** No dependencies to install, no network calls
  in the generated pages, and the pipeline runs against any folder with the same schema.

### Where the build diverged from the spec

The handoff spec routed the reviewer into a separate reconciliation page and back. The
build replaces that round trip with an inline invoice check on the transfer row.

The spec's stated goal was to review the exact payment and return to the account with the
draft intact. Not leaving the account achieves that with fewer steps and no state to
restore, so the round trip was removed rather than implemented. The separate page survives
as the **bulk reconciliation** surface, where batch import of invoice references, the
open-invoice browser and the audit trail live — work that genuinely needs its own screen.

The spec text still describes the original flow. It is kept as written so the change is
visible rather than tidied away.

---

## Layout

```
billpay-explained.html                        memo + case walkthrough + retention funnel
billpay-retention-product-spec.pdf            spec: retention investigation
billpay-customer-success-handoff-spec.pdf     spec: account → transfer handoff
billpay-app/
  review.mjs                                  pipeline: 8 CSVs → company_review.csv + pages
  investigation.mjs                           per-account evidence and suggested next step
  review.test.mjs                             rule order, boundaries, CSV edge cases
  retention.html                              template → output/index.html
  operator.html                               template → output/reconciliation.html
  inline-match.js, external-review.js         invoice check and external-payment review
  data/                                       the case packet (git-ignored)
  output/                                     generated (git-ignored)
```
