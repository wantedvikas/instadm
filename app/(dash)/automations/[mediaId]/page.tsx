import Link from "next/link";
import { notFound } from "next/navigation";
import { RANGES, loadDashboard, parseRange } from "../../../data";
import { Bubbles, Headline, Heatmap, Outcomes, Pairs, Words } from "../../../charts";
import { DeleteButton, PauseButton } from "../../../Forms";
import { Icon } from "../../../icons";
import { Live } from "../../../Live";
import { RuleForm } from "../../../RuleForm";
import { ActiveBadge, Empty, Panel, Person, Ranges, StatusBadge, Thumb, ago, day, num, reelTitle } from "../../../ui";
import { countOutcomes, heatmap, listComments, perDay, rangeStart, topWords, totals } from "@/lib/analytics";
import { listVideos } from "@/lib/ig";
import { DEFAULT_DM_RULE, DEFAULT_RULE } from "@/lib/store";
import { isRuleId } from "@/lib/util";

export default async function AutomationPage({ params, searchParams }: PageProps<"/automations/[mediaId]">) {
  const { mediaId } = await params;
  const range = parseRange((await searchParams).range);
  const isDm = mediaId.startsWith("dm-"); // triggered by a message instead of a reel comment
  if (mediaId !== "dm-new" && !isRuleId(mediaId)) notFound();

  const { account, videos, automations, rev, offset, now } = await loadDashboard();
  const existing = automations.find((a) => a.mediaId === mediaId);
  if (isDm && !existing && mediaId !== "dm-new") notFound();
  let media = existing?.media ?? videos.find((v) => v.id === mediaId);
  if (!media && !isDm) {
    // Posted since the cached list was read.
    media = (await listVideos(account.igId, true).catch(() => [])).find((v) => v.id === mediaId);
  }

  const own = existing ? [{ id: mediaId, events: existing.events, rows: existing.stats.rows }] : [];
  const comments = listComments(own);
  const from = rangeStart(range, offset, now);
  const inRange = comments.filter((c) => c.at >= from);
  const missed = inRange.filter((c) => c.outcome === "no_match");
  const t = totals(own, comments, from, now);
  const days = perDay(own, comments, range, offset, now);
  const rows = existing?.stats.rows ?? [];
  const showEmail = existing?.rule.askEmail || rows.some((r) => r.email);
  const title = isDm ? (existing?.title ?? "DM or story reply") : (reelTitle(media) ?? (media ? "Untitled reel" : `Reel ${mediaId}`));

  return (
    <>
      <header className="page-head">
        <div className="cell">
          {isDm ? <span className="thumb icon lg"><Icon name="chat" size={20} /></span> : <Thumb media={media} size={54} />}
          <div>
            <div className="crumbs"><Link href="/automations">Automations</Link> / {existing ? "Details" : "New"}</div>
            <h1 className="one-line">{title}</h1>
            {media && (
              <p className="muted">
                Posted {day(Date.parse(media.timestamp), offset, { day: "numeric", month: "short", year: "numeric" })}, {num(media.comments_count ?? 0)} comments{media.like_count !== undefined && `, ${num(media.like_count)} likes`}.{" "}
                <a href={media.permalink} target="_blank" rel="noreferrer">View on Instagram</a>
              </p>
            )}
          </div>
        </div>
        {existing && (
          <div className="actions">
            <Live rev={rev} />
            <ActiveBadge on={existing.rule.enabled} />
            <PauseButton mediaId={mediaId} enabled={existing.rule.enabled} />
            <DeleteButton mediaId={mediaId} />
          </div>
        )}
      </header>

      {existing && comments.length > 0 && (
        <>
          <div className="section-head"><h2>Performance</h2><Ranges path={`/automations/${mediaId}`} range={range} all={RANGES} /></div>
          <Headline now={t} before={totals(own, comments, from - range * 86_400_000, from)} days={days} prev={perDay(own, comments, range, offset, from - 1)} offset={offset} label={isDm ? "Messages" : "Comments"} />
          <div className="split">
            <Panel title="What people write">{inRange.length ? <Words words={topWords(inRange, 6)} /> : <Empty>Nothing in this range.</Empty>}</Panel>
            <Panel title={isDm ? "Where messages ended up" : "Where comments ended up"}>{inRange.length ? <Outcomes outcomes={countOutcomes(inRange)} t={t} /> : <Empty>Nothing in this range.</Empty>}</Panel>
          </div>
          <div className="split">
            <Panel title="DMs and links per day"><Pairs days={days} offset={offset} /></Panel>
            <Panel title="New people per day" note="first time on this automation"><Bubbles days={days} offset={offset} /></Panel>
          </div>
          <div className="split">
            <Panel title="When people comment" note="in your time zone"><Heatmap grid={heatmap(inRange, offset)} /></Panel>
            <Panel title="Missed by your keywords">{missed.length ? <Words words={topWords(missed, 6)} color="var(--blue)" /> : <Empty>Every comment matched a keyword.</Empty>}</Panel>
          </div>
        </>
      )}

      <div className="section-head settings"><h2>{existing ? "Settings" : "Set up the DM"}</h2></div>
      <RuleForm mediaId={mediaId} rule={existing ? { ...DEFAULT_RULE, ...existing.rule } : isDm ? DEFAULT_DM_RULE : DEFAULT_RULE} username={account.username} />

      {existing && (
        <Panel
          title={isDm ? "People" : "Commenters"}
          note={rows.length ? num(rows.length) : undefined}
          action={rows.length > 0 && <a href={`/api/export/${mediaId}`} className="button ghost small" download><Icon name="download" size={15} />Export CSV</a>}
        >
          {rows.length === 0 ? (
            <Empty>{isDm ? "No one yet. Everyone who triggers this shows up here." : "No comments yet. Each new comment on this reel shows up here."}</Empty>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>{isDm ? "Person" : "Commenter"}</th><th>{isDm ? "Message" : "Comment"}</th>{showEmail && <th>Email</th>}<th>Result</th><th>When</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.igsid}>
                      <td><Person username={r.username} small /></td>
                      <td className="wrap-text">{r.text || "–"}</td>
                      {showEmail && <td className="clip">{r.email || "–"}</td>}
                      <td><StatusBadge status={r.status} /></td>
                      <td className="muted nowrap">{ago(r.at, offset)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}
    </>
  );
}
