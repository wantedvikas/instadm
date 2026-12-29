"use server";

import { timingSafeEqual, createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getInstagramAccount, subscribeWebhooks } from "@/lib/ig";
import { clearSession, isLoggedIn, setSession } from "@/lib/session";
import { deleteNextReel, deleteRule, getNextReel, getRule, setAccount, setNextReel, setRule } from "@/lib/store";
import { hasKeywords, isRuleId, type DmSource } from "@/lib/util";

// Instagram rejects DM text over 1000 characters.
const text = (f: FormData, key: string, max = 1000) => String(f.get(key) ?? "").trim().slice(0, max);
const hash = (s: string) => createHash("sha256").update(s).digest();

export type FormState = { ok?: boolean; error?: string; at?: number };

export async function login(_prev: FormState, f: FormData): Promise<FormState> {
  const expected = process.env.DASHBOARD_PASSWORD;
  if (!expected) return { error: "DASHBOARD_PASSWORD is not set on the server" };
  // Hash both sides so the comparison is constant-time regardless of length.
  if (!timingSafeEqual(hash(String(f.get("password") ?? "")), hash(expected))) return { error: "Wrong password" };
  await setSession();
  redirect("/");
}

/** Reads the IG account behind IG_ACCESS_TOKEN and subscribes it to webhooks. Safe to run again after changing the token. */
export async function connect(): Promise<FormState> {
  if (!(await isLoggedIn())) return { error: "Session expired, log in again" };
  try {
    const account = await getInstagramAccount();
    await subscribeWebhooks();
    await setAccount(account);
  } catch (e) {
    console.error("Connect failed:", e);
    return { error: e instanceof Error ? e.message : "Could not reach Instagram" };
  }
  revalidatePath("/", "layout");
  return { ok: true, at: Date.now() };
}

export async function saveRule(_prev: FormState, f: FormData): Promise<FormState> {
  if (!(await isLoggedIn())) return { error: "Session expired, log in again" };

  // "next" = the Next reel automation, which has no reel yet. "dm-new" = a DM automation being created.
  const mediaId = text(f, "mediaId", 64);
  if (mediaId !== "next" && mediaId !== "dm-new" && !isRuleId(mediaId)) return { error: "Invalid automation" };
  const isDm = mediaId.startsWith("dm-");
  const source = (["dm", "story", "both"] as DmSource[]).find((s) => s === f.get("source"));
  if (isDm && !source) return { error: "Choose where the message comes from" };

  const rule = {
    enabled: f.get("enabled") === "on",
    keywords: text(f, "keywords", 200),
    replyText: text(f, "replyText"),
    linkMessage: text(f, "linkMessage"),
    followGate: f.get("followGate") === "on",
    followText: text(f, "followText"),
    ...(isDm && { source }),
    askEmail: f.get("askEmail") === "on",
    emailText: text(f, "emailText"),
    // Always three lines, so an empty first label keeps its place.
    linkLabels: [0, 1, 2].map((i) => String(f.getAll("linkLabel")[i] ?? "").replace(/\s+/g, " ").trim().slice(0, 20)).join("\n"),
    accessLabel: text(f, "accessLabel", 20),
    profileLabel: text(f, "profileLabel", 20),
    followedLabel: text(f, "followedLabel", 20),
    publicReply: f.getAll("publicReply").map((l) => String(l).replace(/\s+/g, " ").trim().slice(0, 1000)).filter(Boolean).slice(0, 20).join("\n"),
  };
  if (isDm && source !== "story" && !hasKeywords(rule.keywords)) return { error: "Add at least one keyword, so normal chats aren't answered automatically" };
  if (rule.enabled && (!rule.replyText || !rule.linkMessage)) return { error: "Fill in the reply and the link message" };
  if (rule.enabled && rule.followGate && !rule.followText) return { error: "Fill in the follow-first message" };

  if (rule.enabled && rule.askEmail && !rule.emailText) return { error: "Fill in the email question" };

  if (mediaId === "dm-new") {
    const id = `dm-${Date.now()}`;
    await setRule(id, rule);
    revalidatePath("/", "layout");
    redirect(`/automations/${id}`);
  } else if (mediaId === "next") {
    // Keep the original time so editing doesn't skip a reel that went live in between.
    await setNextReel({ rule, createdAt: (await getNextReel())?.createdAt ?? Date.now() });
  } else {
    await setRule(mediaId, rule);
  }
  // React resets <form action> fields after submit; re-rendering with the saved rule makes the reset show the new values.
  revalidatePath("/", "layout");
  return { ok: true, at: Date.now() };
}

export async function toggleAutomation(mediaId: string) {
  if (!(await isLoggedIn()) || !isRuleId(mediaId)) return;
  const rule = await getRule(mediaId);
  // An automation without a link can't be switched on; the editor explains what's missing.
  if (!rule || (!rule.enabled && !rule.linkMessage)) return;
  await setRule(mediaId, { ...rule, enabled: !rule.enabled });
  revalidatePath("/", "layout");
}

export async function removeAutomation(mediaId: string) {
  if (!(await isLoggedIn())) return;
  if (mediaId === "next") await deleteNextReel();
  else if (isRuleId(mediaId)) await deleteRule(mediaId);
  else return;
  revalidatePath("/", "layout");
  redirect("/automations");
}

export async function logout() {
  await clearSession();
  redirect("/login");
}
