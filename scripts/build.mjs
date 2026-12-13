// 사이트 빌드: node scripts/build.mjs
// config.json + data/grants.json + src/ → dist/ (그대로 정적 호스팅에 올리면 되는 폴더)
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CONTENT } from "../src/content.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "dist");
const cfg = JSON.parse(readFileSync(join(root, "config.json"), "utf8"));
const curated = JSON.parse(readFileSync(join(root, "data/curated.json"), "utf8"));
const apiFile = join(root, "data/api.json");
const api = existsSync(apiFile) ? JSON.parse(readFileSync(apiFile, "utf8")) : [];
const names = new Set(curated.map(p => p.name.replace(/\s/g, "")));
const data = [...curated, ...api.filter(p => !names.has(String(p.name).replace(/\s/g, "")))];
const BUILT = process.env.BUILD_DATE || new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const slug = id => String(id).replace(/[^A-Za-z0-9_-]/g, "");
const safeUrl = u => (/^https:\/\//.test(u || "") ? u : "https://www.gov.kr");
const base = (cfg.baseUrl || "").replace(/\/+$/, "");
const client = /^ca-pub-\d{10,20}$/.test(cfg.adsenseClient || "") ? cfg.adsenseClient : "";
if (cfg.adsenseClient && !client) console.warn("config.json의 adsenseClient 형식이 ca-pub-숫자가 아니라서 광고 코드를 넣지 않았어요");
const site = esc(cfg.siteName);
const showPh = !!cfg.showAdPlaceholders && !client;

function head({ title, desc, path, up, search }) {
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
${search ? `<meta name="claude:search" content="${esc(search)}">\n` : ""}<meta name="description" content="${esc(desc)}">
${base ? `<link rel="canonical" href="${esc(base + "/" + path)}">\n` : ""}<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700&family=Noto+Serif+KR:wght@700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${up}assets/style.css">
<script>window.SITE=${JSON.stringify({ showAdPlaceholders: showPh })}</script>
${client ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}" crossorigin="anonymous"></script>\n` : ""}</head>
<body>`;
}
const MARK = `<svg class="mark" viewBox="0 0 34 34" aria-hidden="true"><rect width="34" height="34" rx="6" fill="#13427a"/><path d="M9 10h16M9 15h10" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M12 22.5l4 4 8-8.5" stroke="#9cc3f5" stroke-width="2.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const nav = up => `<nav class="top" aria-label="사이트 메뉴"><a class="brand" href="${up}index.html">${MARK}<span>${site}</span></a><a href="${up}index.html">조건으로 찾기</a><a href="${up}benefits/index.html">전체 목록</a><a href="${up}about.html">소개</a></nav>`;
const foot = up => `<footer><div class="wrap">
<nav aria-label="하단 메뉴"><a href="${up}privacy.html">개인정보처리방침</a><a href="${up}about.html">사이트 소개</a><a href="${up}contact.html">문의·정보 제보</a><a href="${up}benefits/index.html">전체 목록</a></nav>
<div class="fbrand">${MARK}<span>${site}</span></div>
<p class="disc">이 사이트는 민간이 운영하는 정보 안내 사이트로, 정부나 공공기관의 공식 사이트가 아니에요. 실제로 받을 수 있는지는 각 기관의 심사로 정해지고, 신청은 각 기관 공식 누리집에서 해요.</p>
<p>혜택 정보 출처: 행정안전부 「대한민국 공공서비스(혜택) 정보」(공공데이터포털) 및 각 기관 공식 안내</p>
<p>마지막 갱신 ${esc(BUILT)}</p>
<p class="copy">© ${esc(BUILT.slice(0, 4))} ${site}</p>
</div></footer>`;
const adBox = () => (showPh ? `<div class="ad" role="note">광고 자리<br>광고 승인 후 여기에 표시돼요</div>` : "");
const page = (o, body) => `${head(o)}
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
<li>${ICO('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>')}<span><b>개인정보 수집 없음</b>고른 조건은 내 기기에만 저장되고 어디에도 보내지 않아요.</span></li>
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
// 화면용 목록은 가볍게: 긴 글은 잘라서 넣고, 전체 글은 혜택별 페이지에만 넣는다
const cut = (v, n) => { const t = String(v ?? "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
const slim = data.map(p => ({ id: p.id, name: p.name, org: p.org, cat: p.cat, sum: cut(p.sum, 80), who: cut(p.who, 60), amt: p.note !== undefined || CONTENT[p.id] ? cut(p.amt, 90) : undefined,
  note: p.note || undefined, ageMin: p.ageMin ?? null, ageMax: p.ageMax ?? null, region: p.region ?? null, any: p.any || [], all: p.all || [], url: p.url }));
writeFileSync(join(out, "data/grants.json"), JSON.stringify(slim));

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
</main>`));

// 2. 혜택별 설명 페이지
const ageText = p => p.ageMin == null && p.ageMax == null ? "제한 없음 (제도별 기준 확인)"
  : `만 ${p.ageMin ?? 0}세${p.ageMax == null ? " 이상" : p.ageMax === p.ageMin ? "" : ` ~ ${p.ageMax}세`}`;
for (const p of data) {
  const c = CONTENT[p.id];
  const rel = data.filter(x => x.id !== p.id && x.cat === p.cat).slice(0, 6);
  const sec = [];
  sec.push(`<dl class="facts"><dt>분야</dt><dd>${esc(p.cat)}</dd>${p.org ? `<dt>담당</dt><dd>${esc(p.org)}</dd>` : ""}<dt>대상</dt><dd>${esc(cut(p.who, 160))}</dd>${p.amt ? `<dt>지원</dt><dd>${esc(cut(p.amt, 160))}</dd>` : ""}<dt>지역</dt><dd>${esc(p.region === "전국" ? "전국" : p.region ? p.region + " 거주자" : "일부 지역 (담당 기관 확인)")}</dd><dt>나이</dt><dd>${esc(ageText(p))}</dd></dl>`);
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
  if (rel.length) sec.push(`<h2>함께 보면 좋은 혜택</h2><ul class="rel">${rel.map(x => `<li><a href="${slug(x.id)}.html">${esc(x.name)}</a></li>`).join("")}</ul>`);
  write(`benefits/${slug(p.id)}.html`, page({
    title: `${p.name} 대상·신청 방법 | ${cfg.siteName}`, h1: p.name, lead: p.sum, up: "../", path: `benefits/${slug(p.id)}.html`,
    desc: `${p.name}: ${p.sum} 대상과 신청 방법을 쉽게 정리했어요.`,
    crumb: `<p class="crumb"><a href="../index.html">홈</a> › <a href="index.html">전체 목록</a> › ${esc(p.cat)}</p>`
  }, `<main id="main" class="wrap doc">${sec.join("\n")}</main>`));
}

// 3. 전체 목록
const cats = [...new Set(data.map(p => p.cat))].sort();
write("benefits/index.html", page({
  title: `정부 지원금 전체 목록 | ${cfg.siteName}`, h1: "정부 지원금 전체 목록", up: "../", path: "benefits/index.html",
  desc: "분야별로 정리한 정부 지원금과 혜택 전체 목록이에요.", lead: `분야별로 모아 둔 혜택 ${data.length}개예요.`
}, `<main id="main" class="wrap doc">${cats.map(c => `<h2>${esc(c)}</h2><ul>${data.filter(p => p.cat === c).map(p => `<li><a href="${slug(p.id)}.html">${esc(p.name)}</a> · ${esc(p.sum)}</li>`).join("")}</ul>`).join("\n")}</main>`));

// 4. 소개·개인정보처리방침·문의
const mail = cfg.contactEmail ? `<a href="mailto:${esc(cfg.contactEmail)}">${esc(cfg.contactEmail)}</a> (${esc(cfg.contactEmail)})` : "문의 메일 주소는 준비 중이에요.";
write("about.html", page({
  title: `사이트 소개 | ${cfg.siteName}`, h1: "사이트 소개", up: "", path: "about.html",
  desc: "이 사이트가 어떤 정보를 어디서 가져와 보여 주는지 안내해요."
}, `<main id="main" class="wrap doc">
<h2>무엇을 하는 사이트인가요</h2>
<p>정부와 지자체의 지원금, 바우처, 감면 같은 혜택은 종류가 많고 이름도 어려워서 내가 받을 수 있는 걸 놓치기 쉬워요. 이 사이트는 나이, 사는 곳, 지금 상황만 고르면 받을 수 있을 만한 혜택을 골라 보여 주고, 혜택마다 대상과 신청 방법을 쉬운 말로 정리해 둬요.</p>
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
<p>혜택을 찾을 때 고른 나이, 지역, 상황은 다음 방문 때 편하도록 이용자 기기의 브라우저 저장공간(localStorage)에만 저장돼요. 이 정보는 운영자에게 전송되지 않고, 브라우저 설정에서 언제든 지울 수 있어요.</p>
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
const urls = ["", "benefits/index.html", "about.html", "privacy.html", "contact.html", ...data.map(p => `benefits/${slug(p.id)}.html`)];
writeFileSync(join(out, "robots.txt"), `User-agent: *\nAllow: /\n${base ? `Sitemap: ${base}/sitemap.xml\n` : ""}`);
if (base) writeFileSync(join(out, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${esc(base + "/" + u)}</loc><lastmod>${BUILT}</lastmod></url>`).join("\n")}\n</urlset>\n`);
else console.warn("config.json에 baseUrl이 없어서 sitemap.xml을 만들지 않았어요 (도메인 정한 뒤 입력)");
if (client) writeFileSync(join(out, "ads.txt"), `google.com, ${client.replace(/^ca-/, "")}, DIRECT, f08c47fec0942fa0\n`);
const host = base.replace(/^https?:\/\//, "").split("/")[0];
if (host && !host.endsWith(".github.io")) writeFileSync(join(out, "CNAME"), host + "\n");

console.log(`dist/ 생성: 혜택 ${data.length}건, 설명 글 ${data.filter(p => CONTENT[p.id]).length}건`);
