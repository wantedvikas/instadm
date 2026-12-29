// Pure dashboard maths over the stored events. Type-only imports, so `node --test` can load it directly.
import type { DmEvent, DmStatus, Person } from "./util";

export type Source = { id: string; events: DmEvent[]; rows: Person[] };
export type Comment = { id: string; at: number; igsid: string; username?: string; text: string; outcome: DmStatus };
export type Fan = { igsid: string; username?: string; email?: string; comments: number; links: number; automations: number; first: number; last: number; text: string };

const DAY = 86_400_000;
const GOT_DM: DmStatus[] = ["button_sent", "follow_asked", "email_asked", "link_sent"];

/** Every comment, DM and story reply that hit an automation, newest first, with how far that person got. */
export function listComments(sources: Source[]): Comment[] {
  return sources
    .flatMap(({ id, events, rows }) => {
      const person = new Map(rows.map((r) => [r.igsid, r]));
      return events
        .filter((e) => e.text !== undefined)
        .map((e) => ({
          id,
          at: e.at,
          igsid: e.igsid,
          username: e.username ?? person.get(e.igsid)?.username,
          text: e.text!,
          // An unanswered comment stays unanswered, even if the same person got a link with another comment.
          outcome: e.status === "no_match" || e.status === "paused" ? e.status : (person.get(e.igsid)?.status ?? e.status),
        }));
    })
    .sort((a, b) => b.at - a.at);
}

const median = (v: number[]) => (v.length ? [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] : null);

/** Totals for events in [from, to). */
export function totals(sources: Source[], comments: Comment[], from: number, to: number) {
  const inside = (at: number) => at >= from && at < to;
  const seen = comments.filter((c) => inside(c.at));
  // Funnel cohort: each person once per automation, at the furthest point they reached.
  const cohort = new Map<string, DmStatus>();
  for (const c of seen) {
    const key = `${c.id}:${c.igsid}`;
    const best = cohort.get(key);
    if (!best || (!GOT_DM.includes(best) && GOT_DM.includes(c.outcome))) cohort.set(key, c.outcome);
  }
  const reached = [...cohort.values()];

  let dms = 0, links = 0;
  const followed = new Set<string>(), emails = new Set<string>(), claims: number[] = [];
  for (const s of sources) {
    const asked = new Set<string>(), lastText = new Map<string, number>();
    for (const e of [...s.events].sort((a, b) => a.at - b.at)) {
      if (e.text !== undefined && e.status !== "link_sent") lastText.set(e.igsid, e.at);
      if (e.status === "follow_asked") asked.add(e.igsid);
      if (!inside(e.at)) continue;
      if (GOT_DM.includes(e.status)) dms++;
      if (e.email) emails.add(e.email);
      if (e.status !== "link_sent") continue;
      links++;
      if (asked.has(e.igsid)) followed.add(e.igsid);
      const start = lastText.get(e.igsid);
      if (start !== undefined && e.text === undefined) claims.push(e.at - start);
    }
  }
  const delivered = reached.filter((s) => s === "link_sent").length;
  return {
    comments: seen.length,
    people: new Set(seen.map((c) => c.igsid)).size,
    dms,
    links,
    followed: followed.size,
    emails: emails.size,
    claimMs: median(claims),
    funnel: { commented: reached.length, gotDm: reached.filter((s) => GOT_DM.includes(s)).length, delivered },
    conversion: reached.length ? Math.round((delivered / reached.length) * 100) : null,
  };
}

/**
 * Per-day buckets for the last `days` local days, oldest first. `offset` is minutes east of UTC.
 * shortcut: one offset for the whole range, so days before a clock change are an hour off; use Intl if that matters.
 */
export function perDay(sources: Source[], comments: Comment[], days: number, offset: number, now = Date.now()) {
  const start = rangeStart(days, offset, now);
  const out = Array.from({ length: days }, (_, i) => ({ day: start + i * DAY, comments: 0, dms: 0, links: 0, newPeople: 0 }));
  const slot = (at: number) => out[Math.floor((at - start) / DAY)];
  const first = new Map<string, number>(); // comments run newest first, so the last write is the earliest
  for (const c of comments) {
    first.set(c.igsid, c.at);
    const d = slot(c.at);
    if (d) d.comments++;
  }
  for (const at of first.values()) {
    const d = slot(at);
    if (d) d.newPeople++;
  }
  for (const e of sources.flatMap((s) => s.events)) {
    const d = slot(e.at);
    if (!d) continue;
    if (GOT_DM.includes(e.status)) d.dms++;
    if (e.status === "link_sent") d.links++;
  }
  return out;
}

/** Local midnight at the start of a `days`-day range that ends today. */
export const rangeStart = (days: number, offset: number, now = Date.now()) =>
  Math.floor((now + offset * 60_000) / DAY) * DAY - offset * 60_000 - (days - 1) * DAY;

/** Comments by weekday (Monday first) and local hour. */
export function heatmap(comments: Comment[], offset: number) {
  const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const c of comments) {
    const d = new Date(c.at + offset * 60_000);
    grid[(d.getUTCDay() + 6) % 7][d.getUTCHours()]++;
  }
  return grid;
}

const STOP = new Set("the a an and or to of in on is it i me my you your for this that with please pls plz send can hai ka ki ke ko se bhai sir bro mujhe".split(" "));

/** Most used words and emoji, counted once per comment. */
export function topWords(comments: Comment[], limit = 8) {
  const count = new Map<string, number>();
  for (const c of comments)
    for (const w of new Set(c.text.toLowerCase().match(/[\p{L}\p{M}\p{N}_]{2,}|\p{Extended_Pictographic}/gu)))
      if (!STOP.has(w)) count.set(w, (count.get(w) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit).map(([word, n]) => ({ word, n }));
}

export function countOutcomes(comments: Comment[]) {
  const count = new Map<DmStatus, number>();
  for (const c of comments) count.set(c.outcome, (count.get(c.outcome) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1]).map(([status, n]) => ({ status, n }));
}

/** One row per person across all automations, most active first. */
export function listPeople(sources: Source[], comments: Comment[]): Fan[] {
  const people = new Map<string, Fan & { ids: Set<string> }>();
  for (const c of comments) {
    // Comments arrive newest first, so the first one seen is the latest.
    const p = people.get(c.igsid) ?? { igsid: c.igsid, comments: 0, links: 0, automations: 0, first: c.at, last: c.at, text: c.text, ids: new Set<string>() };
    p.username ??= c.username;
    p.comments++;
    p.first = c.at;
    p.ids.add(c.id);
    people.set(c.igsid, p);
  }
  for (const r of sources.flatMap((s) => s.rows)) {
    const p = people.get(r.igsid);
    if (!p) continue;
    if (r.status === "link_sent") p.links++;
    p.email ??= r.email;
  }
  return [...people.values()]
    .map(({ ids, ...p }) => ({ ...p, automations: ids.size }))
    .sort((a, b) => b.comments - a.comments || b.last - a.last);
}
