import Link from "next/link";
import { loadDashboard } from "../../../data";
import { Icon } from "../../../icons";
import { Live } from "../../../Live";
import { Empty, Thumb, ago, num, reelTitle } from "../../../ui";

export default async function NewAutomationPage() {
  const { videos, videosError, automations, rev, offset, now } = await loadDashboard({ fresh: true });
  const automated = new Set(automations.map((a) => a.mediaId));

  return (
    <>
      <header className="page-head">
        <div>
          <div className="crumbs"><Link href="/automations">Automations</Link> / New</div>
          <h1>Pick a reel <Live rev={rev} reels /></h1>
          <p className="muted">Newest first. A reel you just posted appears here on its own, no refresh needed.</p>
        </div>
      </header>

      <div className="options">
        <Link href="/automations/next-reel" className="panel callout">
          <Icon name="calendar" size={20} />
          <div><b>Reel not posted yet?</b><p className="muted">Set it up now. It switches on with the first comment on your next reel.</p></div>
        </Link>
        <Link href="/automations/dm-new" className="panel callout">
          <Icon name="chat" size={20} />
          <div><b>Not about a reel?</b><p className="muted">Answer keywords in your DMs, or replies to your stories.</p></div>
        </Link>
      </div>

      {videosError && <p className="notice bad">Could not load your reels. Check IG_ACCESS_TOKEN, then click Reconnect.</p>}
      {!videosError && videos.length === 0 && <Empty>No reels on this account yet.</Empty>}

      <div className="picker">
        {videos.map((v) => {
          const posted = Date.parse(v.timestamp);
          return (
            <Link key={v.id} href={`/automations/${v.id}`} className="pick">
              <Thumb media={v} size={160} />
              {automated.has(v.id) ? <span className="badge good pick-badge">Automated</span> : posted > now - 86_400_000 && <span className="badge info pick-badge">New</span>}
              <b>{reelTitle(v) ?? "Untitled reel"}</b>
              <small>{ago(posted, offset)}, {num(v.comments_count ?? 0)} comments{v.like_count !== undefined && `, ${num(v.like_count)} likes`}</small>
            </Link>
          );
        })}
      </div>
    </>
  );
}
