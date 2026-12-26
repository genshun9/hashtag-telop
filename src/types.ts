// 取得元（source/）と、それを使う側（collector・web）のあいだで受け渡す型

/** 1件の投稿。取得元が返す時点のtextは生の本文で、collectorが表示用に整形してから保持する */
export type Post = { id: string; user: string; text: string; at: number };

/** 1回の取得の結果 */
export type FetchResult = {
  posts: Post[];
  /** 取得元は見つけたが本文を取れなかった投稿のID（Grokの回答文をパースする取得元だけが返す） */
  unparsed?: string[];
  /** ログへそのまま残す情報（モデル名・検索条件・生の回答文など）。表示には使わない */
  meta?: Record<string, unknown>;
};

/** 取得元。投稿を取ってくるだけで、整形・重複排除・保持はcollectorがやる */
export type PostSource = {
  name: string;
  fetchPosts(): Promise<FetchResult>;
  /** 終了時の後始末（子プロセスを止めるなど） */
  stop?(): void;
};
