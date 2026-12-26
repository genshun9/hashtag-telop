// コンソール出力と、取得記録のファイル追記（1行に1件のJSON）

import { appendFileSync, mkdirSync } from "node:fs";
import path from "node:path";

export const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);

/** dir/<起動時刻>.jsonlに追記する関数を返す。書けなくても配信は止めない */
export function createJsonlWriter(dir: string) {
  const file = path.join(dir, new Date().toISOString().replace(/[:.]/g, "-") + ".jsonl");
  let warned = false;
  const write = (record: unknown) => {
    try {
      mkdirSync(dir, { recursive: true });
      appendFileSync(file, JSON.stringify(record) + "\n");
    } catch (e) {
      if (!warned) log("ログファイルに書けません（配信は続けます）:", String(e));
      warned = true;
    }
  };
  return { file, write };
}
