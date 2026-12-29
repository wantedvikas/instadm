import { isLoggedIn } from "@/lib/session";
import { getRev } from "@/lib/store";

/** Polled by open dashboards; one tiny Redis read instead of reloading every event. */
export async function GET() {
  if (!(await isLoggedIn())) return new Response("Unauthorized", { status: 401 });
  return Response.json({ rev: await getRev() }, { headers: { "Cache-Control": "no-store" } });
}
