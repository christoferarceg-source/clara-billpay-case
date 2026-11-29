const externalColumns = ['invoice_reference','transfer_reference','supplier_reference','amount','currency','payment_date'];
const externalPending = new Map();

function externalDownload(filename, rows) {
  const cell = value => {
    const text = String(value ?? '');
    return '"' + (/^\s*[=+\-@]/.test(text) ? "'" + text : text).replaceAll('"','""') + '"';
  };
  const content = [externalColumns.join(','), ...rows.map(row => row.map(cell).join(','))].join('\n') + '\n';
  const url = URL.createObjectURL(new Blob([content],{type:'text/csv'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}

function externalKey() { return outcomeKey + '-external-matches'; }

function validateExternal(records, invoices, saved) {
  const invoiceIndex = new Map(invoices.map(invoice => [invoice.id,invoice]));
  const invoiceCounts = new Map();
  const transferCounts = new Map();
  for (const record of records) {
    const id = record.invoice_reference?.trim();
    const ref = record.transfer_reference?.trim();
    if (id) invoiceCounts.set(id,(invoiceCounts.get(id) ?? 0) + 1);
    if (ref) transferCounts.set(ref,(transferCounts.get(ref) ?? 0) + 1);
  }
  return records.flatMap(record => {
    const id = record.invoice_reference?.trim();
    const transfer = record.transfer_reference?.trim();
    const invoice = invoiceIndex.get(id);
    const date = record.payment_date?.trim();
    const amount = record.amount?.trim();
    const dateMs = /^\d{4}-\d{2}-\d{2}$/.test(date ?? '') ? Date.parse(date) : NaN;
    if (!invoice || !transfer || saved[id] || invoiceCounts.get(id) !== 1 || transferCounts.get(transfer) !== 1 ||
        Object.values(saved).some(match => match.transfer === transfer) ||
        record.supplier_reference?.trim() !== invoice.supplier || record.currency?.trim().toUpperCase() !== 'MXN' ||
        !/^\d+(\.\d{1,2})?$/.test(amount ?? '') || Math.round(Number(amount) * 100) !== Math.round(Number(invoice.amount) * 100) ||
        !Number.isFinite(dateMs) || new Date(dateMs).toISOString().slice(0,10) !== date ||
        date !== invoice.settled.slice(0,10)) return [];
    return [{id,transfer,date}];
  });
}

function renderExternal(account) {
  const invoices = account.outsideInvoices;
  byId('external-review').hidden = !invoices.length;
  byId('external-status').textContent = '';
  byId('external-demo').hidden = account.id !== 'CMP-10041' || invoices.length !== 18;
  if (!invoices.length) return;
  const matches = readReviewState(externalKey())[account.id] ?? {};
  const confirmed = invoices.filter(invoice => matches[invoice.id]).length;
  const mock = invoices.filter(invoice => matches[invoice.id]?.mock).length;
  byId('external-count').textContent = confirmed + ' of ' + invoices.length +
    ' invoices have a confirmed transfer reference in this review.' + (mock ? ' ' + mock + ' use mock references.' : '');
  byId('external-export').disabled = !confirmed;
  const pending = externalPending.get(account.id) ?? new Map();
  byId('external-rows').replaceChildren(...invoices.map(invoice => {
    const match = matches[invoice.id];
    const suggestion = pending.get(invoice.id);
    const source = ({SUPPLIER_RECEIPT:'Supplier payment receipt',ERP_SYNC:'Accounting system',MARKED_PAID_BY_USER:'Marked paid by customer'})[invoice.source] ?? 'Other record';
    const tr = row([invoice.id,invoice.supplier,money.format(invoice.amount),invoice.settled.slice(0,10),source,
      match?.transfer ?? suggestion?.transfer ?? 'Needs a transfer reference']);
    const action = document.createElement('td');
    if (match?.mock) tr.children[5].append(' (mock)');
    const button = element('button',match ? 'View match' : 'Review');
    button.type = 'button';
    button.setAttribute('aria-label','Review invoice ' + invoice.id);
    button.addEventListener('click', () => openExternalDialog(account,invoice,match,suggestion,source));
    action.append(button);
    tr.append(action);
    return tr;
  }));
}

let externalSelection;
function openExternalDialog(account, invoice, match, suggestion, source) {
  externalSelection = {account,invoice};
  const record = match ?? suggestion;
  byId('external-dialog-title').textContent = 'Review invoice ' + invoice.id;
  byId('external-invoice-details').textContent = invoice.id + ' · ' + invoice.supplier +
    ' · ' + money.format(invoice.amount) + ' · recorded paid ' + invoice.settled.slice(0,10);
  byId('external-invoice-source').textContent = source;
  byId('external-transfer-help').textContent = match ? 'Transfer reference confirmed.' :
    suggestion ? 'Details from the uploaded payment file. Check them before matching.' :
    'Enter the details from the customer’s bank or accounting record.';
  byId('external-reference').value = record?.transfer ?? '';
  byId('external-supplier').value = record ? invoice.supplier : '';
  byId('external-amount').value = record ? invoice.amount : '';
  byId('external-date').value = record?.date ?? '';
  for (const id of ['external-reference','external-supplier','external-amount','external-date']) byId(id).readOnly = Boolean(match);
  byId('external-match').hidden = Boolean(match);
  byId('external-dialog-status').textContent = '';
  byId('external-dialog').showModal();
}

function saveExternalMatch(event) {
  event.preventDefault();
  if (!externalSelection) return;
  const {account,invoice} = externalSelection;
  const all = readReviewState(externalKey());
  const current = all[account.id] ?? {};
  const [match] = validateExternal([{
    invoice_reference:invoice.id,transfer_reference:byId('external-reference').value,
    supplier_reference:byId('external-supplier').value,amount:byId('external-amount').value,
    currency:'MXN',payment_date:byId('external-date').value
  }],account.outsideInvoices,current);
  if (!match) {
    byId('external-dialog-status').textContent = 'Check the transfer reference, supplier, amount and recorded payment date. Each transfer can be used once.';
    return;
  }
  all[account.id] = {...current,[invoice.id]:match};
  writeReviewState(externalKey(),all);
  if (readReviewState(externalKey())[account.id]?.[invoice.id]?.transfer !== match.transfer) {
    byId('external-dialog-status').textContent = 'This browser could not save the match.';
    return;
  }
  externalPending.get(account.id)?.delete(invoice.id);
  byId('external-dialog').close();
  renderExternal(account);
  renderReconciliationProgress(account);
  byId('external-status').textContent = 'Transfer reference confirmed for ' + invoice.id + '.';
}

function setupExternal() {
  byId('external-close').addEventListener('click', () => byId('external-dialog').close());
  byId('external-match-form').addEventListener('submit',saveExternalMatch);
  const selectedAccount = () => byAccount.get(byId('account').value);
  const invoiceRow = (invoice,match) => [invoice.id,match?.transfer ?? '',invoice.supplier,invoice.amount,'MXN',match?.date ?? invoice.settled.slice(0,10)];
  byId('external-template').addEventListener('click', () => {
    const account = selectedAccount();
    if (account) externalDownload(account.id + '-invoice-list.csv',account.outsideInvoices.map(invoice => invoiceRow(invoice)));
  });
  byId('external-export').addEventListener('click', () => {
    const account = selectedAccount();
    if (!account) return;
    const matches = readReviewState(externalKey())[account.id] ?? {};
    externalDownload(account.id + '-confirmed-transfers.csv',account.outsideInvoices.filter(invoice => matches[invoice.id])
      .map(invoice => invoiceRow(invoice,matches[invoice.id])));
  });
  function reviewPaymentRecords(account, records, label) {
    if (!records.length || !externalColumns.every(column => column in records[0])) throw new Error('Use the columns in the downloaded invoice list.');
    const saved = readReviewState(externalKey())[account.id] ?? {};
    const matches = validateExternal(records,account.outsideInvoices,saved);
    const demo = account.id === 'CMP-10041' && records.length === 18 && account.outsideInvoices.length === 18 &&
      records.every(record => /^MOCK-CMP-10041-[0-9]{3}$/.test(record.transfer_reference?.trim()));
    if (demo) {
      const all = readReviewState(externalKey());
      const merged = {...saved};
      for (const match of matches) merged[match.id] = {...match,mock:true};
      if (!account.outsideInvoices.every(invoice => merged[invoice.id])) {
        throw new Error('The mock file must match all 18 invoice records. Use Load 18 mock payments to try the demo.');
      }
      all[account.id] = merged;
      writeReviewState(externalKey(),all);
      const persisted = readReviewState(externalKey())[account.id] ?? {};
      if (!account.outsideInvoices.every(invoice => persisted[invoice.id])) throw new Error('This browser could not save the demo matches.');
      externalPending.delete(account.id);
      if (selectedAccount()?.id === account.id) {
        renderExternal(account);
        renderReconciliationProgress(account);
        byId('external-status').textContent = label + ' · 18 of 18 transfer references saved. Mock references are labeled in the table.';
      }
      return;
    }
    externalPending.set(account.id,new Map(matches.map(match => [match.id,match])));
    if (selectedAccount()?.id !== account.id) return;
    renderExternal(account);
    renderReconciliationProgress(account);
    const withReference = records.filter(record => record.transfer_reference?.trim()).length;
    const accountIds = new Set(account.outsideInvoices.map(invoice => invoice.id));
    const existing = records.filter(record => saved[record.invoice_reference?.trim()]).length;
    const guidance = !withReference ? 'The file has no transfer references. Fill in the transfer_reference column or load the mock payments.' :
      !records.some(record => accountIds.has(record.invoice_reference?.trim())) ? 'None of these invoices belong to ' + account.id + '.' :
      matches.length ? matches.length + ' payment records are ready. Use Review in the table to check and match them.' :
      existing === records.length ? 'These references are already confirmed.' :
      'No rows are ready. Check the invoice reference, supplier, amount, payment date and duplicate references.';
    byId('external-status').textContent = label + ' · ' + guidance;
  }
  byId('external-demo').addEventListener('click', () => {
    const account = selectedAccount();
    if (account?.id !== 'CMP-10041' || account.outsideInvoices.length !== 18) return;
    try {
      const records = account.outsideInvoices.map((invoice,index) => Object.fromEntries(externalColumns.map(
        (column,position) => [column,invoiceRow(invoice,{transfer:'MOCK-CMP-10041-' + String(index + 1).padStart(3,'0')})[position]])));
      reviewPaymentRecords(account,records,'Mock payments');
    } catch (error) { byId('external-status').textContent = error.message; }
  });
  byId('external-file').addEventListener('change', async () => {
    const input = byId('external-file');
    const account = selectedAccount();
    const file = input.files[0];
    if (!account || !file) return;
    try {
      reviewPaymentRecords(account,parseCsv(await file.text()),file.name);
    } catch (error) {
      if (selectedAccount()?.id === account.id) byId('external-status').textContent = 'Could not use ' + file.name + '. ' + error.message;
    } finally { input.value = ''; }
  });
}
