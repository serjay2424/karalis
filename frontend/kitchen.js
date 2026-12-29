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
