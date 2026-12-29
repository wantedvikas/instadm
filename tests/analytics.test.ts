import { test } from "node:test";
import assert from "node:assert/strict";
import { countOutcomes, heatmap, listComments, listPeople, perDay, rangeStart, topWords, totals, type Source } from "../lib/analytics.ts";
import { summarize, type DmEvent } from "../lib/util.ts";

const IST = 330;
const now = Date.parse("2026-12-29T12:00:00Z");
const at = (iso: string) => Date.parse(iso);
const source = (id: string, events: DmEvent[]): Source => ({ id, events, rows: summarize(events).rows });
const sources = [
  source("1", [
    { at: at("2026-12-28T18:40:00Z"), igsid: "a", username: "asha", text: "LINK please 🔥", status: "button_sent" }, // 29 Dec 00:10 in India
    { at: at("2026-12-28T18:41:00Z"), igsid: "a", status: "follow_asked" },
    { at: at("2026-12-28T18:42:00Z"), igsid: "a", status: "link_sent", email: "a@b.co" },
    { at: at("2026-12-28T10:00:00Z"), igsid: "b", username: "bo", text: "price?", status: "no_match" },
    { at: at("2026-12-28T11:00:00Z"), igsid: "c", username: "cy", text: "link", status: "button_sent" },
  ]),
  source("2", [
    { at: at("2026-12-20T10:00:00Z"), igsid: "a", username: "asha", text: "link", status: "link_sent" },
    { at: at("2026-12-29T09:00:00Z"), igsid: "b", username: "bo", text: "link", status: "failed" },
  ]),
];
const comments = listComments(sources);

test("comments carry how far the person got", () => {
  assert.deepEqual(comments.map((c) => [c.username, c.outcome]), [["bo", "failed"], ["asha", "link_sent"], ["cy", "button_sent"], ["bo", "no_match"], ["asha", "link_sent"]]);
  assert.equal(countOutcomes(comments)[0].status, "link_sent");
});

test("totals, funnel and claim time cover only the window", () => {
  const t = totals(sources, comments, rangeStart(7, IST, now), now);
  assert.deepEqual(t.funnel, { commented: 4, gotDm: 2, delivered: 1 });
  assert.deepEqual([t.comments, t.people, t.dms, t.links, t.followed, t.emails, t.claimMs, t.conversion], [4, 3, 4, 1, 1, 1, 120_000, 25]);
  assert.equal(totals(sources, [], 0, 1).conversion, null);
});

test("days, hours and weekdays use the viewer's clock", () => {
  const days = perDay(sources, comments, 2, IST, now);
  assert.deepEqual(days.map((d) => [d.comments, d.dms, d.links, d.newPeople]), [[2, 1, 0, 2], [2, 3, 1, 0]]);
  assert.equal(new Date(days[1].day).toISOString(), "2026-12-28T18:30:00.000Z");
  assert.equal(heatmap(comments, IST)[1][0], 1); // Tuesday, just after midnight
});

test("words and people", () => {
  assert.deepEqual(topWords(comments, 2), [{ word: "link", n: 4 }, { word: "🔥", n: 1 }]);
  const [first] = listPeople(sources, comments);
  assert.deepEqual([first.username, first.comments, first.links, first.automations, first.text], ["bo", 2, 0, 2, "link"]);
  assert.equal(listPeople(sources, comments).find((p) => p.igsid === "a")?.email, "a@b.co");
});
