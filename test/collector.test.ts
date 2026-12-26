import { test } from "node:test";
import assert from "node:assert/strict";
import { createCollector, type FetchRecord } from "../src/collector.ts";

const START = 1_000_000;
const make = () => createCollector({ startedAt: START, normalize: { hashtag: "#サンプル勉強会", maxChars: 140 } });
const post = (id: string, text: string, at = START + 1) => ({ id, user: "u", text, at });

test("新規の投稿を整形して積み、取得までの遅延を記録する", () => {
  const c = make();
  const { fresh } = c.ingest({ posts: [post("1", "こんにちは #サンプル勉強会 https://t.co/x", START + 100)] }, START + 5100);
  assert.deepEqual(c.posts, [{ id: "1", user: "u", text: "こんにちは", at: START + 100 }]);
  assert.equal(fresh[0]!.delayMs, 5000);
});

test("既出のID・起動より前の投稿・整形後に空になる投稿は積まない", () => {
  const c = make();
  c.ingest({ posts: [post("1", "一回目")] });
  const { fresh, skipped } = c.ingest({ posts: [post("1", "一回目"), post("2", "古い", START - 1), post("3", "#サンプル勉強会 https://x.com/a"), post("4", "新しい")] });
  assert.deepEqual(fresh.map((p) => p.id), ["4"]);
  assert.equal(skipped.duplicate, 1);
  assert.equal(skipped.beforeStart, 1);
  assert.deepEqual(skipped.empty.map((p) => p.id), ["3"]);
  assert.deepEqual(c.posts.map((p) => p.id), ["1", "4"]);
});

test("配列は追記のみ（表示側が添字で既読位置を持つ前提）で、同じ配列を返し続ける", () => {
  const c = make();
  const ref = c.posts;
  c.ingest({ posts: [post("1", "a")] });
  c.ingest({ posts: [post("2", "b"), post("3", "c")] });
  assert.equal(c.posts, ref);
  assert.deepEqual(ref.map((p) => p.id), ["1", "2", "3"]);
});

test("run: 取得に失敗しても止まらず、次の回で積む", async () => {
  const c = make();
  let n = 0;
  const source = { name: "fake", async fetchPosts() { if (n++ === 0) throw new Error("boom"); return { posts: [post("1", "a")] }; } };
  const records: FetchRecord[] = [];
  const stop = new AbortController();
  await c.run(source, 1, (r) => { records.push(r); if (records.length === 2) stop.abort(); }, stop.signal);
  assert.deepEqual(records.map((r) => [r.ok, r.ok ? undefined : r.error, r.total]), [[false, "boom", 0], [true, undefined, 1]]);
});

test("本文が空で捨てた投稿は、次の取得では既出として数える（毎回報告しない）", () => {
  const c = make();
  assert.equal(c.ingest({ posts: [post("3", "#サンプル勉強会")] }).skipped.empty.length, 1);
  const { skipped } = c.ingest({ posts: [post("3", "#サンプル勉強会")] });
  assert.deepEqual([skipped.empty.length, skipped.duplicate], [0, 1]);
});
