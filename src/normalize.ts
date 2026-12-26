// 本文を表示用に整形する。副作用なし。取得元によらずcollectorが1回だけ通す

export type NormalizeOptions = { hashtag: string; maxChars: number };

/** ハッシュタグの続きになりうる文字（正規表現の文字クラスの中身）。「#タグ」の直後にこれが続くものは、別のタグなので消さない */
const HASHTAG_CHARS = "\\p{L}\\p{M}\\p{N}_";

// 見えない文字のうち除きたいもの: ゼロ幅スペース、双方向制御（LRM/RLM/LRE..RLO/LRI..PDI）、BOM。
// U+200D（ZWJ）は絵文字の結合に使われるので残す。コードポイントで組み立てているのはエディタで空に見えるのを避けるため
const cp = (n: number) => String.fromCodePoint(n);
const INVISIBLE_RE = new RegExp(`[${cp(0x200b)}${cp(0x200e)}${cp(0x200f)}${cp(0x202a)}-${cp(0x202e)}${cp(0x2066)}-${cp(0x2069)}${cp(0xfeff)}]`, "g");
const segmenter = new Intl.Segmenter("ja", { granularity: "grapheme" });
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// URL・対象ハッシュタグ・双方向制御文字・ゼロ幅文字を除き、空白を1つに潰し、maxChars（書記素）で切る
export function normalize(text: string, { hashtag, maxChars }: NormalizeOptions): string {
  const tag = escapeRe(hashtag.replace(/^[#＃]/, ""));
  const cleaned = text
    .replace(/https?:\/\/\S+|pic\.(?:x|twitter)\.com\/\S+/g, " ")
    .replace(new RegExp(`[#＃]${tag}(?![${HASHTAG_CHARS}])`, "giu"), " ")
    .replace(INVISIBLE_RE, "")
    .replace(/\s+/g, " ") // 連続する空白を1つに（\sは全角空白U+3000も含む）
    .trim();
  const graphemes = [...segmenter.segment(cleaned)].map((s) => s.segment);
  return graphemes.length > maxChars ? graphemes.slice(0, maxChars).join("").trimEnd() + "…" : cleaned;
}
