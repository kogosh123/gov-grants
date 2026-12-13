// 사이트 빌드: node scripts/build.mjs
// config.json + data/grants.json + src/ → dist/ (그대로 정적 호스팅에 올리면 되는 폴더)
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CONTENT } from "../src/content.mjs";
import { REGIONS, LIFE } from "../src/hubs.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "dist");
const cfg = JSON.parse(readFileSync(join(root, "config.json"), "utf8"));
const curated = JSON.parse(readFileSync(join(root, "data/curated.json"), "utf8"));
const apiFile = join(root, "data/api.json");
const api = existsSync(apiFile) ? JSON.parse(readFileSync(apiFile, "utf8")) : [];
const names = new Set(curated.map(p => p.name.replace(/\s/g, "")));
const data = [...curated, ...api.filter(p => !names.has(String(p.name).replace(/\s/g, "")))];
const BUILT = process.env.BUILD_DATE || new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });

// 신청 기한 글에서 마지막 날짜를 마감일로 본다 ("2026.12.31.까지", "2026-01-01 ~ 2026-12-31")
const dueOf = t => { const m = [...String(t || "").matchAll(/(20\d{2})\s*[.\-\/년]\s*(\d{1,2})\s*[.\-\/월]\s*(\d{1,2})/g)]; if (!m.length) return null; const [, y, mo, d] = m[m.length - 1]; const v = `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`; return Number.isNaN(Date.parse(v)) ? null : v; };
const dday = due => Math.round((Date.parse(due) - Date.parse(BUILT)) / 864e5);
for (const p of data) { p.due = p.due || dueOf(p.deadline); p.sgg = p.sgg || null; }
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const slug = id => String(id).replace(/[^A-Za-z0-9_-]/g, "");
const safeUrl = u => (/^https:\/\//.test(u || "") ? u : "https://www.gov.kr");
const base = (cfg.baseUrl || "").replace(/\/+$/, "");
const client = /^ca-pub-\d{10,20}$/.test(cfg.adsenseClient || "") ? cfg.adsenseClient : "";
if (cfg.adsenseClient && !client) console.warn("config.json의 adsenseClient 형식이 ca-pub-숫자가 아니라서 광고 코드를 넣지 않았어요");
const site = esc(cfg.siteName);
const showPh = !!cfg.showAdPlaceholders && !client;

const verify = [["google-site-verification", cfg.googleVerification], ["naver-site-verification", cfg.naverVerification]]
  .filter(([, v]) => /^[A-Za-z0-9_-]{10,80}$/.test(v || "")).map(([n, v]) => `<meta name="${n}" content="${v}">\n`).join("");
// 빵부스러기(crumb) 링크를 그대로 구조화 데이터로 바꿔서 검색 결과에 경로가 보이게 한다
function crumbLd(crumb, path, last) {
  if (!base || !crumb) return "";
  const here = base + "/" + path, items = [];
  for (const m of crumb.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)) items.push([m[2], new URL(m[1], here).href]);
  items.push([last, here]);
  const un = t => t.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const ld = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: items.map(([n, u], i) => ({ "@type": "ListItem", position: i + 1, name: un(n), item: u })) };
  return `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>\n`;
}
function head({ title, desc, path, up, search, noindex, ld }) {
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
${search ? `<meta name="claude:search" content="${esc(search)}">\n` : ""}${noindex ? `<meta name="robots" content="noindex,follow">\n` : ""}<meta name="description" content="${esc(desc)}">
${base ? `<link rel="canonical" href="${esc(base + "/" + path)}">\n` : ""}<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${site}">
<meta property="og:locale" content="ko_KR">
${base ? `<meta property="og:url" content="${esc(base + "/" + path)}">
<meta property="og:image" content="${esc(base)}/assets/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="alternate" type="application/rss+xml" title="${site} 새로 바뀐 혜택" href="${esc(base)}/feed.xml">
` : ""}${verify}${ld || ""}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700&family=Noto+Serif+KR:wght@700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${up}assets/style.css">
<script>window.SITE=${JSON.stringify({ showAdPlaceholders: showPh, today: BUILT })}</script>
${client ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}" crossorigin="anonymous"></script>\n` : ""}</head>
<body>`;
}
const MARK = `<svg class="mark" viewBox="0 0 34 34" aria-hidden="true"><rect width="34" height="34" rx="6" fill="#13427a"/><path d="M9 10h16M9 15h10" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M12 22.5l4 4 8-8.5" stroke="#9cc3f5" stroke-width="2.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const nav = up => `<nav class="top" aria-label="사이트 메뉴"><a class="brand" href="${up}index.html">${MARK}<span>${site}</span></a><a href="${up}index.html">조건으로 찾기</a><a href="${up}life/index.html">상황별</a><a href="${up}regions/index.html">지역별</a><a href="${up}deadline.html">마감 임박</a><a href="${up}benefits/index.html">전체 목록</a></nav>`;
const foot = up => `<footer><div class="wrap">
<nav aria-label="하단 메뉴"><a href="${up}privacy.html">개인정보처리방침</a><a href="${up}about.html">사이트 소개</a><a href="${up}regions/index.html">지역별 모음</a><a href="${up}life/index.html">상황별 모음</a><a href="${up}updates.html">최근 바뀐 혜택</a><a href="${up}contact.html">문의·정보 제보</a><a href="${up}benefits/index.html">전체 목록</a></nav>
<div class="fbrand">${MARK}<span>${site}</span></div>
<p class="disc">이 사이트는 민간이 운영하는 정보 안내 사이트로, 정부나 공공기관의 공식 사이트가 아니에요. 실제로 받을 수 있는지는 각 기관의 심사로 정해지고, 신청은 각 기관 공식 누리집에서 해요.</p>
<p>혜택 정보 출처: 행정안전부 「대한민국 공공서비스(혜택) 정보」(공공데이터포털) 및 각 기관 공식 안내</p>
<p>마지막 갱신 ${esc(BUILT)}</p>
<p class="copy">© ${esc(BUILT.slice(0, 4))} ${site}</p>
</div></footer>`;
const adBox = () => (showPh ? `<div class="ad" role="note">광고 자리<br>광고 승인 후 여기에 표시돼요</div>` : "");
const page = (o, body) => `${head({ ...o, ld: (o.ld || "") + crumbLd(o.crumb, o.path, o.h1 || o.title) })}
<a class="skip" href="#main">본문 바로가기</a>
<div class="util"><div class="wrap">민간이 운영하는 정부 지원금 안내 사이트예요. 신청은 각 기관 공식 누리집에서 해요.</div></div>
<header class="gnb"><div class="wrap">${nav(o.up)}</div></header>
<section class="hero${o.home ? " home" : ""}"><div class="wrap">${o.crumb || ""}<h1>${esc(o.h1 || o.title)}</h1>${o.lead ? `<p>${esc(o.lead)}</p>` : ""}</div></section>
${o.after || ""}
${body}
${foot(o.up)}
${o.tail || ""}</body>
</html>
`;

const ICO = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const TRUST = `<div class="trust"><ul>
<li>${ICO('<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>')}<span><b>공공데이터 기반</b>행정안전부 공공서비스(혜택) 정보와 각 기관 공식 안내로 정리해요.</span></li>
<li>${ICO('<path d="M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-5.7-5.7L12 7"/><path d="M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 5.7 5.7L12 17"/>')}<span><b>공식 신청 링크 제공</b>혜택마다 담당 기관의 공식 누리집으로 바로 연결해요.</span></li>
<li>${ICO('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>')}<span><b>로그인·개인정보 없이</b>가입도 인증도 없이 바로 찾고, 고른 조건은 어디에도 저장하지 않아요.</span></li>
</ul></div>`;

function write(rel, html) {
  const f = join(out, rel);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, html);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "assets"), { recursive: true });
mkdirSync(join(out, "data"), { recursive: true });
copyFileSync(join(root, "src/style.css"), join(out, "assets/style.css"));
copyFileSync(join(root, "src/finder.js"), join(out, "assets/finder.js"));
copyFileSync(join(root, "src/share.js"), join(out, "assets/share.js"));
copyFileSync(join(root, "src/og.png"), join(out, "assets/og.png"));
// 화면용 목록은 가볍게: 긴 글은 잘라서 넣고, 전체 글은 혜택별 페이지에만 넣는다
const cut = (v, n) => { const t = String(v ?? "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
const slim = data.map(p => ({ id: p.id, name: p.name, org: p.org, cat: p.cat, sum: cut(p.sum, 80), who: cut(p.who, 60), amt: p.note !== undefined || CONTENT[p.id] ? cut(p.amt, 90) : undefined,
  note: p.note || undefined, ageMin: p.ageMin ?? null, ageMax: p.ageMax ?? null, region: p.region ?? null, sgg: p.sgg || undefined, due: p.due || undefined, any: p.any || [], all: p.all || [], url: p.url }));
writeFileSync(join(out, "data/grants.json"), JSON.stringify(slim));

// ---- 지역별·상황별·마감 모음 준비 ----
const RCODE = Object.fromEntries(REGIONS.map(([s, c]) => [s, c]));
const RFULL = Object.fromEntries(REGIONS.map(([s, , f]) => [s, f]));
const sggFile = n => String(n).replace(/[\/\\?#%<>:"|*]/g, "");
const regionHref = (up, r, sgg) => r && RCODE[r] ? `${up}regions/${RCODE[r]}${sgg ? "/" + encodeURIComponent(sggFile(sgg)) : ""}.html` : null;
const placeText = p => p.region === "전국" ? "전국" : p.region ? p.region + (p.sgg ? " " + p.sgg : "") : "일부 지역";
const ddText = p => { if (!p.due) return ""; const d = dday(p.due); return d < 0 ? "" : d === 0 ? "오늘 마감" : `D-${d}`; };
const isOpen = p => !p.due || dday(p.due) >= 0;
const soon = (list, days) => list.filter(p => p.due && dday(p.due) >= 0 && dday(p.due) <= days).sort((a, b) => a.due.localeCompare(b.due));
const local = data.filter(p => p.region && p.region !== "전국");
const national = data.filter(p => p.region === "전국");
const byRegion = new Map(REGIONS.map(([r]) => [r, local.filter(p => p.region === r)]));
const lifeOf = new Map(LIFE.map(l => [l.slug, data.filter(l.match)]));
const countBy = (list, f) => { const m = new Map(); for (const p of list) { const k = f(p); if (k) m.set(k, (m.get(k) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1]); };
const li = (p, up, showPlace = true) => `<li><a href="${up}benefits/${slug(p.id)}.html">${esc(p.name)}</a><span class="bm">${showPlace ? `<span class="tag">${esc(placeText(p))}</span>` : ""}${p.org ? esc(p.org) : ""}${ddText(p) ? ` <span class="dday${dday(p.due) <= 7 ? " hot" : ""}">${ddText(p)}</span>` : ""}</span>${p.sum ? `<span class="bs">${esc(cut(p.sum, 90))}</span>` : ""}</li>`;
const blist = (list, up, showPlace) => `<ul class="blist">${list.map(p => li(p, up, showPlace)).join("")}</ul>`;
const byCat = (list, up, showPlace, cap = 400) => { const shown = list.filter(isOpen).slice(0, cap); const cs = [...new Set(shown.map(p => p.cat))].sort(); return cs.map(c => `<h3 class="cat">${esc(c)} <small>${shown.filter(p => p.cat === c).length}개</small></h3>${blist(shown.filter(p => p.cat === c), up, showPlace)}`).join("") + (list.length > cap ? `<p class="sample">목록이 길어서 ${cap}개까지만 보여 줘요. 나머지는 <a href="${up}index.html">조건으로 찾기</a>에서 좁혀 보세요.</p>` : ""); };
const factsRow = rows => `<dl class="facts">${rows.filter(Boolean).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("")}</dl>`;
const topText = (pairs, n, unit = "개") => pairs.slice(0, n).map(([k, v]) => `${k}(${v}${unit})`).join(", ");
const extraUrls = [];
const finderLink = (up, q) => `${up}index.html?${new URLSearchParams(q).toString()}`;

// 1. 조건으로 찾기 (첫 화면)
write("index.html", page({
  title: cfg.siteName, up: "", path: "",
  desc: "나이, 사는 곳, 지금 상황을 고르면 받을 수 있을 만한 정부 지원금과 혜택을 골라 보여 줘요.",
  search: "나이, 지역, 상황을 고르면 받을 수 있을 만한 정부 지원금과 혜택을 골라 보여 주는 한국어 검색 도구예요. 조건을 고르면 혜택 카드가 바로 바뀌고, 혜택마다 설명 페이지와 공식 안내 링크가 있어요. 흰 바탕에 남색 제목 띠와 표 형식 정보를 쓴, 공공기관 안내 사이트처럼 단정한 화면이에요. 민간이 운영하는 비공식 정보 사이트예요. 보조금24나 복지로 같은 혜택 찾기 서비스와 비슷해요.",
  lead: "나이와 사는 곳, 지금 상황을 고르면 받을 수 있을 만한 지원금을 바로 골라 드려요.",
  home: true,
  after: TRUST,
  tail: `<script src="assets/finder.js"></script>\n`
}, `<main id="main" class="wrap grid">
<aside>
<form id="f" autocomplete="off">
<div class="row2">
<div><label class="lb" for="age">만 나이</label><input id="age" type="number" inputmode="numeric" min="0" max="120" placeholder="예: 29"></div>
<div><label class="lb" for="region">사는 곳</label><select id="region"><option value="">전체</option></select></div>
</div>
<fieldset><legend>지금 내 상황 (여러 개 선택)</legend><div class="chips" id="sit"></div></fieldset>
<fieldset><legend>분야</legend><div class="chips" id="cat"></div></fieldset>
<label class="lb" for="q">이름으로 찾기</label>
<input id="q" type="search" placeholder="예: 장학금, 월세">
<button type="button" class="reset" id="share">이 조건 링크 공유하기</button>
<p class="shmsg" id="shareMsg" aria-live="polite"></p>
<button type="button" class="reset" id="reset">조건 모두 지우기</button>
</form>
</aside>
<section aria-live="polite">
<div class="head"><h2 id="count">혜택 목록을 불러오는 중이에요</h2><span class="meta" id="sub"></span></div>
<div class="cards" id="list"></div>
<button type="button" class="btn" id="moreBtn" hidden>더 보기</button>
<h3 class="sub" id="moreh" hidden>조건이 하나 더 맞으면 받을 수 있는 혜택</h3>
<p class="subp" id="morep" hidden>나이와 지역은 맞지만, 아래 표시한 상황에 해당해야 받을 수 있어요.</p>
<div class="cards" id="more"></div>
</section>
</main>
<section class="hubs"><div class="wrap">
<h2 class="sec">상황별로 모아 보기</h2>
<p class="secp">지금 겪고 있는 일을 고르면 그때 받을 수 있는 혜택을 한 번에 보여 줘요.</p>
<div class="tiles">${LIFE.map(l => `<a class="tile" href="life/${l.slug}.html"><b>${esc(l.name)}</b><span>${lifeOf.get(l.slug).length}개</span></a>`).join("")}</div>
<h2 class="sec">지역별 지원금 모음</h2>
<p class="secp">시·도와 시·군·구가 직접 운영하는 지원금을 지역별로 모았어요.</p>
<div class="tiles r">${REGIONS.map(([r, c]) => `<a class="tile" href="regions/${c}.html"><b>${esc(r)}</b><span>${byRegion.get(r).length ? byRegion.get(r).length + "개" : "정리 중"}</span></a>`).join("")}</div>
<h2 class="sec">신청 마감이 가까운 혜택</h2>
${soon(data, 30).length ? blist(soon(data, 30).slice(0, 6), "") + `<p><a class="go" href="deadline.html">마감 임박 전체 보기</a></p>` : `<p class="secp">지금 정리된 혜택 중 30일 안에 마감되는 건 없어요. 대부분 상시 신청이에요. <a href="deadline.html">마감 일정 보기</a></p>`}
<h2 class="sec">최근 새로 생기거나 바뀐 혜택</h2>
<p class="secp">금액이나 대상은 해마다 바뀌어요. 기관이 새로 올리거나 고친 혜택을 날짜별로 모았어요. <a class="go" href="updates.html">최근 바뀐 혜택 보기</a></p>
</div></section>`));

// 2. 혜택별 설명 페이지
const ageText = p => p.ageMin == null && p.ageMax == null ? "제한 없음 (제도별 기준 확인)"
  : `만 ${p.ageMin ?? 0}세${p.ageMax == null ? " 이상" : p.ageMax === p.ageMin ? "" : ` ~ ${p.ageMax}세`}`;
// 마감일을 내 캘린더에 넣는 버튼: 구글 캘린더 링크와 .ics 파일(휴대폰 기본 캘린더용). 아무것도 서버로 보내지 않는다
const ymd = d => d.replace(/-/g, "");
const nextDay = d => new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10);
const calBtns = p => {
  if (!p.due || dday(p.due) < 0) return "";
  const title = `[신청 마감] ${p.name}`, page = base ? `${base}/benefits/${slug(p.id)}.html` : "";
  const details = `${cut(p.sum, 120)}\n신청은 공식 누리집에서: ${safeUrl(p.url)}${page ? `\n정리 페이지: ${page}` : ""}`;
  const g = "https://calendar.google.com/calendar/render?" + new URLSearchParams({ action: "TEMPLATE", text: title, dates: `${ymd(p.due)}/${ymd(nextDay(p.due))}`, details }).toString();
  return `<a class="share" href="${esc(g)}" target="_blank" rel="noopener">구글 캘린더에 마감일 넣기</a><a class="share" href="../ics/${slug(p.id)}.ics">휴대폰 캘린더에 넣기</a>`;
};
const icsEsc = t => String(t ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const fold = line => { const out = []; let cur = "", n = 0; for (const ch of line) { const b = Buffer.byteLength(ch); if (n + b > 73) { out.push(cur); cur = " "; n = 1; } cur += ch; n += b; } out.push(cur); return out.join("\r\n"); };
const icsOf = p => {
  const page = base ? `${base}/benefits/${slug(p.id)}.html` : safeUrl(p.url);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//gov-grants//KO", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT",
    `UID:${slug(p.id)}-${ymd(p.due)}@gov-grants`, `DTSTAMP:${ymd(BUILT)}T000000Z`, `DTSTART;VALUE=DATE:${ymd(p.due)}`, `DTEND;VALUE=DATE:${ymd(nextDay(p.due))}`,
    `SUMMARY:${icsEsc(`[신청 마감] ${p.name}`)}`, `DESCRIPTION:${icsEsc(`${cut(p.sum, 120)}\n신청은 공식 누리집에서: ${safeUrl(p.url)}\n마감일은 바뀔 수 있으니 공식 안내를 확인하세요.`)}`, `URL:${page}`, "TRANSP:TRANSPARENT",
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsEsc(`${p.name} 신청 마감 3일 전이에요`)}`, "TRIGGER:-P2DT15H", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
};
const catIdx = new Map();
for (const p of data) { if (!catIdx.has(p.cat)) catIdx.set(p.cat, []); catIdx.get(p.cat).push(p); }
for (const p of data) {
  const c = CONTENT[p.id];
  if (p.due && dday(p.due) >= 0) write(`ics/${slug(p.id)}.ics`, icsOf(p));
  const same = catIdx.get(p.cat).filter(x => x.id !== p.id && isOpen(x));
  const near = same.filter(x => x.region === p.region && x.sgg === p.sgg).concat(same.filter(x => x.region === p.region && x.sgg !== p.sgg), same.filter(x => x.region === "전국" && p.region !== "전국"));
  const cmp = [...new Set(near)].slice(0, 3);
  const rel = same.filter(x => !cmp.includes(x)).slice(0, 6);
  const lifes = LIFE.filter(l => l.match(p));
  const rh = regionHref("../", p.region, p.sgg), rh0 = regionHref("../", p.region);
  const sec = [];
  sec.push(`<dl class="facts"><dt>분야</dt><dd>${esc(p.cat)}</dd>${p.org ? `<dt>담당</dt><dd>${esc(p.org)}</dd>` : ""}<dt>대상</dt><dd>${esc(cut(p.who, 160))}</dd>${p.amt ? `<dt>지원</dt><dd>${esc(cut(p.amt, 160))}</dd>` : ""}<dt>지역</dt><dd>${p.region === "전국" ? "전국" : p.region ? `${rh ? `<a href="${rh}">` : ""}${esc(placeText(p))} 거주자${rh ? "</a>" : ""}` : "일부 지역 (담당 기관 확인)"}</dd><dt>나이</dt><dd>${esc(ageText(p))}</dd>${p.due ? `<dt>신청 마감</dt><dd>${esc(p.due)}${dday(p.due) >= 0 ? ` <span class="dday${dday(p.due) <= 7 ? " hot" : ""}">${ddText(p)}</span>` : " (기준일에 이미 지났어요. 다음 모집은 공식 안내 확인)"}</dd>` : p.deadline && /상시/.test(p.deadline) ? `<dt>신청 마감</dt><dd>상시 신청</dd>` : ""}</dl>
<div class="tools"><button type="button" class="share" data-share>이 혜택 링크 공유하기</button>${calBtns(p)}<span class="shmsg" aria-live="polite"></span></div>`);
  if (c?.what) sec.push(`<h2>어떤 제도인가요</h2><p>${esc(c.what)}</p>`);
  sec.push(`<h2>누가 받을 수 있나요</h2><p>${esc(p.who)}</p>${p.note ? `<p>${esc(p.note)}</p>` : ""}`);
  const para = t => esc(t).replace(/\n+/g, "<br>");
  if (!c && p.amt) sec.push(`<h2>무엇을 지원하나요</h2><p>${para(p.amt)}</p>`);
  if (!c && p.crit) sec.push(`<h2>선정 기준</h2><p>${para(p.crit)}</p>`);
  if (c?.how?.length) sec.push(`<h2>어떻게 신청하나요</h2><ol>${c.how.map(x => `<li>${esc(x)}</li>`).join("")}</ol>`);
  else if (p.howText || p.deadline || p.office || p.phone) sec.push(`<h2>어떻게 신청하나요</h2>${p.howText ? `<p>${para(p.howText)}</p>` : ""}<dl class="facts">${p.deadline ? `<dt>신청 기한</dt><dd>${esc(p.deadline)}</dd>` : ""}${p.office ? `<dt>접수 기관</dt><dd>${esc(p.office)}</dd>` : ""}${p.phone ? `<dt>문의</dt><dd>${esc(p.phone)}</dd>` : ""}</dl>`);
  sec.push(adBox());
  if (c?.check?.length) sec.push(`<h2>신청 전에 확인할 점</h2><ul>${c.check.map(x => `<li>${esc(x)}</li>`).join("")}</ul>`);
  if (c?.faq?.length) sec.push(`<h2>자주 묻는 질문</h2>${c.faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join("")}`);
  sec.push(`<a class="cta" href="${esc(safeUrl(p.url))}" target="_blank" rel="noopener">공식 누리집에서 확인하고 신청하기 →</a>`);
  sec.push(`<p class="sample">금액과 기준은 바뀔 수 있어요. 신청 전에 꼭 공식 페이지에서 확인하세요. (정리 기준일 ${esc(p.updated || BUILT)})</p>`);
  if (cmp.length) sec.push(`<h2>비슷한 혜택과 비교</h2><p>같은 분야에서 ${p.region && p.region !== "전국" ? "같은 지역이나 전국 대상인" : "함께 많이 찾는"} 혜택이에요. 조건이 겹치면 같이 받을 수 있는지도 공식 안내에서 확인해 보세요.</p><div class="tablewrap"><table class="cmp"><thead><tr><th scope="col">혜택</th><th scope="col">대상</th><th scope="col">지원</th><th scope="col">지역·마감</th></tr></thead><tbody>${[p, ...cmp].map((x, i) => `<tr${i ? "" : ' class="me"'}><th scope="row">${i ? `<a href="${slug(x.id)}.html">${esc(x.name)}</a>` : esc(x.name) + " (지금 보는 혜택)"}</th><td>${esc(cut(x.who, 70))}</td><td>${esc(cut(x.amt, 70) || "공식 안내 확인")}</td><td>${esc(placeText(x))}${x.due ? `<br>${esc(x.due)}` : ""}</td></tr>`).join("")}</tbody></table></div>`);
  if (lifes.length || rh0) sec.push(`<h2>이런 모음도 함께 보세요</h2><ul class="rel">${lifes.map(l => `<li><a href="../life/${l.slug}.html">${esc(l.name)} 지원 모음</a></li>`).join("")}${rh0 ? `<li><a href="${rh0}">${esc(p.region)} 지역 지원금 모음</a></li>` : ""}${p.sgg && rh ? `<li><a href="${rh}">${esc(p.region + " " + p.sgg)} 지원금 모음</a></li>` : ""}</ul>`);
  if (rel.length) sec.push(`<h2>함께 보면 좋은 혜택</h2><ul class="rel">${rel.map(x => `<li><a href="${slug(x.id)}.html">${esc(x.name)}</a></li>`).join("")}</ul>`);
  write(`benefits/${slug(p.id)}.html`, page({
    title: `${p.name} 대상·신청 방법 | ${cfg.siteName}`, h1: p.name, lead: p.sum, up: "../", path: `benefits/${slug(p.id)}.html`,
    desc: `${p.name}: ${p.sum} 대상과 신청 방법을 쉽게 정리했어요.`,
    crumb: `<p class="crumb"><a href="../index.html">홈</a> › ${rh0 ? `<a href="${rh0}">${esc(p.region)}</a>${p.sgg && rh ? ` › <a href="${rh}">${esc(p.sgg)}</a>` : ""}` : `<a href="index.html">전체 목록</a>`} › ${esc(p.cat)}</p>`,
    tail: `<script src="../assets/share.js"></script>\n`
  }, `<main id="main" class="wrap doc">${sec.join("\n")}</main>`));
}

// 3. 전체 목록
const cats = [...new Set(data.map(p => p.cat))].sort();
write("benefits/index.html", page({
  title: `정부 지원금 전체 목록 | ${cfg.siteName}`, h1: "정부 지원금 전체 목록", up: "../", path: "benefits/index.html",
  desc: "분야별로 정리한 정부 지원금과 혜택 전체 목록이에요.", lead: `분야별로 모아 둔 혜택 ${data.length}개예요.`
}, `<main id="main" class="wrap doc">${cats.map(c => `<h2>${esc(c)}</h2><ul>${data.filter(p => p.cat === c).map(p => `<li><a href="${slug(p.id)}.html">${esc(p.name)}</a> · ${esc(p.sum)}</li>`).join("")}</ul>`).join("\n")}</main>`));

// 3-1. 지역별 모음: 지역 목록 → 시·도 → 시·군·구
const crumbR = (up, ...xs) => `<p class="crumb"><a href="${up}index.html">홈</a> › <a href="${up}regions/index.html">지역별</a>${xs.map(x => ` › ${x}`).join("")}</p>`;
write("regions/index.html", page({
  title: `지역별 정부 지원금 모음 | ${cfg.siteName}`, h1: "지역별 지원금 모음", up: "../", path: "regions/index.html",
  desc: "17개 시·도와 시·군·구가 직접 운영하는 지원금을 지역별로 모았어요.",
  lead: "사는 곳을 고르면 그 지역 주민만 받을 수 있는 지원금을 모아 보여 줘요.",
  crumb: `<p class="crumb"><a href="../index.html">홈</a> › 지역별</p>`
}, `<main id="main" class="wrap doc wide">
<p>정부 지원금은 나라가 주는 것만 있는 게 아니에요. 시·도와 시·군·구도 주민만 받을 수 있는 지원금을 따로 만들어요. 같은 출산 지원이라도 사는 곳에 따라 금액과 조건이 크게 달라서, 내 지역 것을 따로 챙겨 보는 게 중요해요.</p>
<p>아래에서 사는 시·도를 고르면 시·도 전체 대상 혜택과 시·군·구별 혜택을 나눠서 보여 줘요. 전국 어디서나 받을 수 있는 혜택 ${national.length}개는 <a href="../benefits/index.html">전체 목록</a>에 있어요.</p>
<div class="tiles r">${REGIONS.map(([r, c, f]) => `<a class="tile" href="${c}.html"><b>${esc(f)}</b><span>${byRegion.get(r).length ? `지역 혜택 ${byRegion.get(r).length}개` : "지역 혜택 정리 중"}</span></a>`).join("")}</div>
</main>`));
extraUrls.push("regions/index.html");

const METRO = ["서울", "부산", "대구", "인천", "광주", "대전", "울산", "세종"];
for (const [r, code, full] of REGIONS) {
  const U = METRO.includes(r) ? "시" : "도", IN = U === "시" ? "시내" : "도내";
  const mine = byRegion.get(r);
  const top = mine.filter(p => !p.sgg), sub = mine.filter(p => p.sgg);
  const sggs = countBy(sub, p => p.sgg);
  const cats = countBy(mine, p => p.cat);
  const closing = soon(mine.concat(national), 30);
  const thin = mine.length < 3;
  const bodyR = [];
  bodyR.push(factsRow([["지역 혜택", `${mine.length}개`], [`${U} 전체 대상`, `${top.length}개`], ["시·군·구 혜택", `${sub.length}개 (${sggs.length}곳)`], ["전국 공통 혜택", `${national.length}개 (어디 살든 받을 수 있어요)`], ["30일 안 마감", `${closing.length}개`], ["정리 기준일", esc(BUILT)]]));
  bodyR.push(`<h2>${esc(full)} 지원금, 이렇게 보세요</h2>`);
  bodyR.push(mine.length
    ? `<p>${esc(full)}에는 ${U}가 직접 운영하는 혜택 ${top.length}개와 시·군·구가 운영하는 혜택 ${sub.length}개가 정리돼 있어요.${cats.length ? ` 가장 많은 분야는 ${esc(topText(cats, 3))}예요.` : ""}${sggs.length ? ` 시·군·구 중에서는 ${esc(topText(sggs, 3))}에 혜택이 많아요.` : ""}</p>`
    : `<p>${esc(full)}가 직접 운영하는 혜택은 아직 정리되지 않았어요. 공공데이터를 다시 받아 오면 이 페이지에 자동으로 채워져요. 그동안은 전국 공통 혜택을 먼저 확인해 보세요.</p>`);
  bodyR.push(`<p>지역 혜택은 대부분 주민등록 주소가 그 지역이어야 받을 수 있고, 일정 기간 이상 살았어야 하는 조건이 붙기도 해요. 신청은 보통 주민센터(행정복지센터)나 정부24, 각 기관 누리집에서 해요.</p>`);
  bodyR.push(`<p><a class="go ext" href="${finderLink("../", { r })}">${esc(r)} 기준으로 나이·상황 넣고 찾기</a></p>`);
  if (sggs.length) bodyR.push(`<h2>시·군·구별로 보기</h2><ul class="rel">${sggs.map(([n, k]) => `<li><a href="${code}/${encodeURIComponent(sggFile(n))}.html">${esc(n)} <small>${k}개</small></a></li>`).join("")}</ul>`);
  if (closing.length) bodyR.push(`<h2>마감이 가까운 혜택</h2>${blist(closing.slice(0, 10), "../")}`);
  bodyR.push(adBox());
  if (top.length) bodyR.push(`<h2>${esc(full)} 전체가 대상인 혜택</h2>${byCat(top, "../", false)}`);
  if (sub.length) bodyR.push(`<h2>시·군·구가 운영하는 혜택</h2>${sggs.map(([n]) => `<h3 class="cat"><a href="${code}/${encodeURIComponent(sggFile(n))}.html">${esc(n)}</a></h3>${blist(sub.filter(p => p.sgg === n && isOpen(p)).slice(0, 8), "../", false)}${sub.filter(p => p.sgg === n).length > 8 ? `<p><a href="${code}/${encodeURIComponent(sggFile(n))}.html">${esc(n)} 혜택 모두 보기</a></p>` : ""}`).join("")}`);
  bodyR.push(`<h2>상황별로 ${esc(r)} 혜택 보기</h2><ul class="rel">${LIFE.map(l => [l, mine.filter(l.match).length]).filter(([, n]) => n).map(([l, n]) => `<li><a href="../life/${l.slug}/${code}.html">${esc(r)} ${esc(l.name)} <small>${n}개</small></a></li>`).join("") || "<li>아직 정리된 지역 혜택이 없어요</li>"}</ul>`);
  write(`regions/${code}.html`, page({
    title: `${full} 지원금 총정리 ${BUILT.slice(0, 4)} (${mine.length}개) | ${cfg.siteName}`, h1: `${full} 지원금 모음`, up: "../", path: `regions/${code}.html`, noindex: thin,
    desc: `${full}와 ${IN} 시·군·구가 운영하는 지원금 ${mine.length}개를 분야별로 정리했어요. 대상, 지원 내용, 마감일을 한 번에 보세요.`,
    lead: `${full} 주민이 받을 수 있는 지역 지원금 ${mine.length}개와 전국 공통 혜택을 함께 정리했어요.`,
    crumb: crumbR("../", esc(r))
  }, `<main id="main" class="wrap doc wide">${bodyR.join("\n")}</main>`));
  if (!thin) extraUrls.push(`regions/${code}.html`);

  for (const [n] of sggs) {
    const list = sub.filter(p => p.sgg === n);
    const cs = countBy(list, p => p.cat);
    const cl = soon(list, 30);
    const thinS = list.length < 3;
    const f = `regions/${code}/${sggFile(n)}.html`;
    write(f, page({
      title: `${r} ${n} 지원금 총정리 (${list.length}개) | ${cfg.siteName}`, h1: `${r} ${n} 지원금 모음`, up: "../../", path: `regions/${code}/${encodeURIComponent(sggFile(n))}.html`, noindex: thinS,
      desc: `${full} ${n}에서 운영하는 지원금 ${list.length}개를 정리했어요. ${cs.length ? topText(cs, 3) + " 등." : ""}`,
      lead: `${n}에 사는 분이 받을 수 있는 ${n} 자체 지원금 ${list.length}개예요. ${full} 전체 대상 혜택 ${top.length}개도 함께 받을 수 있어요.`,
      crumb: crumbR("../../", `<a href="../${code}.html">${esc(r)}</a>`, esc(n))
    }, `<main id="main" class="wrap doc wide">
${factsRow([[`${n} 혜택`, `${list.length}개`], [`${r} 전체 대상`, `<a href="../${code}.html">${top.length}개 보기</a>`], ["전국 공통", `<a href="../../benefits/index.html">${national.length}개 보기</a>`], ["30일 안 마감", `${cl.length}개`], ["정리 기준일", esc(BUILT)]])}
<h2>${esc(n)} 지원금 한눈에</h2>
<p>${esc(n)}에서 직접 운영하는 혜택은 ${list.length}개예요.${cs.length ? ` 분야별로는 ${esc(topText(cs, 4))} 순으로 많아요.` : ""} ${esc(n)} 혜택은 보통 ${esc(n)}에 주민등록이 돼 있어야 받을 수 있어요. 신청은 대부분 동네 주민센터(행정복지센터)나 ${esc(n)} 누리집에서 해요.</p>
${cl.length ? `<h2>마감이 가까운 혜택</h2>${blist(cl, "../../", false)}` : ""}
${adBox()}
<h2>분야별 전체 목록</h2>
${byCat(list, "../../", false)}
<p><a class="go ext" href="${finderLink("../../", { r })}">${esc(r)} 기준으로 나이·상황 넣고 찾기</a></p>
</main>`));
    if (!thinS) extraUrls.push(`regions/${code}/${encodeURIComponent(sggFile(n))}.html`);
  }
}

// 3-2. 상황별 모음: 목록 → 상황 → 상황×지역
write("life/index.html", page({
  title: `상황별 정부 지원금 모음 | ${cfg.siteName}`, h1: "상황별 지원금 모음", up: "../", path: "life/index.html",
  desc: "출산, 이사, 취업, 창업, 은퇴처럼 지금 겪고 있는 일에 맞춰 받을 수 있는 지원금을 모았어요.",
  lead: "지금 겪고 있는 일을 고르면 그때 챙겨야 할 혜택과 준비할 점을 한 번에 보여 줘요.",
  crumb: `<p class="crumb"><a href="../index.html">홈</a> › 상황별</p>`
}, `<main id="main" class="wrap doc wide">
<p>지원금은 보통 아이가 태어날 때, 이사할 때, 일을 그만뒀을 때처럼 생활이 바뀌는 순간에 몰려 있어요. 그런데 부처와 지자체가 따로 안내해서 한 번에 보기 어렵죠. 여기서는 상황별로 나라·지자체 혜택을 모아 두고, 그때 꼭 챙길 점을 함께 적어 뒀어요.</p>
<div class="tiles">${LIFE.map(l => `<a class="tile" href="${l.slug}.html"><b>${esc(l.name)}</b><span>${lifeOf.get(l.slug).length}개</span></a>`).join("")}</div>
</main>`));
extraUrls.push("life/index.html");

for (const l of LIFE) {
  const all = lifeOf.get(l.slug);
  const nat = all.filter(p => p.region === "전국");
  const loc = all.filter(p => p.region && p.region !== "전국");
  const regs = REGIONS.map(([r, c]) => [r, c, loc.filter(p => p.region === r)]);
  const cl = soon(all, 30);
  write(`life/${l.slug}.html`, page({
    title: `${l.name} 정부 지원금 총정리 (${all.length}개) | ${cfg.siteName}`, h1: `${l.name} 지원금 모음`, up: "../", path: `life/${l.slug}.html`, noindex: all.length < 3,
    desc: `${l.lead} 전국 ${nat.length}개, 지역 ${loc.length}개.`, lead: l.lead,
    crumb: `<p class="crumb"><a href="../index.html">홈</a> › <a href="index.html">상황별</a> › ${esc(l.name)}</p>`
  }, `<main id="main" class="wrap doc wide">
<p>${esc(l.intro)}</p>
<h2>먼저 챙길 것</h2>
<ol class="tips">${l.tips.map(t => `<li>${esc(t)}</li>`).join("")}</ol>
${factsRow([["전국 공통", `${nat.length}개`], ["지역 혜택", `${loc.length}개`], ["30일 안 마감", `${cl.length}개`], ["정리 기준일", esc(BUILT)]])}
<h2>사는 곳으로 더 보기</h2>
<p>지역 혜택은 사는 시·도를 골라야 보여요.</p>
<ul class="rel">${regs.map(([r, c, ps]) => `<li><a href="${l.slug}/${c}.html">${esc(r)} <small>${ps.length}개</small></a></li>`).join("")}</ul>
${cl.length ? `<h2>마감이 가까운 혜택</h2>${blist(cl.slice(0, 10), "../")}` : ""}
${adBox()}
<h2>전국 어디서나 받을 수 있는 혜택</h2>
${nat.length ? byCat(nat, "../", false) : "<p>아직 정리된 전국 공통 혜택이 없어요.</p>"}
</main>`));
  if (all.length >= 3) extraUrls.push(`life/${l.slug}.html`);

  for (const [r, c, ps] of regs) {
    const full = RFULL[r];
    const thin = ps.length < 3;
    write(`life/${l.slug}/${c}.html`, page({
      title: `${r} ${l.name} 지원금 (${ps.length + nat.length}개) | ${cfg.siteName}`, h1: `${r} ${l.name} 지원금`, up: "../../", path: `life/${l.slug}/${c}.html`, noindex: thin,
      desc: `${full}에 살면서 ${l.name} 관련으로 받을 수 있는 지역 지원금 ${ps.length}개와 전국 공통 ${nat.length}개를 정리했어요.`,
      lead: `${full} 주민이 ${l.name} 관련으로 받을 수 있는 지역 혜택 ${ps.length}개와 전국 공통 혜택 ${nat.length}개예요.`,
      crumb: `<p class="crumb"><a href="../../index.html">홈</a> › <a href="../index.html">상황별</a> › <a href="../${l.slug}.html">${esc(l.name)}</a> › ${esc(r)}</p>`
    }, `<main id="main" class="wrap doc wide">
<ol class="tips">${l.tips.map(t => `<li>${esc(t)}</li>`).join("")}</ol>
<h2>${esc(full)} 혜택</h2>
${ps.length ? `<p>${esc(full)}와 ${["서울", "부산", "대구", "인천", "광주", "대전", "울산", "세종"].includes(r) ? "시내" : "도내"} 시·군·구가 운영하는 ${esc(l.name)} 관련 혜택이에요. 시·군·구 혜택은 그 시·군·구 주민만 받을 수 있어요.</p>${byCat(ps, "../../")}` : `<p>${esc(full)}에서 운영하는 ${esc(l.name)} 관련 지역 혜택은 아직 정리되지 않았어요. 전국 공통 혜택을 먼저 확인해 보세요.</p>`}
${adBox()}
<h2>전국 공통 혜택</h2>
${nat.length ? blist(nat.filter(isOpen).slice(0, 60), "../../", false) : "<p>아직 정리된 전국 공통 혜택이 없어요.</p>"}
<p><a class="go" href="../../regions/${c}.html">${esc(r)} 지원금 전체 보기</a></p>
</main>`));
    if (!thin) extraUrls.push(`life/${l.slug}/${c}.html`);
  }
}

// 3-3. 마감 임박
{
  const in60 = soon(data, 60);
  const g = [["이번 주 마감 (7일 안)", in60.filter(p => dday(p.due) <= 7)], ["이번 달 마감 (8~30일)", in60.filter(p => dday(p.due) > 7 && dday(p.due) <= 30)], ["두 달 안 마감 (31~60일)", in60.filter(p => dday(p.due) > 30)]];
  write("deadline.html", page({
    title: `신청 마감 임박 정부 지원금 | ${cfg.siteName}`, h1: "신청 마감이 가까운 지원금", up: "", path: "deadline.html", noindex: !in60.length,
    desc: "앞으로 60일 안에 신청이 끝나는 정부·지자체 지원금을 마감일 순으로 모았어요.",
    lead: `앞으로 60일 안에 신청이 끝나는 혜택 ${in60.length}개를 마감일 순으로 모았어요. 매일 새로 계산해요.`,
    crumb: `<p class="crumb"><a href="index.html">홈</a> › 마감 임박</p>`
  }, `<main id="main" class="wrap doc wide">
<p>지원금은 대부분 상시 신청이지만, 모집 기간이 정해진 혜택은 한 번 놓치면 다음 해까지 기다려야 할 수 있어요. 기관이 공개한 신청 기한에서 마감일을 뽑아 D-day로 정리했어요. (기준일 ${esc(BUILT)})</p>
<p class="sample">마감일은 기관 사정으로 앞당겨지거나 늘어날 수 있고, 예산이 다 떨어지면 일찍 끝나기도 해요. 신청 전에 공식 안내를 꼭 확인하세요.</p>
${in60.length ? g.filter(([, l]) => l.length).map(([h, l]) => `<h2>${h} <small>${l.length}개</small></h2>${blist(l.slice(0, 300), "")}${l.length > 300 ? `<p class="sample">마감이 가까운 300개만 보여 줘요. <a href="index.html">조건으로 찾기</a>에서 좁혀 보세요.</p>` : ""}`).join("") : `<div class="empty">지금 정리된 혜택 중 60일 안에 마감되는 건 없어요. 공공데이터를 다시 받아 오면 여기에 자동으로 채워져요.</div>`}
${adBox()}
</main>`));
  if (in60.length) extraUrls.push("deadline.html");
}

// 3-4. 최근 바뀐 혜택 (공공데이터의 수정일 기준) + RSS 피드
const isDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d || "") && d <= BUILT;
const recent = data.filter(p => isDate(p.updated) && (Date.parse(BUILT) - Date.parse(p.updated)) / 864e5 <= 30)
  .sort((a, b) => b.updated.localeCompare(a.updated) || a.name.localeCompare(b.name));
{
  const byDay = new Map();
  for (const p of recent.slice(0, 400)) { if (!byDay.has(p.updated)) byDay.set(p.updated, []); byDay.get(p.updated).push(p); }
  write("updates.html", page({
    title: `새로 생기거나 바뀐 정부 지원금 | ${cfg.siteName}`, h1: "최근 새로 생기거나 바뀐 혜택", up: "", path: "updates.html", noindex: recent.length < 3,
    desc: "최근 30일 동안 새로 생기거나 내용이 바뀐 정부·지자체 지원금을 날짜별로 모았어요.",
    lead: recent.length ? `최근 30일 동안 기관이 새로 올리거나 고친 혜택 ${recent.length}개를 날짜별로 모았어요.` : "최근 30일 동안 바뀐 혜택을 날짜별로 모아 보여 줘요.",
    crumb: `<p class="crumb"><a href="index.html">홈</a> › 최근 바뀐 혜택</p>`
  }, `<main id="main" class="wrap doc wide">
<p>지원 금액이나 대상, 신청 기간은 해마다 바뀌어요. 담당 기관이 정보를 새로 올리거나 고친 날짜를 기준으로 정리했어요. 예전에 못 받았던 혜택도 기준이 바뀌었을 수 있으니 한 번씩 살펴보세요. (기준일 ${esc(BUILT)})</p>
${recent.length ? [...byDay].map(([d, l]) => `<h2>${esc(d)} <small>${l.length}개</small></h2>${blist(l, "")}`).join("") + (recent.length > 400 ? `<p class="sample">가장 최근 400개만 보여 줘요.</p>` : "") : `<div class="empty">지금은 최근 30일 안에 바뀐 혜택 정보가 없어요. 공공데이터를 매일 다시 받아 오면 여기에 자동으로 채워져요.</div>`}
${base ? `<p class="sample">새 소식을 RSS 리더로 받아 볼 수도 있어요: <a href="feed.xml">RSS 피드</a></p>` : ""}
${adBox()}
</main>`));
  if (recent.length >= 3) extraUrls.push("updates.html");
  if (base) {
    const x = t => esc(String(t ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ""));
    const rfc = d => new Date(d + "T09:00:00+09:00").toUTCString();
    writeFileSync(join(out, "feed.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>${x(cfg.siteName)}: 새로 생기거나 바뀐 혜택</title>
<link>${x(base)}/updates.html</link>
<description>정부·지자체 지원금 중 최근 새로 올라오거나 내용이 바뀐 혜택</description>
<language>ko</language>
<lastBuildDate>${rfc(BUILT)}</lastBuildDate>
${(recent.length ? recent : data.filter(p => isDate(p.updated)).sort((a, b) => b.updated.localeCompare(a.updated))).slice(0, 50).map(p => `<item><title>${x(p.name)}</title><link>${x(base)}/benefits/${slug(p.id)}.html</link><guid isPermaLink="true">${x(base)}/benefits/${slug(p.id)}.html</guid><pubDate>${rfc(p.updated)}</pubDate><description>${x(cut(p.sum, 200))} (${x(placeText(p))})</description></item>`).join("\n")}
</channel></rss>
`);
  }
}

// 4. 소개·개인정보처리방침·문의
const mail = cfg.contactEmail ? `<a href="mailto:${esc(cfg.contactEmail)}">${esc(cfg.contactEmail)}</a> (${esc(cfg.contactEmail)})` : "문의 메일 주소는 준비 중이에요.";
write("about.html", page({
  title: `사이트 소개 | ${cfg.siteName}`, h1: "사이트 소개", up: "", path: "about.html",
  desc: "이 사이트가 어떤 정보를 어디서 가져와 보여 주는지 안내해요."
}, `<main id="main" class="wrap doc">
<h2>무엇을 하는 사이트인가요</h2>
<p>정부와 지자체의 지원금, 바우처, 감면 같은 혜택은 종류가 많고 이름도 어려워서 내가 받을 수 있는 걸 놓치기 쉬워요. 이 사이트는 나이, 사는 곳, 지금 상황만 고르면 받을 수 있을 만한 혜택을 골라 보여 주고, 혜택마다 대상과 신청 방법을 쉬운 말로 정리해 둬요.</p>
<h2>이렇게 쓸 수 있어요</h2>
<ul><li>로그인이나 본인인증 없이 나이·지역·상황만 골라 바로 찾아요.</li><li>출산, 이사, 취업, 은퇴처럼 지금 겪는 일에 맞춘 <a href="life/index.html">상황별 모음</a>이 있어요.</li><li>시·도와 시·군·구별로 그 지역 주민만 받는 혜택을 모은 <a href="regions/index.html">지역별 모음</a>이 있어요.</li><li>신청 기한이 정해진 혜택은 <a href="deadline.html">마감 임박</a>에서 D-day로 보여 줘요.</li><li>찾은 결과와 혜택 페이지는 링크 하나로 가족에게 보낼 수 있어요.</li><li>혜택 페이지마다 비슷한 혜택을 표로 비교해 줘요.</li></ul>
<h2>정보는 어디서 오나요</h2>
<p>혜택 목록은 행정안전부가 공공데이터포털로 공개하는 「대한민국 공공서비스(혜택) 정보」와 각 기관의 공식 안내를 바탕으로 해요. 목록은 정기적으로 다시 받아 갱신해요.</p>
<h2>꼭 알아 두세요</h2>
<ul><li>이 사이트는 정부나 공공기관이 운영하는 공식 사이트가 아니에요.</li><li>실제로 받을 수 있는지는 각 기관의 심사로 정해져요. 신청 전에 공식 페이지에서 최신 기준을 확인하세요.</li><li>이 사이트는 신청을 대신하지 않고, 개인정보를 받지 않아요.</li></ul>
<h2>운영</h2>
<p>${cfg.operatorName ? `운영: ${esc(cfg.operatorName)}<br>` : ""}문의: <a href="contact.html">문의 페이지</a></p>
</main>`));

write("privacy.html", page({
  title: `개인정보처리방침 | ${cfg.siteName}`, h1: "개인정보처리방침", up: "", path: "privacy.html",
  desc: "이 사이트의 개인정보 처리와 광고 쿠키 사용에 대한 안내예요."
}, `<main id="main" class="wrap doc">
<p>시행일: ${esc(BUILT)}</p>
<h2>1. 수집하는 개인정보</h2>
<p>이 사이트는 회원가입이 없고, 이름·연락처 같은 개인정보를 입력받거나 서버에 저장하지 않아요.</p>
<h2>2. 조건 입력값</h2>
<p>혜택을 찾을 때 고른 나이, 지역, 상황은 어디에도 저장하지 않아요. 결과를 공유할 수 있도록 지금 보고 있는 페이지 주소(예: ?age=29&amp;r=경기)에만 담기고, 운영자에게 전송되지 않아요. 공유 버튼은 이 주소를 이용자 기기의 공유 창이나 클립보드로 넘길 뿐이에요.</p>
<h2>3. 광고와 쿠키</h2>
<p>이 사이트는 Google 애드센스 등 제3자 광고 서비스를 이용할 수 있어요. Google을 포함한 제3자 광고 공급업체는 쿠키를 사용해 이용자가 이 사이트나 다른 사이트를 방문한 기록을 바탕으로 광고를 게재해요.</p>
<p>이용자는 <a href="https://www.google.com/settings/ads" rel="noopener">Google 광고 설정</a>에서 맞춤 광고를 끌 수 있어요. Google이 광고에 쿠키를 사용하는 방식은 <a href="https://policies.google.com/technologies/ads" rel="noopener">Google 광고 정책 안내</a>에서 볼 수 있어요.</p>
<p>이 사이트에 광고를 게재하는 업체: ${client ? "Google 애드센스" : "현재 없음 (광고를 시작하면 여기에 업체명을 적어요)"}</p>
<h2>4. 접속 기록</h2>
<p>사이트를 호스팅하는 서비스가 보안과 운영을 위해 접속 기록(IP 주소, 접속 시간 등)을 자체 정책에 따라 처리할 수 있어요.</p>
<h2>5. 문의</h2>
<p>개인정보 관련 문의: ${mail}</p>
<h2>6. 변경</h2>
<p>이 방침이 바뀌면 이 페이지에 시행일과 함께 알려요.</p>
</main>`));

write("contact.html", page({
  title: `문의 | ${cfg.siteName}`, h1: "문의", up: "", path: "contact.html",
  desc: "잘못된 정보 제보와 사이트 문의 방법이에요."
}, `<main id="main" class="wrap doc">
<p>혜택 정보가 틀렸거나 바뀌었다면 알려 주세요. 확인한 뒤 고칠게요.</p>
<p>이메일: ${mail}</p>
<p>개별 혜택의 자격이나 신청 결과는 이 사이트에서 답할 수 없어요. 각 혜택 페이지의 공식 안내 링크에서 담당 기관에 문의하세요.</p>
</main>`));

const home = base ? base + "/" : "/";
write("404.html", page({ title: `페이지를 찾을 수 없어요 | ${cfg.siteName}`, up: home, path: "404.html", desc: "페이지를 찾을 수 없어요." },
  `<main id="main" class="wrap doc"><p>주소가 바뀌었거나 없는 페이지예요. <a href="${esc(home)}index.html">처음 화면</a>에서 다시 찾아보세요.</p></main>`));

// 5. robots.txt, sitemap.xml, ads.txt, CNAME
const urls = ["", "benefits/index.html", "about.html", "privacy.html", "contact.html", ...extraUrls].map(u => [u, BUILT]).concat(data.map(p => [`benefits/${slug(p.id)}.html`, /^\d{4}-\d{2}-\d{2}$/.test(p.updated || "") && p.updated <= BUILT ? p.updated : BUILT]));
writeFileSync(join(out, "robots.txt"), `User-agent: *\nAllow: /\n${base ? `Sitemap: ${base}/sitemap.xml\n` : ""}`);
if (base) writeFileSync(join(out, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, d]) => `<url><loc>${esc(base + "/" + u)}</loc><lastmod>${d}</lastmod></url>`).join("\n")}\n</urlset>\n`);
else console.warn("config.json에 baseUrl이 없어서 sitemap.xml을 만들지 않았어요 (도메인 정한 뒤 입력)");
if (client) writeFileSync(join(out, "ads.txt"), `google.com, ${client.replace(/^ca-/, "")}, DIRECT, f08c47fec0942fa0\n`);
const host = base.replace(/^https?:\/\//, "").split("/")[0];
if (host && !host.endsWith(".github.io")) writeFileSync(join(out, "CNAME"), host + "\n");

console.log(`dist/ 생성: 혜택 ${data.length}건, 설명 글 ${data.filter(p => CONTENT[p.id]).length}건`);
