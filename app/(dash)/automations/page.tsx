import Link from "next/link";
import { loadDashboard } from "../../data";
import { DeleteButton, PauseButton } from "../../Forms";
import { Icon } from "../../icons";
import { Live } from "../../Live";
import { ActiveBadge, AutomationCell, Empty, day, deliveryLabel, num, triggerLabel } from "../../ui";
import { getNextReel } from "@/lib/store";

export default async function AutomationsPage() {
  const [{ automations, rev, offset }, next] = await Promise.all([loadDashboard(), getNextReel()]);
  const active = automations.filter((a) => a.rule.enabled).length;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Automations <Live rev={rev} /></h1>
          <p className="muted">{active} of {automations.length} active</p>
        </div>
        <div className="actions">
          {!next && <Link href="/automations/next-reel" className="button ghost"><Icon name="calendar" size={16} />Next reel</Link>}
          <Link href="/automations/dm-new" className="button ghost"><Icon name="chat" size={16} />DM or story reply</Link>
          <Link href="/automations/new" className="button primary"><Icon name="plus" size={16} />New automation</Link>
        </div>
      </header>

      {next && (
        <section className="panel callout">
          <Icon name="calendar" size={20} />
          <div>
            <b>Next reel automation</b>
            <p className="muted">
              {next.rule.enabled ? "Switches on with the first comment on your next reel." : "Paused, so it won't attach to a reel until you switch it on."} Trigger: {next.rule.keywords || "any comment"}.
            </p>
          </div>
          <div className="actions">
            <span className={`badge ${next.rule.enabled ? "info" : "muted"}`}>{next.rule.enabled ? "Waiting" : "Paused"}</span>
            <Link href="/automations/next-reel" className="button ghost small"><Icon name="edit" size={15} />Edit</Link>
            <DeleteButton mediaId="next" />
          </div>
        </section>
      )}

      <section className="panel">
        {automations.length === 0 ? (
          <Empty>No automations yet. <Link href="/automations/new">Pick a reel to automate</Link>.</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Automation</th><th>Trigger</th><th>Delivery</th><th className="num">Comments</th><th className="num">DMs</th><th className="num">Links</th><th>Status</th><th aria-label="Actions" /></tr>
              </thead>
              <tbody>
                {automations.map((a) => (
                  <tr key={a.mediaId}>
                    <td><AutomationCell a={a} sub={a.media ? `Posted ${day(Date.parse(a.media.timestamp), offset)}` : a.rule.source ? "Runs all the time" : "No longer on Instagram"} /></td>
                    <td className="clip">{triggerLabel(a.rule)}</td>
                    <td>{deliveryLabel(a.rule)}</td>
                    <td className="num">{num(a.stats.comments)}</td>
                    <td className="num">{num(a.stats.dmsSent)}</td>
                    <td className="num">{num(a.stats.linksDelivered)}</td>
                    <td><ActiveBadge on={a.rule.enabled} /></td>
                    <td>
                      <div className="actions">
                        <PauseButton mediaId={a.mediaId} enabled={a.rule.enabled} />
                        <Link href={`/automations/${a.mediaId}`} className="button ghost small"><Icon name="edit" size={15} />Edit</Link>
                        <DeleteButton mediaId={a.mediaId} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
