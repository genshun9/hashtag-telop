// 設定ファイル（JSON）の読み込みと検証。使う人が変えられる値はすべてここを通る

import { readFileSync } from "node:fs";
import path from "node:path";

// ---- 設定ファイルに出していない固定値 ----
export const MAX_CHARS = 140; // 本文の最大文字数（書記素）。超えたら「…」

// ---- 設定ファイルの形 ----
export const THEMES = ["dark", "light"] as const;
export type Theme = (typeof THEMES)[number];
export const COLOR_KEYS = ["band", "accent", "text", "user"] as const;
export type Colors = Partial<Record<(typeof COLOR_KEYS)[number], string>>;
export type Config = {
  hashtag: string; // 設定ファイルに書かれたとおり
  intervalSeconds: number;
  count: number;
  theme: Theme;
  colors: Colors;
  port: number;
};

const DEFAULTS = { intervalSeconds: 180, count: 5, theme: "dark", port: 8788 } as const;
const KEYS = ["hashtag", "intervalSeconds", "count", "theme", "colors", "port"];
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const HEX_ALPHA = /^#[0-9a-f]{8}$/i; // 透明度付き。帯（band）だけに許す

/** 設定を読んだ結果。誤りがあれば、problemsに1件ずつ入っている */
export type ConfigResult = { ok: true; config: Config } | { ok: false; problems: string[] };

/** エラー文に出す「今の値」 */
function show(v: unknown): string {
  if (v === undefined) return "なし";
  if (typeof v === "number" && !Number.isFinite(v)) return String(v);
  try {
    return (JSON.stringify(v) ?? String(v)).slice(0, 60);
  } catch {
    return "（表示できない値）"; // 深すぎる入れ子など
  }
}
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** 設定の中身を検証し、既定値を埋めて返す。誤りは全部まとめて返す */
export function parseConfig(raw: unknown): ConfigResult {
  if (!isRecord(raw)) return { ok: false, problems: [`設定ファイルの中身は{ ... }の形にしてください（今の値: ${show(raw)}）`] };
  const problems: string[] = [];
  for (const k of Object.keys(raw)) {
    if (!KEYS.includes(k)) problems.push(`${k}: 知らない項目です（使える項目: ${KEYS.join(", ")}）`);
  }

  // ハッシュタグ: 書かれたとおりに使う（#の補完や、使える文字の検査はしない）
  let hashtag = "";
  if (typeof raw.hashtag !== "string" || raw.hashtag.trim() === "") {
    problems.push(`hashtag: 必須です。"#イベント名"のように書いてください（今の値: ${show(raw.hashtag)}）`);
  } else {
    hashtag = raw.hashtag;
  }

  const int = (key: "intervalSeconds" | "count" | "port", min: number, max: number, unit: string): number => {
    const v = raw[key];
    if (v === undefined) return DEFAULTS[key];
    if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) {
      problems.push(`${key}: ${min}〜${max}の整数（${unit}）にしてください（今の値: ${show(v)}）`);
      return DEFAULTS[key];
    }
    return v;
  };
  const intervalSeconds = int("intervalSeconds", 30, 3600, "秒"); // 取得自体に時間がかかるので、下限より短くしても速くならない
  const count = int("count", 1, 20, "件");
  const port = int("port", 1024, 65535, "ポート番号");

  let theme: Theme = DEFAULTS.theme;
  if (raw.theme !== undefined) {
    const found = THEMES.find((t) => t === raw.theme);
    if (found) theme = found;
    else problems.push(`theme: ${THEMES.map((t) => `"${t}"`).join("か")}にしてください（今の値: ${show(raw.theme)}）`);
  }

  const colors: Colors = {};
  if (raw.colors !== undefined) {
    if (!isRecord(raw.colors)) {
      problems.push(`colors: { "accent": "#e89a3c" }のような形にしてください（今の値: ${show(raw.colors)}）`);
    } else {
      for (const [k, v] of Object.entries(raw.colors)) {
        const key = COLOR_KEYS.find((c) => c === k);
        if (!key) {
          problems.push(`colors.${k}: 知らない項目です（使える項目: ${COLOR_KEYS.join(", ")}）`);
        } else if (typeof v !== "string" || !(HEX.test(v) || (key === "band" && HEX_ALPHA.test(v)))) {
          const alpha = key === "band" ? "。半透明にするなら#1b1f2eebのように8桁" : "。8桁の透明度付きはbandだけ";
          problems.push(`colors.${k}: #ff0000のような16進の色にしてください（redやrgb()は使えません${alpha}）（今の値: ${show(v)}）`);
        } else {
          colors[key] = v.toLowerCase();
        }
      }
    }
  }

  if (problems.length) return { ok: false, problems };
  return { ok: true, config: { hashtag, intervalSeconds, count, theme, colors, port } };
}

/** 設定ファイルを読んで検証する。読めない・JSONでない場合は、Nodeのエラー文をそのまま誤りとして返す */
export function loadConfig(file: string): ConfigResult {
  const abs = path.resolve(file); // 起動した場所からの相対パス
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(abs, "utf8"));
  } catch (e) {
    return { ok: false, problems: [`${abs}: ${e instanceof Error ? e.message : e}`] };
  }
  return parseConfig(raw);
}
