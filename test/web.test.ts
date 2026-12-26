import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { createApp } from "../src/web.ts";

const posts = [{ id: "1", user: "u", text: "t", at: 1 }];
let pageReads = 0;
const app = createApp({
  display: { hashtag: "#サンプル勉強会", theme: "dark", vars: { "--accent": "#e89a3c" } },
  getPosts: () => posts,
  publicDir: path.join(import.meta.dirname, "..", "public"),
  onPageRead: () => pageReads++,
});

test("/tweetsは見た目の設定と投稿を返し、読まれたことを通知する", async () => {
  const res = await app.request("/tweets");
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.deepEqual(await res.json(), { display: { hashtag: "#サンプル勉強会", theme: "dark", vars: { "--accent": "#e89a3c" } }, tweets: posts });
  assert.equal(pageReads, 1);
});

test("/ はindex.html、main.js / main.cssも配信する", async () => {
  const index = await app.request("/");
  assert.equal(index.status, 200);
  assert.match(index.headers.get("content-type") ?? "", /text\/html/);
  assert.ok((await index.text()).includes('id="band"'));
  for (const p of ["/main.js", "/main.css"]) {
    const res = await app.request(p);
    assert.equal(res.status, 200, p);
    assert.equal(res.headers.get("cache-control"), "no-store", p);
  }
});

test("publicの外は読めない（404でもno-store）", async () => {
  // "/../x"や"/%2e%2e/x"はURLの正規化で"/x"になってから届くので、外へ出る経路として意味があるのは%2fの形
  for (const p of ["/..%2fpackage.json", "/..%2f..%2fother%2fpackage.json", "/package.json", "/nothing.txt"]) {
    const res = await app.request(p);
    assert.equal(res.status, 404, p);
    assert.equal(res.headers.get("cache-control"), "no-store", p);
  }
});
