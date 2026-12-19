import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Stub the network only: the real action decides which day "today" is.
const forgeStub = `
  export const route = (strings, ...values) => strings.reduce((s, p, i) => s + (values[i - 1] ?? '') + p);
  export default { asUser: () => ({ requestJira: (...args) => globalThis.deadlineDeskJira(...args) }) };
`;
registerHooks({ resolve(specifier, context, next) {
  return specifier === '@forge/api'
    ? { url: 'data:text/javascript,' + encodeURIComponent(forgeStub), shortCircuit: true }
    : next(specifier, context);
} });
const { auditDeadlines } = await import('../src/index.js');

// 5 business days from the intimation of Mon 2026-11-23: due Mon 2026-11-30.
globalThis.deadlineDeskJira = async () => ({ ok: true, json: async () => ({ isLast: true, issues: [
  { key: 'LEG-1', fields: { summary: 'Appeal', duedate: '2026-11-30', labels: ['prazo5', 'intimacao-2026-11-23'], status: { statusCategory: { key: 'new' } } } },
] }) });

for (const [label, now, today, status] of [
  ['21:30 in Brasilia on the last day (already tomorrow in UTC)', '2026-12-01T00:30:00Z', '2026-11-30', 'OK'],
  ['23:59 in Brasilia on the last day', '2026-12-01T02:59:00Z', '2026-11-30', 'OK'],
  ['midnight in Brasilia: the day is over', '2026-12-01T03:00:00Z', '2026-12-01', 'OVERDUE'],
]) {
  test(`${label} is ${status}`, async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: new Date(now) });
    const r = await auditDeadlines({ projectKey: 'LEG' });
    assert.equal(r.today, today);
    assert.equal(r.rows[0].legalDue, '2026-11-30');
    assert.equal(r.rows[0].status, status);
  });
}
