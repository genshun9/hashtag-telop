import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createGrokCliSource, npxCommand, parseCliOutput } from "../src/source/grok-cli.ts";

const FIXTURE = path.join(import.meta.dirname, "fixtures", "cli-output.json");
const ok = (stdout: string) => ({ code: 0, stdout, stderr: "" });

test("CLIのJSON出力から回答を取り出す", () => {
  const json = parseCliOutput(ok(readFileSync(FIXTURE, "utf8")));
  assert.ok(json.answer.includes("#サンプル勉強会"));
  assert.equal(json.credential_source, "xai-oauth");
});

test("CLIの失敗・想定外の出力は例外になる", () => {
  assert.throws(() => parseCliOutput({ code: 1, stdout: "", stderr: "認証エラー\n" }), /CLI exit 1: 認証エラー/);
  assert.throws(() => parseCliOutput(ok("not-json")), /JSONでない/);
  assert.throws(() => parseCliOutput(ok("null")), /CLIがエラーを返した: null/);
  assert.throws(() => parseCliOutput(ok('{"error":{"message":"auth"}}')), /CLIがエラーを返した: \{"message":"auth"\}/);
  assert.throws(() => parseCliOutput(ok('{"error":"ログインが必要"}')), /CLIがエラーを返した: ログインが必要/);
});

test("npxの起動方法: Windows以外はnpx、Windowsはnodeでnpxの本体を直接実行する", () => {
  assert.deepEqual(npxCommand("darwin"), { bin: "npx", args: [] });
  const node = path.join("nodejs", "node.exe");
  const cli = path.join("nodejs", "node_modules", "npm", "bin", "npx-cli.js");
  assert.deepEqual(npxCommand("win32", node, () => true), { bin: node, args: [cli] });
  assert.throws(() => npxCommand("win32", node, () => false), /npxの本体が見つからない/);
});

// 偽のnpxをPATHの先頭に置いて、起動から投稿の取り出しまでを通す（実APIは叩かない）。偽のnpxがシェルスクリプトなのでWindowsでは飛ばす
test("取得元として、CLIを起動して投稿と認証の種類を返す", { skip: process.platform === "win32" }, async () => {
  const bin = mkdtempSync(path.join(tmpdir(), "fake-npx-"));
  writeFileSync(path.join(bin, "npx"), `#!/bin/sh\ncat "${FIXTURE}"\n`);
  chmodSync(path.join(bin, "npx"), 0o755);
  const originalPath = process.env.PATH;
  process.env.PATH = `${bin}${path.delimiter}${originalPath}`;
  try {
    const r = await createGrokCliSource({ hashtag: "#サンプル勉強会", count: 5 }).fetchPosts();
    assert.equal(r.posts.length, 8);
    assert.equal(r.meta?.credential_source, "xai-oauth");
  } finally {
    process.env.PATH = originalPath;
  }
});
