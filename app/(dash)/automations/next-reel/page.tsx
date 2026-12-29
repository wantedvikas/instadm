import Link from "next/link";
import { DeleteButton } from "../../../Forms";
import { RuleForm } from "../../../RuleForm";
import { DEFAULT_RULE, getAccount, getNextReel } from "@/lib/store";

export default async function NextReelPage() {
  const [account, next] = await Promise.all([getAccount(), getNextReel()]);

  return (
    <>
      <header className="page-head">
        <div>
          <div className="crumbs">
            <Link href="/automations">Automations</Link> / Next reel
          </div>
          <h1>Next reel automation</h1>
          <p className="muted">
            For a reel you haven&apos;t posted yet. Schedule it in the Instagram app as usual: the first comment on the next reel
            you publish switches this on, and that commenter gets the DM too.
          </p>
        </div>
        {next && (
          <div className="actions">
            <span className={`badge ${next.rule.enabled ? "info" : "muted"}`}>{next.rule.enabled ? "Waiting for your next reel" : "Paused"}</span>
            <DeleteButton mediaId="next" />
          </div>
        )}
      </header>

      <section className="stack-section">
        <div className="section-head">
          <h2>{next ? "Settings" : "Set up the DM"}</h2>
        </div>
        <RuleForm mediaId="next" rule={next ? { ...DEFAULT_RULE, ...next.rule } : DEFAULT_RULE} username={account!.username} />
      </section>
    </>
  );
}
