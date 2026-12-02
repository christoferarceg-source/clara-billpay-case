import { investigation } from './investigation.mjs';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export function parseCsv(text) {
  const rows = [];
  let row = [], value = '', quoted = false;
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (quoted && character === '"' && text[index + 1] === '"') {
      value += '"';
      index++;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (!quoted && character === ',') {
      row.push(value);
      value = '';
    } else if (!quoted && (character === '\n' || character === '\r')) {
      if (character === '\r' && text[index + 1] === '\n') index++;
      rows.push([...row, value]);
      row = [];
      value = '';
    } else {
      value += character;
    }
  }
  if (quoted) throw new Error('Unterminated quoted CSV field');
  if (row.length || value) rows.push([...row, value]);
  const headers = rows.shift()?.map(header => header.replace(/^\uFEFF/, '')) ?? [];
  return rows.filter(fields => fields.length > 1 || fields[0]).map(fields => {
    if (fields.length !== headers.length) throw new Error('CSV row has an unexpected number of fields');
    return Object.fromEntries(headers.map((header, index) => [header, fields[index]]));
  });
}

function group(rows, key) {
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row[key])) groups.set(row[key], []);
    groups.get(row[key]).push(row);
  }
  return groups;
}

const months = ['2026-04', '2026-05', '2026-06'];
const quarter = value => value >= '2026-04-01' && value < '2026-07-01';
const cents = value => Math.round(Number(value) * 100);
const days = Array.from({ length: 91 }, (_, index) =>
  new Date(Date.UTC(2026, 3, 1 + index)).toISOString().slice(0, 10));
const bulk = payment => ['BULK_FILE', 'BULK_FILE_V2'].includes(payment.origin);

export function build(tables) {
  const payments = group(tables.payments.filter(row => row.status === 'SETTLED' && row.created_at < '2026-07-06'), 'company_id');
  const obligations = group(tables.obligations, 'company_id');
  const coverage = group(tables.data_coverage.filter(row => row.status === 'COMPLETE'), 'company_id');
  const economics = group(tables.monthly_economics.filter(row => months.includes(row.month)), 'company_id');
  const links = group(tables.payment_allocations, 'payment_id');
  const linkedObligations = new Set(tables.payment_allocations.map(row => row.obligation_id));
  const review = [], companies = [];
  const pilotByBand = new Map();
  for (const company of tables.companies) {
    const id = company.company_id;
    const settled = payments.get(id) ?? [];
    const invoices = obligations.get(id) ?? [];
    const due = invoices.filter(row => quarter(row.due_at));
    const complete = days.every(day => (coverage.get(id) ?? []).some(row => row.period_start <= day && day <= row.period_end));
    let state = 'LAPSED';
    if (company.activated_at < '2026-01-08') {
      if (settled.some(row => row.created_at >= '2026-05-01')) state = 'ACTIVE';
      else if (!complete) state = 'INSUFFICIENT_DATA';
      else if (new Set(due.map(row => row.due_at.slice(0, 7))).size < 2) state = 'NOT_DUE';
    } else state = 'IMMATURE';
    const known = due.filter(row => ['BILLPAY', 'OUTSIDE'].includes(row.settled_channel));
    const total = known.reduce((sum, row) => sum + cents(row.amount_mxn), 0);
    const billpay = known.filter(row => row.settled_channel === 'BILLPAY').reduce((sum, row) => sum + cents(row.amount_mxn), 0);
    const inQuarter = settled.filter(row => quarter(row.created_at));
    if (state === 'ACTIVE' && inQuarter.some(bulk)) {
      const band = company.employee_band;
      const group = pilotByBand.get(band) ?? {
        companies:0, bills:0, outside:0, payments:0, paymentVolume:0
      };
      group.companies++;
      group.bills += total;
      group.outside += total - billpay;
      group.payments += inQuarter.length;
      group.paymentVolume += inQuarter.reduce((sum, payment) => sum + cents(payment.amount_mxn), 0);
      pilotByBand.set(band, group);
    }
    const noAuto = inQuarter.filter(row => !(links.get(row.payment_id) ?? []).some(link => link.method === 'AUTO'));
    const contribution = (economics.get(id) ?? []).reduce((sum, row) => sum + cents(row.contribution_mxn), 0);
    const billpayShare = total ? (billpay / total).toFixed(3) : '';
    review.push([id, state, billpayShare, inQuarter.length ? (noAuto.length / inQuarter.length).toFixed(3) : '', (contribution / 100).toFixed(2)]);
    const flags = inQuarter.filter(row => bulk(row) && !links.has(row.payment_id));
    const historicalFlags = settled.filter(row => !quarter(row.created_at) && bulk(row) && !links.has(row.payment_id));
    const manual = noAuto.filter(row => bulk(row) && links.has(row.payment_id)).length;
    const candidateAmounts = new Set([...flags, ...historicalFlags].map(row => cents(row.amount_mxn)));
    const openInvoices = invoices.filter(row => row.obligation_type === 'SUPPLIER_INVOICE' &&
      !row.settled_at && !row.settled_channel && !linkedObligations.has(row.obligation_id));
    const candidates = openInvoices.filter(row => candidateAmounts.has(cents(row.amount_mxn)));
    if (flags.length || historicalFlags.length || manual) companies.push({
      id, state, band: company.employee_band, contribution: contribution / 100,
      share: billpayShare, manual, flags, historicalFlags, candidates, openInvoices
    });
  }
const suggestions = new Map();
for (const company of companies) {
  const pairs = new Map();
  const demand = new Map();
  for (const payment of [...company.flags,...company.historicalFlags]) {
    const date = Date.parse(payment.created_at.slice(0,10));
    const matches = company.candidates.filter(invoice =>
      cents(invoice.amount_mxn) === cents(payment.amount_mxn) &&
      invoice.issued_at <= payment.created_at &&
      Math.abs(date - Date.parse(invoice.due_at.slice(0,10))) <= 30 * 86400000);
    pairs.set(payment.payment_id,matches);
    for (const invoice of matches) demand.set(invoice.obligation_id,(demand.get(invoice.obligation_id) ?? 0) + 1);
  }
  company.suggestions = Object.fromEntries([...pairs].flatMap(([payment,matches]) => {
    if (matches.length !== 1 || demand.get(matches[0].obligation_id) !== 1) return [];
    suggestions.set(payment,matches[0].obligation_id);
    return [[payment,matches[0]]];
  }));
}
return { review, companies, suggestions, pilotByBand: Object.fromEntries(pilotByBand) };
}

export const header = 'company_id,retention_state,billpay_share_3m,not_auto_matched_share_3m,contribution_3m_mxn';
function read(input, name) {
  const file = join(input, name + '.csv');
  try {
    return parseCsv(readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    console.error('Cannot find ' + file + '.');
    console.error('Put the eight case CSVs in ' + input + '/, or point at the folder that has them:');
    console.error('  node review.mjs <data folder> <output folder>');
    process.exit(1);
  }
}

function run(input = 'data', output = 'output') {
  const names = ['companies', 'obligations', 'payments', 'payment_allocations', 'matching_sessions',
    'data_coverage', 'monthly_economics', 'dashboard_snapshot'];
  const tables = Object.fromEntries(names.map(name => [name, read(input, name)]));
  const result = build(tables);
  mkdirSync(output, { recursive: true });
  writeFileSync(join(output, 'company_review.csv'), [header, ...result.review.map(row => row.join(','))].join('\n') + '\n');
  const template = readFileSync(new URL('./operator.html', import.meta.url), 'utf8');
  const payload = JSON.stringify(result.companies).replaceAll('<', '\\u003c');
  const linked = new Set(tables.payment_allocations.map(row => row.payment_id));
  const linkedBulk = tables.payments.filter(row => bulk(row) && row.status === 'SETTLED' && linked.has(row.payment_id))
    .map(row => [row.company_id,row.payment_id]);
  writeFileSync(join(output, 'reconciliation.html'), template.replace('<!-- DATA -->', () => payload)
    .replace('<!-- CSV PARSER -->', () => parseCsv.toString())
    .replace('<!-- LINKED_PAYMENTS -->', () => JSON.stringify(linkedBulk).replaceAll('<', '\u003c'))
    .replace('id="app-data"', 'id="app-data" data-packet="' + createHash('sha256').update(JSON.stringify(tables.payments)).digest('hex') + '"'));
const investigationPage = readFileSync(new URL('./retention.html', import.meta.url), 'utf8');
const accounts = investigation(tables, result.review);
  const invoiceCandidates = Object.fromEntries(result.companies.flatMap(company => Object.entries(company.suggestions)));
  const companyInvoices = Object.fromEntries(result.companies.map(company => [company.id,company.candidates]));
  const paymentPacket = createHash('sha256').update(JSON.stringify(tables.payments)).digest('hex');
  const accountData = JSON.stringify({accounts, pilotByBand: result.pilotByBand, cohorts: tables.dashboard_snapshot, suggestions: Object.fromEntries(result.suggestions), invoiceCandidates, companyInvoices, paymentPacket}).replaceAll('<', '\u003c');
  const priorAccountData = JSON.stringify({accounts: accounts.map(account => (({outsideInvoices, employeeBand, ...prior}) => ({...prior, friction: prior.friction.map(row => row.slice(0,4))}))(account)),
    cohorts: tables.dashboard_snapshot}).replaceAll('<', '\u003c');
writeFileSync(join(output, 'index.html'), investigationPage.replace('<!-- DATA -->', () => accountData)
    .replace('<!-- INLINE_MATCH -->', () => readFileSync(new URL('./inline-match.js', import.meta.url), 'utf8'))
    .replace('<!-- EXTERNAL_MODULE -->', () => readFileSync(new URL('./external-review.js', import.meta.url), 'utf8'))
    .replace('<!-- CSV_PARSER -->', () => parseCsv.toString())
    .replace('id="account-data"', 'id="account-data" data-packet="' + createHash('sha256').update(priorAccountData).digest('hex') + '"'));
  console.log('Wrote ' + result.review.length + ' companies to ' + join(output, 'company_review.csv'));
  console.log('Open ' + join(output, 'index.html') + ' to investigate dashboard-inactive companies.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) run(...process.argv.slice(2));
