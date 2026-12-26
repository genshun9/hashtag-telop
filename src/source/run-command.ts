// 外部コマンドを子プロセスで最後まで走らせて、出力を集める。終了コードや出力の解釈は呼び出し側がやる
// 時間内に終わらなければ止めて失敗にする。kill()で外からも止められる

import { spawn, spawnSync, type ChildProcess } from "node:child_process";

export type CommandResult = { code: number | null; stdout: string; stderr: string };

const WINDOWS = process.platform === "win32";

export function createCommandRunner(timeoutMs: number) {
  let child: ChildProcess | null = null;

  // 子プロセスが起動した孫プロセスも一緒に止める（残ると、止めたあとも最後まで走り切る）
  // Windows以外: 子を独立したプロセスグループにしてあるので、グループごと止める
  // Windows: プロセスグループが無いので、taskkillでプロセスツリーごと止める
  const kill = () => {
    const pid = child?.pid;
    if (!pid) return;
    try {
      if (WINDOWS) spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
      else process.kill(-pid, "SIGKILL");
    } catch {
      // すでに終わっている
    }
  };

  const run = (bin: string, args: string[]): Promise<CommandResult> =>
    new Promise((resolve, reject) => {
      const c = spawn(bin, args, { detached: !WINDOWS, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
      child = c;
      c.stdout.setEncoding("utf8"); // チャンク境界でマルチバイト文字が割れないように
      c.stderr.setEncoding("utf8");
      let stdout = "";
      let stderr = "";
      const timer = setTimeout(() => {
        kill();
        reject(new Error(`CLIが${timeoutMs / 1000}秒以内に終わらなかったため中断`));
      }, timeoutMs);
      c.stdout.on("data", (d) => (stdout += d));
      c.stderr.on("data", (d) => (stderr += d));
      c.on("error", (e) => {
        clearTimeout(timer);
        reject(e);
      });
      c.on("close", (code) => {
        clearTimeout(timer);
        child = null;
        resolve({ code, stdout, stderr });
      });
    });

  return { run, kill };
}
