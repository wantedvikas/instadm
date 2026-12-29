import Link from "next/link";
import { loadDashboard } from "../../data";
import { Live } from "../../Live";
import { Empty, Person, ago, num } from "../../ui";
import { listPeople } from "@/lib/analytics";

const PAGE = 50;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function PeoplePage({ searchParams }: PageProps<"/people">) {
  const params = await searchParams;
  const [q, only] = [one(params.q).trim(), one(params.only)];
  const { sources, comments, rev, offset } = await loadDashboard();
  const people = listPeople(sources, comments);

  const needle = q.toLowerCase().replace(/^@/, "");
  const found = people.filter(
    (p) =>
      (!needle || p.username?.toLowerCase().includes(needle) || p.email?.includes(needle)) &&
      (only !== "email" || p.email) &&
      (only !== "repeat" || p.comments > 1) &&
      (only !== "nolink" || !p.links),
  );
  const pages = Math.max(1, Math.ceil(found.length / PAGE));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(one(params.page))) || 1));
  const href = (p: number) => `/people?${new URLSearchParams({ q, only, page: String(p) })}`;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>People <Live rev={rev} /></h1>
          <p className="muted">
            {num(people.length)} people, {num(people.filter((p) => p.comments > 1).length)} came back more than once, {num(people.filter((p) => p.email).length)} left an email
          </p>
        </div>
      </header>

      <section className="panel">
        <form className="filters" action="/people">
          <input type="search" name="q" defaultValue={q} placeholder="Search username or email" aria-label="Search people" />
          <select name="only" defaultValue={only} aria-label="Show">
            <option value="">Everyone</option>
            <option value="repeat">Commented more than once</option>
            <option value="email">Left an email</option>
            <option value="nolink">Never got a link</option>
          </select>
          <button className="button">Filter</button>
          {(q || only) && <Link href="/people" className="button ghost">Clear</Link>}
          <span className="muted">{num(found.length)} found</span>
        </form>

        {found.length === 0 ? (
          <Empty>{people.length ? "Nobody matches these filters." : "Nobody yet. Everyone who comments on an automated reel is listed here."}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Person</th><th className="num">Comments</th><th className="num">Automations</th><th className="num">Links</th><th>Email</th><th>Latest comment</th><th>First seen</th><th>Last seen</th></tr></thead>
              <tbody>
                {found.slice((page - 1) * PAGE, page * PAGE).map((p) => (
                  <tr key={p.igsid}>
                    <td><Person username={p.username} small /></td>
                    <td className="num">{p.comments}</td>
                    <td className="num">{p.automations}</td>
                    <td className="num">{p.links}</td>
                    <td className="clip">{p.email ?? <span className="muted">–</span>}</td>
                    <td className="clip">{p.text}</td>
                    <td className="muted nowrap">{ago(p.first, offset)}</td>
                    <td className="muted nowrap">{ago(p.last, offset)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <div className="pager">
            {page > 1 && <Link href={href(page - 1)} className="button ghost small">Previous</Link>}
            <span className="muted">Page {page} of {pages}</span>
            {page < pages && <Link href={href(page + 1)} className="button ghost small">Next</Link>}
          </div>
        )}
      </section>
    </>
  );
}
