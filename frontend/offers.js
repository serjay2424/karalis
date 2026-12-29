Object.assign(translations,{
 "Комбо":["Combos","Комбо","Combo","კომბო"],
 "К заказу":["Pairs well with","До замовлення","Da abbinare","დაამატეთ"],
 "Скидка на пару":["Pair discount","Знижка на пару","Sconto sulla coppia","ფასდაკლება წყვილზე"],
 "Лучшая скидка":["Best discount","Найкраща знижка","Sconto migliore","საუკეთესო ფასდაკლება"],
 "Выполнено":["Completed","Виконано","Completati","დასრულებული"],
 "Моя скидка":["My discount","Моя знижка","Il mio sconto","ჩემი ფასდაკლება"],
 "До бесплатной доставки":["Until free delivery","До безкоштовної доставки","Alla consegna gratuita mancano","უფასო მიწოდებამდე"],
 "Установить":["Install","Встановити","Installa","დაყენება"]
});
function combos(){
  return [[1,6],[2,5]].filter(pair=>pair.every(id=>{
    const dish=item(id);
    return dish&&!dish.hidden&&dish.name===sampleFood[id].name;
  }));
}
function comboBase(){
  return combos().reduce((total,[a,b])=>total+
    Math.min(cart[a]||0,cart[b]||0)*(item(a).price+item(b).price),0);
}
function offers(){
  if(!combos().length)return "";
  return `<div class="sets"><strong>${tr("Комбо")} −10%</strong>${combos().map(([a,b])=>
    `<button onclick="addPair(${a},${b})">${esc(dishName(item(a)))} + ${esc(dishName(item(b)))} <b>${money((item(a).price+item(b).price)*.9)}</b></button>`
  ).join("")}</div>`;
}
function addPair(a,b){
  if([a,b].some(id=>cart[id]>=50))return message("Max 50");
  add(a);add(b);message(tr("В корзине"));
}
function suggest(){
  const ids=Object.keys(cart).map(Number.parseFloat);
  const pairs=combos().flatMap(([a,b])=>cart[a]&&!cart[b]?[b]:cart[b]&&!cart[a]?[a]:[]);
  const choices=[...new Set([...pairs,...fav,...(ids.some(id=>item(id)?.category==="Пицца")?[6,5]:[22,6])])].
    filter(id=>!ids.includes(id)&&item(id)&&!item(id).hidden&&item(id).name===sampleFood[id]?.name&&item(id).category!=="Пицца").slice(0,2);
  return choices.length?`<div class="sets suggestions"><strong>${tr("К заказу")}</strong>${choices.map(id=>
    `<button onclick="add('${id}');basket()">+ ${esc(dishName(item(id)))} · ${money(item(id).price)}${pairs.includes(id)?" · "+tr("Скидка на пару")+" 10%":""}</button>`).join("")}</div>`:"";
}
function shortcuts(){
  if(staff||$("quick"))return;
  document.body.insertAdjacentHTML("beforeend",`<div id="quick">
  <button onclick="openMenu()">${tr("Меню")}</button>
  <button id="quickFav" aria-label="${tr("Избранное")}" onclick="openMenu('♡')">${heartIcon}</button>
  <button onclick="orders()">${tr("Заказы")}</button>
  <button class="red" id="quickBag" onclick="basket()"></button></div>`);
}
