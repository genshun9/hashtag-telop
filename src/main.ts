// 引数と設定ファイルを読み、部品を組み立てて起動する

import path from "node:path";
import { parseArgs } from "node:util";
import { serve } from "@hono/node-server";
import { createCollector, type FetchRecord } from "./collector.ts";
import { MAX_CHARS, loadConfig } from "./config.ts";
import { createJsonlWriter, log } from "./log.ts";
import { DEMO_INTERVAL_MS, createDemoSource } from "./source/demo.ts";
import { GROK_AUTH_HELP, GROK_AUTH_RETRY_HELP, detectGrokAuth, isGrokAuthError } from "./source/grok-auth.ts";
import { createGrokCliSource } from "./source/grok-cli.ts";
import { themeVars } from "./theme.ts";
import type { PostSource } from "./types.ts";
import { createApp } from "./web.ts";

const ROOT = path.join(import.meta.dirname, ".."); // リポジトリの直下。どこから起動しても同じ場所を指す
const HOST = "127.0.0.1";

function usage(message?: string): never {
  if (message) console.error(message + "\n");
  console.error("使い方: node src/main.ts <設定ファイル> [--demo]");
  console.error("例:     node src/main.ts examples/a.json --demo");
  process.exit(1);
}

// ---- 引数と設定ファイル ----
let parsed;
try {
  parsed = parseArgs({ allowPositionals: true, options: { demo: { type: "boolean" } } });
} catch (e) {
  usage(e instanceof Error ? e.message : String(e));
}
const configFile = parsed.positionals[0];
if (configFile === undefined || parsed.positionals.length !== 1) usage();
const demo = parsed.values.demo ?? false;

const loaded = loadConfig(configFile);
if (!loaded.ok) {
  console.error("設定に誤りがあります:");
  for (const p of loaded.problems) console.error("  - " + p.replaceAll("\n", "\n    "));
  process.exit(1);
}
const config = loaded.config;
const { hashtag, count, port } = config;
const intervalMs = config.intervalSeconds * 1000;
const vars = themeVars(config.theme, config.colors);

// ページが最初に/tweetsを読んだことを、デモの取得元へ伝える
const pageOpened = Promise.withResolvers<void>();

// 認証が無ければ、取得を始めずに用意の仕方を案内して終わる
const auth = demo ? null : detectGrokAuth();
if (!demo && !auth) {
  for (const line of GROK_AUTH_HELP) console.error(line);
  console.error("見た目だけ確認するなら--demoを付けてください。");
  process.exit(1);
}
const source: PostSource = demo
  ? createDemoSource({ hashtag, pageOpened: pageOpened.promise })
  : createGrokCliSource({ hashtag, count });

// ---- 保持と記録 ----
const collector = createCollector({ startedAt: Date.now(), normalize: { hashtag, maxChars: MAX_CHARS } }); // 起動より前の投稿は流さない

// 取得のたびにコンソールとログファイルへ記録する。デモは流したサンプルをコンソールに出すだけ
const jsonl = demo ? null : createJsonlWriter(path.join(ROOT, "logs"));
let authHelpShown = false; // 認証の直し方は、失敗が続くあいだ1回だけ出す
function onFetch(r: FetchRecord) {
  if (demo) {
    for (const p of r.fresh) log(`サンプルを流します: @${p.user} ${p.text}`);
    return;
  }
  jsonl?.write({ type: "fetch", ...r });
  if (!r.ok) {
    log("取得失敗:", r.error);
    if (isGrokAuthError(r.error) && !authHelpShown) {
      for (const line of GROK_AUTH_RETRY_HELP) log(line);
      authHelpShown = true;
    }
    return;
  }
  authHelpShown = false;
  if (r.unparsed.length) log("本文を取れなかった投稿ID:", r.unparsed.join(","));
  for (const p of r.skipped.empty) log(`本文が空なのでスキップ: @${p.user} ${p.id}`);
  log(`取得 回答${r.answered}件 / 新規${r.fresh.length}件 / 累計${r.total}件`);
  for (const p of r.fresh) log(`  + @${p.user} ${p.text}`);
}

const app = createApp({
  display: { hashtag, theme: config.theme, vars },
  getPosts: () => collector.posts,
  publicDir: path.join(ROOT, "public"),
  onPageRead: pageOpened.resolve,
});

// ---- 起動 ----
// 終了するときは、取得中の子プロセスも止める。ターミナルを閉じたときやkillも同じ扱い
for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
  process.on(sig, () => {
    source.stop?.();
    process.exit(130);
  });
}

// 取得は待ち受けに成功してから始める（すでに起動しているのにもう1つ起動して、二重にAPIを叩かないように）
const server = serve({ fetch: app.fetch, port, hostname: HOST }, () => {
  log(`設定: ${path.resolve(configFile)}（${hashtag} / ${config.theme}）${demo ? "デモモード" : ""}`);
  if (auth) log(`認証: ${auth}`);
  log(`配信中: http://${HOST}:${port}/  （OBSのブラウザソースにこのURLを登録）`);
  if (demo) {
    log(`ページが開くのを待っています（OBSまたはブラウザでURLを開くと、${DEMO_INTERVAL_MS / 1000}秒おきにサンプルが流れます）`);
  }
  if (jsonl) {
    log(`取得: ${config.intervalSeconds}秒おきに最大${count}件`);
    log(`取得記録: ${jsonl.file}`);
    jsonl.write({ type: "start", at: new Date().toISOString(), source: source.name, configFile: path.resolve(configFile), config });
  }
  void collector.run(source, demo ? DEMO_INTERVAL_MS : intervalMs, onFetch);
});
server.on("error", (e: NodeJS.ErrnoException) => {
  log(`待ち受けに失敗: ${e.code}${e.code === "EADDRINUSE" ? `（ポート${port}はすでに使われています。先に止めるか、設定ファイルのportを変えてください）` : ""}`);
  source.stop?.();
  process.exit(1);
});
