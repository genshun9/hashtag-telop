import { test } from "node:test";
import assert from "node:assert/strict";
import { normalize } from "../src/normalize.ts";

const opts = { hashtag: "#サンプル勉強会", maxChars: 140 };
const RLO = String.fromCodePoint(0x202e); // 双方向制御文字（右から左へ）
const graphemes = (s: string) => [...new Intl.Segmenter("ja", { granularity: "grapheme" }).segment(s)].length;

test("URL・対象タグ・改行・制御文字を除き、他のタグは残す", () => {
  assert.equal(normalize(`告知！\nhttps://t.co/abc ＃サンプル勉強会 #他タグ${RLO} pic.x.com/xyz`, opts), "告知！ #他タグ");
  assert.equal(normalize("#サンプル勉強会2 に参加", opts), "#サンプル勉強会2 に参加");
  assert.equal(normalize("#サンプル勉強会 https://x.com/a", opts), "", "タグとURLだけなら空になる");
});

test("別のハッシュタグでも同様に除く", () => {
  const g = { hashtag: "#サンプル配信", maxChars: 140 };
  assert.equal(normalize("配信始めます #サンプル配信 #サンプル勉強会", g), "配信始めます #サンプル勉強会");
  assert.equal(normalize("#サンプル配信2 も", g), "#サンプル配信2 も");
});

test("絵文字の結合（ZWJ）と全角空白の扱い", () => {
  assert.equal(normalize("家族👨‍👩‍👧と国旗🇯🇵", opts), "家族👨‍👩‍👧と国旗🇯🇵");
  assert.equal(graphemes(normalize("👨‍👩‍👧", opts)), 1);
  assert.equal(normalize("全角　空白　も　潰す", opts), "全角 空白 も 潰す");
});

test("最大文字数（書記素）で切って … を付け、直前の空白は残さない", () => {
  const out = normalize("👨‍👩‍👧".repeat(150), opts);
  assert.equal(graphemes(out), 141);
  assert.ok(out.endsWith("…"));
  assert.equal(normalize("あ".repeat(140), opts), "あ".repeat(140));
  assert.equal(normalize("a".repeat(139) + " " + "b".repeat(10), opts), "a".repeat(139) + "…");
});
