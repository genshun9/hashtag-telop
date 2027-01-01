import { test } from "node:test";
import assert from "node:assert/strict";
import { GROK_AUTH_HELP, GROK_AUTH_RETRY_HELP, isGrokAuthError } from "../src/source/grok-auth.ts";

test("取得失敗の理由が認証かを見分ける（文言は実際にCLIが返したもの）", () => {
  assert.equal(isGrokAuthError("CLI exit 1: Invalid or unknown refresh token"), true);
  assert.equal(isGrokAuthError("CLI exit 1: No Grok OAuth token or XAI_API_KEY is configured"), true);
  assert.equal(isGrokAuthError("CLIが90秒以内に終わらなかったため中断"), false);
  assert.equal(isGrokAuthError("CLIの出力がJSONでない: <html>"), false);
});

test("認証の案内は、無いときも失敗したときも同じ用意の仕方を示す", () => {
  assert.deepEqual(GROK_AUTH_RETRY_HELP.slice(1), GROK_AUTH_HELP.slice(1));
  assert.ok(GROK_AUTH_RETRY_HELP.some((l) => l.includes("login --open")));
});
