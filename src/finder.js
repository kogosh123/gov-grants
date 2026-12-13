{
const REG=["서울","부산","대구","인천","광주","대전","울산","세종","경기","강원","충북","충남","전북","전남","경북","경남","제주"];
const SIT=[["child","자녀를 키우고 있어요"],["baby","임신 중이거나 0~1세 아이가 있어요"],["single","한부모 가정이에요"],["job","일자리를 찾고 있어요"],["worker","직장에 다녀요"],["biz","자영업·소상공인이에요"],["student","대학(원)생이에요"],["low","소득이 낮은 편이에요"]];
const SL=Object.fromEntries(SIT);
const CFG=window.SITE||{};
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeUrl=u=>/^https:\/\//.test(u||"")?u:"#";
const slug=id=>String(id).replace(/[^A-Za-z0-9_-]/g,"");
const KEY="grants-filter-v1";
const PAGE=30;
const TODAY=CFG.today||new Date().toISOString().slice(0,10);
let D=[],shown=PAGE;

// 고른 조건은 저장하지 않고 주소(?age=..&r=..)에만 담는다. 그래서 링크로 그대로 공유할 수 있다.
try{localStorage.removeItem(KEY)}catch(e){}
function toQS(s){const q=new URLSearchParams();if(s.age!=null&&!Number.isNaN(s.age))q.set("age",s.age);if(s.region)q.set("r",s.region);if(s.sit.length)q.set("s",s.sit.join(","));if(s.cat.length)q.set("c",s.cat.join(","));if(s.q)q.set("q",s.q);return q.toString();}
function save(s){const qs=toQS(s);try{history.replaceState(null,"",qs?"?"+qs:location.pathname)}catch(e){}}
function load(){const q=new URLSearchParams(location.search);if(![...q.keys()].length)return null;const a=q.get("age");
  return{age:a===null||a===""?null:Number(a),region:REG.includes(q.get("r"))?q.get("r"):"",sit:(q.get("s")||"").split(",").filter(Boolean),cat:(q.get("c")||"").split(",").filter(Boolean),q:q.get("q")||""};}
function state(){
  const v=$("age").value.trim();
  return{age:v===""?null:Number(v),region:$("region").value,
    sit:[...document.querySelectorAll('input[name=sit]:checked')].map(i=>i.value),
    cat:[...document.querySelectorAll('input[name=cat]:checked')].map(i=>i.value),
    q:$("q").value.trim()};
}
function apply(s){
  if(!s)return;
  $("age").value=s.age??"";$("region").value=s.region||"";$("q").value=s.q||"";
  document.querySelectorAll('input[name=sit]').forEach(i=>i.checked=(s.sit||[]).includes(i.value));
  document.querySelectorAll('input[name=cat]').forEach(i=>i.checked=(s.cat||[]).includes(i.value));
}
function basic(p,s){
  if(s.age!=null&&!Number.isNaN(s.age)){
    if(p.ageMin!=null&&s.age<p.ageMin)return false;
    if(p.ageMax!=null&&s.age>p.ageMax)return false;
  }
  if(s.region&&p.region!=="전국"&&p.region!==s.region)return false;
  if(s.cat.length&&!s.cat.includes(p.cat))return false;
  if(s.q&&!((p.name||"")+(p.sum||"")+(p.who||"")).includes(s.q))return false;
  return true;
}
function missing(p,set){
  const m=(p.all||[]).filter(k=>!set.has(k)).map(k=>SL[k]);
  if((p.any||[]).length&&!p.any.some(k=>set.has(k)))m.push(p.any.map(k=>SL[k]).join(" 또는 "));
  return m;
}
function card(p,miss){
  const age=p.ageMin!=null||p.ageMax!=null?` · 만 ${p.ageMin??0}${p.ageMax!=null?(p.ageMax===p.ageMin?"":"~"+p.ageMax):""}세${p.ageMax==null?" 이상":""}`:"";
  const det=`benefits/${slug(p.id)}.html`;
  const dd=p.due?Math.round((Date.parse(p.due)-Date.parse(TODAY))/864e5):null;
  return `<article class="card">
<div class="meta"><span class="tag">${esc(p.cat)}</span>${p.org?esc(p.org):""}${p.region==null?" · 일부 지역":p.region!=="전국"?" · "+esc(p.region)+(p.sgg?" "+esc(p.sgg):"")+"만":""}${esc(age)}</div>
<h3><a href="${det}">${esc(p.name)}</a></h3>
${dd!=null&&dd>=0?`<span class="dday${dd<=7?" hot":""}">마감 ${dd===0?"오늘":"D-"+dd} · ${esc(p.due)}</span>`:""}
<p>${esc(p.sum)}</p>
<p class="dl"><b>대상</b> ${esc(p.who)}</p>
${p.amt?`<p class="dl"><b>지원</b> ${esc(p.amt)}</p>`:""}
${p.note?`<p class="dl">${esc(p.note)}</p>`:""}
${miss&&miss.length?`<div class="need">필요한 조건: ${esc(miss.join(", "))}</div>`:""}
<div class="links"><a class="go" href="${det}">자세히 보기</a><a class="go ext" href="${esc(safeUrl(p.url))}" target="_blank" rel="noopener">공식 누리집 →</a></div>
</article>`;
}
const AD=CFG.showAdPlaceholders?`<div class="ad" role="note">광고 자리<br>광고 승인 후 여기에 표시돼요</div>`:"";

function render(keep){
  if(!keep)shown=PAGE;
  const s=state();save(s);
  const set=new Set(s.sit);if(set.has("baby"))set.add("child");
  const pool=D.filter(p=>basic(p,s));
  const picked=s.age!=null||s.region||s.sit.length;
  const fit=[],near=[];
  for(const p of pool){const m=missing(p,set);(m.length&&picked?near:fit).push([p,m]);}
  $("count").innerHTML=picked?`지금 조건으로 <b>${fit.length}개</b>가 맞을 수 있어요`:`전체 혜택 <b>${fit.length}개</b>`;
  $("sub").textContent=picked?(near.length?`조건이 더 필요한 혜택 ${near.length}개`:""):"나이·지역·상황을 고르면 좁혀져요";
  const h=fit.slice(0,shown).map(([p,m])=>card(p,picked?null:m));
  if(h.length>=3&&AD)h.splice(3,0,AD);
  $("list").innerHTML=h.length?h.join(""):`<div class="empty">지금 조건에 바로 맞는 혜택이 없어요. 상황을 하나 더 골라 보거나 아래 혜택을 살펴보세요.</div>`;
  $("moreBtn").hidden=fit.length<=shown;
  $("more").innerHTML=near.slice(0,PAGE).map(([p,m])=>card(p,m)).join("");
  $("moreh").hidden=$("morep").hidden=!near.length;
}

function init(data){
  D=Array.isArray(data)?data:[];
  const cats=[...new Set(D.map(p=>p.cat))].sort();
  $("region").innerHTML='<option value="">전체</option>'+REG.map(r=>`<option>${r}</option>`).join("");
  $("sit").innerHTML=SIT.map(([k,l])=>`<label class="chip"><input type="checkbox" name="sit" value="${k}">${l}</label>`).join("");
  $("cat").innerHTML=cats.map(c=>`<label class="chip"><input type="checkbox" name="cat" value="${esc(c)}">${esc(c)}</label>`).join("");
  apply(load());
  $("f").addEventListener("input",()=>render());
  $("f").addEventListener("change",()=>render());
  $("f").addEventListener("submit",e=>e.preventDefault());
  $("reset").addEventListener("click",()=>{$("f").reset();render();});
  $("share").addEventListener("click",async()=>{const u=location.href;let t="주소창의 링크를 복사해서 보내 주세요.";
    try{if(navigator.share){await navigator.share({title:document.title,url:u});t=""}else{await navigator.clipboard.writeText(u);t="이 조건으로 보는 링크를 복사했어요. 가족·친구에게 보내 보세요."}}catch(e){if(e&&e.name==="AbortError")t=""}
    $("shareMsg").textContent=t;});
  $("moreBtn").addEventListener("click",()=>{shown+=PAGE;render(true);});
  render();
}

fetch("data/grants.json").then(r=>{if(!r.ok)throw new Error(r.status);return r.json()})
  .then(init)
  .catch(()=>{$("count").textContent="혜택 목록을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.";});
}
