import { test } from "node:test";
import assert from "node:assert/strict";
import { linkButtons } from "../lib/links.ts";

test("links become buttons and leave the text", () => {
  const msg = "Video maker: https://www.vikasghodke.com/newyear-demo\n\nPrompts: https://www.vikasghodke.com/newyear.";
  const r = linkButtons(msg, "Open video maker, Get the prompts");
  assert.equal(r.text, "Video maker:\n\nPrompts: .");
  assert.deepEqual(r.buttons.map((b) => [b.title, b.url]), [
    ["Open video maker", "https://www.vikasghodke.com/newyear-demo"],
    ["Get the prompts", "https://www.vikasghodke.com/newyear"],
  ]);
});

test("default labels, 3-button cap, no links", () => {
  const r = linkButtons("a https://a.com b https://b.com c https://c.com d https://d.com");
  assert.deepEqual(r.buttons.map((b) => b.title), ["Open link", "Open link 2", "Open link 3"]);
  assert.ok(r.text.includes("https://d.com")); // 4th link stays as text
  assert.deepEqual(linkButtons("no links here"), { text: "no links here", buttons: [] });
  assert.equal(linkButtons("https://x.com").text, "Here you go 👇");
  assert.equal(linkButtons("https://x.com", "A label that is way too long").buttons[0].title.length, 20);
});
