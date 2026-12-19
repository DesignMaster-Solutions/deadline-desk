import api, { route } from '@forge/api';
import ResolverModule from '@forge/resolver';
import { computeDeadline, auditSearchPages } from './deadline.js';

// @forge/resolver is CommonJS with exports.default: an ESM default import gets the whole module object.
const Resolver = ResolverModule.default ?? ResolverModule;

export async function computeDeadlineAction(payload) {
  try {
    return computeDeadline({
      start: payload.startDate,
      days: Number(payload.days),
      djeAvailability: payload.djeAvailability === true || payload.djeAvailability === 'true',
      doubled: payload.doubled === true || payload.doubled === 'true',
      federal: payload.federal === true || payload.federal === 'true',
    });
  } catch (e) {
    return { error: e.message };
  }
}

const PAGE = 100;
// CPC art. 213: an electronic filing is on time until 24:00 of the last day, on the court's clock, not UTC.
// shortcut: Brasilia time; courts one or two hours behind it (MT, MS, AM, RO, RR, AC) turn the day early, add a label when one uses this
const courtDay = (now) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
const CAP = 1000;

async function jiraPages(projectKey) {
  const pages = [];
  let token;
  let read = 0;
  for (;;) {
    const body = {
      jql: `project = ${projectKey} AND labels is not EMPTY ORDER BY duedate`,
      fields: ['summary', 'duedate', 'labels', 'status'],
      maxResults: PAGE,
    };
    if (token) body.nextPageToken = token;
    const res = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      pages.push({ ok: false, status: res.status });
      return pages;
    }
    const data = await res.json();
    const issues = data.issues ?? [];
    pages.push({ ok: true, issues, nextPageToken: data.nextPageToken, isLast: data.isLast });
    read += issues.length;
    const continues = data.isLast === true ? false : data.isLast === false || Boolean(data.nextPageToken);
    if (!continues || read >= CAP || !data.nextPageToken) return pages;
    token = data.nextPageToken;
  }
}

export async function auditDeadlines(payload) {
  const projectKey = (payload.projectKey ?? payload.context?.jira?.projectKey ?? '').toUpperCase();
  if (!/^[A-Z][A-Z0-9_]+$/.test(projectKey)) return { error: 'Ask the user for the Jira project key.' };
  try {
    const today = courtDay(new Date());
    const out = auditSearchPages(await jiraPages(projectKey), today);
    if (out.error) return { error: out.error, read: out.read };
    return { project: projectKey, today, problems: out.problems, rows: out.rows };
  } catch (e) {
    return { error: e.message };
  }
}

// Project page: the same audit-deadlines result the MCP tool returns, so the page and Rovo cannot disagree.
const resolver = new Resolver();
resolver.define('overview', ({ context }) => auditDeadlines({ projectKey: context.extension?.project?.key }));
export const handler = resolver.getDefinitions();
