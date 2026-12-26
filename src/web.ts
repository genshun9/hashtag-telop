// HTTP: /tweets（表示側が定期的に読む）とpublic/の静的配信

import { Hono } from "hono";
import { serveStatic } from "@hono/node-server/serve-static";
import type { Theme } from "./config.ts";
import type { Post } from "./types.ts";

/** 表示側に渡す見た目の設定。varsはhtml要素に設定するCSS変数（theme.tsが作る。値は検証済みの色だけ） */
export type Display = { hashtag: string; theme: Theme; vars: Record<string, string> };

export function createApp(opts: {
  display: Display;
  getPosts: () => Post[];
  publicDir: string; // 絶対パス（相対だと起動した場所が基準になってしまう）
  onPageRead?: () => void;
}) {
  const app = new Hono();
  // OBSのブラウザソースに古い内容を掴ませない。404も含めて全応答に付ける
  app.use(async (c, next) => {
    await next();
    c.header("Cache-Control", "no-store");
  });
  app.get("/tweets", (c) => {
    opts.onPageRead?.();
    return c.json({ display: opts.display, tweets: opts.getPosts() });
  });
  app.use("*", serveStatic({ root: opts.publicDir })); // "/"はindex.htmlを返す
  return app;
}
