# BillPay reconciliation pilot

Requires Node.js 20+. Run from this directory with the eight case CSVs in `data/`.

```sh
node review.mjs
```

For another packet with the same schema, run `node review.mjs /path/to/data /path/to/output`. This writes the five-column `company_review.csv` and two self-contained HTML pages. Open `index.html` for the retention investigation. Click the inactivity count to open the matching population, then choose an account and review the timeline and suggested next step. The manufacturer demo uses CMP-10041, which has 18 bills paid elsewhere and two earlier bulk transfers with no invoice link in this packet. The separate `reconciliation.html` demonstrates the assisted pilot. Run tests with `node --test`. No packages, credentials or internet access are required.

## Operator flow

1. Select a company and a settled bulk transfer. The default queue flags transfers created April–June with zero allocation rows. Choose All periods to browse earlier unlinked transfers or open a company directly from the retention dashboard. It counts already manually linked payments separately.
2. Check an invoice reference supplied at upload, or replay Provider A next-day evidence. The supplied data omits UUIDs and provider detail, so the replay takes the case obligation ID. For example, select `CMP-10056`, transfer `PAY-003351`, and enter `OBL-006231`. This demonstrates the path using packet records. Confirm the reference and supplier against authoritative detail before using it operationally.
3. Review the company, amount, invoice date and supplier evidence. An already linked invoice, an invoice with a recorded settlement, a different company or amount, and duplicate approvals are blocked. Partial payments and multi-invoice bundles go to manual review.
4. Approve and export the proposed link CSV. Approved links persist in browser storage for this packet. Review or undo them in the export section, and export the current links or the timestamped audit history. Browser storage is local to this browser. The case source files stay intact.

The proposal uses case obligation IDs as stand-ins for invoice UUIDs. A live release needs a validated UUID field, authenticated Provider A detail ingestion with durable deduplication, and an allocation-only write path. The case dataset cannot establish whether a particular candidate link is correct.

## Pilot decision

Assign treatment and comparison customers separately for proactive retention and win-back. Compare manual-link rate and measurable AP time first, then eligible BillPay share and incremental contribution. Monitor rejected transfers and duplicate or incorrect links. Check matching-time coverage before comparing customers. If better matching leaves payment share flat, review the buying decision before funding broader matching automation.

The five review columns are deterministic. The code uses the Annex 1 rule order and date windows, includes allocations in the packet cut, counts AUTO by payment, and uses recorded contribution. Matching sessions and dashboard snapshots are read and do not feed the prescribed five columns.

To replay a batch, use **Load invoice references from a CSV** and select the evidence source. The CSV accepts `payment_id,invoice_reference`; for example, `PAY-003351,OBL-006231`. The form fills in the imported reference when you select the transfer. Review and approve each eligible proposal on its own.

## Customer Success account review

Open **Inactive companies** and optionally filter for recurring bills paid elsewhere with complete invoice coverage. Select an account to see the observations, a question for the customer, and a suggested next step. Open the underlying evidence from the review card. Record what the customer confirms and flag a confirmed reconciliation issue for pilot consideration if appropriate. The latest outcome per account is saved in the current browser for the case packet. Export customer outcomes as CSV for Product.

Evaluate the tool with median review-preparation time and the share of reviewed accounts with an evidence-backed action. Evaluate the pilot separately with changes in eligible supplier spend routed through BillPay and incremental contribution against a comparison group.

### External payments
The account review lists April–June invoices already recorded as paid outside BillPay. Download the invoice list, ask the customer to verify the values and supply the external transfer references, and upload the completed file. The case review checks one-to-one matches by invoice, supplier, amount, currency and recorded payment date. Confirm a supported record to save it locally or export confirmed references. Split payments, date discrepancies and uncertain records stay open for review. Case records omit actual external transfer references.
