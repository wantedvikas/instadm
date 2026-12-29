import Link from "next/link";
import { loadDashboard } from "../../data";
import { Live } from "../../Live";
import { Empty, Person, STATUS, StatusBadge, ago, day, num } from "../../ui";
import type { DmStatus } from "@/lib/util";

const PAGE = 50;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function CommentsPage({ searchParams }: PageProps<"/comments">) {
  const params = await searchParams;
  const [q, status, automation] = [one(params.q).trim(), one(params.status), one(params.automation)];
  const { comments, automations, rev, offset } = await loadDashboard();
  const titles = new Map(automations.map((a) => [a.mediaId, a.title]));

  const needle = q.toLowerCase().replace(/^@/, "");
  const found = comments.filter(
    (c) =>
      (!status || c.outcome === status) &&
      (!automation || c.id === automation) &&
      (!needle || c.text.toLowerCase().includes(needle) || c.username?.toLowerCase().includes(needle)),
  );
  const pages = Math.max(1, Math.ceil(found.length / PAGE));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(one(params.page))) || 1));
  const href = (p: number) => `/comments?${new URLSearchParams({ q, status, automation, page: String(p) })}`;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Comments <Live rev={rev} /></h1>
          <p className="muted">Every comment, DM and story reply your automations handled</p>
        </div>
      </header>

      <section className="panel">
        <form className="filters" action="/comments">
          <input type="search" name="q" defaultValue={q} placeholder="Search text or username" aria-label="Search comments" />
          <select name="status" defaultValue={status} aria-label="Status">
            <option value="">Any status</option>
            {(Object.keys(STATUS) as DmStatus[]).map((s) => <option key={s} value={s}>{STATUS[s][0]}</option>)}
          </select>
          <select name="automation" defaultValue={automation} aria-label="Automation">
            <option value="">All automations</option>
            {automations.map((a) => <option key={a.mediaId} value={a.mediaId}>{a.title}</option>)}
          </select>
          <button className="button">Filter</button>
          {(q || status || automation) && <Link href="/comments" className="button ghost">Clear</Link>}
          <span className="muted">{num(found.length)} found</span>
        </form>

        {found.length === 0 ? (
          <Empty>{comments.length ? "Nothing matches these filters." : "No comments yet. They appear here as soon as someone comments on an automated reel."}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Person</th><th>Comment</th><th>Automation</th><th>Result</th><th>When</th></tr></thead>
              <tbody>
                {found.slice((page - 1) * PAGE, page * PAGE).map((c) => (
                  <tr key={`${c.id}-${c.igsid}-${c.at}`}>
                    <td><Person username={c.username} small /></td>
                    <td className="wrap-text">{c.text || <span className="muted">No text</span>}</td>
                    <td className="clip"><Link href={`/automations/${c.id}`}>{titles.get(c.id)}</Link></td>
                    <td><StatusBadge status={c.outcome} /></td>
                    <td className="muted nowrap" title={day(c.at, offset, { dateStyle: undefined, day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}>{ago(c.at, offset)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <div className="pager">
            {page > 1 && <Link href={href(page - 1)} className="button ghost small">Newer</Link>}
            <span className="muted">Page {page} of {pages}</span>
            {page < pages && <Link href={href(page + 1)} className="button ghost small">Older</Link>}
          </div>
        )}
      </section>
    </>
  );
}
