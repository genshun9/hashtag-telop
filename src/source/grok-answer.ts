// Grok（x_search）への依頼文と、その回答テキストを投稿の配列にするパーサー。副作用なし
// 依頼文の出力形式とパーサーは対になっているので、片方を変えるときはもう片方も見ること
//
// 回答は「投稿日時 | @ユーザー名 | 本文 | 投稿URL」の繰り返し（本文は改行を含みうる）。
// 形式の揺れ（日時にJSTが付く、太字、表示名付き、httpsなしURL、Markdownリンク）に耐えるため、
// 「投稿URLを含む行」で1レコードと区切り、その中を | で分ける。日時は使わない（時刻はIDから復元）

import type { Post } from "../types.ts";

/** Grokの応答から取り出した回答文と引用URL（grok-it CLIの--json出力のanswerとcitations） */
export type GrokAnswer = { answer: string; citations: string[] };

/** Grokに渡す依頼文 */
export const buildPrompt = (hashtag: string, count: number) =>
  `「${hashtag}」を含むX投稿を新しい順に最大${count}件、` +
  "各行を「投稿日時(JST, 秒まで) | @ユーザー名 | 本文全文 | 投稿URL」の形式で列挙してください。" +
  "リポストとリプライ（他の投稿への返信）は除外。" +
  "要約・解説・前置きは不要で、該当がなければ「該当なし」とだけ答えてください。";

const SNOWFLAKE_EPOCH_MS = 1288834974657n; // Xの投稿ID（snowflake）の基準時刻（2010-11-04）
const STATUS_URL_SRC = "(?:https?:\\/\\/)?(?:www\\.|mobile\\.)?(?:x|twitter)\\.com\\/([A-Za-z0-9_]+)\\/status\\/(\\d{15,20})";
// レコードの終端 = 「| 投稿URL」で終わる行。本文中の引用URLが単独行にあっても（| が無いので）終端とみなさない
const RECORD_END = new RegExp("\\|\\s*\\[?" + STATUS_URL_SRC + "\\S*\\s*$");
const STATUS_URLS = new RegExp(STATUS_URL_SRC, "g"); // matchAll用
const HANDLE = /@([A-Za-z0-9_]{1,15})\b/;
export const idToMs = (id: string) => Number((BigInt(id) >> 22n) + SNOWFLAKE_EPOCH_MS);

// 回答を「| 投稿URL」で終わる行で区切ったレコードに分ける。終端のない末尾の行は捨てる
function splitRecords(answer: string): string[] {
  const records: string[] = [];
  let current: string[] = [];
  for (const line of answer.split("\n")) {
    current.push(line);
    if (RECORD_END.test(line)) {
      records.push(current.join("\n"));
      current = [];
    }
  }
  return records;
}

// 1レコード → { id, user, text }またはnull（形式が崩れている）
function parseRecord(record: string): { id: string; user: string; text: string } | null {
  const urls = [...record.matchAll(STATUS_URLS)];
  const last = urls.at(-1); // 「本文 | URL」のURLは最後。本文中の引用URLより後ろにある
  const first = urls[0];
  if (!last || !first) return null; // splitRecordsがURLを含むレコードしか渡さないので通常は来ない
  const handle = last[1], id = last[2];
  if (!handle || !id) return null;
  // 同じURLが繰り返されているだけ（Markdownリンク）なら最初の位置で切る。引用など別IDを含むなら最後の位置で切る
  const cut = urls.every((u) => u[2] === id) ? first.index : last.index;
  const fields = record.slice(0, cut).replace(/[\s[(]+$/, "").split("|"); // URL直前の"[" "("を落とす
  if (fields.at(-1)?.trim() === "") fields.pop(); // 「本文 | URL」の区切りで生じる空の列
  const userField = fields[1];
  if (fields.length < 3 || userField === undefined) return null; // 日時 | @user | 本文 の3列が要る
  // ユーザー名は2列目の@handle → URLのユーザー名（x.com/i/status/...の"i"は誰でもない）→ 2列目の英数字 の順で採る
  let user = userField.match(HANDLE)?.[1];
  if (!user && handle !== "i") user = handle;
  if (!user) user = userField.trim().match(/[A-Za-z0-9_]{1,15}/)?.[0];
  if (!user) return null;
  return { id, user, text: fields.slice(2).join("|") };
}

// Grokの回答 → { posts: 古い順の投稿[], unparsed: 本文を取れなかった投稿ID[] }
// textは生の本文のまま返す（整形と、空になった投稿を捨てるかどうかはcollectorが決める）
export function parseAnswer(json: Partial<GrokAnswer>): { posts: Post[]; unparsed: string[] } {
  const posts = new Map<string, Post>();
  for (const record of splitRecords(json.answer ?? "")) {
    const r = parseRecord(record);
    if (r && !posts.has(r.id)) posts.set(r.id, { id: r.id, user: r.user, text: r.text, at: idToMs(r.id) });
  }
  const unparsed = (json.citations ?? [])
    .map((u) => u.match(/\/status\/(\d+)/)?.[1])
    .filter((id): id is string => !!id && !posts.has(id));
  return { posts: [...posts.values()].sort((a, b) => a.at - b.at), unparsed };
}
