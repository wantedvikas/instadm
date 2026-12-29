import { Redis } from "@upstash/redis";
import type { DmEvent, DmSource } from "./util";

// Vercel's Upstash integration sets KV_REST_API_*; a direct Upstash setup uses UPSTASH_REDIS_REST_*.
const redis = new Redis({
  url: process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN!,
});

const WEEK = 7 * 24 * 60 * 60;

export type Account = { igId: string; username: string };

export type Rule = {
  enabled: boolean;
  keywords: string; // comma-separated, empty = any comment
  replyText: string; // first DM sent as a reply to the comment
  linkMessage: string; // the promised link / repo / code
  followGate: boolean;
  followText: string; // sent when follow gate is on and they don't follow yet
  // Button labels (max 20 chars); missing on older rules, so read them through DEFAULT_RULE.
  linkLabels?: string; // one line per URL in the link message (comma-separated on older rules)
  accessLabel?: string;
  profileLabel?: string;
  followedLabel?: string;
  askEmail?: boolean; // ask for an email before sending the link
  emailText?: string;
  source?: DmSource; // set only on automations triggered by a DM / story reply instead of a reel comment
  publicReply?: string; // replies posted under the comment, one per line (random pick); empty = off; missing on older rules
};

export const getAccount = () => redis.get<Account>("account");
export const setAccount = (a: Account) => redis.set("account", a);

export const DEFAULT_RULE: Rule = {
  enabled: true,
  keywords: "",
  replyText: "Hey {username}! Thanks for the comment 🙌 Here's what I promised:",
  linkMessage: "",
  followGate: false,
  followText: "Almost there! Please follow me first, then tap “I followed ✅” and I'll send the link 🙏",
  linkLabels: "",
  accessLabel: "Send me the access",
  profileLabel: "Open profile",
  followedLabel: "I followed ✅",
  askEmail: false,
  emailText: "Last step! Reply with your email and I'll send the link right away 📧",
  publicReply: "Sent you a DM 📩\nCheck your DMs 🔥\nJust sent it to you! Check message requests if you don't see it 📬\nIt's in your inbox, enjoy 🙌\nDone! Have a look at your DMs ✅",
};

/** Starting point for a new DM / story reply automation. */
export const DEFAULT_DM_RULE: Rule = {
  ...DEFAULT_RULE,
  source: "both",
  replyText: "Hey {username}! Here's what you asked for:",
  publicReply: "",
};

export const getRules = async () => (await redis.hgetall<Record<string, Rule>>("rules")) ?? {};
export const getRule = (mediaId: string) => redis.hget<Rule>("rules", mediaId);
export const setRule = (mediaId: string, rule: Rule) => redis.hset("rules", { [mediaId]: rule });
export const deleteRule = (mediaId: string) => Promise.all([redis.hdel("rules", mediaId), redis.del(`events:${mediaId}`)]);

/**
 * "Next reel": a rule set up before the reel exists. The first comment on a reel published after
 * createdAt attaches it as a normal per-reel rule.
 * shortcut: one waiting automation at a time; add caption matching if several reels get scheduled at once.
 */
export type NextReel = { rule: Rule; createdAt: number };
export const getNextReel = () => redis.get<NextReel>("nextReel");
export const setNextReel = (n: NextReel) => redis.set("nextReel", n);
export const deleteNextReel = () => redis.del("nextReel");
/** Atomic read-and-remove, so two simultaneous first comments can't both attach it. */
export const takeNextReel = () => redis.getdel<NextReel>("nextReel");

// shortcut: keeps the latest 1000 events per video; move to a real database if videos get more comments than that.
export async function logEvent(mediaId: string, e: DmEvent) {
  await Promise.all([redis.lpush(`events:${mediaId}`, e), redis.incr("rev")]);
  await redis.ltrim(`events:${mediaId}`, 0, 999);
}
/** Goes up with every event, so an open dashboard can tell cheaply whether anything new happened. */
export const getRev = async () => (await redis.get<number>("rev")) ?? 0;
export const getEvents = async (mediaId: string) => (await redis.lrange<DmEvent>(`events:${mediaId}`, 0, 999)) ?? [];

// shortcut: one pending video per commenter (latest comment wins); store a list if people often comment on several videos at once.
export const setPending = (igsid: string, mediaId: string) => redis.set(`pending:${igsid}`, mediaId, { ex: WEEK });
export const getPending = (igsid: string) => redis.get<string>(`pending:${igsid}`);
export const clearPending = (igsid: string) => redis.del(`pending:${igsid}`);

// Remembered for a week so a retry or a second reel doesn't ask again; the lasting copy is on the automation's events.
export const setEmail = (igsid: string, email: string) => redis.set(`email:${igsid}`, email, { ex: WEEK });
export const getEmail = (igsid: string) => redis.get<string>(`email:${igsid}`);

/** True the first time an id is seen within `ex` seconds (Meta can redeliver webhooks). */
export const firstTime = async (id: string, ex = WEEK) => (await redis.set(`seen:${id}`, 1, { nx: true, ex })) === "OK";
