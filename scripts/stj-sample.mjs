// Measure computeDeadline against deadlines the STJ itself stated in published decisions.
// Input: folder of decision texts from STJ open data ("Íntegras de decisões terminativas e acórdãos
// do Diário da Justiça", dadosabertos.web.stj.jus.br). Output: docs/stj-sample.json.
// Usage: node scripts/stj-sample.mjs <folder-with-txt>
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { computeDeadline } from '../src/deadline.js';

const DATE = String.raw`(\d{1,2})[/.](\d{1,2})[/.](\d{4})`;
const toIso = (d, m, y) => `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
// "disponibilizada ... em 3/7/2025 ... encerrou-se em 21/7/2025" or "intimada ... em 20/5/2026 ... termo final ... em 4/6/2026"
const CASE = new RegExp(String.raw`(disponibiliza\w*|intimad\w*)[^.;]{0,160}?\bem\s+${DATE}[\s\S]{0,500}?(?:encerr\w*|termo final|esgot\w*|findou|expirou)[^.;]{0,80}?\bem\s+${DATE}`, 'i');
const TERM = /(\d{1,2})\s*(?:\([a-zç ]+\)\s*)?dias\s+úteis/i;

export function extract(text) {
  const t = text.replace(/\s+/g, ' ');
  if (!/intempestiv/i.test(t) || /dias corridos|art\. 798|CPP/i.test(t)) return null; // criminal terms run in calendar days
  const m = CASE.exec(t);
  if (!m) return null;
  const w = m[0];
  // the term must be stated next to the dates; embargos (5 days) and unstated terms are skipped, not guessed
  const term = TERM.exec(w) ?? (/cinco dias|5 dias|embargos de declara/i.test(w) ? null : TERM.exec(t));
  if (!term) return null;
  // a publication/ciência date stated by the court wins over the statutory "next business day"
  const pub = new RegExp(String.raw`(?:publicad\w*|realizada a intimação|ciência)[^.;]{0,40}?\bem\s+${DATE}`, 'i').exec(w.slice(m[1].length));
  const dje = /^disponibiliza/i.test(m[1]);
  return {
    mode: dje && !pub ? 'dje' : 'intimation',
    start: dje && pub ? toIso(pub[1], pub[2], pub[3]) : toIso(m[2], m[3], m[4]),
    courtDue: toIso(m[5], m[6], m[7]),
    days: Number(term[1]),
    doubled: /em dobro|prazo dobrado|Fazenda Pública/i.test(w),
    quote: m[0].slice(0, 700),
  };
}

const dir = process.argv[2];
if (dir) {
  const rows = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.txt'))) {
    const c = extract(readFileSync(join(dir, f), 'utf8'));
    if (!c || c.courtDue < c.start) continue;
    const p = { start: c.start, days: c.days, djeAvailability: c.mode === 'dje', doubled: c.doubled };
    const ours = computeDeadline(p).dueDate;
    rows.push({ doc: f.replace('.txt', ''), ...c, ours, match: ours === c.courtDue });
  }
  const hits = rows.filter((r) => r.match).length;
  const late = rows.filter((r) => r.ours > r.courtDue).length; // our date after the court's = a filing the court would reject
  writeFileSync('docs/stj-sample.json', JSON.stringify({ source: 'https://dadosabertos.web.stj.jus.br/dataset/integras-de-decisoes-terminativas-e-acordaos-do-diario-da-justica', cases: rows.length, match: hits, oursLaterThanCourt: late, oursEarlierThanCourt: rows.length - hits - late, rows }, null, 2));
  console.log(`${rows.length} cases: ${hits} match the STJ due date, ours later ${late}, ours earlier ${rows.length - hits - late}`);
  for (const r of rows.filter((x) => !x.match)) console.log(`MISS ${r.doc} ${r.mode} start ${r.start} +${r.days}${r.doubled ? 'x2' : ''}: STJ ${r.courtDue}, ours ${r.ours}`);
}
