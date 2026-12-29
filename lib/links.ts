// No imports, so both the bot and the browser-side DM preview can use it.

// Trailing punctuation ("…/newyear.") is sentence text, not part of the link.
const URL_RE = /https?:\/\/[^\s<>"]*[^\s<>".,!?;:)\]'"]/g;

export const splitLabels = (labels: string) => labels.split(labels.includes("\n") ? "\n" : ",").map((l) => l.trim());

/**
 * Turns the URLs in a message into tappable link buttons (Instagram allows 3) and drops them from the text,
 * which also removes the non-tappable preview card some Android phones show. Links past the third stay as text.
 * `labels` has one line per link (older rules: comma-separated); missing ones become "Open link" / "Open link 2".
 */
export function linkButtons(text: string, labels = "") {
  const urls = [...new Set(text.match(URL_RE) ?? [])].slice(0, 3);
  const names = splitLabels(labels);
  const buttons = urls.map((url, i) => ({
    type: "web_url" as const,
    title: (names[i] || (i ? `Open link ${i + 1}` : "Open link")).slice(0, 20),
    url,
  }));
  let body = text;
  for (const url of urls) body = body.replaceAll(url, "");
  body = body.split("\n").map((l) => l.trimEnd()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return { text: body || "Here you go 👇", buttons };
}
