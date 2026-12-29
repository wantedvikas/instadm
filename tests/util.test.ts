import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { change, findEmail, firstDm, isFreshReel, isRuleId, matchesKeyword, pickDmRule, pickLine, summarize, readSigned, signValue, verifySignature } from "../lib/util.ts";

test("keywords", () => {
  assert.ok(matchesKeyword("anything", ""));
  assert.ok(matchesKeyword("Send me the LINK please", "link, repo"));
  assert.ok(matchesKeyword("repo!", "link, repo"));
  assert.ok(!matchesKeyword("linkedin", "link"));
  assert.ok(matchesKeyword("please send code now", "send code"));
  assert.ok(!matchesKeyword("nice video", "link"));
});

test("webhook signature", () => {
  const body = '{"object":"instagram"}';
  const sig = "sha256=" + createHmac("sha256", "s2").update(body).digest("hex");
  assert.ok(verifySignature(body, sig, [undefined, "s1", "s2"]));
  assert.ok(!verifySignature(body + " ", sig, ["s2"]));
  assert.ok(!verifySignature(body, null, ["s2"]));
  assert.ok(!verifySignature(body, sig, [undefined]));
});

test("signed session", () => {
  const v = signValue("12345", "secret");
  assert.equal(readSigned(v, "secret"), "12345");
  assert.equal(readSigned(v, "other"), null);
  assert.equal(readSigned("12345.deadbeef", "secret"), null);
  assert.equal(readSigned(undefined, "secret"), null);
});

test("first DM", () => {
  const rule = { replyText: "Hey {username}!", linkMessage: "https://x.dev", followGate: false };
  assert.deepEqual(firstDm(rule, "sam"), { text: "Hey sam!\n\nhttps://x.dev", withButton: false });
  assert.deepEqual(firstDm({ ...rule, followGate: true }, "sam"), { text: "Hey sam!", withButton: true });
  assert.equal(firstDm({ ...rule, replyText: "" }, "sam").text, "https://x.dev");
});

test("summarize", () => {
  const s = summarize([
    { at: 1, igsid: "a", username: "amy", text: "link pls", status: "button_sent" },
    { at: 2, igsid: "a", status: "follow_asked" },
    { at: 3, igsid: "a", status: "link_sent" },
    { at: 4, igsid: "b", username: "bob", text: "nice", status: "no_match" },
    { at: 5, igsid: "a", username: "amy", text: "thanks", status: "no_match" },
  ]);
  assert.equal(s.comments, 3);
  assert.equal(s.dmsSent, 3);
  assert.equal(s.linksDelivered, 1);
  assert.deepEqual(s.rows.map((r) => [r.username, r.status, r.text]), [["amy", "link_sent", "thanks"], ["bob", "no_match", "nice"]]);
});

test("change", () => {
  assert.equal(change(15, 10), 50);
  assert.equal(change(5, 0), null);
});

test("pickLine", () => {
  assert.equal(pickLine("a\n\n b \nc", () => 0.5), "b");
  assert.equal(pickLine("  \n", () => 0), null);
});

test("next reel only attaches to videos published after it was set up", () => {
  const since = Date.parse("2026-11-28T10:00:00Z");
  assert.ok(isFreshReel({ media_type: "VIDEO", timestamp: "2026-11-28T10:05:00+0000" }, since));
  assert.ok(isFreshReel({ media_type: "VIDEO", timestamp: "2026-11-28T10:00:00+0000" }, since));
  assert.ok(!isFreshReel({ media_type: "VIDEO", timestamp: "2026-11-27T09:00:00+0000" }, since)); // old reel
  assert.ok(!isFreshReel({ media_type: "IMAGE", timestamp: "2026-11-28T11:00:00+0000" }, since)); // photo post
  assert.ok(!isFreshReel({ media_type: "VIDEO" }, since)); // no timestamp
});

test("DM automations: source, keyword beats catch-all, never answers every DM", () => {
  const rules = {
    "123": { enabled: true, keywords: "" }, // reel automation, never triggered by a DM
    "dm-1": { enabled: true, keywords: "", source: "story" as const },
    "dm-2": { enabled: true, keywords: "price", source: "both" as const },
    "dm-3": { enabled: true, keywords: "course", source: "dm" as const },
    "dm-4": { enabled: false, keywords: "off", source: "dm" as const },
    "dm-5": { enabled: true, keywords: " , ", source: "both" as const }, // no real keyword
  };
  assert.equal(pickDmRule(rules, "Price please", false)?.id, "dm-2");
  assert.equal(pickDmRule(rules, "price?", true)?.id, "dm-2");
  assert.equal(pickDmRule(rules, "love this", true)?.id, "dm-1");
  assert.equal(pickDmRule(rules, "course", true)?.id, "dm-1"); // "dm" only: a story reply falls to the catch-all
  assert.equal(pickDmRule(rules, "hello", false), null);
  assert.equal(pickDmRule(rules, "off", false), null);
});

test("emails and automation ids", () => {
  assert.equal(findEmail("sure, it's Sam.K+ig@Mail.co.in."), "sam.k+ig@mail.co.in");
  assert.equal(findEmail("@sam check this"), null);
  assert.equal(findEmail("sam@gmail"), null);
  assert.ok(isRuleId("17841") && isRuleId("dm-1798") && !isRuleId("dm-new") && !isRuleId("../x"));
});

test("asking for an email holds the link back and keeps the address in the summary", () => {
  const rule = { replyText: "Hi", linkMessage: "https://x.dev", followGate: false, askEmail: true };
  assert.deepEqual(firstDm(rule, "sam"), { text: "Hi", withButton: true });
  const s = summarize([
    { at: 1, igsid: "a", text: "link", status: "button_sent" },
    { at: 2, igsid: "a", status: "email_asked" },
    { at: 3, igsid: "a", status: "link_sent", email: "a@b.co" },
  ]);
  assert.deepEqual([s.rows[0].status, s.rows[0].email, s.dmsSent], ["link_sent", "a@b.co", 3]);
});
