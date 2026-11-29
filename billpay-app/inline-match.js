function toggleInlineMatch(container, trigger, company, payment, date, amount, invoice) {
  const previous = container.querySelector('.inline-proposal');
  if (previous) {
    previous.remove();
    trigger.setAttribute('aria-expanded','false');
    return;
  }
  const panel = element('section',undefined,'inline-proposal');
  panel.setAttribute('aria-label','Proposed match for ' + payment);
  const pair = element('div',undefined,'inline-pair');
  const card = (title,reference,total,detail) => {
    const node = element('section',undefined,'inline-card');
    node.append(element('h4',title),element('strong',reference),element('p',money.format(total)),element('small',detail));
    return node;
  };
  const arrow = element('div',undefined,'inline-arrow');
  const icon = element('span','⟷');
  icon.setAttribute('aria-hidden','true');
  const arrowLabel = element('strong','Proposed match');
  const arrowDetail = element('small','Same amount');
  arrow.append(icon,arrowLabel,arrowDetail);
  const invoiceBox = element('div');
  const referenceForm = element('form');
  const referenceLabel = element('label','Invoice reference from the customer’s payment record');
  const reference = element('input');
  reference.required = true;
  reference.autocomplete = 'off';
  referenceLabel.append(reference);
  const check = element('button','Check invoice');
  const manual = element('button','Enter invoice manually');
  manual.type = 'button';
  const manualForm = element('form');
  manualForm.hidden = true;
  function manualField(label,type = 'text') {
    const wrapper = element('label',label);
    const field = element('input');
    field.type = type;
    field.required = true;
    wrapper.append(field);
    manualForm.append(wrapper);
    return field;
  }
  const manualRef = manualField('Invoice reference');
  const supplier = manualField('Supplier reference or name');
  const manualAmount = manualField('Invoice amount in Mexican pesos');
  manualAmount.inputMode = 'decimal';
  const evidence = manualField('Evidence from the customer');
  evidence.placeholder = 'For example, bank receipt or original payment upload';
  const addManual = element('button','Review manual invoice');
  addManual.type = 'submit';
  manualForm.append(addManual);
  check.type = 'submit';
  referenceForm.append(referenceLabel,check);
  pair.append(card('Completed payment',payment,amount,'Created ' + date.slice(0,10)),arrow,invoiceBox);
  const instruction = element('p','Is this the invoice the customer paid? Confirm the reference before clicking Match.');
  const status = element('p');
  status.setAttribute('role','status');
  const actions = element('div',undefined,'inline-actions');
  const match = element('button','Match','primary');
  const download = element('button','Download proposed match');
  const undo = element('button','Undo');
  match.type = download.type = undo.type = 'button';
  actions.append(match,download,undo);
  panel.append(pair,instruction,actions,status);
  container.append(panel);
  trigger.setAttribute('aria-expanded','true');

  const findInvoice = ref => (companyInvoices[company] ?? []).find(candidate =>
    candidate.obligation_id === ref && Math.round(Number(candidate.amount_mxn)*100) === Math.round(Number(amount)*100) &&
    candidate.issued_at <= date);

  manual.addEventListener('click', () => {
    manualRef.value = reference.value.trim();
    manualForm.hidden = false;
    manualRef.focus();
  });
  manualForm.addEventListener('submit', event => {
    event.preventDefault();
    const ref = manualRef.value.trim().toUpperCase();
    const total = manualAmount.value.trim();
    if (!ref || !supplier.value.trim() || !evidence.value.trim() || !/^[0-9]+([.][0-9]{1,2})?$/.test(total) ||
        Math.round(Number(total)*100) !== Math.round(Number(amount)*100)) {
      status.textContent = 'Enter the invoice reference, supplier and evidence. The amount must match this payment.';
      return;
    }
    invoice = {obligation_id:ref,amount_mxn:total,supplier_id:supplier.value.trim(),manualEvidence:evidence.value.trim()};
    showInvoice();
    update();
    status.textContent = 'Check the customer’s evidence, then click Match to save the manual proposal.';
    match.focus();
  });

  function showInvoice() {
    arrowLabel.textContent = invoice ? 'Proposed match' : 'Invoice needed';
    arrowDetail.hidden = !invoice;
    if (invoice) {
      invoiceBox.replaceChildren(card('Invoice',invoice.obligation_id,invoice.amount_mxn,
        'Supplier ' + invoice.supplier_id + (invoice.manualEvidence ? ' · Entered manually' : ' · Due ' + invoice.due_at)));
    } else {
      const missing = element('section',undefined,'inline-card');
      missing.append(element('h4','Invoice'),element('p','No suggested invoice'),referenceForm,manual,manualForm);
      invoiceBox.replaceChildren(missing);
    }
  }

  referenceForm.addEventListener('submit',event => {
    event.preventDefault();
    invoice = findInvoice(reference.value.trim().toUpperCase());
    if (!invoice) {
      status.textContent = 'No available invoice for this company matches that reference and amount. Ask the customer for the invoice or payment breakdown.';
      return;
    }
    showInvoice();
    update();
    status.textContent = 'Invoice found. Confirm it against the payment record before clicking Match.';
    match.focus();
  });

  const storageKey = 'billpay-links-v1-' + paymentPacket;
  const readMatches = () => {
    const history = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    const open = new Map();
    history.forEach(record => {
      if (record.action === 'APPROVED') open.set(record.payment,record);
      else if (record.action === 'UNDONE') open.delete(record.payment);
    });
    return {history,open};
  };
  let saved;
  const update = () => {
    match.hidden = !invoice || Boolean(saved);
    instruction.hidden = !invoice || Boolean(saved);
    download.hidden = !saved || saved.invoice !== invoice?.obligation_id;
    undo.hidden = !saved;
  };
  try {
    saved = readMatches().open.get(payment);
    if (saved) invoice = saved.manualInvoice ?? findInvoice(saved.invoice) ?? invoice;
    if (saved) status.textContent = saved.invoice === invoice?.obligation_id
      ? (exported[company]?.[payment] ? 'Proposed match saved and downloaded.' : 'Proposed match saved.') : 'A different invoice is already saved for this payment.';
  } catch {
    match.disabled = true;
    status.textContent = 'This browser couldn’t open saved matches.';
  }
  showInvoice();
  update();
  match.addEventListener('click', () => {
    if (!invoice) return;
    try {
      const {history,open} = readMatches();
      if (open.has(payment) || [...open.values()].some(record => record.invoice === invoice.obligation_id)) {
        status.textContent = 'This payment or invoice already has a saved match.';
        return;
      }
      const record = {company,payment,invoice:invoice.obligation_id,amount,source:invoice.manualEvidence ? 'MANUAL_CUSTOMER_EVIDENCE' : 'ACCOUNT_INVOICE_REVIEW',
        ...(invoice.manualEvidence ? {manualInvoice:invoice} : {}),
        action:'APPROVED',timestamp:new Date().toISOString()};
      localStorage.setItem(storageKey,JSON.stringify([...history,record]));
      saved = record;
      status.textContent = 'Proposed match saved.';
      update();
      download.focus();
    } catch {
      status.textContent = 'This browser couldn’t save the match.';
    }
  });
  undo.addEventListener('click', () => {
    try {
      const {history,open} = readMatches();
      const current = open.get(payment);
      if (!current || current.invoice !== saved?.invoice) {
        status.textContent = 'This proposal has changed. Close and reopen the review.';
        return;
      }
      localStorage.setItem(storageKey,JSON.stringify([...history,{
        ...current,action:'UNDONE',timestamp:new Date().toISOString()
      }]));
      saved = undefined;
      const wasExported = Boolean(exported[company]?.[payment]);
      if (wasExported) {
        delete exported[company][payment];
        writeReviewState(exportKey,exported);
      }
      container.querySelector('.transfer-proposal-status').textContent =
        invoiceCandidates[payment] ? ' · Suggested invoice available' : ' · No suggested invoice';
      renderFeedback(accounts.filter(inPopulation));
      renderReconciliationProgress(byAccount.get(company));
      status.textContent = wasExported ? 'Match undone here. Any downloaded copy still contains the old proposal.' : 'Match undone.';
      update();
      if (!match.hidden) match.focus();
    } catch {
      status.textContent = 'This browser couldn’t undo the match.';
    }
  });
  download.addEventListener('click', () => {
    const active = readMatches().open.get(payment);
    if (active?.invoice !== invoice.obligation_id) {
      saved = active;
      status.textContent = 'This proposal has changed. Review it again before downloading.';
      update();
      return;
    }
    const fields = [active.company,active.payment,active.invoice,active.amount,active.source];
    const headers = ['company_id','payment_id',active.manualInvoice ? 'invoice_reference' : 'obligation_id','allocated_mxn','evidence_source'];
    if (active.manualInvoice) {
      headers.push('supplier','customer_evidence');
      fields.push(active.manualInvoice.supplier_id,active.manualInvoice.manualEvidence);
    }
    const csv = headers.join(',') + '\n' +
      fields.map(value => '"' + (/^[=+@-]/.test(String(value).trimStart()) ? "'" + value : String(value)).replaceAll('"','""') + '"').join(',') + '\n';
    const url = URL.createObjectURL(new Blob([csv],{type:'text/csv'}));
    const link = element('a');
    link.href = url;
    link.download = 'approved_link_proposals.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
    exported[company] = {...exported[company],[payment]:true};
    writeReviewState(exportKey,exported);
    container.querySelector('.transfer-proposal-status').textContent = ' · Proposed link exported';
    renderFeedback(accounts.filter(inPopulation));
    renderReconciliationProgress(byAccount.get(company));
    status.textContent = 'Proposed match downloaded.';
  });
}
