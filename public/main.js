// 表示側。次のasyncループで動く
//   fetchLoop: /tweetsを定期的に読み、見た目の設定を反映し、未見の投稿をqueueに積む
//   showLoop: queueを1件ずつテロップで流す（ズームイン → 流す → 止める → 次へ → … → ズームアウト）
// ページを開いた時点でサーバーにある投稿は流さず、以後の新着だけ流す

const $ = (id) => document.getElementById(id);
const band = $("band"), tag = $("tag"), track = $("track"), telop = $("telop"), body = $("body"), user = $("user");

// 動きの数値
const POLL_MS = 5000; // /tweetsを読む間隔
const SCROLL_SPEED_VW = 14; // テロップの速度（1秒に画面幅の何%）
const HOLD_MS = 3000; // 末尾まで見せたあと止める時間
const MAX_SCROLL_MS = 30000; // 1件の流れる時間の上限
const SWAP_MS = 240; // 次の投稿へ切り替える際の本文フェード
const ZOOM_IN_MS = 420;
const ZOOM_OUT_MS = 320;
const LINEAR_DIST = 0.94; // 等速で進む距離の割合
const LINEAR_TIME = 0.9; // そこまでに使う時間の割合。残りで減速して止まる
const PAD_VW = 2; // 停止位置の余白。両端の溶け（main.cssのmask）より外側に止める

const queue = []; // 表示側の状態をこれのみで管理する
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ログ
console.error(`[hashtag-telop] loaded (正常) url=${location.href}`);
addEventListener("error", (e) => console.error(`[hashtag-telop] error: ${e.message} (${e.filename}:${e.lineno})`));
addEventListener("unhandledrejection", (e) => console.error(`[hashtag-telop] unhandled: ${e.reason}`));

// 見た目の設定を反映する
let appliedDisplay = "";
function applyDisplay(display) {
  if (!display) throw new Error("サーバーとページの版が合っていません。ブラウザソースを再読み込みしてください");
  const key = JSON.stringify(display);
  if (key === appliedDisplay) return;
  const root = document.documentElement;
  root.dataset.theme = display.theme; // 帯の形と既定の配色はmain.cssのhtml[data-theme]が切り替える
  root.removeAttribute("style"); // 前の設定の色を残さない
  for (const [name, value] of Object.entries(display.vars ?? {})) {
    if (name.startsWith("--")) root.style.setProperty(name, value); // CSS変数以外は受け取らない
  }
  tag.textContent = display.hashtag;
  appliedDisplay = key; // 最後まで反映できたときだけ「反映済み」にする
}

// 前のfill:forwardsを捨ててからアニメーションし、完了を待つ
const play = (el, keyframes, options) => {
  el.getAnimations().forEach((a) => a.cancel());
  return el.animate(keyframes, { fill: "forwards", ...options }).finished;
};

async function showLoop() {
  await document.fonts.ready; // フォント確定前に幅を測ると停止位置がずれる
  for (;;) {
    while (!queue.length) await sleep(200); // 隠れている
    telop.getAnimations().forEach((a) => a.cancel()); // 前回の最後の1件を右端の外（CSSの初期位置）へ戻してから帯を出す
    band.classList.remove("idle"); // アイコンの待機アニメーションを再開
    await play(band, [{ opacity: 0, transform: "scale(.92)" }, { opacity: 1, transform: "scale(1)" }],
      { duration: ZOOM_IN_MS, easing: "cubic-bezier(.34,1.3,.64,1)" }); // ズームイン（軽く跳ねる）
    while (queue.length) {
      const t = queue.shift();
      try { await showOne(t); } catch (e) { console.error("[hashtag-telop] showOne failed", e); }
    }
    await play(band, [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(.9)" }],
      { duration: ZOOM_OUT_MS, easing: "cubic-bezier(.4,0,1,1)" }); // ズームアウト（加速して消える）
    band.classList.add("idle");
  }
}

async function showOne(t) {
  telop.getAnimations().forEach((a) => a.cancel()); // 前の本文フェード（opacity 0）を戻す
  body.textContent = t.text;
  user.textContent = "@" + t.user;
  const vw = innerWidth / 100, trackW = track.clientWidth, telopW = telop.scrollWidth, pad = PAD_VW * vw;
  const end = Math.round(Math.min(pad, trackW - pad - telopW)); // 短文: 左端に揃う / 長文: 末尾が右端に揃う
  const dist = trackW - end;
  const ms = Math.min(((dist * LINEAR_DIST) / (SCROLL_SPEED_VW * vw)) * 1000 / LINEAR_TIME, MAX_SCROLL_MS);
  const at = `translate3d(${end}px,0,0)`;
  await play(telop, [
    { transform: `translate3d(${trackW}px,0,0)`, opacity: 1, easing: "linear" },
    { transform: `translate3d(${end + dist * (1 - LINEAR_DIST)}px,0,0)`, offset: LINEAR_TIME, easing: "ease-out" },
    { transform: at },
  ], { duration: ms }); // 流れている
  await sleep(HOLD_MS + (telopW > trackW - 2 * pad ? 1000 : 0)); // 一時停止
  if (queue.length) { // 次があるときだけ本文をその場でフェード。最後の1件は帯ごと消える
    await play(telop, [{ transform: at, opacity: 1 }, { transform: at, opacity: 0 }], { duration: SWAP_MS, easing: "ease-in" });
  }
}

async function fetchLoop() {
  let seen = null; // サーバーのtweets配列を何件目まで見たか（配列は追記のみなので添字でよい）
  let warned = false;
  for (;;) {
    try {
      const d = await (await fetch("/tweets", { cache: "no-store" })).json();
      applyDisplay(d.display);
      if (seen === null) seen = d.tweets.length; // 開いた時点にあった分は流さない
      queue.push(...d.tweets.slice(seen));
      seen = d.tweets.length; // サーバーが再起動して短くなっていれば、ここで追いつく
      warned = false;
    } catch (e) {
      if (!warned) { console.error("[hashtag-telop] /tweetsの取得に失敗（サーバー未起動？）", e); warned = true; }
    }
    await sleep(POLL_MS);
  }
}

showLoop();
fetchLoop();
