// 設定の色 → 表示側に渡すCSS変数。副作用なし
// 書かれた色をそのまま渡す。ほかの色を自動で合わせることはしない
// 色を書かなかった項目は何も出さず、public/main.cssにあるテーマの既定のままにする

import type { Colors, Theme } from "./config.ts";

// 区切り線（本文とユーザー名の間）は、本文の色を薄くしたもの。薄さはテーマの既定に合わせる
const SEPARATOR_ALPHA: Record<Theme, string> = { dark: "4d", light: "33" };

/** #rgb → #rrggbb（透明度を後ろに足せるように6桁へ揃える） */
const sixDigits = (hex: string) => (hex.length === 4 ? "#" + [...hex.slice(1)].map((c) => c + c).join("") : hex);

export function themeVars(theme: Theme, colors: Colors): Record<string, string> {
  const vars: Record<string, string> = {};
  if (colors.band) vars["--band-bg"] = colors.band;
  if (colors.accent) vars["--accent"] = colors.accent;
  if (colors.text) {
    vars["--text-fg"] = colors.text;
    vars["--sep-bg"] = sixDigits(colors.text) + SEPARATOR_ALPHA[theme];
  }
  if (colors.user) vars["--user-fg"] = colors.user;
  return vars;
}
