Object.assign(translations, {
  "Уже действует более выгодная скидка":["An equal or better discount already applies","Уже діє така сама або більша знижка","È già attivo uno sconto uguale o migliore","უკვე მოქმედებს იგივე ან უკეთესი ფასდაკლება"],
  "Забронировать столик":["Book a table","Забронювати столик","Prenota un tavolo","მაგიდის დაჯავშნა"],
  "Гости":["Guests","Гості","Ospiti","სტუმრები"],
  "Выходной":["Closed","Вихідний","Chiuso","დაკეტილია"],
  "Бронь подтверждена":["Booking confirmed","Бронювання підтверджено","Prenotazione confermata","ჯავშანი დადასტურებულია"],
  "Отменить бронь":["Cancel booking","Скасувати бронювання","Annulla prenotazione","ჯავშნის გაუქმება"],
  "Сертификат":["Gift card","Сертифікат","Buono regalo","სასაჩუქრე ბარათი"],
  "Дата и время":["Date and time","Дата і час","Data e ora","თარიღი და დრო"],
  "Выберите другую дату или время":["Choose another date or time","Виберіть іншу дату або час","Scegli un’altra data o ora","აირჩიეთ სხვა თარიღი ან დრო"]
});

function dayHours(profile, day) {
  const weekday = (new Date(day+"T12:00Z").getUTCDay()+6)%7;
  return profile.hours?.[day] ?? profile.hours?.[weekday] ?? [profile.open,profile.close];
}
function hoursText(day=localDay(new Date())) {
  const [a,b] = dayHours(c,day);
  return a == null ? tr("Выходной") : a+":00 – "+b+":00";
}
function venueNow() {
  const now = new Date();
  return localDay(now)+"T"+now.toLocaleTimeString("en-GB",{timeZone:c.timezone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
}
function validVisit(slot, duration, days) {
  const now = venueNow();
  const time = slot || now;
  const [day,clock] = time.split("T");
  if (!clock || time < now || (duration && time === now) || time > shiftDay(now.slice(0,10),days)+now.slice(10)) return false;
  const [start,end] = dayHours(c,day);
  const minutes = +clock.slice(0,2)*60 + +clock.slice(3,5);
  return minutes >= start*60 && minutes < end*60 && minutes+duration <= end*60;
}
async function hoursEditor() {
  const profile = await ownerProfile();
  const rules = profile.hours || {};
  const days = ["Пн","Вт","Ср","Чт","Пт","Сб","Вс"];
  function row(key) {
    const [a,b] = rules[key] || [profile.open,profile.close];
    return `<div class="hoursRow" data-day="${esc(key)}"><b>${days[key] || esc(key)}</b>
      <select aria-label="Режим"><option value="default">Обычно</option>
      <option value="custom" ${a!=null && rules[key]?"selected":""}>Часы</option>
      <option value="off" ${a==null?"selected":""}>Выходной</option></select>
      <input aria-label="С" type="number" min="0" max="23" required value="${a??profile.open}">
      <input aria-label="До" type="number" min="1" max="24" required value="${b??profile.close}"></div>`;
  }
  popup(`<h2>График работы</h2><p>${esc(profile.timezone)} · По умолчанию ${profile.open}:00 – ${profile.close}:00. Выберите «Часы» для своего интервала.</p>
    <form id="hoursForm">${days.map((_,i)=>row(String(i))).join("")}
    <h3>Особые даты</h3><p>Приоритет над днями недели. «Обычно» удалит исключение. Действующие брони сохранятся.</p>
    <div class="row"><input id="extraDay" type="date"><button type="button" id="addDay">Добавить</button></div>
    <div id="exceptions">${Object.keys(rules).filter(k=>k.length>1).sort().map(row).join("")}</div>
    <button class="red">Сохранить</button></form>`);
  const form = $("hoursForm");
  function refresh() {
    for (const el of form.querySelectorAll(".hoursRow"))
      for (const field of el.querySelectorAll("input")) field.disabled = el.querySelector("select").value !== "custom";
  }
  form.onchange = refresh;
  refresh();
  $("addDay").onclick = () => {
    const key = $("extraDay").value;
    if (!/^\d{4}-\d\d-\d\d$/.test(key) || form.querySelector(`[data-day="${esc(key)}"]`)) return;
    rules[key] = [];
    $("exceptions").insertAdjacentHTML("afterbegin",row(key));
    refresh();
  };
  form.onsubmit = async e => {
    e.preventDefault();
    profile.hours = {};
    for (const el of form.querySelectorAll(".hoursRow")) {
      const mode = el.querySelector("select").value;
      if (mode === "default") continue;
      const [a,b] = Array.from(el.querySelectorAll("input"),i=>i.valueAsNumber);
      if (mode==="custom" && a>=b) return message("Закрытие должно быть позже открытия");
      profile.hours[el.dataset.day] = mode==="off" ? [] : [a,b];
    }
    c = await api("menu",profile,"PUT");
    modal.close();
    await orders();
    message("Сохранено");
  };
}

async function bookingPanel(confirmed=0) {
  const rows = await api("bookings");
  const now = venueNow();
  popup(`<h2>${staff?"Брони столиков":tr("Забронировать столик")}</h2>
    <p>${esc(tr(c.city))} · 90 ${tr("мин")} · 1–6</p>
    ${confirmed ? `<p role="status">${tr("Бронь подтверждена")} №${confirmed}</p>` : ""}
    ${rows.map(r=>`<div class="bookingCard"><b>${tr("Столик")} №${r.seat} · ${esc(r.slot.replace("T"," "))}</b>
      <p>${esc(r.name)} · ${tr("Гости")} · ${r.guests} ${staff?esc(r.phone):""}</p>
      <button data-cancel="${r.id}">${tr("Отменить бронь")}</button></div>`).join("")}
    ${staff ? (rows.length?"":"<p>Нет броней</p>") : `<form id="bookTable">
      <label>${tr("Дата и время")}<input required name="slot" type="datetime-local" min="${now}" max="${shiftDay(now.slice(0,10),30)+now.slice(10)}"></label>
      <small id="visitHours">${hoursText()}</small>
      <label>${tr("Гости")}<select name="guests">${[1,2,3,4,5,6].map(n=>`<option>${n}</option>`).join("")}</select></label>
      <label>${tr("Имя")}<input name="name" required maxlength="80" ${demo?'readonly value="Demo"':""}></label>
      <label>${tr("Телефон")}<input type="tel" name="phone" required pattern="[+]?[0-9]{7,15}" ${demo?'readonly value="000000000"':""}></label>
      <button class="red">${tr("Забронировать столик")}</button></form>`}`);
  for (const btn of modal.querySelectorAll("[data-cancel]")) btn.onclick = async () => {
    if (!confirm(tr("Отменить бронь")+"?")) return;
    await api("bookings/"+btn.dataset.cancel+"/cancel",{});
    await bookingPanel();
  };
  if (staff) return;
  const form = $("bookTable");
  form.slot.oninput = () => $("visitHours").textContent = hoursText(form.slot.value.slice(0,10));
  form.onsubmit = async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    data.guests = +data.guests;
    if (!data.name.trim() || !validVisit(data.slot,90,30)) return message(tr("Выберите другую дату или время"));
    const btn = form.querySelector("button");
    btn.disabled = true;
    try { await bookingPanel(await api("bookings",data)); }
    finally { btn.disabled = false; }
  };
}

function demoBookings(path, data) {
  const rows = JSON.parse(localStorage.bookings || "[]");
  if (!data) return rows.filter(r=>r.slot>=venueNow().slice(0,10)).sort((a,b)=>a.slot.localeCompare(b.slot));
  if (path!=="bookings") {
    localStorage.bookings = JSON.stringify(rows.filter(r=>r.id!==+path.split("/")[1]));
    return true;
  }
  const current = JSON.parse(localStorage.demoConfig || "null") || window.seed;
  if ((current.revision||0)!==(c.revision||0)) throw Error(tr("Меню изменилось"));
  const overlaps = rows.filter(r=>Math.abs(Date.parse(r.slot+"Z")-Date.parse(data.slot+"Z"))<5400000);
  if (overlaps.length) throw Error(tr("Выберите другую дату или время"));
  const id = Date.now();
  localStorage.bookings = JSON.stringify([...rows,{...data,id,seat:1}]);
  return id;
}

function demoVouchers(path, data, orders) {
  const codes = JSON.parse(localStorage.vouchers || "[]");
  if (path==="vouchers" && data) {
    if (data.disable) codes.find(v=>v.code===data.disable).disabled = 2;
    else {
      const gift = data.kind==="gift";
      codes.unshift({code:"K-"+uid().slice(0,20).toUpperCase(),currency:c.currency,
        phone:gift?"":"000000000",rate:gift?0:data.amount,balance:gift?data.amount*100:0});
    }
    localStorage.vouchers = JSON.stringify(codes);
    return codes[0].code;
  }
  for (const o of orders) {
    if (o.status===6 || !o.promo) continue;
    const v = codes.find(v=>v.code===o.promo);
    if (!v) continue;
    v.balance -= o.giftCents || 0;
    if (v.rate) v.disabled ||= 1;
  }
  if (!data) return codes;
  const v = codes.find(v=>v.code===data.code && v.currency===c.currency && !v.disabled);
  if (!v || (!v.balance && (!v.rate || v.phone!==data.phone.replace(/^\+/,""))))
    throw Error(tr("Проверьте промокод"));
  return {balance:v.balance,rate:v.rate};
}

async function voucherPanel() {
  const rows = await api("vouchers");
  popup(`<h2>Промокоды и сертификаты</h2>
    <form id="issueCode"><select name="kind" aria-label="Тип кода"><option value="gift">Подарочный сертификат</option>
    <option value="personal">Персональная скидка</option></select>
    <label><span id="units">Номинал · ${esc(c.currency)}</span><input name="amount" type="number" required min="1" max="100000" value="20"></label>
    <label id="codePhone" hidden>Телефон клиента<input type="tel" name="phone" pattern="[+]?[0-9]{7,15}" ${demo?'readonly value="000000000"':""}></label>
    <button class="red">Создать код</button></form>
    <p>Передайте код лично. Скидка действует один раз для указанного номера. Сертификат можно тратить частями. Оплата при выпуске не взимается.</p>
    ${rows.map(v=>`<div class="bookingCard"><b>${v.rate ? v.rate+"% · "+esc(v.phone) : "Остаток · "+formatAmount(v.balance/100)+" "+esc(v.currency)}</b>
      ${v.disabled || (!v.rate && !v.balance) ? `<p>${v.disabled===2?"Отключён":"Использован"}</p>` :
        `<input readonly aria-label="Код" value="${esc(v.code)}" onclick="this.select()">
        <button data-disable="${esc(v.code)}">Отключить</button>`}</div>`).join("")}`);
  const form = $("issueCode");
  form.kind.onchange = () => {
    const personal = form.kind.value==="personal";
    $("codePhone").hidden = !personal;
    form.phone.required = personal;
    form.phone.disabled = !personal;
    form.amount.max = personal ? 100 : 100000;
    $("units").textContent = personal ? "Скидка, %" : "Номинал · "+c.currency;
  };
  form.onsubmit = async e => {
    e.preventDefault();
    const btn = form.querySelector("button");
    btn.disabled = true;
    try {
      await api("vouchers",{kind:form.kind.value,amount:+form.amount.value,phone:form.phone.value});
      await voucherPanel();
    } finally { btn.disabled = false; }
  };
  for (const btn of modal.querySelectorAll("[data-disable]")) btn.onclick = async () => {
    if (!confirm("Отключить этот код?")) return;
    await api("vouchers",{disable:btn.dataset.disable});
    await voucherPanel();
  };
}

function shoppingList(stock, multiple) {
  return Object.entries(stock.stock).map(([name,s])=>{
    const grams = Math.max(0, Math.round(s.low*multiple)-s.qty);
    return {name,grams,cost:Math.round(grams*s.price/10)/100};
  }).filter(r=>r.grams>0).sort((a,b)=>b.cost-a.cost);
}
async function purchasePanel() {
  const stock = await api("pantry?available=true");
  popup(`<h2>Список закупок</h2><label>Пополнить до
    <select id="targetStock"><option value="1">Минимального запаса</option>
    <option value="2">Двойного запаса</option><option value="3">Тройного запаса</option></select></label>
    <p>Учтены резервы заказов. Стоимость по ценам склада.</p>
    <div id="supplyRows"></div><button id="saveSupply">Скачать CSV</button>`);
  function show() {
    const rows = shoppingList(stock,+$("targetStock").value);
    $("supplyRows").innerHTML = rows.length ? rows.map(r=>
      `<div class="stockrow"><b>${esc(r.name)}</b><span>${r.grams} г</span><span>${money(r.cost)}</span></div>`).join("")+
      `<h3>Всего · ${money(sumOf(rows,"cost"))}</h3>` : "<p>Запасов достаточно</p>";
    $("saveSupply").disabled = !rows.length;
    $("saveSupply").onclick = () => {
      const csv = [["Ингредиент","Граммы",c.currency],...rows.map(r=>[r.name,r.grams,r.cost])]
        .map(row=>row.map(v=>'"'+String(v).replace(/^([\s=+@-])/,"'$1").replaceAll('"','""')+'"').join(";")).join("\r\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob(["\ufeff",csv],{type:"text/csv;charset=utf-8"}));
      a.download = "karalis-"+localDay(new Date())+".csv";
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    };
  }
  $("targetStock").onchange = show;
  show();
}

function dishMargins(done) {
  const groups = new Map();
  for (const o of done) {
    if (!o.dishSales?.length) continue;
    const gross = sumOf(o.dishSales,"gross");
    const net = Math.round((o.total-o.fee)*100);
    let allocated = 0;
    o.dishSales.forEach((d,index)=>{
      const row = groups.get(d.name) || {name:d.name,qty:0,revenue:0,cost:0};
      const share = index===o.dishSales.length-1 ? net-allocated : Math.round(net*d.gross/gross);
      allocated += share;
      row.qty += d.qty;
      row.revenue += share;
      if (d.cost==null) row.cost = null;
      else if (row.cost!=null) row.cost += Math.round(d.cost*100);
      groups.set(d.name,row);
    });
  }
  return [...groups.values()].sort((a,b)=>(b.revenue-(b.cost??Infinity))-(a.revenue-(a.cost??Infinity)));
}

function dishReport(done) {
  const rows = dishMargins(done);
  return `<details class="bookingCard"><summary>Прибыльность блюд · ${rows.length}</summary>
    <p>Выполненные заказы за период. Скидки распределены по стоимости блюд. Без доставки и прочих расходов. Без рецепта маржа не рассчитывается.</p>
    <p>Заказов без детализации · ${done.filter(o=>!o.dishSales?.length).length}</p>
    ${rows.map(d=>`<div class="bookingCard"><b>${esc(d.name)} × ${d.qty}</b>
      <p>Выручка · ${money(d.revenue/100)}<br>Ингредиенты · ${d.cost==null?"—":money(d.cost/100)}</p>
      <b>Валовая прибыль · ${d.cost==null?"—":money((d.revenue-d.cost)/100)}
      ${d.cost!=null && d.revenue?" · "+Math.round(100*(d.revenue-d.cost)/d.revenue)+"%":""}</b></div>`).join("")}</details>`;
}
