import assert from 'node:assert/strict';
import test from 'node:test';
import { build, parseCsv } from './review.mjs';

test('reads CRLF, quoted commas, escaped quotes and multiline fields', () => {
  assert.deepEqual(parseCsv('\uFEFFid,note\r\nA,"one, ""two""\nthree"\r\n'), [{id:'A',note:'one, "two"\nthree'}]);
});

test('uses ordered retention rules and payment-level allocation evidence at the packet cut', () => {
  const ids = ['young','active','gap','limited','lapsed'];
  const companies = ids.map(company_id => ({
    company_id, employee_band:'51-250',
    activated_at: company_id === 'young' ? '2026-01-08 00:00:00' : '2025-08-01 00:00:00'
  }));
  const payment = (company_id, payment_id, created_at, status = 'SETTLED') =>
    ({company_id,payment_id,created_at,status,origin:'BULK_FILE',amount_mxn:'10.00'});
  const bill = (company_id,due_at,settled_channel) => ({company_id,due_at,settled_channel,amount_mxn:'10.00'});
  const actual = build({
    companies,
    payments:[payment('young','p0','2026-05-01'),payment('active','p1','2026-06-10'),
      payment('active','p2','2026-06-11'),payment('active','p3','2026-06-12','REJECTED'),
      payment('lapsed','p4','2026-04-30'),payment('lapsed','p5','2026-05-01','REJECTED')],
    obligations:[bill('lapsed','2026-04-02','BILLPAY'),bill('lapsed','2026-06-01','OUTSIDE'),
      bill('lapsed','2026-06-03','UNKNOWN'),bill('limited','2026-04-02','OUTSIDE')],
    data_coverage:['limited','lapsed'].flatMap(company_id => [
      {company_id,period_start:'2026-04-01',period_end:'2026-05-31',status:'COMPLETE'},
      {company_id,period_start:'2026-06-01',period_end:'2026-06-30',status:'COMPLETE'}]),
    monthly_economics:[{company_id:'lapsed',month:'2026-04',contribution_mxn:'-2.56'}],
    payment_allocations:[{payment_id:'p1',method:'AUTO',allocated_at:'2026-07-01'},
      {payment_id:'p4',method:'MANUAL'}]
  });
  assert.deepEqual(actual.review, [
    ['young','IMMATURE','','1.000','0.00'],['active','ACTIVE','','0.500','0.00'],
    ['gap','INSUFFICIENT_DATA','','','0.00'],['limited','NOT_DUE','0.000','','0.00'],
    ['lapsed','LAPSED','0.500','1.000','-2.56']
  ]);
  assert.deepEqual(actual.companies.find(row => row.id === 'active').flags.map(row => row.payment_id), ['p2']);
  assert.equal(actual.companies.find(row => row.id === 'lapsed').manual, 1);
});
