Object.assign(translations,{
 "Столик":["Table","Столик","Tavolo","მაგიდა"],
 "Зона":["Zone","Зона","Zona","ზონა"],
 "Зоны доставки · демо":["Delivery zones · demo","Зони доставки · демо","Zone di consegna · demo","მიწოდების ზონები · დემო"],
 "Условная схема":["Illustrative map","Умовна схема","Schema indicativo","პირობითი სქემა"],
 "мин":["min","хв","min","წთ"],
 "Отследить заказ":["Track order","Відстежити замовлення","Segui ordine","შეკვეთის თვალყურის დევნება"],
 "Отменён":["Cancelled","Скасовано","Annullato","გაუქმებული"]
});
const requestedTable = new URLSearchParams(location.search).get("table");
let tableNo=window.seed && /^(?:[1-9]|1[0-2])$/.test(requestedTable)?Number(requestedTable):0;
let area=0;
const zones=["A","B","C"];
const areaPrice=()=>c.fee+(demo?[0,3,6][area]:0);
function leaveTable(){
  tableNo=0;
  const url=new URL(location.href);
  url.searchParams.delete("table");
  history.replaceState(null,"",url);
  shop();
}
function tableBar(){
  return tableNo?`<div class="tableBar">${tr("Столик")} №${tableNo} <button onclick="leaveTable()" aria-label="×">×</button></div>`:"";
}
function zonePicker(){
  if(!demo||!c.delivery)return "";
  return `<div id="zones">
  <strong>${tr("Зоны доставки · демо")}</strong>
  <small>${tr("Условная схема")} · ${tr("Бесплатно от")} ${money(c.free)}</small>
  <svg viewBox="0 0 340 140" aria-hidden="true">
  <defs><pattern id="roads" width="43" height="33" patternUnits="userSpaceOnUse" patternTransform="rotate(-19)"><path d="M0 0H43V33H0Z" fill="none" stroke="white" stroke-width="2" opacity=".55"/></pattern></defs>
  <path data-area="2" fill="#efd2a3" d="M0 0H340V140H0Z"/>
  <ellipse data-area="1" fill="#acd3af" cx="137" cy="70" rx="121" ry="86"/>
  <ellipse data-area="0" fill="#458469" cx="119" cy="70" rx="66" ry="48"/>
  <g pointer-events="none"><path fill="url(#roads)" d="M0 0H340V140H0Z"/>
  <path d="M12 -8Q20 40 85 60T141 152" stroke="#85bfdc" stroke-width="10" fill="none"/>
  ${[132,217,295].map((x,i)=>`<circle data-marker="${i}" cx="${x}" cy="68" r="16"/><text x="${x}" y="73" text-anchor="middle" font-weight="bold" fill="white">${zones[i]}</text>`).join("")}</g></svg>
  <div class="zoneButtons">${zones.map((z,i)=>`<button type="button" data-area="${i}">${z} · ${money(c.fee+3*i)}<small>${25+i*15}–${40+i*15} ${tr("мин")}</small></button>`).join("")}</div></div>`;
}
function bindZones(refresh){
  const pane=$("zones");
  if(!pane)return;
  function paint(){
    pane.querySelectorAll("[data-marker]").forEach((el,i)=>el.setAttribute("fill",i===area?"#bc432c":"#173d31"));
    pane.querySelectorAll("button").forEach((el,i)=>el.setAttribute("aria-pressed",String(i===area)));
  }
  pane.querySelectorAll("[data-area]").forEach(el=>el.onclick=()=>{
    area=Number(el.dataset.area);paint();refresh?.();
  });
  paint();
}
function methodText(o){
  if(o.tableNo)return tr("Столик")+" №"+o.tableNo;
  if(!o.delivery)return tr("Самовывоз");
  return [o.address,zones[o.area]?tr("Зона")+" "+zones[o.area]:""].filter(Boolean).join(" · ");
}
Object.assign(translations,{
  "Примерно до готовности":["Estimated time until ready","Орієнтовно до готовності","Tempo stimato di preparazione","მომზადებამდე დაახლოებით"],
  "Примерно до доставки":["Estimated time until delivery","Орієнтовно до доставки","Tempo stimato alla consegna","მიტანამდე დაახლოებით"],
  "Расчётное время прошло":["Estimated time has passed","Розрахунковий час минув","Tempo stimato trascorso","სავარაუდო დრო გავიდა"],
  "Выбранное время":["Requested time","Вибраний час","Orario richiesto","არჩეული დრო"],
  "Можно забирать":["Ready for pickup","Можна забирати","Pronto per il ritiro","შეგიძლიათ წაიღოთ"],
  "Ожидает курьера":["Awaiting courier","Очікує на кур’єра","In attesa del corriere","კურიერის მოლოდინში"],
  "Обновлено":["Updated","Оновлено","Aggiornato","განახლდა"]
});
function waitEstimate(o, now = Date.now()) {
  if (o.status >= 5) return "";
  if (o.status === 3) return tr(o.delivery ? "Ожидает курьера" : o.tableNo ? "Готов" : "Можно забирать");
  if (o.slot) return tr("Выбранное время") + " · " + o.slot.replace("T"," ");
  const created = Date.parse(o.created.replace(" ","T")+"Z");
  if (!Number.isFinite(created)) return "";
  const elapsed = Math.max(0, Math.floor((now-created)/60000));
  const zone = [0,1,2].includes(o.area) ? o.area : 0;
  const min = o.delivery ? 25 + zone*15 : 15;
  const max = min + (o.delivery ? 15 : 10);
  if (elapsed >= max) return tr("Расчётное время прошло");
  const left = elapsed < min ? (min-elapsed)+"–"+(max-elapsed) : "≤ "+(max-elapsed);
  return tr(o.delivery ? "Примерно до доставки" : "Примерно до готовности")+" · "+left+" "+tr("мин");
}
function trail(o){
  if(o.status===6)return "";
  const steps=o.delivery?[0,1,2,3,4,5]:[0,1,2,3,5];
  const eta=waitEstimate(o);
  return `<div class="orderTrail">${eta?`<strong>${esc(eta)}</strong>`:""}
    <ol class="trail" aria-label="${tr("Отследить заказ")}">${steps.map((s,i)=>
    `<li class="${s<=o.status?'done':''}" ${s===o.status?'aria-current="step"':''}><span aria-hidden="true">${s<o.status||o.status===5?"✓":i+1}</span>${esc(tr(states[s]))}</li>`).join("")}</ol></div>`;
}
window.addEventListener("storage",e=>{
  if(e.key!=="demoOrders"||!demo)return;
  if(!staff&&modal.open&&$("tracking"))orders(true);
  if(staff&&!modal.open&&document.querySelector("#sync"))refreshStaff(true);
});
function qrMenu(){
  popup(`<h2>QR-меню</h2><p>Демоверсия Karalis · заказы остаются на устройстве гостя.</p>
  <label>Столик <select id="qrNumber">${qrImages.map((_,i)=>`<option>${i+1}</option>`).join("")}</select></label>
  <img id="qrCode" alt="QR" style="display:block;width:224px;height:auto;margin:14px auto">
  <div class="row"><a id="qrSave">Скачать PNG</a><a id="qrOpen" target="_blank" rel="noopener">Открыть меню ↗</a></div>`);
  const select=$("qrNumber");
  select.onchange=()=>{
    $("qrCode").src=$("qrSave").href="data:image/png;base64,"+qrImages[select.selectedIndex];
    $("qrSave").download="Karalis-"+select.value+".png";
    $("qrOpen").href="https://serjay2424.github.io/karalis/?table="+select.value;
  };
  select.onchange();
}
