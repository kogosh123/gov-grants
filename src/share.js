// 공유 버튼: 휴대폰은 공유 창, 컴퓨터는 링크 복사. 아무 정보도 저장하거나 보내지 않는다.
document.querySelectorAll("[data-share]").forEach(b=>b.addEventListener("click",async()=>{
  const msg=b.parentElement.querySelector(".shmsg");
  let t="주소창의 링크를 복사해서 보내 주세요.";
  try{if(navigator.share){await navigator.share({title:document.title,url:location.href});t=""}else{await navigator.clipboard.writeText(location.href);t="링크를 복사했어요. 필요한 분께 보내 보세요."}}catch(e){if(e&&e.name==="AbortError")t=""}
  if(msg)msg.textContent=t;
}));
