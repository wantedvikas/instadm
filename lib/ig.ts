// Instagram API with Facebook Login: graph.facebook.com + a Page access token for the Page linked to the IG account.
// With a Page token, /me is the Page; DMs and webhook subscriptions go through it.
const GRAPH = "https://graph.facebook.com/v27.0";

const token = () => process.env.IG_ACCESS_TOKEN!;

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const sep = path.includes("?") ? "&" : "?";
  const res = await fetch(`${GRAPH}${path}${sep}access_token=${encodeURIComponent(token())}`, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) throw new Error(`Instagram API ${res.status}: ${JSON.stringify(body.error ?? body)}`);
  return body as T;
}

export async function getInstagramAccount() {
  const r = await call<{ id: string; instagram_business_account?: { id: string; username: string } }>(
    "/me?fields=id,instagram_business_account{id,username}",
  );
  const ig = r.instagram_business_account;
  if (!ig) throw new Error("IG_ACCESS_TOKEN must be a Page token for a Page linked to your Instagram account");
  return { igId: ig.id, username: ig.username };
}

// The Page subscription is what makes Meta deliver Instagram DM webhooks for its linked account.
export const subscribeWebhooks = () =>
  call("/me/subscribed_apps?subscribed_fields=messages,messaging_postbacks,feed", { method: "POST" });

export type Media = {
  id: string;
  media_type: string;
  thumbnail_url?: string;
  media_url?: string;
  permalink: string;
  timestamp: string;
  comments_count?: number;
  like_count?: number;
  caption?: string;
};

export const getMedia = (mediaId: string) =>
  call<{ timestamp?: string; media_type?: string }>(`/${mediaId}?fields=timestamp,media_type`);

export const getProfile = (igId: string) =>
  call<{ followers_count?: number; media_count?: number }>(`/${igId}?fields=followers_count,media_count`, { next: { revalidate: 300 } });

/**
 * All videos/reels, newest first. The cached list is served stale once after it expires, so a reel posted a minute ago
 * only showed up on the second or third load; `fresh` asks Instagram for the newest page every time.
 */
export async function listVideos(igId: string, fresh = false) {
  const out: Media[] = [];
  let after = "";
  // shortcut: stops at 500 posts; add a "load more" if the account grows past that.
  for (let page = 0; page < 10; page++) {
    const r = await call<{ data: Media[]; paging?: { cursors?: { after?: string }; next?: string } }>(
      `/${igId}/media?fields=id,media_type,thumbnail_url,media_url,permalink,timestamp,comments_count,like_count,caption&limit=50${
        after ? `&after=${after}` : ""
      }`,
      // Cached for 60 s so clicking around the dashboard doesn't wait on Instagram each time; saves clear it via revalidatePath.
      fresh && page === 0 ? { cache: "no-store" } : { next: { revalidate: 60, tags: ["reels"] } },
    );
    out.push(...r.data.filter((m) => m.media_type === "VIDEO"));
    after = r.paging?.cursors?.after ?? "";
    if (!r.paging?.next || !after) break;
  }
  return out;
}

/** Buttons drawn inside the message bubble (Instagram button template). Max 3, titles max 20 chars. */
export type Button = { type: "postback"; title: string; payload: string } | { type: "web_url"; title: string; url: string };

// igId is kept for logging/compat; the Page token sends as the Page-linked Instagram account.
function sendMessage(_igId: string, recipient: object, text: string, buttons?: Button[]) {
  const message = buttons?.length
    ? { attachment: { type: "template", payload: { template_type: "button", text: text.slice(0, 640), buttons } } }
    : { text };
  return call("/me/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ recipient, message }),
  });
}

export const sendDM = (igId: string, igsid: string, text: string, buttons?: Button[]) =>
  sendMessage(igId, { id: igsid }, text, buttons);

/** Public reply under a comment (needs instagram_manage_comments). */
export const replyToComment = (commentId: string, message: string) =>
  call(`/${commentId}/replies?message=${encodeURIComponent(message)}`, { method: "POST" });

export const sendPrivateText = (igId: string, commentId: string, text: string) =>
  sendMessage(igId, { comment_id: commentId }, text);

/** The one allowed DM in reply to a comment. Meta documents text only, so try with buttons and fall back to plain text. */
export async function sendPrivateReply(igId: string, commentId: string, text: string, buttons: Button[], fallback = text) {
  try {
    await sendMessage(igId, { comment_id: commentId }, text, buttons);
  } catch (e) {
    console.warn("Private reply with button failed, retrying as text:", e);
    await sendMessage(igId, { comment_id: commentId }, fallback);
  }
}

/** Needs the user to have messaged us first. */
export const getUsername = async (igsid: string) => (await call<{ username?: string }>(`/${igsid}?fields=username`)).username;

/** Needs the user to have messaged us first (tapping our button counts). */
export const followsMe = async (igsid: string) =>
  (await call<{ is_user_follow_business?: boolean }>(`/${igsid}?fields=is_user_follow_business`)).is_user_follow_business ===
  true;
