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
const SGG = {
  경기: "수원시 성남시 의정부시 안양시 부천시 광명시 평택시 동두천시 안산시 고양시 과천시 구리시 남양주시 오산시 시흥시 군포시 의왕시 하남시 용인시 파주시 이천시 안성시 김포시 화성시 광주시 양주시 포천시 여주시 연천군 가평군 양평군",
  강원: "춘천시 원주시 강릉시 동해시 태백시 속초시 삼척시 홍천군 횡성군 영월군 평창군 정선군 철원군 화천군 양구군 인제군 양양군",
  충북: "청주시 충주시 제천시 보은군 옥천군 영동군 증평군 진천군 괴산군 음성군 단양군",
  충남: "천안시 공주시 보령시 아산시 서산시 논산시 계룡시 당진시 금산군 부여군 서천군 청양군 홍성군 예산군 태안군",
  전북: "전주시 군산시 익산시 정읍시 남원시 김제시 완주군 진안군 무주군 장수군 임실군 순창군 고창군 부안군",
  전남: "목포시 여수시 순천시 나주시 광양시 담양군 곡성군 구례군 고흥군 보성군 화순군 장흥군 강진군 해남군 영암군 무안군 함평군 영광군 장성군 완도군 진도군 신안군",
  경북: "포항시 경주시 김천시 안동시 구미시 영주시 영천시 상주시 문경시 경산시 의성군 청송군 영양군 영덕군 청도군 고령군 성주군 칠곡군 예천군 봉화군 울진군 울릉군",
  경남: "창원시 진주시 통영시 사천시 김해시 밀양시 거제시 양산시 의령군 함안군 창녕군 남해군 하동군 산청군 함양군 거창군 합천군",
  제주: "제주시 서귀포시",
  서울: "종로구 용산구 성동구 광진구 동대문구 중랑구 성북구 강북구 도봉구 노원구 은평구 서대문구 마포구 양천구 구로구 금천구 영등포구 동작구 관악구 서초구 강남구 송파구 강동구",
  부산: "영도구 부산진구 동래구 해운대구 사하구 금정구 연제구 수영구 사상구 기장군",
  대구: "수성구 달서구 달성군 군위군",
  인천: "미추홀구 연수구 남동구 부평구 계양구 강화군 옹진군",
  광주: "광산구",
  대전: "유성구 대덕구",
  울산: "울주군"
};
// 시군구 이름 → 시도 (중구·동구·서구·남구·북구·강서구·고성군처럼 여러 시도에 있는 이름은 넣지 않음)
const SGG2 = new Map(Object.entries(SGG).flatMap(([r, s]) => s.split(" ").map(n => [n, r])));
// 지역 판단: 시도 이름 → 시군구 이름 순. 지자체 혜택인데 지역을 못 알아내면 null (사는 곳을 고르면 안 보이게)
// 반환: { region: 시도 약칭 | "전국" | null, sgg: 시군구 이름 | null }
const SGGWORD = /^[가-힣]{1,5}(시|군|구)$/;
function placeOf(org, type) {
  const s = String(org || "").trim();
  let region = null, rest = s;
  for (const [k, v] of Object.entries(LONG)) if (s.startsWith(k)) { region = v; rest = s.slice(k.length); break; }
  if (!region) { const r = REG.find(r => s.startsWith(r) && !SGG2.has(s.split(/[\s()·]+/)[0].replace(/(청|본청)$/, ""))); if (r) { region = r; rest = s.slice(r.length); } }
  const words = rest.split(/[\s()·]+/).map(w => w.replace(/(청|본청)$/, "")).filter(Boolean);
  if (region) {
    const w = words.find(w => SGGWORD.test(w) && (SGG[region] || "").split(" ").concat(["중구", "동구", "서구", "남구", "북구", "강서구", "고성군"]).includes(w));
    return { region, sgg: w || null };
  }
  for (const w of words) if (SGG2.has(w)) return { region: SGG2.get(w), sgg: w };
  return { region: /지자체|지방|자치/.test(String(type || "")) ? null : "전국", sgg: null };
}
// 개인·가구가 받을 수 없는 혜택(법인·시설·단체만 대상)은 뺀다. 사용자구분이 없으면 남긴다.
const forPeople = s => { const u = String(s["사용자구분"] || ""); return !u || /개인|가구|소상공인/.test(u); };
const txt = v => String(v ?? "").replace(/\r/g, "").trim();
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
const grants = list.filter(forPeople).map(s => {
  const c = conds.get(s["서비스ID"]) || {};
  return {
    id: String(s["서비스ID"]), name: txt(s["서비스명"]), org: txt(s["소관기관명"]) || null,
    cat: txt(s["서비스분야"]) || "기타", sum: txt(s["서비스목적요약"]),
    who: txt(s["지원대상"]), amt: txt(s["지원내용"]),
    crit: txt(s["선정기준"]), howText: txt(s["신청방법"]), deadline: txt(s["신청기한"]),
    office: txt(s["접수기관"]), phone: txt(s["전화문의"]), kind: txt(s["지원유형"]),
    ageMin: num(c.JA0110), ageMax: num(c.JA0111),
    ...placeOf(s["소관기관명"], s["소관기관유형"]), ...needs(c),
    url: s["상세조회URL"] || "https://www.gov.kr", updated: dateOf(s["수정일시"]),
  };
}).filter(g => g.id && g.name);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
writeFileSync(join(root, "data/api.json"), JSON.stringify(grants));
console.log(`api.json 저장: ${grants.length}건 (법인·단체 전용 ${list.length - grants.length}건 제외, 지역 미확인 ${grants.filter(g => g.region === null).length}건)`);
console.log(`참고: ${grants.length}건 (지원조건 있는 건 ${grants.filter(g => conds.has(g.id)).length}건)`);
