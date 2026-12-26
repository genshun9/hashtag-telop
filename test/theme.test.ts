import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { themeVars } from "../src/theme.ts";

test("色を指定しなければ何も出さない（テーマの既定のまま）", () => {
  assert.deepEqual(themeVars("dark", {}), {});
  assert.deepEqual(themeVars("light", {}), {});
});

test("書いた色だけを、対応する変数にそのまま渡す", () => {
  assert.deepEqual(themeVars("dark", { band: "#14342bee" }), { "--band-bg": "#14342bee" });
  assert.deepEqual(themeVars("dark", { accent: "#222222" }), { "--accent": "#222222" });
  assert.deepEqual(themeVars("light", { user: "#333" }), { "--user-fg": "#333" });
  assert.deepEqual(themeVars("light", { band: "#7b2cbf", accent: "#ffd23f" }), { "--band-bg": "#7b2cbf", "--accent": "#ffd23f" });
});

test("本文の色を書いたときだけ、区切り線を本文の色を薄くしたものにする", () => {
  assert.deepEqual(themeVars("dark", { text: "#f6fff8" }), { "--text-fg": "#f6fff8", "--sep-bg": "#f6fff84d" });
  assert.deepEqual(themeVars("light", { text: "#abc" }), { "--text-fg": "#abc", "--sep-bg": "#aabbcc33" });
});

test("出す変数はmain.cssにあるものだけ", () => {
  const css = readFileSync(path.join(import.meta.dirname, "..", "public", "main.css"), "utf8");
  const vars = themeVars("dark", { band: "#12345678", accent: "#abc", text: "#def", user: "#123456" });
  assert.equal(Object.keys(vars).length, 5);
  for (const name of Object.keys(vars)) assert.ok(css.includes(`${name}:`), `${name}がmain.cssに無い`);
});
