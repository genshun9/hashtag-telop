import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseAnswer as parseRaw, idToMs, buildPrompt, type GrokAnswer } from "../src/source/grok-answer.ts";
import { normalize } from "../src/normalize.ts";

const opts = { hashtag: "#サンプル勉強会", maxChars: 140 };
const ID_A = "2100943501725270017", ID_B = "2100788732373237762";
// パーサーは生の本文を返す。以下の多くは、実際の流れ（パース → collectorが整形）と同じ結果で確かめている
const parseAnswer = (json: Partial<GrokAnswer>, o: { hashtag: string; maxChars: number }) => {
  const r = parseRaw(json);
  return { posts: r.posts.map((p) => ({ ...p, text: normalize(p.text, o) })), unparsed: r.unparsed };
};
const parse = (answer: string, citations: string[] = []) => parseAnswer({ answer, citations }, opts);

test("依頼文にハッシュタグと件数が入る", () => {
  const p = buildPrompt("#サンプル勉強会", 5);
  assert.ok(p.includes("「#サンプル勉強会」") && p.includes("最大5件"));
});

test("CLIの出力形式をパースできる（古い順・タグ除去・全件）", async () => {
  const json = JSON.parse(await readFile(new URL("./fixtures/cli-output.json", import.meta.url), "utf8"));
  const { posts, unparsed } = parseAnswer(json, opts);
  assert.equal(posts.length, 8);
  assert.deepEqual(unparsed, []);
  for (let i = 1; i < posts.length; i++) assert.ok(posts[i - 1]!.at < posts[i]!.at);
  const last = posts.at(-1)!;
  assert.equal(last.id, ID_A);
  assert.equal(last.user, "sample_alice");
  assert.ok(last.text.startsWith("気づけば開催まであと2週間"));
  assert.ok(!last.text.includes("#サンプル勉強会"));
  assert.ok(!last.text.includes("\n"));
});

test("snowflake IDから投稿時刻を復元できる", () => {
  assert.equal(new Date(idToMs(ID_A)).toISOString(), "2026-09-18T13:42:19.111Z");
});

test("形式の揺れ: JST付き・太字・スラッシュ日時・表示名付きユーザーでも拾える", () => {
  const answer = [
    `2026-09-18 22:42:19 JST | @sample_alice | 本文A | https://x.com/sample_alice/status/${ID_A}`,
    `**2026/09/18 12:27:19** | ボブ (@sample_bob) | 本文B | https://x.com/i/status/${ID_B}`,
  ].join("\n");
  const { posts } = parse(answer);
  assert.deepEqual(posts.map((p) => [p.user, p.text]), [["sample_bob", "本文B"], ["sample_alice", "本文A"]]);
});

test("形式の揺れ: httpsなしURL・Markdownリンクでも隣の行と結合しない", () => {
  const answer = [
    `2026-09-18 22:42:19 | @sample_alice | 本文A | x.com/sample_alice/status/${ID_A}`,
    `2026-09-18 12:27:19 | @sample_bob | 本文B | [https://x.com/sample_bob/status/${ID_B}](https://x.com/sample_bob/status/${ID_B})`,
  ].join("\n");
  const { posts } = parse(answer);
  assert.deepEqual(posts.map((p) => [p.id, p.user, p.text]), [[ID_B, "sample_bob", "本文B"], [ID_A, "sample_alice", "本文A"]]);
});

test("本文に | や引用URLが含まれていても最後のURLを投稿URLとみなす", () => {
  const answer = `2026-09-18 22:42:19 | @a_b | 本文 | の途中 https://x.com/other/status/${ID_B} 引用 | https://x.com/a_b/status/${ID_A}`;
  const { posts } = parse(answer);
  assert.equal(posts.length, 1);
  assert.equal(posts[0]!.id, ID_A);
  assert.equal(posts[0]!.text, "本文 | の途中 引用");
});

test("本文中の引用URLが単独行にあってもレコードは切れない", () => {
  const answer = `2026-09-18 22:42:19 | @a_b | 本文\nhttps://x.com/other/status/${ID_B}\n続き | https://x.com/a_b/status/${ID_A}`;
  const { posts } = parse(answer);
  assert.deepEqual(posts.map((p) => [p.id, p.text]), [[ID_A, "本文 続き"]]);
});

test("前置き・該当なし・列が足りない行は捨て、citationsにだけあるIDはunparsedに入る", () => {
  assert.deepEqual(parse("該当なし"), { posts: [], unparsed: [] });
  const r = parse(`以下が結果です。\nhttps://x.com/i/status/${ID_A}`, [`https://x.com/i/status/${ID_A}`, `https://x.com/i/status/${ID_B}`]);
  assert.deepEqual(r, { posts: [], unparsed: [ID_A, ID_B] });
});

test("同じIDが2回出たら先勝ち", () => {
  const answer = [
    `2026-09-18 22:42:19 | @sample_alice | 先 | https://x.com/sample_alice/status/${ID_A}`,
    `2026-09-18 22:42:19 | @sample_alice | 後 | https://x.com/sample_alice/status/${ID_A}`,
  ].join("\n");
  assert.deepEqual(parse(answer).posts.map((p) => p.text), ["先"]);
});

test("パーサー自体は本文を整形しない（タグ・URL・改行は生のまま返す）", () => {
  const { posts } = parseRaw({ answer: `2026-09-18 22:42:19 | @a_b | 一行目\n二行目 #サンプル勉強会 https://t.co/x | https://x.com/a_b/status/${ID_A}` });
  assert.deepEqual(posts, [{ id: ID_A, user: "a_b", text: " 一行目\n二行目 #サンプル勉強会 https://t.co/x ", at: idToMs(ID_A) }]);
});
