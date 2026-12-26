import { test } from "node:test";
import assert from "node:assert/strict";
import { createCommandRunner } from "../src/source/run-command.ts";

// 子プロセスにはnode自身を使う（どのOSでも同じように動く）
const node = process.execPath;

test("終了コードと標準出力・標準エラー出力を集める", async () => {
  const r = await createCommandRunner(5000).run(node, ["-e", 'console.log("出力"); console.error("エラー"); process.exit(3)']);
  assert.deepEqual(r, { code: 3, stdout: "出力\n", stderr: "エラー\n" });
});

test("起動できないコマンドはrejectになる（プロセスを落とさない）", async () => {
  await assert.rejects(createCommandRunner(5000).run("存在しないコマンド-hashtag-telop", []), /ENOENT/);
});

test("時間内に終わらないコマンドは止めて失敗にする", async () => {
  const began = Date.now();
  await assert.rejects(createCommandRunner(200).run(node, ["-e", "setTimeout(() => {}, 30000)"]), /0\.2秒以内に終わらなかった/);
  assert.ok(Date.now() - began < 5000);
});

test("kill()で外から止められる", async () => {
  const runner = createCommandRunner(30000);
  const running = runner.run(node, ["-e", "setTimeout(() => {}, 30000)"]);
  setTimeout(runner.kill, 300);
  const r = await running;
  assert.notEqual(r.code, 0);
});
