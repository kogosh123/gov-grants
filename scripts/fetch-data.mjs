// 행정안전부 「대한민국 공공서비스(혜택) 정보」 API(공공데이터포털 15113968)에서 혜택 전체를 받아 data/api.json을 만든다.
// 빌드(build.mjs)는 data/curated.json(직접 정리한 설명 글 있는 혜택) + data/api.json을 합쳐서 쓴다. 이름이 같으면 curated가 이긴다.
// 사용법: DATA_GO_KR_KEY=발급받은키 node scripts/fetch-data.mjs && node scripts/build.mjs
// 주의: 실제 API로는 아직 돌려 보지 않았다 (인증키 발급 전). 첫 실행 뒤 api.json 몇 건을 눈으로 확인할 것.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const KEY = process.env.DATA_GO_KR_KEY;
if (!KEY) { console.error("DATA_GO_KR_KEY 환경변수에 인증키를 넣어 주세요"); process.exit(1); }
const BASE = process.env.GOV24_API_BASE || "https://api.odcloud.kr/api/gov24/v3";
const REG = ["서울","부산","대구","인천","광주","대전","울산","세종","경기","강원","충북","충남","전북","전남","경북","경남","제주"];
const LONG = { 서울특별시:"서울",부산광역시:"부산",대구광역시:"대구",인천광역시:"인천",광주광역시:"광주",대전광역시:"대전",울산광역시:"울산",세종특별자치시:"세종",경기도:"경기",강원특별자치도:"강원",강원도:"강원",충청북도:"충북",충청남도:"충남",전북특별자치도:"전북",전라북도:"전북",전라남도:"전남",경상북도:"경북",경상남도:"경남",제주특별자치도:"제주" };

async function getAll(path) {
  const out = [];
  for (let page = 1; page < 200; page++) {
    const u = `${BASE}/${path}?page=${page}&perPage=1000&returnType=JSON&serviceKey=${encodeURIComponent(KEY)}`;
    const r = await fetch(u);
    if (!r.ok) throw new Error(`${path} ${page}쪽: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
    const j = await r.json();
    const rows = j.data || [];
    out.push(...rows);
    if (!rows.length || out.length >= (j.totalCount ?? Infinity)) break;
  }
  return out;
}
const dateOf = v => { const d = String(v || "").replace(/\D/g, ""); return d.length >= 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : null; };
const yes = v => v === "Y" || v === true || v === "y";
const num = v => (v === null || v === undefined || v === "" || Number.isNaN(Number(v)) ? null : Number(v));
function regionOf(org) {
  const s = String(org || "");
  for (const [k, v] of Object.entries(LONG)) if (s.startsWith(k)) return v;
  return REG.find(r => s.startsWith(r)) || "전국";
}
// 지원조건 코드 → 사이트의 상황 키 (명세서 코드표 기준)
function needs(c) {
  const all = [], any = [];
  if (yes(c.JA0201) && !yes(c.JA0203) && !yes(c.JA0204) && !yes(c.JA0205)) all.push("low");
  if (yes(c.JA0301) || yes(c.JA0302) || yes(c.JA0303)) all.push("baby");
  if (yes(c.JA0403)) all.push("single");
  if (yes(c.JA0411)) all.push("child");
  const job = [];
  if (yes(c.JA0326)) job.push("worker");
  if (yes(c.JA0327)) job.push("job");
  if (yes(c.JA0320)) job.push("student");
  if (yes(c.JA1101) || yes(c.JA1102) || yes(c.JA1103)) job.push("biz");
  if (job.length && !yes(c.JA0322)) any.push(...job);
  return { all, any };
}

const list = await getAll("serviceList");
const conds = new Map((await getAll("supportConditions")).map(c => [c["서비스ID"], c]));
const grants = list.map(s => {
  const c = conds.get(s["서비스ID"]) || {};
  return {
    id: String(s["서비스ID"]), name: s["서비스명"], org: s["소관기관명"] || null,
    cat: s["서비스분야"] || "기타", sum: s["서비스목적요약"] || "",
    who: s["지원대상"] || "", amt: s["지원내용"] || "",
    ageMin: num(c.JA0110), ageMax: num(c.JA0111),
    region: regionOf(s["소관기관명"]), ...needs(c),
    url: s["상세조회URL"] || "https://www.gov.kr", updated: dateOf(s["수정일시"]),
  };
}).filter(g => g.id && g.name);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
writeFileSync(join(root, "data/api.json"), JSON.stringify(grants));
console.log(`api.json 저장: ${grants.length}건 (지원조건 있는 건 ${grants.filter(g => conds.has(g.id)).length}건)`);
