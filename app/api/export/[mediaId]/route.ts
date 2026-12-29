import { isLoggedIn } from "@/lib/session";
import { getEvents } from "@/lib/store";
import { isRuleId, summarize } from "@/lib/util";

// Strangers write these values; the leading quote stops a spreadsheet running one as a formula.
const cell = (v: string) => `"${v.replace(/^[=+\-@\t\r]/, "'$&").replaceAll('"', '""')}"`;

/** Everyone who triggered one automation, as CSV. */
export async function GET(_req: Request, ctx: RouteContext<"/api/export/[mediaId]">) {
  if (!(await isLoggedIn())) return new Response("Unauthorized", { status: 401 });
  const { mediaId } = await ctx.params;
  if (!isRuleId(mediaId)) return new Response("Bad request", { status: 400 });

  const { rows } = summarize(await getEvents(mediaId));
  const csv = [
    "username,comment,email,status,last_activity",
    ...rows.map((r) => [r.username ?? "", r.text ?? "", r.email ?? "", r.status, new Date(r.at).toISOString()].map(cell).join(",")),
  ].join("\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="commenters-${mediaId}.csv"`,
    },
  });
}
