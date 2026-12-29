import Link from "next/link";
import { Icon } from "./icons";
import type { Media } from "@/lib/ig";
import type { Rule } from "@/lib/store";
import type { DmSource, DmStatus } from "@/lib/util";

export const STATUS: Record<DmStatus, [label: string, tone: string]> = {
  link_sent: ["Link sent", "good"],
  follow_asked: ["Asked to follow", "warn"],
  email_asked: ["Asked for email", "warn"],
  button_sent: ["Waiting for tap", "info"],
  failed: ["Failed", "bad"],
  no_match: ["No keyword", "muted"],
  paused: ["Paused", "muted"],
};

export const StatusBadge = ({ status }: { status: DmStatus }) => (
  <span className={`badge ${STATUS[status][1]}`}>{STATUS[status][0]}</span>
);

export const ActiveBadge = ({ on }: { on: boolean }) => <span className={`badge ${on ? "good" : "muted"}`}>{on ? "Active" : "Paused"}</span>;

export const Avatar = ({ name, small }: { name?: string; small?: boolean }) => (
  <span className={small ? "avatar sm" : "avatar"} aria-hidden="true">{(name ?? "?").replace(/^[._]+/, "")[0]?.toUpperCase() ?? "?"}</span>
);

/** First line of the reel's caption, used as its title. */
export const reelTitle = (media?: Media) => media?.caption?.trim().split("\n")[0].trim() || undefined;

export const SOURCE_LABEL: Record<DmSource, string> = { dm: "Direct message", story: "Story reply", both: "DM or story reply" };

export const automationTitle = (rule: Rule, media: Media | undefined, videosError: boolean) =>
  rule.source ? SOURCE_LABEL[rule.source] : media ? (reelTitle(media) ?? "Untitled reel") : videosError ? "Reel" : "Deleted reel";

export const triggerLabel = (rule: Rule) => rule.keywords || (rule.source ? "Any reply" : "Any comment");

export const deliveryLabel = (rule: Rule) =>
  [rule.followGate && "Followers only", rule.askEmail && "Asks for email"].filter(Boolean).join(", ") || "Link in first DM";

/* eslint-disable @next/next/no-img-element -- Instagram CDN URLs expire; next/image would only cache dead links */
export const Thumb = ({ media, size = 48 }: { media?: Media; size?: number }) =>
  media ? (
    <img className="thumb" src={media.thumbnail_url ?? media.media_url} alt="" width={size} height={Math.round(size * 1.33)} loading="lazy" />
  ) : (
    <span className="thumb" style={{ width: size, height: Math.round(size * 1.33) }} />
  );
/* eslint-enable @next/next/no-img-element */

/** Thumbnail, title and one detail line for an automation. */
export const AutomationCell = ({ a, sub }: { a: { mediaId: string; rule: Rule; media?: Media; title: string }; sub: string }) => (
  <Link href={`/automations/${a.mediaId}`} className="cell">
    {a.rule.source ? <span className="thumb icon"><Icon name="chat" size={16} /></span> : <Thumb media={a.media} size={32} />}
    <span className="cell-text">
      <b>{a.title}</b>
      <small>{sub}</small>
    </span>
  </Link>
);

export const Person = ({ username, small }: { username?: string; small?: boolean }) => (
  <span className="cell">
    <Avatar name={username} small={small} />
    {username ? (
      <a href={`https://instagram.com/${username}`} target="_blank" rel="noreferrer">@{username}</a>
    ) : (
      <span className="muted">Name not shared</span>
    )}
  </span>
);

export const ago = (at: number, offset: number) => {
  const m = Math.round((Date.now() - at) / 60000);
  if (m < 1) return "now";
  if (m < 60) return `${m}m ago`;
  if (m < 1440) return `${Math.round(m / 60)}h ago`;
  return day(at, offset);
};

/** `offset` = minutes east of UTC on the viewer's device; the server's own clock is UTC. */
export const day = (at: number, offset: number, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
  new Date(at + offset * 60_000).toLocaleDateString("en-GB", { ...opts, timeZone: "UTC" });

export const num = (n: number) => n.toLocaleString("en-IN");

export const duration = (ms: number | null) => {
  if (ms === null) return "–";
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.round(s / 60)}m` : s < 86_400 ? `${Math.round(s / 3600)}h` : `${Math.round(s / 86_400)}d`;
};

/** Range switch; plain links, so the choice is in the URL. */
export const Ranges = ({ path, range, all }: { path: string; range: number; all: number[] }) => (
  <div className="segmented" role="group" aria-label="Date range">
    {all.map((r) => (
      <Link key={r} href={`${path}?range=${r}`} className={r === range ? "on" : ""} aria-current={r === range ? "true" : undefined} scroll={false}>
        {r} days
      </Link>
    ))}
  </div>
);

export const Panel = ({ title, note, action, className = "", children }: { title: string; note?: string; action?: React.ReactNode; className?: string; children: React.ReactNode }) => (
  <section className={`panel ${className}`}>
    <div className="panel-head">
      <h2>{title}</h2>
      {note && <span className="muted">{note}</span>}
      {action && <div className="panel-action">{action}</div>}
    </div>
    {children}
  </section>
);

/** Change against the period before: arrow, colour and number. `pts` is for differences between percentages. */
export const Delta = ({ value, pts }: { value: number | null; pts?: boolean }) =>
  value === null ? null : (
    <span className={`delta ${value > 0 ? "up" : value < 0 ? "down" : ""}`}>
      <i><Icon name={value > 0 ? "up" : value < 0 ? "down" : "minus"} size={10} /></i>
      {Math.abs(value)}{pts ? " pts" : "%"}
      <span className="sr">{value > 0 ? "more" : value < 0 ? "less" : "change"} than the period before</span>
    </span>
  );

export const Empty = ({ children }: { children: React.ReactNode }) => <p className="empty">{children}</p>;
