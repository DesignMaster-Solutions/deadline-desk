import test from 'node:test';
import assert from 'node:assert/strict';
import { computeDeadline, skipReason, holidays, auditIssues, auditSearchPages } from '../src/deadline.js';

test('movable holidays 2027 (Easter 28/03)', () => {
  const h = holidays(2027);
  assert.equal(h.get('2027-02-08'), 'Carnaval (segunda)');
  assert.equal(h.get('2027-03-26'), 'Sexta-feira Santa');
  assert.equal(h.get('2027-05-27'), 'Corpus Christi');
});

test('15 business days from a Thursday intimation skip weekends and Finados/Proclamação/Consciência', () => {
  // Intimation Thu 29/10/2026 -> first day Fri 30/10; 02/11, 15/11(Sun), 20/11 are off.
  const r = computeDeadline({ start: '2026-10-29', days: 15 });
  assert.equal(r.firstDay, '2026-10-30');
  assert.equal(r.dueDate, '2026-11-23');
  assert.ok(r.skipped.some((s) => s.reason === 'Finados'));
  assert.ok(r.skipped.some((s) => s.reason === 'Consciência Negra'));
});

test('DJe availability on Friday: publication Monday, counting from Tuesday', () => {
  const r = computeDeadline({ start: '2026-10-23', days: 5, djeAvailability: true });
  assert.equal(r.publication, '2026-10-26');
  assert.equal(r.firstDay, '2026-10-27');
  assert.equal(r.dueDate, '2026-11-03'); // 27,28,29,30, (02/11 Finados) 03
});

test('recess Dec 20 - Jan 20 suspends the count', () => {
  const r = computeDeadline({ start: '2026-12-17', days: 5 });
  assert.equal(r.firstDay, '2026-12-18');
  assert.equal(r.dueDate, '2027-01-26'); // 18/12, then 21,22,25,26/01
  assert.equal(skipReason('2027-01-20'), 'Recesso forense (CPC art. 220)');
});

test('doubled term for Fazenda Pública', () => {
  assert.equal(computeDeadline({ start: '2026-10-29', days: 15, doubled: true }).businessDays, 30);
});

test('rejects bad input', () => {
  assert.throws(() => computeDeadline({ start: '29/10/2026', days: 15 }));
  assert.throws(() => computeDeadline({ start: '2026-10-29', days: 0 }));
});

test('audit flags late, missing, incomplete and overdue', () => {
  const lab = ['prazo15', 'intimacao-2026-10-29'];
  const out = auditIssues([
    { key: 'LEG-1', summary: 'Contestação', duedate: '2026-11-23', labels: lab, done: false },
    { key: 'LEG-2', summary: 'Recurso', duedate: '2026-11-25', labels: lab, done: false },
    { key: 'LEG-3', summary: 'Réplica', duedate: null, labels: lab, done: false },
    { key: 'LEG-4', summary: 'Sem etiqueta', duedate: null, labels: [], done: false },
    { key: 'LEG-5', summary: 'Embargos', duedate: '2026-11-23', labels: lab, done: false },
  ], '2026-11-01');
  assert.deepEqual(out.map((o) => o.status), ['OK', 'DUE_DATE_TOO_LATE', 'MISSING_DUE_DATE', 'INCOMPLETE', 'OK']);
  assert.equal(auditIssues([{ key: 'X', duedate: '2026-11-23', labels: lab, done: false }], '2026-11-24')[0].status, 'OVERDUE');
});

test('Justiça Federal closures (Lei 5.010/1966 art. 62): Holy Week Wed/Thu, Aug 11, Nov 1, Dec 8', () => {
  // Easter 2027 = 28/03: Wed 24/03 and Thu 25/03 closed only in federal courts.
  const state = computeDeadline({ start: '2027-03-22', days: 3 });
  assert.equal(state.dueDate, '2027-03-25');
  const fed = computeDeadline({ start: '2027-03-22', days: 3, federal: true });
  assert.equal(fed.dueDate, '2027-03-30'); // 23, (24, 25 Semana Santa, 26 Sexta Santa) 29, 30
  assert.ok(fed.skipped.some((s) => s.date === '2027-03-24' && /Lei 5.010/.test(s.reason)));
  assert.equal(computeDeadline({ start: '2027-08-10', days: 1, federal: true }).dueDate, '2027-08-12');
  assert.equal(computeDeadline({ start: '2027-12-07', days: 1, federal: true }).dueDate, '2027-12-09');
});

test('audit honors the jf label for federal courts', () => {
  const lab = ['prazo3', 'intimacao-2027-03-22', 'jf'];
  const [row] = auditIssues([{ key: 'JF-1', duedate: '2027-03-30', labels: lab, done: false }], '2027-03-01');
  assert.equal(row.status, 'OK');
});

// Resolução CNJ 244/2016: publication is suspended only Dec 20 - Jan 6 (art. 2); Jan 7 - 20 the courts
// work normally and publish, only the count stays suspended (art. 3, parágrafo único; CPC art. 220 §2).
test('DJe availability Jan 7 - 20: publication is valid in that window, counting starts Jan 21', () => {
  const r = computeDeadline({ start: '2027-01-08', days: 5, djeAvailability: true }); // Friday
  assert.equal(r.publication, '2027-01-11'); // Monday, courts open
  assert.equal(r.firstDay, '2027-01-21');
  assert.equal(r.dueDate, '2027-01-27'); // 21,22,25,26,27
});

test('DJe availability right before the recess: publication on Jan 7, counting starts Jan 21', () => {
  const r = computeDeadline({ start: '2026-12-18', days: 5, djeAvailability: true }); // Friday
  assert.equal(r.publication, '2027-01-07');
  assert.equal(r.firstDay, '2027-01-21');
  assert.equal(r.dueDate, '2027-01-27');
  assert.ok(r.skipped.some((s) => s.date === '2026-12-21' && /244\/2016/.test(s.reason)));
});

test('due dates the STJ itself stated in published decisions (docs/stj-sample.json)', () => {
  // 409652039: DJe availability 08/09/2025, publication 09/09, 15 business days -> 30/09/2025
  assert.equal(computeDeadline({ start: '2025-09-08', days: 15, djeAvailability: true }).dueDate, '2025-09-30');
  // 407291683: intimation 07/01/2026 inside the recess, term starts 21/01 -> 10/02/2026
  assert.equal(computeDeadline({ start: '2026-01-07', days: 15 }).dueDate, '2026-02-10');
  // 413847922: intimation 07/11/2025, Consciência Negra 20/11 skipped -> 01/12/2025
  assert.equal(computeDeadline({ start: '2025-11-07', days: 15 }).dueDate, '2025-12-01');
});

function jiraIssue(key, duedate) {
  return {
    key,
    fields: {
      summary: key,
      duedate,
      labels: ['prazo15', 'intimacao-2026-10-29'],
      status: { statusCategory: { key: 'new' } },
    },
  };
}

test('an unfinished Jira search does not become an audit verdict', () => {
  const out = auditSearchPages([{
    ok: true,
    isLast: false,
    nextPageToken: 'page-2',
    issues: [jiraIssue('LEG-1', '2026-11-23')],
  }], '2026-11-01');
  assert.match(out.error, /another page/);
  assert.equal(out.read, 1);
  assert.equal(out.rows, undefined);
  assert.equal(out.problems, undefined);
});

test('the overdue issue on the next page is in the verdict', () => {
  const out = auditSearchPages([
    { ok: true, isLast: false, nextPageToken: 'page-2', issues: [jiraIssue('LEG-1', '2026-11-23')] },
    { ok: true, isLast: true, issues: [jiraIssue('LEG-101', '2026-11-23')] },
  ], '2026-11-24');
  assert.equal(out.rows.find((r) => r.key === 'LEG-101').status, 'OVERDUE');
  assert.equal(out.problems, 2);
});

test('a failed later page does not keep the first page verdict', () => {
  const out = auditSearchPages([
    { ok: true, isLast: false, nextPageToken: 'page-2', issues: [jiraIssue('LEG-1', '2026-11-23')] },
    { ok: false, status: 503 },
  ], '2026-11-01');
  assert.match(out.error, /503/);
  assert.equal(out.read, 1);
  assert.equal(out.rows, undefined);
});
