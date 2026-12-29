import { cookies } from "next/headers";
import { getProfile, listVideos, type Media } from "@/lib/ig";
import { getAccount, getEvents, getRev, getRules } from "@/lib/store";
import { listComments } from "@/lib/analytics";
import { summarize } from "@/lib/util";
import { automationTitle } from "./ui";

/** Minutes east of UTC on the viewer's device, set by <Live>. UTC until the first visit has loaded. */
export async function getOffset() {
  const tz = Number((await cookies()).get("tz")?.value);
  return Number.isInteger(tz) && Math.abs(tz) <= 840 ? tz : 0;
}

export const RANGES = [7, 30, 90];
export const parseRange = (v: string | string[] | undefined) => RANGES.find((r) => String(r) === v) ?? 30;

/** Followers and post count; null when Instagram can't be reached, so the page still renders. */
export async function loadProfile(igId: string) {
  try {
    return await getProfile(igId);
  } catch (e) {
    console.error("Could not load the profile:", e);
    return null;
  }
}

/** Everything the dashboard pages show: the account's videos and each automation with its events and analytics. */
export async function loadDashboard({ fresh = false } = {}) {
  const account = (await getAccount())!; // the (dash) layout only renders pages once an account is connected
  const loadVideos = async () => {
    try {
      return await listVideos(account.igId, fresh);
    } catch (e) {
      console.error("Could not load videos:", e);
      return null;
    }
  };
  // `rev` is read first: an event landing mid-load then shows as new on the next pulse instead of being missed.
  const rev = await getRev();
  const [loaded, rules, offset] = await Promise.all([loadVideos(), getRules(), getOffset()]);
  const videos: Media[] = loaded ?? [];
  const byId = new Map(videos.map((v) => [v.id, v]));
  const automations = await Promise.all(
    Object.entries(rules).map(async ([mediaId, rule]) => {
      const events = await getEvents(mediaId);
      const media = byId.get(mediaId);
      return { mediaId, rule, media, events, stats: summarize(events), title: automationTitle(rule, media, !loaded) };
    }),
  );
  automations.sort((a, b) => (b.media?.timestamp ?? "").localeCompare(a.media?.timestamp ?? ""));
  const sources = automations.map((a) => ({ id: a.mediaId, events: a.events, rows: a.stats.rows }));
  return { account, videos, videosError: !loaded, automations, sources, comments: listComments(sources), rev, offset, now: Date.now() + 1 };
}
