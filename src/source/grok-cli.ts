// 取得元: grok-it CLIを子プロセスで呼び、Grok（xAIのx_search）にハッシュタグの投稿を探させる
// CLIは投稿を構造化データでは返さずGrokの回答文を返すので、grok-answer.tsでパースする

import { existsSync } from "node:fs";
import path from "node:path";
import type { PostSource } from "../types.ts";
import { buildPrompt, parseAnswer } from "./grok-answer.ts";
import { createCommandRunner, type CommandResult } from "./run-command.ts";

export const CLI_PACKAGE = "grok-it-mcp@0.4.0"; // バージョンを固定してnpxで実行する
const FETCH_TIMEOUT_MS = 90_000; // 取得がこれを超えたら止めて失敗扱い

/** CLIの--json出力。使うのはanswerとcitations、残りはログ用 */
type CliOutput = { answer: string } & Record<string, unknown>;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/**
 * npxの起動方法。
 * Windowsのnpxはnpx.cmdで、シェルを通さないと起動できない。シェルを通すと依頼文の記号がシェルに解釈されるので、
 * Nodeに同梱されているnpxの本体（npx-cli.js）をnodeで直接実行する
 */
export function npxCommand(platform: string = process.platform, execPath: string = process.execPath, exists: (file: string) => boolean = existsSync): { bin: string; args: string[] } {
  if (platform !== "win32") return { bin: "npx", args: [] };
  const cli = path.join(path.dirname(execPath), "node_modules", "npm", "bin", "npx-cli.js");
  if (!exists(cli)) throw new Error(`npxの本体が見つからない: ${cli}`);
  return { bin: execPath, args: [cli] };
}

/** CLIの終了コードと出力を確かめて、回答を取り出す。失敗・想定外の出力は例外にする */
export function parseCliOutput({ code, stdout, stderr }: CommandResult): CliOutput {
  if (code !== 0) throw new Error(`CLI exit ${code}: ${stderr.trim().slice(0, 300)}`);
  let json: unknown;
  try {
    json = JSON.parse(stdout);
  } catch {
    throw new Error(`CLIの出力がJSONでない: ${stdout.slice(0, 200)}`);
  }
  // nullや配列でもJSONとしては読めてしまうので、answerを持つオブジェクトかを確かめる
  if (isRecord(json) && typeof json.answer === "string") return { ...json, answer: json.answer };
  const error = isRecord(json) ? json.error : undefined;
  throw new Error(`CLIがエラーを返した: ${typeof error === "string" ? error : JSON.stringify(error ?? json).slice(0, 200)}`);
}

export function createGrokCliSource(opts: { hashtag: string; count: number }): PostSource {
  const prompt = buildPrompt(opts.hashtag, opts.count);
  const runner = createCommandRunner(FETCH_TIMEOUT_MS);

  return {
    name: "grok",
    async fetchPosts() {
      const npx = npxCommand();
      const json = parseCliOutput(await runner.run(npx.bin, [...npx.args, "-y", CLI_PACKAGE, "x-search", prompt, "--json"]));
      const citations = Array.isArray(json.citations) ? json.citations.filter((u) => typeof u === "string") : [];
      return {
        ...parseAnswer({ answer: json.answer, citations }),
        // credential_sourceは「サブスクのログイン（xai-oauth）かAPIキー（xai）か」の確認用
        meta: { model: json.model, raw_id: json.raw_id, credential_source: json.credential_source, search_calls: json.search_calls, citationCount: citations.length, answer: json.answer },
      };
    },
    stop: runner.kill,
  };
}
