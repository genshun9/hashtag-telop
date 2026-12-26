import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { loadConfig, parseConfig, type Config, type ConfigResult } from "../src/config.ts";

/** 誤りの一覧を返す（誤りが無ければ空） */
const problems = (raw: unknown): string[] => {
  const r = parseConfig(raw);
  return r.ok ? [] : r.problems;
};
/** 誤りが無いことを確かめて、設定を返す */
const valid = (r: ConfigResult): Config => {
  if (!r.ok) assert.fail(r.problems.join("\n"));
  return r.config;
};

test("hashtagだけ書けば、残りは既定値になる", () => {
  assert.deepEqual(valid(parseConfig({ hashtag: "#サンプル勉強会" })), { hashtag: "#サンプル勉強会", intervalSeconds: 180, count: 5, theme: "dark", colors: {}, port: 8788 });
});

test("全項目を指定できる（色は小文字に揃える。透明度付きはbandだけ）", () => {
  const c = valid(parseConfig({ hashtag: "#サンプル勉強会", intervalSeconds: 60, count: 10, theme: "light", colors: { band: "#1B1F2EEB", accent: "#FA0", text: "#ffffff", user: "#4fc3f7" }, port: 9000 }));
  assert.deepEqual(c, { hashtag: "#サンプル勉強会", intervalSeconds: 60, count: 10, theme: "light", colors: { band: "#1b1f2eeb", accent: "#fa0", text: "#ffffff", user: "#4fc3f7" }, port: 9000 });
});

test("hashtag: 書かれたとおりに使う（#の補完も、文字の検査もしない）", () => {
  for (const tag of ["#サンプル勉強会", "サンプル勉強会", "#Data-Eng 2026"]) assert.equal(valid(parseConfig({ hashtag: tag })).hashtag, tag);
});

test("hashtag: 無い・文字列でない・空は誤り", () => {
  for (const bad of [undefined, "", "  ", 5, ["#a"], null]) assert.equal(problems({ hashtag: bad }).length, 1, JSON.stringify(bad));
});

test("数値は範囲内の整数だけ（文字列の数字や小数は誤り）", () => {
  const ok = { hashtag: "#a" };
  for (const bad of [
    { intervalSeconds: 29 }, { intervalSeconds: 3601 }, { intervalSeconds: "180" }, { intervalSeconds: 60.5 }, { intervalSeconds: null },
    { count: 0 }, { count: 21 }, { count: NaN }, { count: Infinity },
    { port: 80 }, { port: 65536 },
  ]) {
    assert.equal(problems({ ...ok, ...bad }).length, 1, JSON.stringify(bad));
  }
  assert.deepEqual(problems({ ...ok, intervalSeconds: 30, count: 20, port: 65535 }), []);
});

test("themeとcolorsは決まった値だけ（CSSに入れる色は16進以外を通さない）", () => {
  const ok = { hashtag: "#a" };
  for (const bad of [
    { theme: "round" }, { theme: "slash" }, { theme: 1 },
    { colors: "#fff" }, { colors: null }, { colors: ["#fff"] },
    { colors: { accent: "red" } }, { colors: { accent: "rgb(0,0,0)" } }, { colors: { accent: "#ffff" } }, { colors: { accent: "#12345g" } },
    { colors: { accent: "#fff; background: url(x)" } }, { colors: { accent: ["#fff"] } }, { colors: { accent: "#ffffff\n" } },
    { colors: { accent: "#11223344" } }, // 透明度付きはbandだけ
    { colors: { label: "#fff" } },
  ]) {
    assert.equal(problems({ ...ok, ...bad }).length, 1, JSON.stringify(bad));
  }
});

test("知らない項目と複数の誤りは、全部まとめて報告する", () => {
  const p = problems({ hashtag: "#a", interval: 60, count: 99, colors: { accent: "red", bg: "#fff" } });
  assert.equal(p.length, 4);
  assert.match(p[0]!, /^interval: 知らない項目/);
  assert.ok(p.some((x) => x.startsWith("count: 1〜20の整数") && x.includes("今の値: 99")));
});

test("中身が{ ... }でなければ誤り", () => {
  for (const bad of [null, [], "x", 1]) assert.equal(problems(bad).length, 1);
});

// ---- ファイルの読み込み ----
const dir = mkdtempSync(path.join(tmpdir(), "telop-config-"));
const write = (name: string, content: string) => {
  const file = path.join(dir, name);
  writeFileSync(file, content);
  return file;
};
const loadError = (file: string): string => {
  const r = loadConfig(file);
  if (r.ok) assert.fail("読めてしまった");
  return r.problems.join("\n");
};

test("loadConfig: ファイルを読んで検証する", () => {
  assert.equal(valid(loadConfig(write("ok.json", '{"hashtag":"#a","count":3}'))).count, 3);
});

test("loadConfig: 読めない・JSONでないときは、パスとNodeのエラー文を出す", () => {
  assert.match(loadError(path.join(dir, "nothing.json")), /nothing\.json: ENOENT/);
  assert.match(loadError(write("comma.json", '{"hashtag":"#a",}')), /comma\.json: .*JSON/);
});

test("同梱の設定例はすべて読める", () => {
  const examples = path.join(import.meta.dirname, "..", "examples");
  const files = readdirSync(examples).filter((f) => f.endsWith(".json"));
  assert.deepEqual(files.sort(), ["a.json", "b.json", "c.json"]);
  for (const f of files) assert.equal(loadConfig(path.join(examples, f)).ok, true, f);
});
