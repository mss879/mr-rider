import {
  CLUB_EMAIL,
  SITE_LOGO,
  SITE_NAME,
  SITE_OG_IMAGE,
  SITE_OG_SIZE,
  SITE_URL,
  absolute,
} from "@/lib/site";
import { LAUNCH_TZ_LABEL, formatLankaTime, type LaunchSettings } from "@/lib/launch";

/* The countdown page the proxy answers with while the site is closed.

   A complete, self-contained HTML document rather than a Next page: it
   must not render the site's header, footer or menu (those link into the
   closed floor), it carries its own share card (og:image) because the
   link people pass around before launch lands here, and it must stay
   cheap — it is the one page every visitor sees until launch. Marked
   noindex so the countdown itself never enters Google.

   Fonts come from /public (the site's CSP allows no outside font host).
   Tick and reload logic is inline; at zero, or as soon as the admin opens
   the site early, the page reloads into the real site. */

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string,
  );

export function renderLaunchPage(s: LaunchSettings, now = Date.now()): string {
  const target = Date.parse(s.launchAt);
  const when = formatLankaTime(s.launchAt);
  const title = `${SITE_NAME} — Opening ${when.split(" · ")[0]}`;
  const description = `${SITE_NAME}, the members-only cycling club and shop, opens ${when} (${LAUNCH_TZ_LABEL}).`;
  const cell = (id: string, label: string) =>
    `<div class="cell"><span class="num" id="${id}">--</span><span class="lbl">${label}</span></div>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#000000">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/barlow-condensed-800-italic.woff2" as="font" type="font/woff2" crossorigin>
<meta property="og:type" content="website">
<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:url" content="${esc(SITE_URL)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${esc(absolute(SITE_OG_IMAGE))}">
<meta property="og:image:secure_url" content="${esc(absolute(SITE_OG_IMAGE))}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="${SITE_OG_SIZE.width}">
<meta property="og:image:height" content="${SITE_OG_SIZE.height}">
<meta property="og:image:alt" content="${SITE_NAME} — ride fast, buy smart, join the club">
<meta property="og:locale" content="en_LK">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(absolute(SITE_OG_IMAGE))}">
<style>
@font-face{font-family:"Barlow Condensed";font-style:italic;font-weight:800;font-display:swap;src:url(/fonts/barlow-condensed-800-italic.woff2) format("woff2")}
*{box-sizing:border-box;margin:0;padding:0}
html,body{height:100%}
body{background:#000;color:#fff;font-family:"Archivo",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased;display:flex;flex-direction:column;min-height:100svh;overflow-x:hidden}
.mono{font-family:"IBM Plex Mono",ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;text-transform:uppercase;letter-spacing:.22em;font-size:11px}
.soft{color:#a3a3a3}
header,footer{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:20px 24px;max-width:1280px;width:100%;margin:0 auto}
header img{height:56px;width:auto;display:block}
main{flex:1;display:flex;flex-direction:column;justify-content:center;max-width:1280px;width:100%;margin:0 auto;padding:32px 24px 48px}
.head{font-family:"Barlow Condensed","Arial Narrow",sans-serif;font-style:italic;font-weight:800;text-transform:uppercase;line-height:.86;letter-spacing:-.01em}
h1{font-size:clamp(3.2rem,11vw,9rem);margin:18px 0 40px}
.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border-top:1px solid #4d4d4d;border-left:1px solid #4d4d4d;max-width:880px}
.cell{border-right:1px solid #4d4d4d;border-bottom:1px solid #4d4d4d;padding:18px 16px 14px;display:flex;flex-direction:column;gap:10px}
.num{font-family:"Barlow Condensed","Arial Narrow",sans-serif;font-style:italic;font-weight:800;font-size:clamp(3rem,10vw,7.5rem);line-height:.85;font-variant-numeric:tabular-nums}
.lbl{font-family:"IBM Plex Mono",ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:10px;letter-spacing:.24em;text-transform:uppercase;color:#a3a3a3}
.when{margin-top:28px;line-height:1.8}
.when strong{color:#fff;font-weight:600}
.msg{margin-top:22px;max-width:560px;font-size:16px;line-height:1.6;color:#d4d4d4}
.open{display:none;font-size:clamp(2rem,6vw,4rem);margin-top:12px}
body.opening .grid{opacity:.35}
body.opening .open{display:block}
footer{border-top:1px solid #262626;flex-wrap:wrap}
footer a{color:#fff;text-decoration:none;border-bottom:1px solid #4d4d4d}
footer a:hover{border-color:#fff}
@media (max-width:560px){header img{height:44px}.cell{padding:12px 10px 10px}.lbl{font-size:9px;letter-spacing:.16em}h1{margin:14px 0 28px}}
@media (prefers-reduced-motion:no-preference){.num{transition:opacity .2s ease-out}}
</style>
</head>
<body>
<header>
  <img src="${SITE_LOGO}" alt="${SITE_NAME}" width="1254" height="1254">
  <p class="mono soft">Members only · Sri Lanka</p>
</header>
<main>
  <p class="mono soft">The floor opens in</p>
  <h1 class="head">Ride fast.<br>Buy smart.</h1>
  <div class="grid" role="timer" aria-live="off" aria-label="Time until the site opens">
    ${cell("d", "Days")}${cell("h", "Hours")}${cell("m", "Minutes")}${cell("s", "Seconds")}
  </div>
  <p class="open head" aria-live="polite">Opening the doors…</p>
  <p class="mono soft when">Doors open <strong>${esc(when)}</strong><br>${LAUNCH_TZ_LABEL}</p>
  <p class="msg">${esc(s.message)}</p>
</main>
<footer>
  <p class="mono soft">${esc(new URL(SITE_URL).host)}</p>
  <p class="mono soft">Questions · <a href="mailto:${CLUB_EMAIL}">${CLUB_EMAIL}</a></p>
</footer>
<script>
(function(){
  var target=${Number.isFinite(target) ? target : 0};
  var skew=${now}-Date.now();
  var opening=false;
  var el={d:document.getElementById("d"),h:document.getElementById("h"),m:document.getElementById("m"),s:document.getElementById("s")};
  function pad(n){return n<10?"0"+n:String(n)}
  function open(){
    if(opening)return;opening=true;
    document.body.classList.add("opening");
    setTimeout(function(){location.reload()},1500);
  }
  function tick(){
    var left=Math.max(0,target-(Date.now()+skew));
    var t=Math.floor(left/1000);
    el.d.textContent=pad(Math.floor(t/86400));
    el.h.textContent=pad(Math.floor(t%86400/3600));
    el.m.textContent=pad(Math.floor(t%3600/60));
    el.s.textContent=pad(t%60);
    if(left<=0)open();
  }
  tick();setInterval(tick,1000);
  // Picks up a change made in /admin → Launch: an earlier or later time,
  // or the site opened early.
  function check(){
    fetch("/api/launch",{cache:"no-store"}).then(function(r){return r.ok?r.json():null}).then(function(j){
      if(!j)return;
      if(!j.closed){open();return}
      // A new launch time: reload, so the date line and message follow it.
      if(typeof j.launchAt==="number"&&j.launchAt!==target){location.reload();return}
      if(typeof j.now==="number")skew=j.now-Date.now();
    }).catch(function(){});
  }
  setInterval(check,30000);
  document.addEventListener("visibilitychange",function(){if(!document.hidden)check()});
})();
</script>
</body>
</html>`;
}
