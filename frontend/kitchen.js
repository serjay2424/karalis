// The server sends UTC transition timestamps. Refresh clocks independently of polling.
let kitchenSound = null;
let kitchenSeen = null;
function stageClock(since, now = Date.now()) {
  const seconds = Math.max(0, Math.floor((now - since) / 1000));
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
function tickKitchen() {
  const now = Date.now();
  for (const timer of document.querySelectorAll("#kds time")) {
    if (!timer.dataset.target) {
      timer.textContent = stageClock(Number(timer.dataset.since), now);
      continue;
    }
    const minutes = (now - Number(timer.dataset.since)) / 60000;
    const target = Number(timer.dataset.target);
    timer.textContent = stageClock(Number(timer.dataset.since), now);
    const card = timer.closest(".kdsCard");
    card.dataset.heat = minutes >= target ? "late" : minutes >= target * .8 ? "soon" : "normal";
    card.querySelector("small").textContent = minutes >= target ? "Дольше нормы" :
      minutes >= target * .8 ? "Скоро срок" : "На этапе";
  }
}
setInterval(tickKitchen, 1000);

function kitchenPing() {
  if (!kitchenSound || kitchenSound.state !== "running") return;
  const tone = kitchenSound.createOscillator();
  const gain = kitchenSound.createGain();
  const now = kitchenSound.currentTime;
  tone.frequency.value = 740;
  gain.gain.setValueAtTime(.075, now);
  gain.gain.exponentialRampToValueAtTime(.001, now + .34);
  tone.connect(gain).connect(kitchenSound.destination);
  tone.start(now);
  tone.stop(now + .35);
}
async function toggleKitchenSound() {
  if (!kitchenSound) kitchenSound = new AudioContext();
  if (kitchenSound.state === "running" && $("kdsSound").getAttribute("aria-pressed") === "true") {
    await kitchenSound.suspend();
  } else {
    await kitchenSound.resume();
    kitchenPing();
  }
  soundLabel();
}
function soundLabel() {
  const button = $("kdsSound");
  if (!button) return;
  const on = kitchenSound?.state === "running";
  button.textContent = on ? "Звук включён" : "Включить звук";
  button.setAttribute("aria-pressed", String(on));
}
function kitchenBoard(list) {
  const tickets = list.filter(o => [1,2].includes(o.status));
  if (kitchenSeen && tickets.some(o => !kitchenSeen.has(o.id))) kitchenPing();
  kitchenSeen = new Set(tickets.map(o => o.id));
  function card(o) {
    const since = Date.parse((o.stageAt || o.created).replace(" ", "T")+"Z");
    const cooking = o.status === 2;
    const method = o.tableNo ? "Столик №" + Number(o.tableNo) : o.delivery ? "Доставка" : "Самовывоз";
    return `<div class="kdsCard">
      <div class="kdsHead"><b>№${Number(o.id)}</b><span>${method}</span></div>
      ${o.slot ? `<p>Предзаказ · ${esc(o.slot.replace("T"," "))}</p>` : ""}
      <ul>${o.lines.map(line => `<li>${esc(line)}</li>`).join("")}</ul>
      ${o.comment ? `<p class="kdsNote">${esc(o.comment)}</p>` : ""}
      <div class="kdsClock"><small>Ожидает по времени</small><time data-since="${since}" data-target="${cooking?20:o.slot?"":5}"></time></div>
      <button class="red" onclick="update(${Number(o.id)},${o.status+1})">${cooking?"Готово":"Начать готовить"}</button>
      <button onclick="printKitchen(this)">Печать чека</button>
    </div>`;
  }
  function lane(status, name) {
    const rows = tickets.filter(o => o.status === status)
      .sort((a,b) => (a.stageAt||a.created).localeCompare(b.stageAt||b.created));
    return `<div class="kdsLane"><h3>${name} · ${rows.length}</h3>
      ${rows.map(card).join("") || "<p>Нет заказов на этом этапе</p>"}</div>`;
  }
  $("view").innerHTML = `<div id="kds">
    <div class="row">
      <button id="kdsSound" onclick="toggleKitchenSound()"></button>
      ${document.fullscreenEnabled ? '<button id="kdsFull">На весь экран</button>' : ""}
    </div>
    <p>Время на этапе · ожидание 5 мин · приготовление 20 мин. В очереди только принятые заказы.</p>
    <div class="kdsGrid">${lane(1,"В очереди")}${lane(2,"Готовятся")}</div>
  </div>`;
  soundLabel();
  tickKitchen();
  if ($("kdsFull")) $("kdsFull").onclick = async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  };
  fullscreenLabel();
}
function fullscreenLabel() {
  if ($("kdsFull")) $("kdsFull").textContent = document.fullscreenElement ? "Свернуть" : "На весь экран";
}
document.addEventListener("fullscreenchange", fullscreenLabel);

function printKitchen(button) {
  const slip = document.createElement("div");
  slip.id = "prepSlip";
  const title = document.createElement("strong");
  title.textContent = c.name + " · Кухня";
  slip.append(title);
  for (const part of button.closest(".kdsCard").querySelectorAll(".kdsHead,p,ul"))
    slip.append(part.cloneNode(true));
  document.body.append(slip);
  try { window.print(); } finally { slip.remove(); }
}

function intakeBanner(reason) {
  if (!reason) return "";
  return `<div class="intakeNotice" role="status"><b>${esc(tr(reason))}</b>
    <button onclick="location.reload()">${tr("Обновить")}</button></div>`;
}

function kitchenLoad(list) {
  return list.filter(o => !o.sample && o.status < 3).length;
}

function demoAvailability(profile, list, orderCart) {
  const reason = profile.paused ? "Приём заказов приостановлен" :
    profile.kitchenLimit && kitchenLoad(list) >= profile.kitchenLimit ?
    "Кухня загружена. Попробуйте позже" : "";
  const stock = profile.autoStop && demoRemaining(list);
  function enough(cart) {
    if (!stock) return true;
    const {usage} = costPlan(cart, stock, profile);
    return usage && Object.entries(usage).every(([name, grams]) => stock.stock[name].qty >= grams);
  }
  const items = profile.items.filter(i => !i.hidden && !i.stopped && enough({[i.id]:1}));
  if (orderCart) {
    const codes = new Set(items.map(i => i.id));
    const unavailable = Object.keys(orderCart).some(k => {
      const second = Number(k.split(":")[6]);
      return !codes.has(parseInt(k)) || (second && !codes.has(second));
    });
    if (reason || unavailable || !enough(orderCart))
      throw Object.assign(Error(reason || "Недостаточно ингредиентов. Измените заказ"), {status:423});
  }
  return {...profile, items, intakeNotice:reason};
}

function demoRemaining(list) {
  const orders = list.filter(o => !o.sample);
  const stock = localPantry(null, orders);
  for (const o of orders) {
    if (o.status >= 5) continue;
    for (const [name, grams] of Object.entries(o.usage || {}))
      stock.stock[name].qty -= grams;
  }
  return stock;
}

function kitchenOverview(list, limit) {
  const counts = [0, 0, 0];
  for (const o of list)
    if (!o.sample && o.status < 3) counts[o.status]++;
  const total = counts.reduce((a,b) => a + b, 0);
  const remaining = Math.max(0, limit - total);
  return `<section class="loadPanel" aria-label="Загрузка кухни">
    <div><b>Загрузка кухни</b><span>${limit ? (remaining ? "Свободно мест · " + remaining : "Лимит достигнут") : "Без лимита"}</span></div>
    ${limit ? `<progress aria-label="Занятые места" value="${Math.min(total,limit)}" max="${limit}"></progress>` : ""}
    <div>${["Новые","Приняты","Готовятся"].map((label,i) =>
      `<span>${label} <b>${counts[i]}</b></span>`).join("")}</div>
    ${list.some(o=>o.sample) ? "<small>Примеры заказов не учитываются</small>" : ""}
  </section>`;
}

function portionInfo(dish, stock, profile) {
  const {usage} = costPlan({[dish.id]:1}, stock, profile);
  if (!usage || !Object.keys(usage).length) return {problem:true, note:"Нет рецепта"};
  let portions = Infinity;
  const missing = [];
  for (const [name, grams] of Object.entries(usage)) {
    if (!grams) continue;
    const qty = stock.stock[name].qty;
    portions = Math.min(portions, Math.floor(qty / grams));
    if (grams > qty) missing.push(name + " · " + (grams - qty) + " г");
  }
  return missing.length ? {problem:true, note:"Не хватает — " + missing.join(", ")} :
    {problem:false, note:Number.isFinite(portions) ? "Доступно порций · " + portions : ""};
}

async function intakeSettings() {
  const [profile, list, pantry] = await Promise.all([
    ownerProfile(), api("orders"), api("pantry?available=true")
  ]);
  const rows = profile.items.map(i => ({dish:i, ...portionInfo(i, pantry, profile)}));
  popup(`<h2>Приём заказов</h2>
    <form id="intakeForm">
      <div id="loadPreview" aria-live="polite">${kitchenOverview(list, profile.kitchenLimit)}</div>
      <label><input type="checkbox" id="paused" ${profile.paused?"checked":""}> Поставить на паузу</label>
      <p>Меню останется открытым. Чтобы возобновить приём, снимите галочку и сохраните.</p>
      <label>Лимит заказов на кухне · сейчас ${kitchenLoad(list)}
        <input id="kitchenLimit" type="number" min="0" max="500" required value="${profile.kitchenLimit || 0}"></label>
      <p>0 — без ограничений. Считаем новые, принятые и готовящиеся заказы, включая предзаказы.</p>
      <label><input type="checkbox" id="autoStop" ${profile.autoStop?"checked":""}> Учитывать остатки склада</label>
      <p>Скрывает блюда без рецепта и те, для которых не хватает ингредиентов на стандартную порцию.</p>
      <details><summary>Стоп-лист · ${profile.items.filter(i=>i.stopped).length} вручную</summary>
        <p>Отметьте блюда, которые нужно убрать из меню. Расчёт для каждого блюда отдельно, с учётом резервов. Для пиццы — 30 см.</p>
        <input type="search" id="stopSearch" placeholder="Блюдо или ингредиент" aria-label="Поиск в стоп-листе">
        <label><input type="checkbox" id="issuesOnly"> Только дефицит и нет рецепта</label>
        <small id="stopCount" role="status"></small>
        ${rows.map(({dish:i, note, problem}) =>
          `<label class="stopRow" data-problem="${problem}" data-ingredients="${esc(Object.keys(pantry.recipes[i.id] || {}).join(" "))}">
            <input type="checkbox" data-stop="${i.id}" ${i.stopped?"checked":""}>
            ${esc(i.name)} ${i.hidden?"· Скрыто в каталоге":""}
            <small>${esc(note)}</small></label>`).join("")}
      </details>
      <button class="red" type="submit">Сохранить</button>
    </form>`);
  $("kitchenLimit").oninput = e => {
    if (e.target.validity.valid)
      $("loadPreview").innerHTML = kitchenOverview(list, e.target.valueAsNumber);
  };
  function filterStop() {
    const query = $("stopSearch").value.trim().toLowerCase();
    let count = 0;
    for (const row of $("intakeForm").querySelectorAll(".stopRow")) {
      row.hidden = ($("issuesOnly").checked && row.dataset.problem !== "true") ||
        !(row.textContent + " " + row.dataset.ingredients).toLowerCase().includes(query);
      if (!row.hidden) count++;
    }
    $("stopCount").textContent = count ? "Найдено · " + count : "Нет совпадений";
  }
  $("stopSearch").oninput = $("issuesOnly").onchange = filterStop;
  $("stopSearch").onkeydown = e => { if (e.key === "Enter") e.preventDefault(); };
  filterStop();
  $("intakeForm").onsubmit = async e => {
    e.preventDefault();
    const form = e.currentTarget;
    profile.paused = $("paused").checked;
    profile.autoStop = $("autoStop").checked;
    profile.kitchenLimit = $("kitchenLimit").valueAsNumber;
    for (const i of profile.items)
      i.stopped = form.querySelector(`[data-stop="${i.id}"]`).checked;
    const saveButton = form.querySelector("button");
    saveButton.disabled = true;
    try {
      c = await api("menu", profile, "PUT");
      modal.close();
      await orders();
      message("Сохранено");
    } finally { saveButton.disabled = false; }
  };
}
