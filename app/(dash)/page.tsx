import Link from "next/link";
import { RANGES, loadDashboard, parseRange } from "../data";
import { Bubbles, Donut, Headline, Heatmap, Outcomes, Pairs, Spark, Stacks, Words, parts } from "../charts";
import { Icon } from "../icons";
import { Live } from "../Live";
import { Search } from "../Search";
import { ActiveBadge, AutomationCell, Avatar, Delta, Empty, Panel, Person, Ranges, StatusBadge, Thumb, ago, day, deliveryLabel, num, reelTitle, triggerLabel } from "../ui";
import { countOutcomes, heatmap, listComments, listPeople, perDay, rangeStart, topWords, totals } from "@/lib/analytics";
import { change } from "@/lib/util";

export default async function Overview({ searchParams }: PageProps<"/">) {
  const range = parseRange((await searchParams).range);
  const { automations, sources, comments, videos, videosError, rev, offset, now } = await loadDashboard();

  const from = rangeStart(range, offset, now);
  const inRange = comments.filter((c) => c.at >= from);
  const t = totals(sources, comments, from, now);
  const before = totals(sources, comments, from - range * 86_400_000, from);
  const days = perDay(sources, comments, range, offset, now);
  const prev = perDay(sources, comments, range, offset, from - 1);

  const byId = new Map(automations.map((a) => [a.mediaId, a]));
  const board = automations
    .map((a, i) => {
      const own = [sources[i]];
      const list = listComments(own);
      return { a, total: list.length, t: totals(own, list, from, now), days: perDay(own, list, range, offset, now) };
    })
    .sort((x, y) => y.t.comments - x.t.comments || y.t.funnel.delivered - x.t.funnel.delivered);
  const split = parts(board.map((b) => ({ id: b.a.mediaId, label: b.a.title, total: b.total, days: b.days })));
  const people = listPeople(sources, inRange);
  const missed = inRange.filter((c) => c.outcome === "no_match");
  const idle = videos.filter((v) => !byId.has(v.id)).sort((a, b) => (b.comments_count ?? 0) - (a.comments_count ?? 0)).slice(0, 5);
  const active = automations.filter((a) => a.rule.enabled).length;
  const full = automations.some((a) => a.events.length >= 1000);
  const [yesterday, today] = perDay(sources, comments, 2, offset, now);

  return (
    <>
      <div className="topbar">
        <Search />
        <Live rev={rev} />
        <Link href="/automations/new" className="button primary"><Icon name="plus" size={16} />New automation</Link>
      </div>
      <header className="page-head">
        <div>
          <h1>Overview</h1>
          <p className="muted">
            Comments, DMs and links from {day(from, offset)} to {day(now, offset, { day: "numeric", month: "short", year: "numeric" })}. {active} of {automations.length} automations active.
          </p>
        </div>
        <Ranges path="/" range={range} all={RANGES} />
      </header>

      {videosError && <p className="notice bad">Instagram didn&apos;t return your reels, so titles and thumbnails are missing. If this stays, click Reconnect.</p>}

      <Headline now={t} before={before} days={days} prev={prev} offset={offset} label="Comments and messages" />

      <div className="split">
        <Panel title="What people write" action={<Link href="/comments">All comments</Link>}>
          {inRange.length ? <Words words={topWords(inRange, 6)} /> : <Empty>The words people use most show up here.</Empty>}
        </Panel>
        <Panel title="Comments by automation"><Donut list={split} center="Comments" /></Panel>
      </div>

      <div className="split">
        <Panel title="DMs and links per day"><Pairs days={days} offset={offset} /></Panel>
        <Panel title="New people per day" note="first comment ever"><Bubbles days={days} offset={offset} /></Panel>
      </div>

      <div className="split">
        <Panel title="Where comments ended up">{inRange.length ? <Outcomes outcomes={countOutcomes(inRange)} t={t} /> : <Empty>Nothing in this range.</Empty>}</Panel>
        <Panel title="Each day by automation"><Stacks days={days} offset={offset} list={split} /></Panel>
      </div>

      <div className="split">
        <Panel title="When people comment" note="in your time zone"><Heatmap grid={heatmap(inRange, offset)} /></Panel>
        <section className="wallet" aria-label="Latest comments">
          <div className="wallet-top">
            <span>Today</span>
            <div className="stat"><div><strong>{num(today.comments)} comments</strong></div></div>
            <p><Delta value={change(today.comments, yesterday.comments)} /> {num(yesterday.comments)} yesterday</p>
          </div>
          <Spark values={days.map((d) => d.comments)} h={48} />
          <div className="wallet-body">
            <div className="actions">
              <Link href="/comments" className="button pill">All comments</Link>
              <Link href="/people" className="button pill">People</Link>
            </div>
            {comments.length === 0 ? <Empty>New comments and messages appear here on their own.</Empty> : (
              <ul className="feed">
                {comments.slice(0, 5).map((c) => (
                  <li key={`${c.id}-${c.igsid}-${c.at}`}>
                    <Avatar name={c.username} />
                    <div><b>{c.username ? `@${c.username}` : "Someone"}</b><p>{c.text || "No text"}</p></div>
                    <div><StatusBadge status={c.outcome} /><time>{ago(c.at, offset)}</time></div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      <div className="split one">
        <Panel title="Automations" note="busiest first" action={<Link href="/automations">Manage all</Link>}>
          {board.length === 0 ? (
            <Empty>No automations yet. <Link href="/automations/new">Pick a reel to start</Link>.</Empty>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Automation</th><th>Trigger</th><th>Trend</th><th className="num">Comments</th><th className="num">Got a DM</th><th className="num">Got the link</th><th>Conversion</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {board.slice(0, 8).map(({ a, t, days }) => (
                    <tr key={a.mediaId}>
                      <td><AutomationCell a={a} sub={deliveryLabel(a.rule)} /></td>
                      <td className="clip">{triggerLabel(a.rule)}</td>
                      <td className="trend"><Spark values={days.map((d) => d.comments)} /></td>
                      <td className="num">{num(t.comments)}</td>
                      <td className="num">{num(t.funnel.gotDm)}</td>
                      <td className="num">{num(t.funnel.delivered)}</td>
                      <td><div className="meter"><span><i style={{ width: `${t.conversion ?? 0}%` }} /></span>{t.conversion === null ? "–" : `${t.conversion}%`}</div></td>
                      <td><ActiveBadge on={a.rule.enabled} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      <div className="split three">
        <Panel title="Missed by your keywords" action={missed.length > 0 && <Link href="/comments?status=no_match">{num(missed.length)} comments</Link>}>
          {missed.length ? <><Words words={topWords(missed, 5)} color="var(--blue)" /><p className="takeaway">These people got no DM. Add the words that fit as keywords.</p></> : <Empty>Every comment matched a keyword.</Empty>}
        </Panel>
        <Panel title="Most active people" action={<Link href="/people">See all</Link>}>
          {people.length === 0 ? <Empty>Nobody yet in this range.</Empty> : (
            <ul className="rows">
              {people.slice(0, 6).map((p) => (
                <li key={p.igsid}><Person username={p.username} small /><span><b>{p.comments}</b> comments, <b>{p.links}</b> {p.links === 1 ? "link" : "links"}</span></li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Reels without an automation">
          {idle.length === 0 ? <Empty>{videosError ? "Reels could not be loaded." : "Every reel has an automation."}</Empty> : (
            <ul className="rows">
              {idle.map((v) => (
                <li key={v.id}>
                  <span className="cell"><Thumb media={v} size={30} /><span className="cell-text"><b>{reelTitle(v) ?? "Untitled reel"}</b><small>{num(v.comments_count ?? 0)} comments</small></span></span>
                  <Link href={`/automations/${v.id}`} className="button ghost small">Automate</Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
      {full && <p className="muted">Each automation keeps its latest 1,000 events, so older numbers for your busiest ones are incomplete.</p>}
    </>
  );
}
