import { revalidateTag } from "next/cache";
import { followsMe, getMedia, getUsername, replyToComment, sendDM, sendPrivateReply, sendPrivateText, type Button } from "./ig";
import {
  clearPending, DEFAULT_RULE, firstTime, getAccount, getEmail, getNextReel, getPending, getRule, getRules, logEvent,
  setEmail, setPending, setRule, takeNextReel,
  type Account, type Rule,
} from "./store";
import { linkButtons } from "./links";
import { findEmail, firstDm, hasKeywords, isFreshReel, matchesKeyword, pickDmRule, pickLine, type DmStatus } from "./util";

// Button titles are cut at 20 characters; empty labels fall back to the defaults.
const label = (rule: Rule, k: "accessLabel" | "profileLabel" | "followedLabel") => rule[k] || DEFAULT_RULE[k]!;
const linkButton = (mediaId: string, rule: Rule): Button => ({ type: "postback", title: label(rule, "accessLabel"), payload: `GET:${mediaId}` });
const followButtons = (mediaId: string, rule: Rule, username: string): Button[] => [
  { type: "web_url", title: label(rule, "profileLabel"), url: `https://www.instagram.com/${username}/` },
  { type: "postback", title: label(rule, "followedLabel"), payload: `GET:${mediaId}` },
];

type CommentValue = {
  id?: string;
  comment_id?: string;
  text?: string;
  from?: { id: string; username?: string };
  media?: { id: string };
};

type MessagingEvent = {
  sender: { id: string };
  message?: { mid: string; text?: string; is_echo?: boolean; quick_reply?: { payload: string }; reply_to?: { story?: { id: string } } };
  postback?: { mid: string; payload: string };
};

type WebhookBody = {
  object: string;
  entry?: { id: string; changes?: { field: string; value: CommentValue }[]; messaging?: MessagingEvent[] }[];
};

/** A comment on a reel with no automation may be the first one on the reel the waiting "Next reel" automation is for. */
async function claimNextReel(mediaId: string) {
  const next = await getNextReel();
  if (!next?.rule.enabled) return null;
  try {
    if (!isFreshReel(await getMedia(mediaId), next.createdAt)) return null;
  } catch (err) {
    // A failed lookup leaves the automation waiting; the next comment tries again.
    console.error("Next reel check failed:", err);
    return null;
  }
  const taken = await takeNextReel();
  // shortcut: if two first comments race, the loser may run before the winner's setRule and be skipped; that one comment misses its DM.
  if (!taken) return getRule(mediaId);
  await setRule(mediaId, taken.rule);
  // The dashboard's cached list predates this reel and would call it "Deleted reel". Never let that stop the DM.
  try {
    revalidateTag("reels", { expire: 0 });
  } catch (e) {
    console.error("Could not refresh the reel list:", e);
  }
  console.log(`Next reel automation attached to media ${mediaId}`);
  return taken.rule;
}

/** Step 1: someone comments on a selected video -> one private-reply DM with a "Send me the access" button. */
async function onComment(account: Account, v: CommentValue) {
  const commentId = v.id ?? v.comment_id; // Meta's examples use either key depending on login type
  const mediaId = v.media?.id;
  const from = v.from?.id;
  if (!commentId || !mediaId || !from) return console.log("Comment skipped: missing ids");
  if (from === account.igId) return console.log("Comment skipped: your own comment");

  const rule = (await getRule(mediaId)) ?? (await claimNextReel(mediaId));
  if (!rule) return console.log(`Comment skipped: no automation for media ${mediaId}`);
  if (!(await firstTime(`c:${commentId}`))) return console.log("Comment skipped: already handled");

  // Every comment on an automated video is recorded, so the dashboard shows who commented and what they got.
  const log = (status: DmStatus) =>
    logEvent(mediaId, { at: Date.now(), igsid: from, username: v.from?.username, text: v.text ?? "", status });
  if (!rule.enabled) return log("paused");
  if (!matchesKeyword(v.text ?? "", rule.keywords)) return log("no_match");

  const dm = firstDm(rule, v.from?.username ?? "there");
  try {
    if (!dm.withButton) {
      const link = linkButtons(dm.text, rule.linkLabels);
      if (link.buttons.length) await sendPrivateReply(account.igId, commentId, link.text, link.buttons, dm.text);
      else await sendPrivateText(account.igId, commentId, dm.text);
      await log("link_sent");
      console.log(`Link sent directly for comment ${commentId}`);
    } else {
      await setPending(from, mediaId);
      await sendPrivateReply(account.igId, commentId, dm.text, [linkButton(mediaId, rule)]);
      await log("button_sent");
      console.log(`Private reply with button sent for comment ${commentId}`);
    }
  } catch (err) {
    await log("failed");
    throw err;
  }

  // Public "check your DMs" nudge, only after the DM went out. Rules saved before this feature get the default.
  const reply = pickLine(rule.publicReply ?? DEFAULT_RULE.publicReply ?? "")?.replaceAll("{username}", v.from?.username ?? "there");
  if (!reply) return;
  try {
    await replyToComment(commentId, reply);
    console.log(`Public reply posted on comment ${commentId}`);
  } catch (err) {
    console.error("Public reply failed (DM was still sent):", err);
  }
}

/**
 * Step 2: they tap a button, type anything while a link is waiting, or trigger a DM automation (keyword / story reply)
 * -> follow check -> email question -> link.
 */
async function onMessage(account: Account, e: MessagingEvent) {
  const sender = e.sender?.id;
  const mid = e.message?.mid ?? e.postback?.mid;
  if (e.message?.is_echo || sender === account.igId) return; // our own outgoing messages
  if (!sender || !mid) return console.log("Message skipped: missing sender or message id");
  if (!(await firstTime(`m:${mid}`))) return console.log("Message skipped: already handled");

  const text = e.message?.text ?? "";
  const payload = e.message?.quick_reply?.payload ?? e.postback?.payload ?? "";
  const tapped = payload.startsWith("GET:") ? payload.slice(4) : null;
  const pending = tapped ? null : await getPending(sender);
  // An address we asked for must not trigger a keyword it happens to contain ("link@site.com").
  const answering = !!pending && !!findEmail(text);
  const hit = tapped || answering || !text ? null : pickDmRule(await getRules(), text, !!e.message?.reply_to?.story);

  const ruleId = tapped ?? hit?.id ?? pending;
  if (!ruleId) return console.log("Message skipped: not part of an auto-DM flow");
  const rule = hit?.rule ?? (await getRule(ruleId));
  if (!rule) return console.log(`Message skipped: no rule for ${ruleId}`);

  // One minute between triggers stops two bots answering each other forever; a catch-all answers a person once a day.
  if (hit && !(await firstTime(`dm:${ruleId}:${sender}`, hasKeywords(rule.keywords) ? 60 : 86_400)))
    return console.log("Message skipped: this automation just answered them");

  let username: string | undefined;
  if (rule.source) {
    try {
      username = await getUsername(sender);
    } catch (err) {
      console.error("Username lookup failed, greeting without it:", err);
    }
  }
  const log = (status: DmStatus, email?: string) =>
    logEvent(ruleId, { at: Date.now(), igsid: sender, status, ...(username && { username }), ...(hit && { text }), ...(email && { email }) });

  try {
    if (rule.followGate) {
      let follows = true;
      try {
        follows = await followsMe(sender);
      } catch (err) {
        // Fail open: a broken lookup should not trap people in a "follow first" loop.
        console.error("Follow check failed, sending link anyway:", err);
      }
      if (!follows) {
        await setPending(sender, ruleId);
        await sendDM(account.igId, sender, rule.followText, followButtons(ruleId, rule, account.username));
        await log("follow_asked");
        return console.log("Sent follow-first message");
      }
    }

    let email: string | null = null;
    if (rule.askEmail) {
      email = findEmail(text);
      if (email) await setEmail(sender, email);
      else email = await getEmail(sender);
      if (!email) {
        const firstAsk = await firstTime(`ask:${ruleId}:${sender}`);
        // Ask again after a tap, a new trigger or a mistyped address, but don't nag over normal chat.
        if (!firstAsk && !tapped && !hit && !text.includes("@")) return console.log("Still waiting for an email");
        await setPending(sender, ruleId);
        await sendDM(account.igId, sender, rule.emailText || DEFAULT_RULE.emailText!);
        await log("email_asked");
        return console.log("Asked for an email");
      }
    }

    // A comment already got the greeting in step 1; a DM automation greets here, together with the link.
    const message = rule.source ? firstDm({ ...rule, followGate: false, askEmail: false }, username ?? "there").text : rule.linkMessage;
    const link = linkButtons(message, rule.linkLabels);
    try {
      await sendDM(account.igId, sender, link.text, link.buttons);
    } catch (err) {
      if (!link.buttons.length) throw err;
      console.warn("Link buttons failed, retrying as text:", err);
      await sendDM(account.igId, sender, message);
    }
    await clearPending(sender);
    await log("link_sent", email ?? undefined);
    console.log("Sent link message");
  } catch (err) {
    await log("failed");
    throw err;
  }
}

export async function handleWebhook(body: WebhookBody) {
  if (body.object !== "instagram") return;
  const account = await getAccount();
  if (!account || !process.env.IG_ACCESS_TOKEN) return console.warn("Webhook ignored: Instagram not connected");

  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      console.log(`Event: ${change.field}`);
      if (change.field !== "comments") continue;
      try {
        await onComment(account, change.value);
      } catch (err) {
        console.error("Comment handling failed:", err);
      }
    }
    for (const event of entry.messaging ?? []) {
      console.log(`Event: ${event.postback ? "postback" : event.message?.quick_reply ? "quick reply" : event.message?.is_echo ? "echo" : "message"}`);
      try {
        await onMessage(account, event);
      } catch (err) {
        console.error("Message handling failed:", err);
      }
    }
  }
}
