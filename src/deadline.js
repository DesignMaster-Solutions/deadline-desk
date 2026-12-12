// Brazilian civil procedure deadlines (CPC/2015), pure and deterministic.
// art. 219: only business days count · art. 224: start day excluded, end day included,
// both moved to the next business day · art. 220: Dec 20 - Jan 20 suspended ·
// Lei 11.419/2006 art. 4 §3-4: DJe publication = first business day after availability.

const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (d, n) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + n));

function easter(y) { // Anonymous Gregorian algorithm
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(y, month - 1, day));
}

export function holidays(year) {
  const e = easter(year);
  const fixed = { '01-01': 'Confraternização Universal', '04-21': 'Tiradentes', '05-01': 'Dia do Trabalho',
    '09-07': 'Independência', '10-12': 'Nossa Senhora Aparecida', '11-02': 'Finados',
    '11-15': 'Proclamação da República', '11-20': 'Consciência Negra', '12-25': 'Natal' };
  const map = new Map(Object.entries(fixed).map(([md, n]) => [`${year}-${md}`, n]));
  map.set(iso(addDays(e, -48)), 'Carnaval (segunda)');
  map.set(iso(addDays(e, -47)), 'Carnaval (terça)');
  map.set(iso(addDays(e, -2)), 'Sexta-feira Santa');
  map.set(iso(addDays(e, 60)), 'Corpus Christi');
  return map;
}

// Justiça Federal only (Lei 5.010/1966 art. 62): Holy Week Wed/Thu, Aug 11, Nov 1, Dec 8.
// Its Dec 20 - Jan 6 recess is already inside the CPC art. 220 suspension.
export function federalClosures(year) {
  const e = easter(year), why = 'Feriado da Justiça Federal (Lei 5.010/1966 art. 62)';
  return Object.fromEntries([iso(addDays(e, -4)), iso(addDays(e, -3)), `${year}-08-11`, `${year}-11-01`, `${year}-12-08`]
    .map((d) => [d, why]));
}

// Why a day does not count, or null if it is a business day. extra = court-specific closures {date: reason}.
// publishing = asking whether the DJe publishes that day: courts are closed only Dec 20 - Jan 6 and work
// (and publish) normally Jan 7 - 20, while the count stays suspended (Resolução CNJ 244/2016 arts. 2-3).
export function skipReason(date, extra = {}, publishing = false) {
  const d = typeof date === 'string' ? new Date(`${date}T00:00:00Z`) : date;
  const key = iso(d), md = key.slice(5), wd = d.getUTCDay();
  if (extra[key]) return extra[key];
  if (publishing && (md >= '12-20' || md <= '01-06')) return 'Recesso judiciário, sem publicação (Resolução CNJ 244/2016 art. 2)';
  if (!publishing && (md >= '12-20' || md <= '01-20')) return 'Recesso forense (CPC art. 220)';
  if (wd === 0 || wd === 6) return wd === 0 ? 'Domingo' : 'Sábado';
  return holidays(d.getUTCFullYear()).get(key) ?? null;
}

const nextBusiness = (d, extra, skipped, publishing = false) => {
  let x = d;
  for (let r; (r = skipReason(x, extra, publishing)); x = addDays(x, 1)) skipped.push({ date: iso(x), reason: r });
  return x;
};

/**
 * @param {{start: string, days: number, djeAvailability?: boolean, doubled?: boolean, federal?: boolean, extraClosures?: object}} p
 * start = intimation date (or DJe availability date when djeAvailability is true).
 * doubled = Fazenda Pública / Defensoria / litisconsortes com procuradores distintos (arts. 180, 183, 186, 229).
 */
export function computeDeadline({ start, days, djeAvailability = false, doubled = false, federal = false, extraClosures = {} }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start ?? '')) throw new Error('start must be YYYY-MM-DD');
  if (federal) { // a 365-business-day term spans at most 3 calendar years
    const y = Number(start.slice(0, 4));
    extraClosures = { ...federalClosures(y), ...federalClosures(y + 1), ...federalClosures(y + 2), ...extraClosures };
  }
  const n = Number(days) * (doubled ? 2 : 1);
  if (!Number.isInteger(n) || n < 1 || n > 365) throw new Error('days must be an integer from 1 to 365');
  const skipped = [];
  let base = new Date(`${start}T00:00:00Z`);
  let publication = null;
  if (djeAvailability) { base = nextBusiness(addDays(base, 1), extraClosures, skipped, true); publication = iso(base); }
  let d = nextBusiness(addDays(base, 1), extraClosures, skipped); // art. 224 §3: counting starts next business day
  const firstDay = iso(d);
  for (let counted = 1; counted < n; counted++) d = nextBusiness(addDays(d, 1), extraClosures, skipped);
  return { start, publication, firstDay, dueDate: iso(d), businessDays: n, doubled, federal, skipped };
}

// A Jira search that still has another page, or a page that failed, is not an audit.
// pages: [{ok, status?, issues?, isLast?, nextPageToken?}] in the order the search returned them.
export function auditSearchPages(pages, today) {
  const issues = [];
  if (!pages?.length) return { error: 'Jira returned no page', read: 0 };
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    if (!page || page.ok === false) return { error: `Jira ${page?.status ?? 'error'}`, read: issues.length };
    issues.push(...(page.issues ?? []));
    const continues = page.isLast === true ? false : page.isLast === false || Boolean(page.nextPageToken);
    if (!continues) return finishAudit(issues, today);
    if (i === pages.length - 1) {
      return { error: `read ${issues.length} issues and another page remains`, read: issues.length };
    }
  }
  return { error: 'Jira returned no page', read: 0 };
}

function finishAudit(issues, today) {
  const tagged = issues.filter((i) => (i.fields?.labels ?? []).some((l) => /^prazo\d+$/.test(l)));
  const rows = auditIssues(tagged.map((i) => ({
    key: i.key,
    summary: i.fields?.summary,
    duedate: i.fields?.duedate,
    labels: i.fields?.labels ?? [],
    done: i.fields?.status?.statusCategory?.key === 'done',
  })), today);
  return { today, problems: rows.filter((r) => r.status !== 'OK').length, rows };
}

// Compare what Jira says against the law. issues: [{key, summary, duedate, labels, done}]
// Convention: label prazo<N> (e.g. prazo15), label intimacao-YYYY-MM-DD, optional labels dje, dobro, jf (federal court).
export function auditIssues(issues, today) {
  return issues.map((i) => {
    const days = i.labels.map((l) => /^prazo(\d+)$/.exec(l)?.[1]).find(Boolean);
    const start = i.labels.map((l) => /^intimacao-(\d{4}-\d{2}-\d{2})$/.exec(l)?.[1]).find(Boolean);
    if (!days || !start) return { key: i.key, summary: i.summary, status: 'INCOMPLETE', why: 'needs labels prazo<N> and intimacao-YYYY-MM-DD' };
    const term = { days: Number(days), start, dje: i.labels.includes('dje'), doubled: i.labels.includes('dobro'), federal: i.labels.includes('jf') };
    const r = computeDeadline({ start, days: term.days, djeAvailability: term.dje, doubled: term.doubled, federal: term.federal });
    let status = 'OK';
    if (!i.duedate) status = 'MISSING_DUE_DATE';
    else if (i.duedate > r.dueDate) status = 'DUE_DATE_TOO_LATE';
    else if (i.duedate < r.dueDate) status = 'DUE_DATE_EARLY';
    if (!i.done && r.dueDate < today) status = 'OVERDUE';
    return { key: i.key, summary: i.summary, status, jiraDue: i.duedate ?? null, legalDue: r.dueDate, firstDay: r.firstDay, term };
  });
}
