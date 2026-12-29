// Pure helpers (no imports from the app) so they can be unit-tested with plain `node --test`.
import { createHmac, timingSafeEqual } from "node:crypto";

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Meta signs webhook bodies: X-Hub-Signature-256: sha256=<hmac of raw body>. Any listed secret may match. */
export function verifySignature(rawBody: string, header: string | null, secrets: (string | undefined)[]) {
  if (!header?.startsWith("sha256=")) return false;
  return secrets.some(
    (s) => !!s && safeEqual(header, "sha256=" + createHmac("sha256", s).update(rawBody).digest("hex")),
  );
}

/** Empty keyword list = every comment matches. Otherwise any comma-separated keyword as a whole word, case-insensitive. */
export function matchesKeyword(text: string, keywords: string) {
  const list = keywords.split(",").map((k) => k.trim().toLowerCase()).filter(Boolean);
  if (list.length === 0) return true;
  const words = text.toLowerCase().split(/[^\p{L}\p{N}_]+/u);
  return list.some((k) => (k.includes(" ") ? text.toLowerCase().includes(k) : words.includes(k)));
}

/** Automation ids: an Instagram media id for a reel, or "dm-<time>" for one triggered by DMs / story replies. */
export const isRuleId = (id: string) => /^(\d+|dm-\d+)$/.test(id);

export const hasKeywords = (keywords: string) => keywords.split(",").some((k) => k.trim());

export type DmSource = "dm" | "story" | "both";

/**
 * The DM automation an incoming message triggers. A keyword match beats a catch-all, and only story replies
 * can use a catch-all: answering every single DM would talk over real conversations.
 */
export function pickDmRule<R extends { enabled: boolean; keywords: string; source?: DmSource }>(
  rules: Record<string, R>,
  text: string,
  isStoryReply: boolean,
) {
  const hits = Object.entries(rules).filter(
    ([, r]) =>
      r.enabled &&
      (r.source === "both" || r.source === (isStoryReply ? "story" : "dm")) &&
      (hasKeywords(r.keywords) ? matchesKeyword(text, r.keywords) : r.source === "story"),
  );
  const [id, rule] = hits.find(([, r]) => hasKeywords(r.keywords)) ?? hits[0] ?? [];
  return id && rule ? { id, rule } : null;
}

/** First email address in a message, lower-cased. */
export const findEmail = (text: string) =>
  text.match(/[^\s@<>,;:"'()]{1,64}@[a-z0-9.-]{1,180}\.[a-z]{2,24}/i)?.[0].toLowerCase() ?? null;

/**
 * The one DM Instagram lets us send in reply to a comment.
 * Without the follow gate or email question it carries the link itself, so no reply/webhook round-trip is needed.
 */
export function firstDm(
  rule: { replyText: string; linkMessage: string; followGate: boolean; askEmail?: boolean },
  username: string,
) {
  const greeting = rule.replyText.replaceAll("{username}", username).trim();
  if (rule.followGate || rule.askEmail) return { text: greeting, withButton: true };
  return { text: [greeting, rule.linkMessage.trim()].filter(Boolean).join("\n\n").slice(0, 1000), withButton: false };
}

/** Whether a commented-on post can take the waiting "Next reel" automation: a video published after it was set up. */
export function isFreshReel(media: { timestamp?: string; media_type?: string }, since: number) {
  return media.media_type === "VIDEO" && Date.parse(media.timestamp ?? "") >= since;
}

/** What happened to one commenter on one automated video. Comment events carry `text`. */
export type DmStatus = "paused" | "no_match" | "failed" | "button_sent" | "follow_asked" | "email_asked" | "link_sent";
export type DmEvent = { at: number; igsid: string; username?: string; text?: string; email?: string; status: DmStatus };
export type Person = { igsid: string; username?: string; text?: string; email?: string; at: number; status: DmStatus };

// Later in this list = further along; a person's row shows the furthest status they reached.
const RANK: DmStatus[] = ["paused", "no_match", "failed", "button_sent", "follow_asked", "email_asked", "link_sent"];
const DM_SENT: DmStatus[] = ["button_sent", "follow_asked", "email_asked", "link_sent"];

/** Per-video analytics: one row per commenter plus totals. */
export function summarize(events: DmEvent[]) {
  const people = new Map<string, Person>();
  for (const e of [...events].sort((a, b) => a.at - b.at)) {
    const p = people.get(e.igsid) ?? { igsid: e.igsid, at: e.at, status: e.status };
    if (e.username) p.username = e.username;
    if (e.text !== undefined) p.text = e.text;
    if (e.email) p.email = e.email;
    if (RANK.indexOf(e.status) >= RANK.indexOf(p.status)) p.status = e.status;
    p.at = e.at;
    people.set(e.igsid, p);
  }
  const rows = [...people.values()].sort((a, b) => b.at - a.at);
  return {
    rows,
    comments: events.filter((e) => e.text !== undefined).length,
    dmsSent: events.filter((e) => DM_SENT.includes(e.status)).length,
    linksDelivered: rows.filter((r) => r.status === "link_sent").length,
  };
}

/** Percent change from `before` to `after`; null when there is nothing to compare against. */
export const change = (after: number, before: number) => (before ? Math.round(((after - before) / before) * 100) : null);

/** One random non-empty line, so public replies aren't identical on every comment. */
export function pickLine(text: string, rand = Math.random) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  return lines.length ? lines[Math.floor(rand() * lines.length)] : null;
}

/** Signed session value: "<igId>.<hmac>". */
export function signValue(value: string, secret: string) {
  return value + "." + createHmac("sha256", secret).update(value).digest("hex");
}

export function readSigned(signed: string | undefined, secret: string) {
  if (!signed) return null;
  const i = signed.lastIndexOf(".");
  if (i < 1) return null;
  const value = signed.slice(0, i);
  return safeEqual(signed, signValue(value, secret)) ? value : null;
}
