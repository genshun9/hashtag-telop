// 取得元: APIを叩かず、サンプル投稿を順に返す
// 表示側はページを開いた時点にあった投稿を流さないので、ページが開くのを待ってから1件目を返す

import { setTimeout as sleep } from "node:timers/promises";
import type { PostSource } from "../types.ts";

export const DEMO_INTERVAL_MS = 12_000; // サンプルを流す間隔

type Sample = { user: string; text: string };

export function createDemoSource(opts: { hashtag: string; pageOpened: Promise<void> }): PostSource {
  const batches: Sample[][] = [
    [{ user: "demo_taro", text: `テスト投稿です ${opts.hashtag}` }],
    [{ user: "demo_hanako", text: "今日の配信めちゃくちゃ楽しみにしてました！！ 仕事終わりに間に合ってよかった〜 途中から見てる人もぜひコメントしてね😊 https://example.com/x" }],
    [{ user: "demo_jiro", text: "初見です、よろしくお願いします！" }, { user: "demo_saburo", text: "このゲーム自分もやってるんですけど、この面の攻略法が本当にわからなくて困ってます。誰か教えてください🙏 あと配信の音量ちょうどいいです👍" }],
    [{ user: "demo_shiro", text: "家族で見てます👨‍👩‍👧‍👦🇯🇵 #別のタグ 🔥🔥🔥" }],
    [{ user: "demo_goro", text: "長い投稿がどう切れるかを確かめるための長い長い文章です。" + "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん".repeat(3) }],
  ];
  let i = 0;
  return {
    name: "demo",
    async fetchPosts() {
      if (i === 0) {
        await opts.pageOpened;
        await sleep(1000);
      }
      const batch = batches[i % batches.length] ?? [];
      const posts = batch.map((s, j) => ({ id: `demo-${i}-${j}`, user: s.user, text: s.text, at: Date.now() }));
      i++;
      return { posts };
    },
  };
}
