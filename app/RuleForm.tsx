"use client";

import { useActionState, useState } from "react";
import { saveRule, type FormState } from "./actions";
import type { Rule } from "@/lib/store";
import { linkButtons } from "@/lib/links";

export function RuleForm({ mediaId, rule, username }: { mediaId: string; rule: Rule; username: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveRule, {});
  // Mirrors the fields the preview shows; inputs stay uncontrolled so React's post-submit reset keeps working.
  const [draft, setDraft] = useState(rule);
  const set = (k: keyof Rule) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setDraft((d) => ({ ...d, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));

  return (
    <div className="editor">
      <form action={action} className="rule panel">
        <input type="hidden" name="mediaId" value={mediaId} />

        <label className="toggle">
          <input type="checkbox" name="enabled" defaultChecked={rule.enabled} />
          Active: DM people who comment on this reel
        </label>

        <label>
          Trigger keywords <span className="hint">Comma-separated. Leave empty to reply to every comment.</span>
          <input name="keywords" defaultValue={rule.keywords} onChange={set("keywords")} placeholder="link, repo, code" />
        </label>

        <label>
          First DM <span className="hint">{"{username}"} becomes their name.</span>
          <textarea name="replyText" rows={2} defaultValue={rule.replyText} onChange={set("replyText")} />
        </label>

        <label>
          Link message <span className="hint">What you promised in the reel.</span>
          <textarea name="linkMessage" rows={3} defaultValue={rule.linkMessage} onChange={set("linkMessage")} placeholder="Here you go: https://github.com/..." />
        </label>

        <label>
          Link button labels{" "}
          <span className="hint">Links are sent as tap-to-open buttons (up to 3). Comma-separated, one per link, 20 characters each. Empty uses “Open link”.</span>
          <input name="linkLabels" maxLength={100} defaultValue={rule.linkLabels ?? ""} onChange={set("linkLabels")} placeholder="Open video maker, Get the prompts" />
        </label>

        <label className="toggle">
          <input type="checkbox" name="followGate" defaultChecked={rule.followGate} onChange={set("followGate")} />
          Only send the link to followers
        </label>

        {draft.followGate ? (
          <>
            <label>
              Button on the first DM <span className="hint">Up to 20 characters. Empty uses the default.</span>
              <input name="accessLabel" maxLength={20} defaultValue={draft.accessLabel} onChange={set("accessLabel")} />
            </label>
            <label>
              Follow-first message <span className="hint">Sent to non-followers with the two buttons below.</span>
              <textarea name="followText" rows={2} defaultValue={draft.followText} onChange={set("followText")} />
            </label>
            <label>
              Profile button <span className="hint">Opens your Instagram profile.</span>
              <input name="profileLabel" maxLength={20} defaultValue={draft.profileLabel} onChange={set("profileLabel")} />
            </label>
            <label>
              “Followed” button <span className="hint">Checks again and sends the link.</span>
              <input name="followedLabel" maxLength={20} defaultValue={draft.followedLabel} onChange={set("followedLabel")} />
            </label>
          </>
        ) : (
          <>
            <input type="hidden" name="followText" value={draft.followText} />
            <input type="hidden" name="accessLabel" value={draft.accessLabel ?? ""} />
            <input type="hidden" name="profileLabel" value={draft.profileLabel ?? ""} />
            <input type="hidden" name="followedLabel" value={draft.followedLabel ?? ""} />
          </>
        )}

        <label>
          Public reply under the comment{" "}
          <span className="hint">Posted after the DM so people know to check their inbox. One per line, picked at random. {"{username}"} becomes their name. Leave empty to turn off.</span>
          <textarea name="publicReply" rows={3} defaultValue={rule.publicReply ?? ""} onChange={set("publicReply")} />
        </label>

        <div className="row">
          <button type="submit" className="button primary" disabled={pending}>
            {pending ? "Saving…" : "Save automation"}
          </button>
          <span role="status" className={state.error ? "err" : "ok"}>
            {state.error ?? (state.ok ? "Saved ✓" : "")}
          </span>
        </div>
      </form>

      <Preview rule={draft} username={username} />
    </div>
  );
}

/** What a commenter sees in their Instagram inbox, updated as you type. */
function Preview({ rule, username }: { rule: Rule; username: string }) {
  const name = "sam";
  const greeting = rule.replyText.replaceAll("{username}", name).trim();
  const link = rule.linkMessage.trim() || "Your link appears here";
  const keyword = rule.keywords.split(",")[0]?.trim() || "link please 🙏";
  const access = rule.accessLabel;
  const publicReply = (rule.publicReply ?? "").split("\n").map((l) => l.trim()).find(Boolean);

  return (
    <aside className="phone" aria-label="DM preview">
      <div className="phone-head">
        <span className="avatar sm">{username[0]?.toUpperCase()}</span>@{username}
      </div>
      <div className="phone-note">@{name} commented “{keyword}” on your reel</div>
      {publicReply && <div className="phone-note">You replied publicly: “{publicReply}”</div>}
      {rule.followGate ? (
        <>
          <div className="msg them">
            {greeting}
            <span className="msg-btn">{access}</span>
          </div>
          <div className="msg me">{access}</div>
          <div className="msg them">
            {rule.followText}
            <span className="msg-btn">{rule.profileLabel}</span>
            <span className="msg-btn">{rule.followedLabel}</span>
          </div>
          <div className="phone-note">after they follow and tap</div>
          <LinkMsg text={link} labels={rule.linkLabels} />
        </>
      ) : (
        <LinkMsg text={[greeting, link].filter(Boolean).join("\n\n")} labels={rule.linkLabels} />
      )}
    </aside>
  );
}

function LinkMsg({ text, labels }: { text: string; labels?: string }) {
  const msg = linkButtons(text, labels);
  if (!msg.buttons.length) return <div className="msg them">{text}</div>;
  return (
    <div className="msg them">
      {msg.text}
      {msg.buttons.map((b) => (
        <span key={b.url} className="msg-btn">{b.title}</span>
      ))}
    </div>
  );
}
