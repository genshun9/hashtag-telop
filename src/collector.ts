// 巡回と保持: 取得元を一定間隔で呼び、新規の投稿だけを表示用に整形してメモリに積む

import { setTimeout as sleep } from "node:timers/promises";
import { normalize, type NormalizeOptions } from "./normalize.ts";
import type { FetchResult, Post, PostSource } from "./types.ts";

/** 取得した投稿をどう扱ったか */
type Ingested = {
  fresh: (Post & { delayMs: number })[]; // 今回新しく積んだ投稿。delayMs = 投稿されてから取得できるまで
  skipped: { beforeStart: number; duplicate: number; empty: Post[] };
};

/** 1回の取得の記録。コンソール表示とログファイルの両方に使う。成功か失敗かはokで分かれる */
export type FetchRecord = {
  at: string; // 取得を始めた時刻
  source: string;
  ms: number; // 取得にかかった時間
  answered: number; // 取得元が返した件数
  unparsed: string[];
  total: number; // 累計
} & Ingested &
  ({ ok: true; meta?: Record<string, unknown> } | { ok: false; error: string });

export function createCollector(opts: { startedAt: number; normalize: NormalizeOptions }) {
  // 状態はこれだけ。起動ごとに空。追記のみで削除しない（ページ側が添字で「どこまで見たか」を持つため）
  const posts: Post[] = [];
  const ids = new Set<string>();

  // 新規で・起動以降で・整形後に本文が残るものだけを積む
  function ingest(result: FetchResult, now = Date.now()): Ingested {
    const fresh: Ingested["fresh"] = [];
    const skipped: Ingested["skipped"] = { beforeStart: 0, duplicate: 0, empty: [] };
    for (const raw of result.posts) {
      if (raw.at < opts.startedAt) { skipped.beforeStart++; continue; }
      if (ids.has(raw.id)) { skipped.duplicate++; continue; }
      ids.add(raw.id); // 下で捨てる投稿も既出にする（同じ投稿を取得のたびに報告しないため）
      const post = { ...raw, text: normalize(raw.text, opts.normalize) };
      if (!post.text) { skipped.empty.push(post); continue; } // タグとURLだけの投稿など
      posts.push(post);
      fresh.push({ ...post, delayMs: now - post.at });
    }
    return { fresh, skipped };
  }

  // 取得 → 積む → 記録 → 待つ、を繰り返す。失敗しても止まらず、次の間隔でまた試す。signalで止められる（テスト用）
  async function run(source: PostSource, intervalMs: number, onFetch: (r: FetchRecord) => void, signal?: AbortSignal): Promise<void> {
    while (!signal?.aborted) {
      const began = Date.now();
      const head = { at: new Date(began).toISOString(), source: source.name };
      let record: FetchRecord;
      try {
        const result = await source.fetchPosts();
        const ingested = ingest(result);
        record = { ...head, ok: true, ms: Date.now() - began, answered: result.posts.length, ...ingested, unparsed: result.unparsed ?? [], total: posts.length, meta: result.meta };
      } catch (e) {
        const error = String(e instanceof Error ? e.message : e).slice(0, 300);
        record = { ...head, ok: false, ms: Date.now() - began, answered: 0, fresh: [], skipped: { beforeStart: 0, duplicate: 0, empty: [] }, unparsed: [], total: posts.length, error };
      }
      onFetch(record);
      await sleep(intervalMs, undefined, { signal }).catch(() => {});
    }
  }

  return { posts, ingest, run };
}
