const start = '2026-06-06';
const end = '2026-07-06';
const months = ['2026-04', '2026-05', '2026-06'];

function index(rows, key) {
  const groups = new Map();
  for (const row of rows) {
    const id = row[key];
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(row);
  }
  return groups;
}

export function investigation(tables, review) {
  const payments = index(tables.payments.filter(row => row.created_at < end), 'company_id');
  const obligations = index(tables.obligations, 'company_id');
  const periods = index(tables.data_coverage, 'company_id');
  const links = index(tables.payment_allocations, 'payment_id');
  const summary = new Map(review.map(row => [row[0], row]));
  const accounts = [];
  for (const company of tables.companies) {
    const id = company.company_id;
    const attempts = payments.get(id) ?? [];
    const inactive = !attempts.some(row => row.status === 'SETTLED' && row.created_at >= start);
    const bills = obligations.get(id) ?? [];
    const coverage = periods.get(id) ?? [];
    const invoiceLink = payment => {
      const allocations = links.get(payment.payment_id) ?? [];
      if (!allocations.length) return 'No invoice link';
      return allocations.some(row => row.method === 'MANUAL') ? 'Linked manually' : 'Linked automatically';
    };
    const timeline = months.map((month, index) => {
      const days = new Date(Date.UTC(2026, 4 + index, 0)).getUTCDate();
      const gaps = [];
      for (let day = 1; day <= days; day++) {
        const date = month + '-' + String(day).padStart(2, '0');
        if (coverage.some(row => row.period_start <= date && date <= row.period_end && row.status === 'COMPLETE')) continue;
        const reported = coverage.find(row => row.period_start <= date && date <= row.period_end);
        gaps.push([date, reported?.status ?? 'NO_RECORDED_COVERAGE', reported?.reason ?? '']);
      }
      const due = bills.filter(row => row.due_at.startsWith(month));
      const payments = attempts.filter(row => row.created_at.startsWith(month));
      const settled = payments.filter(row => row.status === 'SETTLED');
      const count = channel => due.filter(row => row.settled_channel === channel).length;
      return {month, days, gaps, due:due.length, billpay:count('BILLPAY'), outside:count('OUTSIDE'),
        unknown:count('UNKNOWN'), unrecorded:due.filter(row => !row.settled_at).length,
        rejected:payments.filter(row => row.status === 'REJECTED').length, settled:settled.length,
        missing:settled.filter(row => invoiceLink(row) === 'No invoice link').length,
        manual:settled.filter(row => invoiceLink(row) === 'Linked manually').length};
    });
    const friction = attempts.filter(row => row.status === 'SETTLED' &&
      ['BULK_FILE','BULK_FILE_V2'].includes(row.origin) && invoiceLink(row) !== 'Linked automatically')
      .map(row => [row.payment_id,row.created_at,row.provider,invoiceLink(row),row.amount_mxn])
      .sort((a,b) => b[1].localeCompare(a[1]));
    const outside = timeline.reduce((sum,row) => sum + row.outside,0);
    const recurring = timeline.filter(row => row.due > 0).length;
    const nextDue = bills.map(row => row.due_at).filter(date => date >= end).sort()[0];
    let suggestion = ['Gather more evidence', 'Check the customer’s payment channel and supplier schedule before choosing an intervention.'];
    if (timeline.some(row => row.gaps.length)) suggestion = ['Check the invoice connection', 'At least one day in April–June lacks complete invoice coverage. Confirm the connection and recover missing bills before estimating payment demand.'];
    else if (recurring < 2 && (nextDue || bills.some(row => row.obligation_type === 'GOV_RCV_INFONAVIT'))) suggestion = ['Revisit at the next bill', nextDue ? 'The next recorded bill is due ' + nextDue + '. Check whether the customer uses BillPay then.' : 'The history includes scheduled government contributions. Confirm the next due date before following up.'];
    else if (recurring >= 2 && outside && friction.length) suggestion = ['Investigate reconciliation', outside + ' bills were paid outside BillPay and ' + friction.length + ' earlier settled bulk payments needed a manual link or still lack one. Ask whether this work influenced where the customer paid.'];
    else if (recurring >= 2 && outside) suggestion = ['Ask why payments went elsewhere', outside + ' bills were paid outside BillPay. The review has insufficient matching evidence to recommend a reconciliation fix.'];
    else if (!outside) suggestion = ['Confirm the payment outcome', 'No bills in this window have a confirmed outside payment. Check unknown channels and bills with no recorded settlement.'];
    if (!inactive && !timeline.some(row => row.gaps.length)) {
      suggestion = friction.length
        ? ['Review matching exceptions', 'This customer still pays through BillPay. Review the settled bulk payments with missing or manual invoice links before reaching out.']
        : ['Monitor payment activity', 'This customer paid through BillPay in the last 30 days. Review its outside-paid bills and payment share for signs of a shift.'];
    }
    accounts.push({id, inactive, employeeBand:company.employee_band, industry:company.industry, state:summary.get(id)[1], metrics:summary.get(id).slice(2),
      timeline, outside, friction, suggestion,
      outsideInvoices: bills.filter(row => row.due_at >= '2026-04-01' && row.due_at < '2026-07-01' && row.settled_channel === 'OUTSIDE')
        .map(row => ({id:row.obligation_id,supplier:row.supplier_id,amount:row.amount_mxn,settled:row.settled_at,source:row.channel_source}))});
  }
  return accounts;
}
