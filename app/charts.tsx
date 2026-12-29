import type { perDay, totals } from "@/lib/analytics";
import { change, type DmStatus } from "@/lib/util";
import { Delta, STATUS, day, duration, num } from "./ui";

type Days = ReturnType<typeof perDay>;
type Totals = ReturnType<typeof totals>;
export type Part = { id: string; label: string; n: number; color: string };

/** Tiny trend line, stretched to its container's width. */
export function Spark({ values, h = 24 }: { values: number[]; h?: number }) {
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => `${(i * 100) / Math.max(1, values.length - 1)},${h - 2 - (v / max) * (h - 4)}`);
  return (
    <svg className="spark" viewBox={`0 0 100 ${h}`} height={h} preserveAspectRatio="none" aria-hidden="true">
      <path d={`M0,${h} L${pts.join(" L")} L100,${h} Z`} />
      <polyline points={pts.join(" ")} />
    </svg>
  );
}

/** Rounds up to an axis top that splits into four whole steps. */
const axisTop = (n: number) => {
  const step = Math.max(1, n / 4);
  const unit = 10 ** Math.floor(Math.log10(step));
  return 4 * unit * [1, 2, 2.5, 3, 4, 5, 6, 8, 10].find((m) => m * unit >= step && Number.isInteger(m * unit))!;
};

/** Shared frame for the per-day charts: dashed gridlines, day labels, one hoverable column per day. */
function Plot({ days, offset, top, label, tip, children }: { days: Days; offset: number; top: number; label: string; tip: (i: number) => React.ReactNode; children: (i: number) => React.ReactNode }) {
  const every = Math.ceil(days.length / 7);
  return (
    <div className="plot" role="img" aria-label={label}>
      <div className="plot-grid">{[4, 3, 2, 1, 0].map((i) => <span key={i} data-v={(top * i) / 4} />)}</div>
      <div className="plot-cols">
        {days.map((d, i) => (
          <div key={d.day} className="col">
            {children(i)}
            <div className={i > days.length / 2 ? "tip left" : "tip"}><b>{day(d.day, offset, { weekday: "short", day: "numeric", month: "short" })}</b>{tip(i)}</div>
            {(days.length - 1 - i) % every === 0 && <time>{day(d.day, offset)}</time>}
          </div>
        ))}
      </div>
    </div>
  );
}

const TipRow = ({ color, label, n }: { color?: string; label: string; n: number }) => (
  <span><i style={{ background: color }} />{label}<em>{num(n)}</em></span>
);

const Legend = ({ items }: { items: { label: string; color: string }[] }) => (
  <div className="legend">{items.map((i) => <span key={i.label}><i style={{ background: i.color }} />{i.label}</span>)}</div>
);

const Stat = ({ label, value, children }: { label: string; value: string; children?: React.ReactNode }) => (
  <div className="stat">
    <span>{label}</span>
    <div><strong>{value}</strong>{children}</div>
  </div>
);

/** Top of the page: comments per day over the same days last period, beside six numbers. */
export function Headline({ now: t, before: b, days, prev, offset, label }: { now: Totals; before: Totals; days: Days; prev: Days; offset: number; label: string }) {
  const max = axisTop(Math.max(...days.map((d) => d.comments), ...prev.map((d) => d.comments)));
  const line = (list: Days) => list.map((d, i) => `${((i + 0.5) * 100) / list.length},${100 - (d.comments / max) * 100}`).join(" ");
  const hasPrev = b.comments > 0;
  return (
    <section className="split headline" aria-label="Key numbers">
      <div>
        <div className="chart-head">
          <Stat label={label} value={num(t.comments)}><Delta value={change(t.comments, b.comments)} /></Stat>
          {hasPrev && <Legend items={[{ label: `Last ${days.length} days`, color: "var(--c1)" }, { label: "Period before", color: "var(--ghost)" }]} />}
        </div>
        <div className="lines" role="img" aria-label={`${label} per day. ${days.filter((d) => d.comments).map((d) => `${day(d.day, offset)}: ${d.comments}`).join(", ") || "None yet."}`}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--c1)" stopOpacity=".18" /><stop offset="1" stopColor="var(--c1)" stopOpacity="0" /></linearGradient></defs>
            {hasPrev && <polyline className="ghost" points={line(prev)} />}
            <polygon fill="url(#fade)" points={`${50 / days.length},100 ${line(days)} ${100 - 50 / days.length},100`} />
            <polyline points={line(days)} />
          </svg>
          <div className="plot-cols">
            {days.map((d, i) => (
              <div key={d.day} className="col">
                <u style={{ bottom: `${(d.comments / max) * 100}%` }} />
                <div className={i > days.length / 2 ? "tip left" : "tip"}>
                  <TipRow color="var(--c1)" label={day(d.day, offset)} n={d.comments} />
                  {hasPrev && <TipRow color="var(--ghost)" label={day(prev[i].day, offset)} n={prev[i].comments} />}
                  {hasPrev && <Delta value={change(d.comments, prev[i].comments)} />}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="ends"><time>{day(days[0].day, offset)}</time><time>{day(days[days.length >> 1].day, offset)}</time><time>Today</time></div>
      </div>
      <div className="stats">
        <Stat label="DMs sent" value={num(t.dms)}><Delta value={change(t.dms, b.dms)} /></Stat>
        <Stat label="Links delivered" value={num(t.links)}><Delta value={change(t.links, b.links)} /></Stat>
        <Stat label="Conversion" value={t.conversion === null ? "–" : `${t.conversion}%`}><Delta pts value={t.conversion === null || b.conversion === null ? null : t.conversion - b.conversion} /></Stat>
        <Stat label="People" value={num(t.people)}><Delta value={change(t.people, b.people)} /></Stat>
        <Stat label="Followed to unlock" value={num(t.followed)}><Delta value={change(t.followed, b.followed)} /></Stat>
        <Stat label="Emails collected" value={num(t.emails)}><Delta value={change(t.emails, b.emails)} /></Stat>
      </div>
    </section>
  );
}

/** Two bars a day: DMs sent and links delivered. */
export function Pairs({ days, offset }: { days: Days; offset: number }) {
  const top = axisTop(Math.max(...days.map((d) => d.dms)));
  const items = [{ label: "Links delivered", color: "var(--c1)" }, { label: "DMs sent", color: "var(--c1-soft)" }];
  return (
    <>
      <Legend items={items} />
      <Plot days={days} offset={offset} top={top} label={`DMs and links per day. ${days.filter((d) => d.dms).map((d) => `${day(d.day, offset)}: ${d.dms} DMs, ${d.links} links`).join("; ") || "None yet."}`}
        tip={(i) => <><TipRow {...items[0]} n={days[i].links} /><TipRow {...items[1]} n={days[i].dms} /></>}>
        {(i) => (
          <div className="pair">
            <i style={{ height: `${(days[i].links / top) * 100}%`, background: "var(--c1)" }} />
            <i style={{ height: `${(days[i].dms / top) * 100}%`, background: "var(--c1-soft)" }} />
          </div>
        )}
      </Plot>
    </>
  );
}

/** First-time commenters per day; both height and size show the count. */
export function Bubbles({ days, offset }: { days: Days; offset: number }) {
  const max = Math.max(...days.map((d) => d.newPeople));
  const top = axisTop(max * 1.15);
  const size = days.length > 40 ? 18 : days.length > 10 ? 30 : 46;
  return (
    <Plot days={days} offset={offset} top={top} label={`New people per day. ${days.filter((d) => d.newPeople).map((d) => `${day(d.day, offset)}: ${d.newPeople}`).join(", ") || "None yet."}`}
      tip={(i) => <TipRow color="var(--c3)" label="New people" n={days[i].newPeople} />}>
      {(i) => {
        const n = days[i].newPeople, px = Math.max(6, Math.sqrt(n / max) * size);
        return n > 0 && <s style={{ width: px, height: px, bottom: `calc(${(n / top) * 100}% - ${px / 2}px)` }} />;
      }}
    </Plot>
  );
}

const COLORS = ["var(--c1)", "var(--c2)", "var(--c3)", "var(--c4)"];

/** Busiest four automations by all-time comments plus "Others", so a colour stays with its automation when the range changes. */
export function parts(list: { id: string; label: string; total: number; days: Days }[]) {
  const ranked = [...list].sort((a, b) => b.total - a.total);
  const sum = (days: Days) => days.reduce((n, d) => n + d.comments, 0);
  const out = ranked.slice(0, 4).map((a, i) => ({ id: a.id, label: a.label, color: COLORS[i], n: sum(a.days), days: a.days.map((d) => d.comments) }));
  const rest = ranked.slice(4);
  if (rest.length) out.push({ id: "others", label: "Others", color: "var(--ghost)", n: rest.reduce((n, a) => n + sum(a.days), 0), days: rest[0].days.map((_, i) => rest.reduce((n, a) => n + a.days[i].comments, 0)) });
  return out;
}

export function Stacks({ days, offset, list }: { days: Days; offset: number; list: ReturnType<typeof parts> }) {
  const top = axisTop(Math.max(...days.map((d) => d.comments)));
  return (
    <>
      <Legend items={list} />
      <Plot days={days} offset={offset} top={top} label={`Comments per day by automation. ${list.map((p) => `${p.label}: ${p.n}`).join(", ")}`}
        tip={(i) => list.filter((p) => p.days[i]).map((p) => <TipRow key={p.id} color={p.color} label={p.label} n={p.days[i]} />)}>
        {(i) => (
          <div className="stack">
            {[...list].reverse().map((p) => p.days[i] > 0 && <i key={p.id} style={{ height: `${(p.days[i] / top) * 100}%`, background: p.color }} />)}
          </div>
        )}
      </Plot>
    </>
  );
}

export function Donut({ list, center }: { list: Part[]; center: string }) {
  const total = list.reduce((n, p) => n + p.n, 0);
  const shown = list.filter((p) => p.n);
  const gap = shown.length > 1 ? 1 : 0;
  const pct = (p: Part) => (total ? (p.n / total) * 100 : 0);
  return (
    <div className="donut">
      <div className="ring">
        <svg viewBox="0 0 120 120" role="img" aria-label={list.map((p) => `${p.label} ${Math.round(pct(p))}%`).join(", ")}>
          {!total && <circle cx="60" cy="60" r="50" stroke="var(--soft)" />}
          {shown.map((p, i) => (
            <circle key={p.id} cx="60" cy="60" r="50" stroke={p.color} pathLength={100} strokeDasharray={`${Math.max(0.5, pct(p) - gap)} 100`} strokeDashoffset={-shown.slice(0, i).reduce((n, q) => n + pct(q), 0)}>
              <title>{`${p.label}: ${num(p.n)}`}</title>
            </circle>
          ))}
        </svg>
        <div><span>{center}</span><strong>{num(total)}</strong></div>
      </div>
      <ul>
        {list.map((p) => <li key={p.id}><i style={{ background: p.color }} /><span title={p.label}>{p.label}</span><b>{Math.round(pct(p))}%</b></li>)}
      </ul>
    </div>
  );
}

// Furthest along first, darkest first; grey means no DM went out.
const OUTCOME: [DmStatus, string][] = [["link_sent", "#17326b"], ["button_sent", "#2a6ff0"], ["follow_asked", "#6ba4f8"], ["email_asked", "#b3d0fc"], ["no_match", "#c3c9d4"], ["paused", "#e0e4ea"], ["failed", "var(--bad)"]];

/** Where every comment ended up, as shares of one bar. */
export function Outcomes({ outcomes, t }: { outcomes: { status: DmStatus; n: number }[]; t: Totals }) {
  const total = outcomes.reduce((n, o) => n + o.n, 0);
  const list = OUTCOME.map(([status, color]) => ({ status, color, n: outcomes.find((o) => o.status === status)?.n ?? 0 })).filter((o) => o.n);
  return (
    <>
      <ul className="shares">
        {list.map((o) => (
          <li key={o.status}><span><i style={{ background: o.color }} />{STATUS[o.status][0]}</span><b>{((o.n / total) * 100).toFixed(1)}%</b><small>{num(o.n)}</small></li>
        ))}
      </ul>
      <div className="segments" aria-hidden="true">{list.map((o) => <i key={o.status} style={{ flexGrow: o.n, background: o.color }} title={`${STATUS[o.status][0]}: ${o.n}`} />)}</div>
      <p className="takeaway">
        <b>{num(t.funnel.gotDm)}</b> of {num(t.funnel.commented)} commenters got a DM and <b>{num(t.funnel.delivered)}</b> got the link
        {t.claimMs !== null && <>, typically <b>{duration(t.claimMs)}</b> after commenting</>}.
      </p>
    </>
  );
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const hour = (h: number) => `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;

/** When people comment, in the viewer's own time. */
export function Heatmap({ grid }: { grid: number[][] }) {
  const max = Math.max(1, ...grid.flat());
  const best = grid.flatMap((row, d) => row.map((n, h) => ({ d, h, n }))).reduce((a, b) => (b.n > a.n ? b : a));
  return (
    <>
      <div className="heat" role="img" aria-label={best.n ? `Busiest hour: ${WEEKDAYS[best.d]} at ${hour(best.h)} with ${best.n} comments.` : "No comments yet."}>
        {grid.map((row, d) => (
          <div key={d} className="heat-row">
            <span>{WEEKDAYS[d]}</span>
            {row.map((n, h) => (
              <div key={h} className="col" style={n ? { background: `color-mix(in oklab, var(--c1) ${Math.round(14 + (n / max) * 86)}%, white)` } : undefined}>
                <div className={h > 12 ? "tip left" : "tip"}><b>{WEEKDAYS[d]} {hour(h)}</b><TipRow color="var(--c1)" label="Comments" n={n} /></div>
              </div>
            ))}
          </div>
        ))}
        <div className="heat-row"><span />{HOURS.map((h) => <span key={h}>{h % 4 === 0 ? hour(h) : ""}</span>)}</div>
      </div>
      {best.n > 0 && <p className="takeaway">Busiest: <b>{WEEKDAYS[best.d]} at {hour(best.h)}</b>, {num(best.n)} comments in that hour.</p>}
    </>
  );
}

/** Ranked bars with the number at the end of each bar. */
export function Words({ words, color = "var(--c1)" }: { words: { word: string; n: number }[]; color?: string }) {
  const max = Math.max(1, ...words.map((w) => w.n));
  return (
    <ul className="words">
      {words.map((w) => (
        <li key={w.word}><span>{w.word}</span><div><i style={{ width: `${(w.n / max) * 86}%`, background: color }} /><b>{num(w.n)}</b></div></li>
      ))}
    </ul>
  );
}

