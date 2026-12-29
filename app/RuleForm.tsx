"use client";

import { useActionState, useState } from "react";
import { saveRule, type FormState } from "./actions";
import type { Rule } from "@/lib/store";
import { linkButtons, splitLabels } from "@/lib/links";

export function RuleForm({ mediaId, rule, username }: { mediaId: string; rule: Rule; username: string }) {
  const isDm = !!rule.source;
  const [state, action, pending] = useActionState<FormState, FormData>(saveRule, {});
  // Mirrors the fields the preview shows; inputs stay uncontrolled so React's post-submit reset keeps working.
  const [draft, setDraft] = useState(rule);
  const set = (k: keyof Rule) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setDraft((d) => ({ ...d, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));

  // Same text the bot reads links from: without a button step, the greeting and the link go out together.
  const together = isDm || !(draft.followGate || draft.askEmail);
  const links = linkButtons(together ? `${draft.replyText}\n\n${draft.linkMessage}` : draft.linkMessage).buttons;
  const labels = splitLabels(draft.linkLabels ?? "");
  const setLabel = (i: number, v: string) =>
    setDraft((d) => {
      const old = splitLabels(d.linkLabels ?? "");
      return { ...d, linkLabels: [0, 1, 2].map((n) => (n === i ? v : (old[n] ?? ""))).join("\n") };
    });
  const lines = (draft.publicReply ?? "").split("\n");
  const replies = Array.from({ length: Math.max(5, lines.length) }, (_, i) => lines[i] ?? "");
  const setReply = (i: number, v: string) => setDraft((d) => ({ ...d, publicReply: replies.map((r, n) => (n === i ? v : r)).join("\n") }));

  return (
    <div className="editor">
      <form action={action} className="rule panel">
        <input type="hidden" name="mediaId" value={mediaId} />

        <label className="toggle">
          <input type="checkbox" name="enabled" defaultChecked={draft.enabled} onChange={set("enabled")} />
          {isDm ? "Active: answer these messages" : "Active: DM people who comment on this reel"}
        </label>

        {isDm && (
          <label>
            Answer
            {/* The key remounts it after a save: React resets a select to its first option, not to defaultValue. */}
            <select key={state.at} name="source" defaultValue={draft.source} onChange={set("source")}>
              <option value="both">DMs and story replies</option>
              <option value="dm">DMs only</option>
              <option value="story">Story replies only</option>
            </select>
          </label>
        )}

        <label>
          Trigger keywords <span className="hint">
            Comma-separated.{" "}
            {!isDm ? "Leave empty to reply to every comment." : draft.source === "story" ? "Leave empty to answer every story reply, once a day per person." : "Required, so normal chats aren't answered automatically."}
          </span>
          <input name="keywords" required={isDm && draft.source !== "story"} defaultValue={draft.keywords} onChange={set("keywords")} placeholder="link, repo, code" />
        </label>

        <label>
          {isDm ? "Greeting" : "First DM"} <span className="hint">{"{username}"} becomes their name.</span>
          <textarea name="replyText" rows={2} defaultValue={draft.replyText} onChange={set("replyText")} />
        </label>

        <label>
          Link message <span className="hint">{isDm ? "Sent right after the greeting, in the same message." : "What you promised in the reel."}</span>
          <textarea name="linkMessage" required={isDm} rows={3} defaultValue={draft.linkMessage} onChange={set("linkMessage")} placeholder="Here you go: https://github.com/..." />
        </label>

        {[0, 1, 2].map((i) =>
          links[i] ? (
            <label key={i}>
              {links.length > 1 ? `Button ${i + 1}` : "Link button"} <span className="hint">Opens {links[i].url.replace(/^https?:\/\/(www\.)?/, "")}</span>
              <input name="linkLabel" maxLength={20} defaultValue={labels[i] ?? ""} onChange={(e) => setLabel(i, e.target.value)} placeholder={i ? `Open link ${i + 1}` : "Open link"} />
            </label>
          ) : (
            <input key={i} type="hidden" name="linkLabel" value={labels[i] ?? ""} />
          ),
        )}

        <label className="toggle">
          <input type="checkbox" name="followGate" defaultChecked={draft.followGate} onChange={set("followGate")} />
          Only send the link to followers
        </label>

        <label className="toggle">
          <input type="checkbox" name="askEmail" defaultChecked={draft.askEmail} onChange={set("askEmail")} />
          Ask for an email before sending the link
        </label>

        {draft.askEmail ? (
          <label>
            Email question <span className="hint">They reply with their address and get the link. Say what you will use it for.</span>
            <textarea name="emailText" rows={2} defaultValue={draft.emailText} onChange={set("emailText")} />
          </label>
        ) : (
          <input type="hidden" name="emailText" value={draft.emailText ?? ""} />
        )}

        {!isDm && (draft.followGate || draft.askEmail) ? (
          <label>
            Button on the first DM <span className="hint">Up to 20 characters. Empty uses the default.</span>
            <input name="accessLabel" maxLength={20} defaultValue={draft.accessLabel} onChange={set("accessLabel")} />
          </label>
        ) : (
          <input type="hidden" name="accessLabel" value={draft.accessLabel ?? ""} />
        )}

        {draft.followGate ? (
          <>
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
            <input type="hidden" name="profileLabel" value={draft.profileLabel ?? ""} />
            <input type="hidden" name="followedLabel" value={draft.followedLabel ?? ""} />
          </>
        )}

        {!isDm && (
          <fieldset>
            <legend>
              Public replies under the comment{" "}
              <span className="hint">One is picked at random after each DM, so they don&apos;t all look the same. {"{username}"} becomes their name. Leave all empty to turn off.</span>
            </legend>
            {replies.map((r, i) => (
              <input key={i} name="publicReply" defaultValue={r} onChange={(e) => setReply(i, e.target.value)} placeholder={`Reply ${i + 1}`} aria-label={`Public reply ${i + 1}`} />
            ))}
          </fieldset>
        )}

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

/** What they see in their Instagram inbox, updated as you type. */
function Preview({ rule, username }: { rule: Rule; username: string }) {
  const name = "sam";
  const greeting = rule.replyText.replaceAll("{username}", name).trim();
  const link = rule.linkMessage.trim() || "Your link appears here";
  const isDm = !!rule.source;
  const keyword = rule.keywords.split(",")[0]?.trim() || (rule.source === "story" ? "love this 😍" : "link please 🙏");
  const needsButton = !isDm && (rule.followGate || rule.askEmail);
  const access = rule.accessLabel;
  const publicReply = (rule.publicReply ?? "").split("\n").map((l) => l.trim()).find(Boolean);

  return (
    <aside className="phone" aria-label="DM preview">
      <div className="phone-head">
        <span className="avatar sm">{username[0]?.toUpperCase()}</span>@{username}
      </div>
      {isDm ? (
        <>
          <div className="phone-note">@{name} {rule.source === "story" ? "replied to your story" : "sent you a message"}</div>
          <div className="msg me">{keyword}</div>
        </>
      ) : (
        <div className="phone-note">@{name} commented “{keyword}” on your reel</div>
      )}
      {publicReply && <div className="phone-note">You replied publicly: “{publicReply}”</div>}
      {needsButton && (
        <>
          <div className="msg them">
            {greeting}
            <span className="msg-btn">{access}</span>
          </div>
          <div className="msg me">{access}</div>
        </>
      )}
      {rule.followGate && (
        <>
          <div className="msg them">
            {rule.followText}
            <span className="msg-btn">{rule.profileLabel}</span>
            <span className="msg-btn">{rule.followedLabel}</span>
          </div>
          <div className="phone-note">after they follow and tap</div>
        </>
      )}
      {rule.askEmail && (
        <>
          <div className="msg them">{rule.emailText}</div>
          <div className="msg me">sam@example.com</div>
        </>
      )}
      <LinkMsg text={needsButton ? link : [greeting, link].filter(Boolean).join("\n\n")} labels={rule.linkLabels} />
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
