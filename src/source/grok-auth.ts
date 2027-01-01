// grok-it CLIの認証があるかを、取得を始める前に確かめる
// CLIは、サブスクリプションのログイン情報があればそれを、無ければ環境変数XAI_API_KEYを使う（CLI側の仕様）

import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { CLI_PACKAGE } from "./grok-cli.ts";

/** 使われる認証の説明を返す。どちらも無ければnull */
export function detectGrokAuth(): string | null {
  const tokenStore = process.env.GROK_IT_TOKEN_STORE || path.join(os.homedir(), ".grok-it", "auth.json"); // CLIがログイン情報を置く場所
  if (existsSync(tokenStore)) return `サブスクリプションのログイン（${tokenStore}）`;
  if (process.env.XAI_API_KEY) return "APIキー（環境変数XAI_API_KEY）";
  return null;
}

const GROK_AUTH_OPTIONS = [
  `  - Grokのサブスクリプションでログインする: npx -y ${CLI_PACKAGE} login --open`,
  "  - xAIのAPIキーを使う: 環境変数XAI_API_KEYを設定する（console.x.aiで発行）",
];

/** 認証が無いときに表示する、用意の仕方 */
export const GROK_AUTH_HELP = ["Xの投稿を取得するための認証情報が見つかりません。次のどちらかを用意してください:", ...GROK_AUTH_OPTIONS];

/** 取得が認証で失敗したときに表示する、直し方 */
export const GROK_AUTH_RETRY_HELP = ["認証が通りませんでした（ログインの期限切れなど）。次のどちらかを用意し直してください:", ...GROK_AUTH_OPTIONS];

/**
 * 取得失敗の理由が認証かを、CLIのエラー文言で見分ける。
 * 起動時のdetectGrokAuthはログイン情報のファイルがあるかしか見ないので、中身が無効なときは取得して初めて分かる。
 * 文言はCLI（バージョン固定）のもの。CLIを上げるときはここも確かめる
 */
export function isGrokAuthError(message: string): boolean {
  return /refresh token|No Grok OAuth token/i.test(message);
}
