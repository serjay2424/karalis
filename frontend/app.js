let includeFood = "",
  excludeFood = "";
function foodFilters() {
  return `<details class="foodfilter" ${includeFood || excludeFood ? "open" : ""}><summary>${tr("Ингредиенты")}</summary>
    <div class="foodinputs"><label>${tr("Содержит")}<input type="search" placeholder="${lang==="ru"?"Например, грибы":""}" id="includeFood" value="${esc(includeFood)}" oninput="includeFood=this.value;filterMenu()"></label>
    <label>${tr("Исключить")}<input type="search" placeholder="${lang==="ru"?"Например, чили":""}" id="excludeFood" value="${esc(excludeFood)}" oninput="excludeFood=this.value;filterMenu()"></label></div>
    <small>${tr("По описанию блюд")} · ${tr("Уточните состав в заведении")}</small>
    <button onclick="includeFood=excludeFood=$('findDish').value='';shop()">${tr("Сбросить")}</button></details>`;
}
function matchesDish(card, text) {
  const words = (s) =>
    s
      .toLowerCase()
      .split(/[\s,]+/)
      .filter(Boolean);
  const food = card.querySelector("p").textContent.toLowerCase();
  const full = card.querySelector("h3").textContent.toLowerCase().replaceAll("\u00a0"," ") + " " + food;
  return (
    words(text).every((w) => full.includes(w)) &&
    words(includeFood).every((w) => food.includes(w)) &&
    !words(excludeFood).some((w) => food.includes(w))
  );
}
function available(k) {
  if (!/^\d+(?:\+|:(25|30|35):[01]:\d{1,2}:\d{1,3}(?::[01]:\d+)?)?$/.test(k))
    return false;
  const i = item(k),
    [id, , , plus, minus, , second] = k.split(":");
  if (
    !i ||
    i.hidden ||
    (i.category !== "Пицца" && k !== String(i.id)) ||
    plus >= 16 ||
    minus >= 2 ** composition(i).length
  )
    return false;
  if (!+second) return true;
  const other = item(second);
  return other?.category === "Пицца" && !other.hidden && other !== i && !+minus;
}
function facts(code) {
  const [id, size = 30, thin, add, remove, crust, second] = code.split(":");
  const row = (i) =>
    sampleFood[i.id]?.description === i.description &&
    sampleFood[i.id]?.name === i.name
      ? sampleFood[i.id]
      : null;
  const a = row(item(id)),
    b = +second ? row(item(second)) : a;
  const check = tr("Уточните состав в заведении");
  if (!a || !b || (add & 1 && c.extra !== "Моцарелла")) return check;
  const tags = new Set([...a.tags, ...b.tags]);
  let grams = (a.g + b.g) / 2,
    kcal = (a.k + b.k) / 2;
  if (+remove) {
    a.weights.forEach((g, j) => {
      if (remove & (1 << j)) {
        grams -= g;
        kcal -= (g * a.k) / a.g;
      }
    });
  }
  if (+thin) {
    grams -= 50;
    kcal -= 120;
  }
  if (+crust) {
    grams += 60;
    kcal += 165;
    tags.add("молоко");
  }
  [
    [40, 110],
    [35, 8],
    [25, 30],
    [15, 4],
  ].forEach(([g, k], j) => {
    if (add & (1 << j)) {
      grams += g;
      kcal += k;
      if (!j) tags.add("молоко");
    }
  });
  const scale = { 25: 0.7, 30: 1, 35: 1.35 }[size];
  const serving = `≈ ${Math.round(grams * scale)} ${tr("г")} · ≈ ${Math.round(kcal * scale)} ${tr("ккал")}<br>`;
  return (
    serving +
    tr("Аллергены") +
    " · " +
    ([...tags].map(tr).join(", ") || check) +
    "<br><small>" +
    tr("Демо · Оценка на порцию. При аллергии уточните состав в заведении.") +
    "</small>"
  );
}
const sampleFood = {
  1: {
    name: "Margherita",
    description: "Сан-Марцано, фьор ди латте, свежий базилик",
    g: 435,
    k: 930,
    tags: ["пшеница", "молоко"],
    weights: [85, 95, 5],
  },
  2: {
    name: "Diavola",
    description: "Острая салями, моцарелла, томаты, чили",
    g: 498,
    k: 1120,
    tags: ["пшеница", "молоко"],
    weights: [70, 90, 85, 3],
  },
  3: {
    name: "Porcini",
    description: "Белые грибы, сливочная основа, тимьян",
    g: 422,
    k: 920,
    tags: ["пшеница", "молоко"],
    weights: [95, 75, 2],
  },
  4: {
    name: "Quattro Formaggi",
    description: "Горгонзола, пармезан, моцарелла, пекорино",
    g: 435,
    k: 1260,
    tags: ["пшеница", "молоко"],
    weights: [50, 35, 65, 35],
  },
  5: {
    name: "Tiramisù",
    description: "Маскарпоне, савоярди, эспрессо, какао",
    g: 155,
    k: 510,
    tags: ["пшеница", "молоко", "яйца"],
    weights: [75, 40, 35, 5],
  },
  6: {
    name: "Limonata",
    description: "Сицилийский лимон, свежая мята, лёд",
    g: 365,
    k: 95,
    tags: [],
    weights: [60, 5, 100],
  },
  7: {
    name: "Prosciutto",
    description: "Прошутто, руккола, пармезан",
    g: 370,
    k: 1010,
    tags: ["пшеница", "молоко"],
    weights: [75, 20, 25],
  },
  8: {
    name: "Napoli",
    description: "Анчоусы, маслины, томаты",
    g: 415,
    k: 780,
    tags: ["пшеница", "рыба"],
    weights: [35, 40, 90],
  },
  9: {
    name: "Pistacchio",
    description: "Мортаделла, фисташки, страчателла",
    g: 425,
    k: 1210,
    tags: ["пшеница", "молоко", "фисташки"],
    weights: [80, 15, 80],
  },
  10: {
    name: "Ortolana",
    description: "Цукини, перец, моцарелла",
    g: 470,
    k: 920,
    tags: ["пшеница", "молоко"],
    weights: [70, 60, 90],
  },
  11: {
    name: "Burrata",
    description: "Буррата, черри, базилик",
    g: 460,
    k: 1050,
    tags: ["пшеница", "молоко"],
    weights: [125, 80, 5],
  },
  12: {
    name: "Gamberi",
    description: "Креветки, чеснок, петрушка",
    g: 355,
    k: 830,
    tags: ["пшеница", "ракообразные"],
    weights: [95, 5, 5],
  },
  13: {
    name: "Bruschetta",
    description: "Томаты, базилик, чиабатта",
    g: 205,
    k: 285,
    tags: ["пшеница"],
    weights: [100, 5, 100],
  },
  14: {
    name: "Caprese",
    description: "Моцарелла, томаты, базилик",
    g: 280,
    k: 345,
    tags: ["молоко"],
    weights: [125, 150, 5],
  },
  15: {
    name: "Focaccia",
    description: "Розмарин, оливковое масло",
    g: 239,
    k: 650,
    tags: ["пшеница"],
    weights: [4, 15],
  },
  16: {
    name: "Carbonara",
    description: "Спагетти, гуанчале, пекорино",
    g: 210,
    k: 730,
    tags: ["пшеница", "молоко", "яйца"],
    weights: [120, 55, 35],
  },
  17: {
    name: "Arrabbiata",
    description: "Пенне, томаты, чили",
    g: 244,
    k: 530,
    tags: ["пшеница"],
    weights: [120, 120, 4],
  },
  18: {
    name: "Lasagna",
    description: "Рагу, бешамель, пармезан",
    g: 285,
    k: 610,
    tags: ["пшеница", "молоко", "яйца"],
    weights: [150, 100, 35],
  },
  19: {
    name: "Panna cotta",
    description: "Сливки, малина",
    g: 190,
    k: 410,
    tags: ["молоко"],
    weights: [150, 40],
  },
  20: {
    name: "Cannoli",
    description: "Рикотта, фисташки",
    g: 118,
    k: 390,
    tags: ["пшеница", "молоко", "яйца", "фисташки"],
    weights: [100, 18],
  },
  21: {
    name: "Tortino",
    description: "Шоколад, сливки",
    g: 140,
    k: 490,
    tags: ["пшеница", "молоко", "яйца"],
    weights: [80, 60],
  },
  22: {
    name: "Espresso",
    description: "Арабика",
    g: 30,
    k: 3,
    tags: [],
    weights: [18],
  },
  23: {
    name: "Spremuta",
    description: "Апельсин",
    g: 250,
    k: 155,
    tags: [],
    weights: [450],
  },
  24: {
    name: "Frizzante",
    description: "Газированная вода",
    g: 330,
    k: 0,
    tags: [],
    weights: [330],
  },
  25: {
    name: "Capricciosa",
    description: "Артишоки, ветчина, грибы",
    g: 430,
    k: 1040,
    tags: ["пшеница", "молоко"],
    weights: [55, 70, 55],
  },
  26: {
    name: "Pere e gorgonzola",
    description: "Груша, горгонзола, моцарелла",
    g: 460,
    k: 980,
    tags: ["пшеница", "молоко"],
    weights: [80, 65, 65],
  },
  27: {
    name: "Tonno",
    description: "Тунец, красный лук, томаты",
    g: 450,
    k: 900,
    tags: ["пшеница", "рыба"],
    weights: [90, 35, 75],
  },
  28: {
    name: "Risotto ai funghi",
    description: "Карнароли, грибы, пармезан",
    g: 225,
    k: 495,
    tags: ["молоко"],
    weights: [105, 90, 30],
  },
  29: {
    name: "Pesto",
    description: "Спагетти, базилик, кедровые орехи",
    g: 160,
    k: 710,
    tags: ["пшеница", "молоко", "кедровые орехи"],
    weights: [120, 25, 15],
  },
  30: {
    name: "Ravioli",
    description: "Рикотта, шалфей, сливочное масло",
    g: 229,
    k: 595,
    tags: ["пшеница", "молоко", "яйца"],
    weights: [80, 4, 25],
  },
};
const tg = window.Telegram?.WebApp,
  demo = !!window.seed,
  staff =
    location.pathname === "/admin" || (demo && location.hash === "#admin");
const languages = ["ru", "en", "uk", "it", "ka"];
const preference =
  localStorage.language || tg?.initDataUnsafe?.user?.language_code || "ru";
let lang = staff || !languages.includes(preference) ? "ru" : preference;
function tr(value) {
  if(lang==="ru" && Object.hasOwn(russianCopy,value))return russianCopy[value];
  return Object.hasOwn(translations, value)
    ? (translations[value]?.[languages.indexOf(lang) - 1] ?? value)
    : value;
}
tg?.ready();
tg?.expand();
const $ = (id) => document.getElementById(id),
  esc = (s) =>
    String(s ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll('"', "&quot;");
const uid = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
const session = (localStorage.session ||= uid());
const states = [
  "Новый",
  "Принят",
  "Готовится",
  "Готов",
  "В пути",
  "Выполнен",
  "Отменён",
];
let c,
  cat = "Все",
  cart = JSON.parse(localStorage.cart || "{}"),
  fav = JSON.parse(localStorage.fav || "[]"),
  key = "",
  timer,
  request = uid();
const amountFormat = new Intl.NumberFormat(lang, {maximumFractionDigits:2,minimumFractionDigits:2});
function formatAmount(value){
  if(lang!=="ru")return Number(value.toFixed(2));
  return Number.isInteger(value)?String(value):amountFormat.format(value);
}
const money = v=>formatAmount(v)+" "+esc(c.currency);
const heartIcon = `<svg class="heartIcon" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 21C10 19.2 2 13.6 2 8.2A5.4 5.4 0 0 1 12 5.4A5.4 5.4 0 0 1 22 8.2C22 13.6 14 19.2 12 21Z" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>`;
const item = (k) => c.items.find((i) => i.id === parseInt(k));
function imageFor(i) {
  const id = i.photo || i.id;
  return window.photos?.[id] || "/static/" + id + ".webp";
}
const photo = (i) =>
  `<img loading="lazy" decoding="async" alt="${esc(dishName(i))}" data-dish="${i.id}" onclick="detail(${i.id})" onerror="this.hidden=true">`;
function message(s) {
  if (modal.open) {
    $("err").textContent = s;
    return;
  }
  toast.textContent = s;
  clearTimeout(timer);
  timer = setTimeout(() => (toast.textContent = ""), 2600);
}
function popup(html) {
  modal.innerHTML =
    '<button class="close" onclick="modal.close()">✕</button>' +
    html +
    '<p id="err" class="error"></p>';
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
async function api(path, body, method) {
  if (demo) {
    let list = JSON.parse(localStorage.demoOrders || "[]");
    if (path === "couriers")
      return [
        { id: 1, name: "Марко" },
        { id: 2, name: "Лука" },
        { id: 3, name: "Анна" },
      ];
    if (path.startsWith("dispatch/")) {
      const order = list.find((o) => o.id == path.split("/")[1]);
      if (
        !order ||
        order.status >= 5 ||
        !order.delivery ||
        (order.courier || 0) !== body.previous
      )
        throw Error("Обновите список");
      order.courier = body.courier;
      localStorage.demoOrders = JSON.stringify(list);
      return true;
    }
    if (path === "menu") {
      if (body) localStorage.demoConfig = JSON.stringify(body);
      const saved = JSON.parse(localStorage.demoConfig || "null");
      if (
        saved &&
        saved.items.length === 6 &&
        saved.items.every(
          (v, j) => v.id === j + 1 && v.name === window.seed.items[j].name,
        )
      ) {
        saved.items.push(...window.seed.items.slice(6));
        localStorage.demoConfig = JSON.stringify(saved);
      }
      return saved || window.seed;
    }
    if (path === "pantry") return localPantry(body, list);
    if (path === "rewards") {
      const count = list.filter((o) => o.status === 5 && !o.sample).length;
      return { count, discount: count >= 10 ? 10 : count >= 3 ? 5 : 0 };
    }
    if (path.endsWith("/feedback/new")) {
      list.find((o) => o.id == path.split("/")[1]).review = body;
      localStorage.demoOrders = JSON.stringify(list);
      return true;
    }
    if (!staff) list = list.filter((o) => !o.sample || body);
    if (!body) return list;
    if (path === "orders")
      list.unshift({
        ...body,
        ...costPlan(cart, localPantry(null, list)),
        id: Math.max(0, ...list.map((o) => o.id)) + 1,
        status: 0,
        lines: lines(),
        fee:
          body.delivery &&
          Object.keys(cart).reduce(
            (a, k) => a + variant(k).price * cart[k],
            0,
          ) < c.free
            ? areaPrice()
            : 0,
        total: body.expected,
        currency: c.currency,
        created: new Date().toISOString().slice(0, 19).replace("T", " "),
      });
    else {
      const [, id, status] = path.split("/");
      const row = list.find((o) => o.id == id);
      const next = row.status === 3 && !row.delivery ? 5 : row.status + 1;
      if (
        row.status >= 5 ||
        (+status !== next && !(+status === 6 && row.status < 3))
      )
        throw Error("Статус уже изменён");
      row.status = +status;
      if (row.status === 5) row.postedAt = new Date().toISOString();
    }
    localStorage.demoOrders = JSON.stringify(list);
    return list[0].id;
  }
  const r = await fetch("/api/" + path, {
    method: method || (body ? "POST" : "GET"),
    headers: {
      "Content-Type": "application/json",
      "X-Key": staff ? "" : session,
      "X-Init": staff ? "" : tg?.initData || "",
      "X-Admin": staff ? key : "",
    },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (
    r.status === 403 &&
    staff &&
    key &&
    ["orders", "me", "records", "pantry", "manage", "couriers"].includes(path)
  ) {
    key = "";
    generation++;
    modal.close();
    root.innerHTML =
      '<p>Доступ закрыт. Проверьте ключ.</p><button onclick="location.reload()">Вернуться ко входу</button>';
  }
  if (path === "orders" && body && r.status === 409) {
    const conflict = new Error("Order conflict");
    conflict.status = 409;
    throw conflict;
  }
  if (!r.ok)
    throw Error(
      typeof data.detail === "string" ? data.detail : "Проверьте поля формы",
    );
  return data;
}
window.onunhandledrejection = (e) => message(e.reason.message);
function count() {
  if($("quickBag"))$("quickBag").textContent=tr("Корзина")+" · "+Object.values(cart).reduce((a,b)=>a+b,0);
  localStorage.cart = JSON.stringify(cart);
  const dock = $("dock");
  if (dock) {
    dock.hidden = !Object.keys(cart).length;
    dock.innerHTML =
      tr("Корзина") +
      " · " +
      money(
        Object.keys(cart).reduce((a, k) => a + variant(k).price * cart[k], 0)-comboBase()/10,
      );
  }
  bag.textContent =
    tr("Корзина") + " · " + Object.values(cart).reduce((a, b) => a + b, 0);
}
function add(k, d = 1) {
  cart[k] = Math.min(50, (cart[k] || 0) + d);
  if (cart[k] <= 0) delete cart[k];
  request = uid();
  count();
}
function recentDishes() {
  try {
    const ids = JSON.parse(localStorage.getItem("recentDishes"));
    return Array.isArray(ids) ? ids.filter(Number.isInteger).slice(0, 6) : [];
  } catch {
    return [];
  }
}
function rememberDish(id) {
  const ids = [id, ...recentDishes().filter(n => n !== id)];
  localStorage.setItem("recentDishes", JSON.stringify(ids.slice(0, 6)));
  refreshPicks();
}
function dishPicks() {
  const visible = c.items.filter(i => !i.hidden);
  const byId = id => visible.find(i => i.id === id);
  const recent = recentDishes().map(byId).filter(Boolean);
  const liked = fav.map(byId).filter(Boolean);
  const seeds = [...new Set([...liked, ...recent])];
  const ingredients = i => i.description.toLowerCase().split(",").map(v => v.trim()).filter(Boolean);
  const ranked = visible.filter(i => !seeds.includes(i)).map(i => {
    const parts = ingredients(i);
    const score = seeds.reduce((sum, seed) => {
      if (seed.category !== i.category) return sum;
      const shared = ingredients(seed).filter(part => parts.includes(part)).length;
      return sum + (1 + shared) * (liked.includes(seed) ? 2 : 1);
    }, 0);
    return {i, score};
  });
  const picks = ranked.filter(r => r.score).sort((a,b) => b.score-a.score).slice(0,3).map(r => r.i);
  return {recent, picks};
}
function refreshPicks() {
  const panel = $("personal");
  if (!panel) return;
  const {recent, picks} = dishPicks();
  panel.hidden = cat !== "Все" || !!($("findDish").value.trim() || includeFood || excludeFood) ||
    !(recent.length || picks.length);
  if (panel.hidden) panel.open = false;
  const group = (title, list) => list.length ? `<h4>${tr(title)}</h4><div class="sets">${list.map(i =>
    `<button onclick="detail(${i.id})">${esc(dishName(i))} · ${money(i.price)}</button>`).join("")}</div>` : "";
  $("pickList").innerHTML = group("Недавно смотрели", recent) + group("Вам может понравиться", picks) +
    (recent.length ? `<button id="forgetViews">${tr("Очистить просмотры")}</button>` : "");
  if ($("forgetViews")) $("forgetViews").onclick = () => {
    localStorage.removeItem("recentDishes");
    refreshPicks();
  };
}
function mergeOrder(current, previous) {
  const next = {...current};
  for (const [key, qty] of Object.entries(previous)) {
    if (!available(key) || !Number.isInteger(qty) || qty < 1) return null;
    next[key] = (next[key] || 0) + qty;
    if (next[key] > 50) return null;
  }
  return next;
}
function like(id) {
  fav = fav.includes(id) ? fav.filter((v) => v !== id) : [...fav, id];
  localStorage.fav = JSON.stringify(fav);
  refreshPicks();
  if (cat === "♡") return shop();
  const button = $("fav" + id);
  button.setAttribute("aria-pressed", String(fav.includes(id)));
}
let menuObserver;
function loadDishes() {
  menuObserver?.disconnect();
  const images = root.querySelectorAll("img[data-dish]");
  const load = (img) => {
    img.src = imageFor(item(img.dataset.dish));
    img.removeAttribute("data-dish");
  };
  if (!window.IntersectionObserver) return images.forEach(load);
  menuObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries)
        if (entry.isIntersecting) {
          menuObserver.unobserve(entry.target);
          load(entry.target);
        }
    },
    { rootMargin: "250px 0px" },
  );
  images.forEach((img) => menuObserver.observe(img));
}
function openMenu(category="Все") {
  cat=category;
  includeFood=excludeFood="";
  if($("findDish"))$("findDish").value="";
  shop();
  const menu=$("menu");
  menu.focus({preventScroll:true});
  menu.scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
}
function shop() {
  shortcuts();
  $("quickFav")?.setAttribute("aria-pressed", String(cat==="♡"));
  const installButton=$("installApp");
  const previousSearch = $("findDish")?.value || "";
  count();
  const cats = [
    "Все",
    ...new Set(c.items.filter((i) => !i.hidden).map((i) => i.category)),
    "♡",
  ];
  root.innerHTML = `${tableBar()}<div class="hero">${heroPhoto(c) ? `<img fetchpriority="high" src="${heroPhoto(c)}" alt="">` : ""}<small>${esc(c.tagline)}</small><br><small>${esc(tr(c.city).toUpperCase())} · ${c.open}:00 — ${c.close}:00</small><h1>${esc(tr(c.headline))}<br><i>${esc(tr(c.subtitle))}</i></h1><button onclick="info()">${tr("Доставка и адрес")}</button> <button class="story" onclick="story()">${tr("О нас")}</button></div>
 ${offers()}<div class="menuhead" id="menu" tabindex="-1"><h2>${tr("Меню")}</h2><input type="search" id="findDish" placeholder="${tr("Поиск по меню")}" oninput="filterMenu()"></div>
 ${foodFilters()}<details class="foodfilter" id="personal" hidden><summary>${tr("Для вас")}</summary><div id="pickList"></div></details><nav>${cats.map((v, j) => `<button data-cat="${j}" class="${v === cat ? "on" : ""}">${v==="♡"?heartIcon+" "+esc(tr("Избранное")):esc(tr(v))}</button>`).join("")}</nav>
 <section>${c.items
   .filter(
     (i) =>
       !i.hidden &&
       (cat === "Все" ||
         i.category === cat ||
         (cat === "♡" && fav.includes(i.id))),
   )
   .map(
     (i) =>
       `<article>${photo(i)}<button class="fav" id="fav${i.id}" aria-label="${tr("Избранное")} · ${esc(dishName(i))}" aria-pressed="${fav.includes(i.id)}" onclick="like(${i.id})">${heartIcon}</button><div><h3 class="${dishName(i).split(/\s+/).some(w=>w.length>=11)?"longDish":""}">${esc(displayTitle(dishName(i)))}${dishName(i)!==i.name?`<small class="originalName">${esc(i.name)}</small>`:""}</h3><p>${esc(tr(i.description))}</p></div><footer><b>${money(i.price)}</b><button class="red" onclick="detail(${i.id})">+ ${tr(i.category === "Пицца" ? "Выбрать" : "Добавить")}</button></footer></article>`,
   )
   .join("")}</section><p id="nothing" hidden>${tr("Здесь пока пусто")}</p>`;
  if(installButton)document.querySelector(".hero").append(installButton);
  $("findDish").value = previousSearch;
  filterMenu();
  loadDishes();
  document.querySelectorAll("[data-cat]").forEach(
    (b) =>
      (b.onclick = () => {
        cat = cats[b.dataset.cat];
        shop();
      }),
  );
}
function info() {
  popup(
    `<h2>${esc(c.name)}</h2>${esc(tr(c.city))} · ${esc(tr(c.address))}<p>${c.open}:00 — ${c.close}:00</p>${c.delivery ? tr("Доставка") + (demo&&lang==="ru"?" от ":" ") + money(c.fee) + " " + (lang==="ru"?"· минимальный заказ":tr("при заказе от")) + " " + money(c.minimum) + ". " + tr("Бесплатно от") + " " + money(c.free) : tr("Только самовывоз")}<p>${c.promo ? tr("Скидка") + " " + c.percent + "% " + tr("по коду") + " " + esc(c.promo) : ""}</p>`,
  );
  if(demo&&c.delivery){$("err").insertAdjacentHTML("beforebegin",zonePicker());bindZones();}
}
function toppings() {
  return [
    [c.extra, c.surcharge],
    ["Грибы", 2],
    ["Маслины", 2],
    ["Руккола", 3],
  ];
}
function composition(i) {
  return tr(i.description)
    .split(",")
    .slice(0, 8)
    .map((v) => v.trim());
}
function variant(k) {
  const i = item(k),
    [
      ,
      size = "30",
      thin = "0",
      plus = k.endsWith("+") ? "1" : "0",
      minus = "0",
      crust = "0",
      second = "0",
    ] = k.split(":");
  let price = i.price,
    name = dishName(i);
  if (i.category === "Пицца") {
    if (+second) {
      price = Math.ceil((price + item(second).price) / 2);
      name += " / " + dishName(item(second));
    }
    price += size === "25" ? -Math.min(4, price - 1) : size === "35" ? 6 : 0;
    name +=
      " · " +
      size +
      " " +
      tr("см") +
      " · " +
      tr(thin === "1" ? "Тонкое" : "Классическое")+(lang==="ru"?" тесто":"");
    if (+crust) {
      price += 4;
      name += " · " + tr("Сырный") + " " + tr("Бортик").toLowerCase();
    }
    toppings().forEach(([title, cost], j) => {
      if (plus & (1 << j)) {
        price += cost;
        name += " + " + tr(title);
      }
    });
    composition(i).forEach((title, j) => {
      if (minus & (1 << j)) name += " − " + title;
    });
  }
  return { price, name };
}
const label = (k) => variant(k).name;
function detail(id) {
  rememberDish(id);
  const i = item(id),
    pizza = i.category === "Пицца";
  const choice = (group, v, text, active = false) =>
    '<label><input type="radio" name="' +
    group +
    '" value="' +
    v +
    '" ' +
    (active ? "checked" : "") +
    "><span>" +
    esc(text) +
    "</span></label>";
  popup(`<div class="dishPreview"><img class="dish" src="${imageFor(i)}" alt=""><img class="dish" id="halfPhoto" alt="" hidden></div><h2>${esc(displayTitle(dishName(i)))}</h2><p>${esc(tr(i.description))}</p>
 <div id="facts"></div><form id="options">${
   pizza
     ? `<label class="halfLabel">${tr("Две половинки")}<select name="half" id="half"><option value="0">${tr("Один вкус")}</option>${c.items
         .filter((x) => x.category === "Пицца" && !x.hidden && x.id !== id)
         .map((x) => `<option value="${x.id}">${esc(dishName(x))}</option>`)
         .join("")}</select></label><p id="halfText" hidden></p>
 <h4>${tr("Размер")}</h4><div class="pick">${[25, 30, 35].map((v) => choice("diameter", v, v + " " + tr("см"), v === 30)).join("")}</div>
 <h4>${tr("Тесто")}</h4><div class="pick">${choice("dough", 0, tr("Классическое"), true)}${choice("dough", 1, tr("Тонкое"))}</div>
 <h4>${tr("Бортик")}</h4><div class="pick">${choice("crust", 0, tr("Обычный"), true)}${choice("crust", 1, tr("Сырный") + " +4 " + c.currency)}</div>
 <h4>${lang==="ru"?"Дополнительные ингредиенты":tr("Добавить")}</h4><div class="addons">${toppings()
   .map(
     ([title, cost], j) =>
       `<label><input type="checkbox" name="plus" value="${1 << j}">${esc(tr(title))} +${money(cost)}</label>`,
   )
   .join("")}</div>
 <details id="removeBox"><summary>${tr("Убрать ингредиенты")}</summary>${composition(
   i,
 )
   .map(
     (title, j) =>
       `<label><input type="checkbox" name="minus" value="${1 << j}"> ${esc(title)}</label>`,
   )
   .join("")}</details>`
     : ""
 }
 <div class="purchase"><button type="button" id="less">−</button><b id="qty">1</b><button type="button" id="more">+</button><button class="red" id="buy"></button></div></form>`);
  const form = $("options");
  let qty = 1,
    code;
  function refresh(delta = 0) {
    const data = new FormData(form),
      mask = (n) => data.getAll(n).reduce((a, b) => a | Number(b), 0);
    const half = Number(data.get("half"));
    if (pizza) {
      $("removeBox").hidden = !!half;
      $("halfPhoto").hidden = $("halfText").hidden = !half;
      if (half) {
        $("halfPhoto").src = imageFor(item(half));
        $("halfText").textContent =
          tr(item(half).description) + " · " + tr("Добавки на обе половинки");
      }
    }
    code = pizza
      ? [
          id,
          data.get("diameter"),
          data.get("dough"),
          mask("plus"),
          half ? 0 : mask("minus"),
        ].join(":")
      : String(id);
    if (pizza && (half || +data.get("crust")))
      code += ":" + data.get("crust") + ":" + half;
    $("facts").innerHTML = facts(code);
    if (code === id + ":30:0:0:0") code = String(id);
    qty = Math.min(50, Math.max(1, qty + delta));
    $("qty").textContent = qty;
    $("buy").innerHTML =
      tr("В корзину") + " · " + money(qty * variant(code).price);
  }
  $("less").onclick = () => refresh(-1);
  $("more").onclick = () => refresh(1);
  form.onchange = () => refresh();
  form.onsubmit = (e) => {
    e.preventDefault();
    if ((cart[code] || 0) + qty > 50) return message("Максимум 50");
    add(code, qty);
    modal.close();
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      for (const el of [bag, $("dock")])
        el?.animate([{ scale: "1" }, { scale: "1.09" }, { scale: "1" }], {
          duration: 380,
        });
    message(tr("В корзине"));
  };
  refresh();
}
function theme() {
  document.body.classList.toggle("night");
  localStorage.night = document.body.classList.contains("night") ? "1" : "0";
}
function filterMenu() {
  refreshPicks();
  const text = $("findDish").value.trim().toLocaleLowerCase();
  let count = 0;
  for (const card of document.querySelectorAll("section article")) {
    card.hidden = !matchesDish(card, text);
    if (!card.hidden) count++;
  }
  $("nothing").hidden = !!count;
  if(!count&&lang==="ru")$("nothing").textContent=cat==="♡"&&!fav.length?"В избранном пока пусто. Нажмите на сердечко у блюда, чтобы сохранить его.":"Ничего не нашли. Попробуйте изменить запрос или сбросить фильтры.";
}
const lines = () => Object.keys(cart).map((k) => label(k) + " × " + cart[k]);
async function basket() {
  renderBasket(await api("rewards"));
}
function renderBasket(rewards, removed = null, draft = null, scroll = 0) {
  const previous = $("pay") ? Object.fromEntries(new FormData($("pay"))) : draft;
  const undo = removed
    ? `<div class="restoreLine"><span>${esc(label(removed.key))} × ${removed.qty}</span><button id="restoreItem">${tr("Вернуть")}</button></div>`
    : "";
  function bindRestore() {
    if (!removed) return;
    $("restoreItem").onclick = () => {
      add(removed.key, removed.qty);
      renderBasket(rewards, null, previous, scroll);
    };
  }
  if (!Object.keys(cart).length) {
    popup(`<h2>${tr("Корзина пуста")}</h2>${undo}<button class="red" id="emptyMenu">${tr("Меню")}</button>`);
    bindRestore();
    $("emptyMenu").onclick = () => { modal.close(); $("brandHome").click(); };
    return;
  }
  popup(
    `<h2 id="stepTitle" tabindex="-1"></h2>
     <progress id="stepMeter" max="3" value="1" aria-labelledby="stepTitle"></progress>
     <div id="cartStep">` + undo +
      Object.keys(cart)
        .map(
          (k) =>
            `<div class="row basketLine">
              <b>${esc(label(k))}<br>${money(variant(k).price * cart[k])}</b>
              <div class="quantity">
                <button aria-label="${tr("Меньше")} · ${esc(label(k))}">−</button>
                <span>${cart[k]}</span>
                <button aria-label="${tr("Больше")} · ${esc(label(k))}" ${cart[k]>=50?"disabled":""}>+</button>
              </div>
              <button class="removeLine" aria-label="${tr("Удалить")} · ${esc(label(k))}">${tr("Удалить")}</button>
            </div>`,
        )
        .join("") +
      `
 ${suggest()}<p id="subtotal"></p>
 <button class="red" id="continueOrder">${tr("Далее")} →</button></div>
 <form id="pay" hidden><div id="detailsStep">
 <select name="method" aria-label="${tr("Получение")}">${tableNo?`<option value="t">${tr("Столик")} №${tableNo}</option>`:""}${c.delivery ? `<option value="d">${tr("Доставка")}</option>` : ""}${c.pickup ? `<option value="p">${tr("Самовывоз")}</option>` : ""}</select>
 ${zonePicker()}<input name="address" placeholder="${tr("Улица, дом, квартира")}" maxlength="250">
 <input name="name" placeholder="${tr("Имя")}" required maxlength="80" value="${esc(tg?.initDataUnsafe?.user?.first_name)}">
 <input name="phone" aria-label="${tr("Телефон")}" type="tel" placeholder="${esc(c.phonePrefix)}…" required pattern="[+]?[0-9]{7,15}">
 <input name="comment" placeholder="${tr("Комментарий")}" maxlength="300">
 <input name="promo" placeholder="${tr("Промокод")}" maxlength="40">
 <label>${lang==="ru"?"Время заказа ("+esc(c.city)+"). Оставьте поле пустым, если хотите получить заказ как можно скорее.":tr("Предзаказ")+" · "+esc(tr(c.city))+" ("+tr("необязательно")+")"}<input name="slot" type="datetime-local"></label>
 <select name="payment" aria-label="${tr("Оплата")}"><option>${tr("Наличными")}</option><option>${tr("Картой при получении")}</option></select>
 </div><div id="reviewStep" hidden></div>
 <p id="summary"></p><div class="checkoutActions">
 <button type="button" id="stepBack">${tr("Назад")}</button>
 <button type="submit" class="red" id="stepNext"></button></div></form>`,
  );
  bindRestore();
  const keys = Object.keys(cart);
  modal.querySelectorAll(".basketLine").forEach((row, i) => {
    const key = keys[i];
    const [minus, plus, remove] = row.querySelectorAll("button");
    function change(delta) {
      const qty = cart[key];
      const offset = modal.scrollTop;
      add(key, delta);
      renderBasket(rewards, cart[key] ? removed : {key, qty}, previous, cart[key] ? offset : 0);
    }
    minus.onclick = () => change(-1);
    plus.onclick = () => change(1);
    remove.onclick = () => change(-cart[key]);
  });
  const f = $("pay");
  if (demo) {
    f.autocomplete = "off";
    for (const [field, value] of Object.entries({
      name: "Demo",
      phone: "000000000",
      address: "Via Karalis, 1",
    })) {
      f.elements[field].value = value;
      f.elements[field].readOnly = true;
    }
    const notice = document.createElement("p");
    notice.textContent = tr(
      "Тестовые контакты заполнены. Заказ остаётся в браузере.",
    );
    $("detailsStep").prepend(notice);
  }
  if (previous)
    for (const [name, v] of Object.entries(previous))
      f.elements.namedItem(name).value = v;
  function calc() {
    const delivery =
      f.method instanceof HTMLElement
        ? f.method.value === "d"
        : f.elements.namedItem("method").value === "d";
    if($("zones"))$("zones").hidden=!delivery;
    f.address.hidden = !delivery;
    f.address.required = delivery;
    let sum = Object.keys(cart).reduce(
      (a, k) => a + cart[k] * variant(k).price,
      0,
    );
    let fee = delivery && sum < c.free ? areaPrice() : 0,
      promo = f.promo.value.trim().toUpperCase();
    const rate=Math.max(rewards.discount,promo && promo===c.promo.toUpperCase()?c.percent:0);
    const saving=Math.max(sum*rate,comboBase()*10);
    const expected=(sum*100-saving)/100+fee;
    $("subtotal").textContent = tr("Стоимость блюд") + " · " + money(sum);
    $("summary").innerHTML =
      (saving?tr("Лучшая скидка")+" −"+money(saving/100)+"<br>":"")+
      (fee?tr("До бесплатной доставки")+" · "+money(c.free-sum)+"<br>":"")+
      rewardLabel(rewards) +
      "<br>" +
      (delivery ? tr("Доставка")+" "+money(fee) : f.elements.namedItem("method").selectedOptions[0].textContent) +
      " · <b>" +
      tr("Итого") +
      " " +
      money(expected) +
      "</b>";
    return { delivery, promo, expected, sum };
  }
  let step = 1;
  const next = $("stepNext"), back = $("stepBack");
  const method = f.elements.namedItem("method");
  const submitLabel = tr(demo ? "Создать тестовый заказ" : "Подтвердить заказ");
  function showStep(n) {
    step = n;
    $("err").textContent = "";
    $("stepTitle").textContent = n + " / 3 · " + tr(["Корзина", "Получение", "Проверка заказа"][n-1]);
    $("stepMeter").value = n;
    $("cartStep").hidden = n !== 1;
    f.hidden = n === 1;
    $("detailsStep").hidden = n !== 2;
    $("reviewStep").hidden = n !== 3;
    next.textContent = n === 3 ? submitLabel : tr("Проверить заказ");
    modal.scrollTop = n === 1 ? scroll : 0;
    $("stepTitle").focus({preventScroll:true});
  }
  function review(delivery) {
    const fields = [
      method.selectedOptions[0].textContent,
      delivery && demo && tr("Зона") + " " + zones[area],
      delivery && f.address.value,
      f.elements.namedItem("name").value + " · " + f.phone.value,
      f.slot.value.replace("T"," "),
      f.payment.value,
      f.comment.value && tr("Комментарий") + " · " + f.comment.value,
      f.promo.value && tr("Промокод") + " · " + f.promo.value,
    ];
    $("reviewStep").innerHTML = Object.keys(cart).map(k =>
      `<div class="reviewLine"><span>${esc(label(k))} × ${cart[k]}</span><b>${money(variant(k).price * cart[k])}</b></div>`
    ).join("") + "<p>" + fields.filter(Boolean).map(v => esc(v)).join("<br>") + "</p>";
  }
  bindZones(calc);
  f.oninput = calc;
  calc();
  showStep(1);
  $("continueOrder").onclick = () => {
    scroll = modal.scrollTop;
    showStep(2);
  };
  back.onclick = () => showStep(step-1);
  f.onsubmit = async (e) => {
    e.preventDefault();
    if (step === 1 || next.disabled) return;
    const { delivery, promo, expected, sum } = calc();
    if (promo && promo !== c.promo.toUpperCase())
      return message(tr("Проверьте промокод"));
    if (delivery && sum < c.minimum)
      return message(tr("Минимум") + " " + money(c.minimum));
    if (step === 2) {
      review(delivery);
      showStep(3);
      return;
    }
    next.disabled = back.disabled = true;
    const receipt = $("reviewStep").innerHTML;
    // Retain only the attempt ID across reloads if the response is lost.
    const submittedRequest = request;
    try {
      const attempt = demo ? request : sessionStorage.pendingOrder || request;
      if (!demo) sessionStorage.pendingOrder = attempt;
      const id = await api("orders", {
        ...Object.fromEntries(new FormData(f)),
        ...(demo?{tableNo:f.elements.namedItem("method").value==="t"?tableNo:0,area:delivery?area:null}:{}),
        cart,
        request: attempt,
        delivery,
        promo,
        expected,
        card: f.payment.selectedIndex === 1,
      });
      if (!demo) delete sessionStorage.pendingOrder;
      if (request === submittedRequest) {
        cart = {};
        request = uid();
      }
      count();
      popup(
        `<div class="orderDone"><span aria-hidden="true">✓</span>
        <h2>${tr("Заказ №")}${esc(String(id))}</h2>
        <p>${demo ? tr("Сохранён только в этом браузере") : tr("Передан заведению")}</p>
        <strong>${tr("Итого")} · ${money(expected)}</strong>
        <details><summary>${tr("Проверка заказа")}</summary>${receipt}</details>
        <button class="red" onclick="orders()">${tr("Отследить заказ")}</button>
        ${demo ? `<button onclick="switchMode(true)">${tr("Открыть панель")}</button>` : ""}</div>`,
      );
    } catch (error) {
      if (!demo && (error instanceof TypeError || error instanceof SyntaxError)) {
        return message(tr("Не удалось подтвердить заказ. Проверьте историю или повторите отправку в этой вкладке."));
      }
      if (error.status !== 409) throw error;
      delete sessionStorage.pendingOrder;
      request = uid();
      popup(`<h2>${tr("Проверьте историю заказов")}</h2>
        <p>${tr("Предыдущий заказ уже принят. Изменения не отправлены. Корзина сохранена.")}</p>
        <button class="red" onclick="orders()">${tr("Мои заказы")}</button>`);
    } finally {
      next.disabled = back.disabled = false;
    }
  };
}
async function update(n, s) {
  await api("orders/" + n + "/" + s, {});
  orders();
}
async function orders(background=false) {
  const previousView=$("tracking");
  if (staff) return refreshStaff();
  const list = await api("orders");
  let html = `<h2 id="tracking">${tr("Заказы")}</h2><small id="checkedAt"></small> <button onclick="orders()">${tr("Обновить")}</button>`;

  html += "<p>" + rewardLabel(await api("rewards")) + "</p>";
  for (const o of list) {
    const next = o.status === 3 && !o.delivery ? 5 : o.status + 1;
    const actions =
      staff && o.status < 5
        ? [next, ...(o.status < 3 ? [6] : [])]
        : o.status === 0
          ? [6]
          : [];
    html += `<hr><b>№${o.id} · ${tr(states[o.status])} · ${formatAmount(o.total)} ${esc(o.currency)}</b>${trail(o)}<p>${esc(lang==="ru"?new Date(o.created.replace(" ","T")+"Z").toLocaleString("ru-RU",{timeZone:c.timezone,dateStyle:"medium",timeStyle:"short"}):o.created)}</p>${esc(o.lines.join(", "))}<p>${esc(methodText(o))} · ${esc(o.slot?.replace("T"," ") || tr("Как можно скорее"))} · ${o.card ? tr("Карта") : tr("Наличные")}</p>${esc(o.name + " " + o.phone + " " + o.comment)}<div class="row">${actions.map((s) => `<button onclick="update(${o.id},${s})">${s === 6 ? tr("Отменить") : states[s]}</button>`).join("")}${staff ? "" : `<button id="repeat${o.id}">${tr("Повторить")}</button>`}</div>`;
    if (o.review)
      html +=
        "<p>★ " + o.review.rating + " / 5 · " + esc(o.review.text) + "</p>";
    else if (!staff && o.status === 5)
      html += `<button onclick="review(${o.id})">${tr("Оценить заказ")}</button>`;
  }
  if (staff) root.innerHTML = html;
  else {
    if(background&&(!modal.open||!previousView||previousView!==$("tracking")))return;
    const checked = tr("Обновлено")+" · "+new Date().toLocaleTimeString(lang);
    if(background && previousView.lastContent === html){
      $("checkedAt").textContent = checked;
      $("err").textContent = "";
      return;
    }
    const scroll=modal.scrollTop;
    popup(html + (list.length ? "" : `<p>${tr("Пока нет заказов")}</p>`));
    $("tracking").lastContent = html;
    $("checkedAt").textContent = checked;
    if(background)modal.scrollTop=scroll;
    for (const o of list)
      $("repeat" + o.id).onclick = () => {
        if (Object.keys(o.cart).some((k) => !available(k)))
          return message(tr("Товар больше недоступен"));
        const merged = mergeOrder(cart, o.cart);
        if (!merged) return message(tr("До 50 порций одного блюда"));
        cart = merged;
        request = uid();
        count();
        basket();
      };
  }
}
async function openSettings() {
  c = await ownerProfile();
  settings();
}
function settings() {
  const labels = {
    name: "Заведение",
    city: "Город",
    address: "Адрес",
    headline: "Заголовок",
    subtitle: "Вторая строка",
    currency: "Валюта",
    timezone: "Часовой пояс",
    open: "Открытие",
    close: "Закрытие",
    fee: "Доставка",
    free: "Бесплатно от",
    minimum: "Минимум для доставки",
    promo: "Промокод",
    percent: "Скидка, %",
    pickup: "Самовывоз",
    delivery: "Доставка",
    extra: "Добавка",
    surcharge: "Доплата",
    category: "Категория",
    description: "Описание",
    price: "Цена",
    hidden: "Скрыть",
  };
  function fields(obj, prefix) {
    return Object.keys(obj)
      .filter((k) => Object.hasOwn(labels, k))
      .map((k) => {
        const v = obj[k],
          type =
            typeof v === "boolean"
              ? "checkbox"
              : typeof v === "number"
                ? "number"
                : "text";
        return `<label>${labels[k]} <input id="${prefix + k}" type="${type}" value="${esc(v)}" ${v === true ? "checked" : ""}></label>`;
      })
      .join("");
  }
  popup(
    "<h2>Настройки</h2><details><summary>Заведение и доставка</summary>" +
      fields(c, "base") +
      "</details><hr>" +
      c.items
        .map(
          (i) =>
            `<details><summary>${esc(i.name)} · ${money(i.price)}</summary>${fields({ hidden: false, ...i }, i.id)}</details>`,
        )
        .join("") +
      '<hr><button onclick="save()">Сохранить</button> <button onclick="newItem()">Новый товар</button>',
  );
}
function newItem() {
  c.items.push({
    id: Math.max(0, ...c.items.map((i) => i.id)) + 1,
    name: "Новый товар",
    price: 1,
    category: "Пицца",
    description: "",
    hidden: true,
  });
  settings();
}
async function save() {
  const copy = structuredClone(c);
  function read(obj, prefix) {
    for (const k of Object.keys(obj)) {
      const input = $(prefix + k);
      if (input)
        obj[k] =
          input.type === "checkbox"
            ? input.checked
            : input.type === "number"
              ? Number(input.value)
              : input.value;
    }
  }
  read(copy, "base");
  for (const i of copy.items) {
    i.hidden = false;
    read(i, i.id);
  }
  c = await api("menu", copy, "PUT");
  paintBrand(c);
  modal.close();
  message("Сохранено");
}
async function start() {
  c = { ...defaults, ...(await api("menu")) };
  if (
    !staff &&
    !localStorage.language &&
    !tg?.initDataUnsafe?.user?.language_code
  )
    lang = c.language;
  paintBrand(c);
  const home=$("brandHome");
  home.setAttribute("aria-label",c.name+" · "+tr("Меню"));
  if(staff){
    const target=new URL(location.href);
    target.hash="menu";
    if(!demo)target.pathname="/";
    home.href=target.href;
    if(demo)home.onclick=e=>{
      e.preventDefault();
      location.hash="menu";
      location.reload();
    };
  }else{
    home.onclick=e=>{e.preventDefault();openMenu()};
  }
  if (!staff) {
    document.documentElement.lang = lang;
    document.querySelector("header button").textContent = tr("Заказы");
    const select = document.createElement("select");
    select.className = "language";
    select.setAttribute("aria-label", "Language");
    for (const code of languages)
      select.add(new Option(code.toUpperCase(), code));
    select.value = lang;
    select.onchange = () => {
      localStorage.language = select.value;
      location.reload();
    };
    document.querySelector("header").after(select);
    select.insertAdjacentHTML(
      "afterend",
      '<button id="theme" aria-label="Theme" onclick="theme()">◐</button>',
    );
    if (localStorage.night === "1") document.body.classList.add("night");
    root.insertAdjacentHTML(
      "afterend",
      '<button id="dock" class="red" hidden onclick="basket()"></button>',
    );
  }
  if (staff) {
    if (!demo) {
      let lastActive = Date.now();
      for (const event of ["keydown", "pointerdown", "wheel"])
        document.addEventListener(event, () => (lastActive = Date.now()), {
          passive: true,
        });
      setInterval(() => {
        if (key && Date.now() - lastActive >= 15 * 60 * 1000) location.reload();
      }, 15000);
      window.addEventListener("pageshow", (event) => {
        if (event.persisted) location.reload();
      });
    }
    bag.hidden = true;
    document.querySelector("header button").hidden = true;
    document.body.classList.add("management");
    if (localStorage.night === "1") document.body.classList.add("night");
    document
      .querySelector("header")
      .insertAdjacentHTML(
        "beforeend",
        '<button id="theme" aria-label="Theme" onclick="theme()">◐</button>',
      );
    if (demo) return orders();
    root.innerHTML =
      '<h2>Управление</h2><input id="pass" type="password" autocomplete="off" placeholder="Личный ключ"><button onclick="login()">Войти</button>';
  } else {
    for (const k of Object.keys(cart)) if (!available(k)) delete cart[k];
    shop();
    const toolbar=document.createElement("div");
    toolbar.className="storeTools";
    root.before(toolbar);
    if(demo)toolbar.innerHTML=`<span class="versionLabel">${lang==="ru"?"Демо":"Demo"} · v14.8</span><div class="demo"><button onclick="switchMode(true)">${tr("Управление")}</button></div>`;
    const language=document.querySelector(".language");
    toolbar.append($("theme"),language);
    if(location.hash==="#menu"){
      history.replaceState(null,"",location.pathname+location.search);
      requestAnimationFrame(()=>openMenu());
    }
    if(lang==="ru"){
      language.setAttribute("aria-label","Язык меню");
      $("theme").setAttribute("aria-label","Сменить тему");
    }
  }
}

function switchMode(admin) {
  location.hash = admin ? "admin" : "";
  location.reload();
}
function rewardLabel(r) {
  const goal=r.count<3?3:10;
  if(lang==="ru"){
    const n=goal-r.count;
    const left=n===1?"остался 1 заказ":n<5?"осталось "+n+" заказа":"осталось "+n+" заказов";
    const current=r.discount?"Ваша постоянная скидка — "+r.discount+"%. ":"";
    return `<span class="loyal">${current}${n>0?"До скидки "+(goal===3?5:10)+"% "+left+".":""}${n>0?`<progress aria-label="Выполнено заказов" max="${goal}" value="${r.count}"></progress>`:""}</span>`;
  }
  return `<span class="loyal">${tr("Моя скидка")} · ${r.discount}% · ${tr("Выполнено")} ${r.count}${r.count<10?"/"+goal+" → "+(goal===3?5:10)+"%":""}<progress aria-label="${tr("Выполнено")}" max="${goal}" value="${Math.min(goal,r.count)}"></progress></span>`;
}
function review(n) {
  popup(
    "<h2>" +
      tr("Заказ №") +
      n +
      `</h2><label>${tr("Оценка")}<select id="stars">` +
      [5, 4, 3, 2, 1].map((x) => "<option>" + x + "</option>").join("") +
      `</select></label><textarea maxlength="500" id="note" placeholder="${tr("Как всё прошло?")}" style="height:130px"></textarea><button class="red" id="publish">${tr("Отправить отзыв")}</button>`,
  );
  $("publish").onclick = async () => {
    await api("orders/" + n + "/feedback/new", {
      rating: +$("stars").value,
      text: $("note").value,
    });
    await orders();
  };
}
let book,
  stockPage = "stock";
function costPlan(cart, b) {
  const usage = Object.create(null);
  for (const [key, qty] of Object.entries(cart)) {
    const i = item(key),
      baseRecipe = b.recipes[i.id];
    let recipe = baseRecipe;
    if (!recipe) return { cost: null };
    const [
      ,
      size = 30,
      thin = 0,
      add = key.endsWith("+") ? 1 : 0,
      omit = 0,
      crust = 0,
      second = 0,
    ] = key.split(":");
    const scale = { 25: 70, 30: 100, 35: 135 }[size];
    const excluded = i.description
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter((_, j) => omit & (1 << j));
    const use = (name, g) =>
      (usage[name] =
        (usage[name] || 0) + qty * Math.floor((g * scale + 50) / 100));
    if (+second) {
      const other = b.recipes[second];
      if (!other) return { cost: null };
      recipe = Object.fromEntries(
        Object.keys({ ...recipe, ...other }).map((n) => [
          n,
          Math.ceil(((recipe[n] || 0) + (other[n] || 0)) / 2),
        ]),
      );
    }
    if (+crust) {
      if (!b.stock["Моцарелла"]) return { cost: null };
      use("Моцарелла", 60);
    }
    for (const [name, g] of Object.entries(recipe)) {
      if (!excluded.includes(name.toLowerCase()))
        use(name, +thin && name === "Тесто" ? Math.round(0.8 * g) : g);
    }
    const extra = c.extra.trim().toLowerCase();
    const extras = [
      extra.charAt(0).toUpperCase() + extra.slice(1),
      "Грибы",
      "Маслины",
      "Руккола",
    ];
    for (let j = 0; j < 4; j++)
      if (add & (1 << j)) {
        if (!b.stock[extras[j]]) return { cost: null };
        use(extras[j], [40, 35, 25, 15][j]);
      }
  }
  const cents = Object.entries(usage).reduce(
    (sum, [name, g]) => sum + Math.round(b.stock[name].price * 100) * g,
    0,
  );
  return { usage, cost: Math.round(cents / 1000) / 100 };
}
function localPantry(cmd, list) {
  const b =
    JSON.parse(localStorage.pantry8 || "null") ||
    structuredClone(window.pantrySeed);
  if (cmd) {
    if (cmd.rev !== b.rev) throw Error("Обновите склад");
    if (cmd.action === "stock") {
      const { name, price, low, delta, reason } = cmd;
      b.stock[name] = { qty: (b.stock[name]?.qty || 0) + delta, low, price };
      b.moves.push({
        at: new Date().toISOString(),
        label: reason,
        delta: { [name]: delta },
      });
    }
    if (cmd.action === "recipe") b.recipes[cmd.code] = cmd.recipe;
    if (cmd.action === "expense")
      b.expenses.push({ ...cmd, currency: c.currency });
    if (cmd.action === "void") b.expenses[cmd.index].void = true;
    b.rev++;
    localStorage.pantry8 = JSON.stringify(b);
  }
  for (const o of [...list].reverse())
    if (o.status === 5 && o.usage) {
      const delta = {};
      for (const [name, g] of Object.entries(o.usage)) {
        if (b.stock[name]) b.stock[name].qty -= g;
        delta[name] = -g;
      }
      b.moves.push({
        at: o.postedAt || o.created.replace(" ", "T") + "Z",
        label: "Заказ №" + o.id,
        delta,
      });
    }
  return b;
}
async function saveBook(cmd) {
  const button = $("submitBook");
  if (button) button.disabled = true;
  try {
    book = await api("pantry", { ...cmd, rev: book.rev });
    modal.close();
    await orders();
  } finally {
    if (button) button.disabled = false;
  }
}
const amountText = (g) =>
  Math.abs(g) >= 1000 ? (g / 1000).toLocaleString("ru") + " кг" : g + " г";
function inventory() {
  const entries = Object.entries(book.stock).sort(
    ([a, x], [b, y]) =>
      Number(y.qty <= y.low) - Number(x.qty <= x.low) ||
      a.localeCompare(b, "ru"),
  );
  const low = entries.filter(([, s]) => s.qty <= s.low).length;
  const tabs = [
    ["stock", "Остатки"],
    ["recipes", "Рецептуры"],
    ["moves", "Движение"],
    ["expenses", "Расходы"],
  ];
  $("view").innerHTML =
    `<h2>Склад и расходы</h2><nav>${tabs.map(([k, label]) => `<button class="${stockPage === k ? "on" : ""}" onclick="stockPage='${k}';inventory()">${label}</button>`).join("")}</nav><div id="ledger"></div>`;
  const out = $("ledger");
  if (stockPage === "stock") {
    out.innerHTML = `<div class="stats"><article>В наличии на сумму<h3>${money(entries.reduce((a, [, s]) => a + (Math.max(s.qty, 0) * s.price) / 1000, 0))}</h3></article><article>Пополнить<h3>${low} из ${entries.length}</h3></article></div>
  <p>${demo ? "Демонстрационные остатки и цены. " : ""}Отрицательный остаток означает, что нужно сверить приход и расход.</p>
  <div class="tools"><input type="search" id="stockTerm" placeholder="Найти ингредиент"><button class="red" id="newStock">+ Ингредиент</button></div>
  <label><input id="onlyLow" type="checkbox"> Только ниже порога или на нём</label><div id="ingredients"></div>`;
    function show() {
      $("ingredients").innerHTML =
        entries
          .map(([name, s], i) => {
            const alert = s.qty <= s.low;
            if (
              ($("onlyLow").checked && !alert) ||
              !name
                .toLowerCase()
                .includes($("stockTerm").value.toLowerCase().trim())
            )
              return "";
            return `<div class="stockrow"><div><b>${esc(name)}</b><p>${money(s.price)}/кг · порог ${amountText(s.low)}</p></div><b class="${alert ? "warn" : ""}">${amountText(s.qty)}</b><button data-stock="${i}">Изменить</button></div>`;
          })
          .join("") || "<p>Ничего не найдено</p>";
      out
        .querySelectorAll("[data-stock]")
        .forEach(
          (el) => (el.onclick = () => stockEdit(...entries[+el.dataset.stock])),
        );
    }
    $("newStock").onclick = () => stockEdit();
    $("stockTerm").oninput = $("onlyLow").onchange = show;
    show();
  } else if (stockPage === "recipes") {
    out.innerHTML =
      "<p>Базовая порция, для пиццы — 30 см. Цена продажи указана без скидки.</p>" +
      c.items
        .map((i) => {
          const { cost } = costPlan({ [i.id]: 1 }, book);
          return `<div class="stockrow"><div><b>${esc(i.name)}</b><p>Цена ${money(i.price)}</p></div><div>${cost == null ? "Нет рецепта" : money(cost)}<p>${cost == null ? "" : Math.round((100 * cost) / i.price) + "% цены"}</p></div><button onclick="recipeEdit(${i.id})">Рецепт</button></div>`;
        })
        .join("");
  } else if (stockPage === "moves") {
    out.innerHTML =
      "<p>Последние 100 операций. Знак минус означает списание.</p>" +
      (book.moves
        .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
        .slice(-100)
        .reverse()
        .map(
          (m) =>
            `<div class="stockrow"><div><b>${esc(m.label)}</b><p>${new Date(m.at).toLocaleString("ru", { timeZone: c.timezone })}</p><p>${Object.entries(
              m.delta,
            )
              .map(
                ([k, g]) => esc(k) + " " + (g > 0 ? "+" : "") + amountText(g),
              )
              .join(" · ")}</p></div></div>`,
        )
        .join("") || "<p>Операций пока нет</p>");
  } else {
    out.innerHTML =
      `<button class="red" onclick="expenseEdit()">+ Добавить расход</button><p>Например, аренда, зарплата или доставка. Закупки ингредиентов уже учитываются по рецептам при продаже.</p>` +
      book.expenses
        .map(
          (e, j) =>
            `<div class="stockrow"><div><b>${esc(e.label)}</b><p>${esc(e.date)}</p></div><b>${e.amount} ${esc(e.currency)}</b>${e.void ? "Отменён" : `<button onclick="if(confirm('Отменить расход?'))saveBook({action:'void',index:${j}})">Отменить</button>`}</div>`,
        )
        .reverse()
        .join("");
  }
}
function stockEdit(name = "", s = { qty: 0, price: 0, low: 0 }) {
  popup(`<h2>${esc(name) || "Новый ингредиент"}</h2><form id="editBook">${name ? "<p>Остаток " + amountText(s.qty) + "</p>" : '<input id="ingredientName" required maxlength="80" placeholder="Название">'}
 <label>Приход (+) или списание (−), г<input type="number" id="delta" required min="-10000000" max="10000000" value="0"></label>
 <label>Цена за килограмм, ${esc(c.currency)}<input type="number" id="priceKg" step=".01" min=".01" required value="${s.price}"></label>
 <label>Порог пополнения, г<input type="number" id="lowQty" required min="0" value="${s.low}"></label>
 <label>Основание<input id="reason" maxlength="80" required value="Инвентаризация"></label>
 <button id="submitBook" class="red">Сохранить</button></form>`);
  $("editBook").onsubmit = (e) => {
    e.preventDefault();
    const n = name || $("ingredientName").value.trim();
    if (
      !n ||
      (!name &&
        (n in Object.prototype ||
          Object.keys(book.stock).some(
            (v) => v.toLowerCase() === n.toLowerCase(),
          )))
    )
      return message("Проверьте название или выберите существующий ингредиент");
    saveBook({
      action: "stock",
      name: n,
      price: +$("priceKg").value,
      delta: +$("delta").value,
      low: +$("lowQty").value,
      reason: $("reason").value.trim() || "Инвентаризация",
    });
  };
}
function recipeEdit(code) {
  const names = Object.keys(book.stock).sort((a, b) =>
    a.localeCompare(b, "ru"),
  );
  popup(
    `<h2>${esc(item(code).name)}</h2><p>Вес на порцию в граммах. Для исключения ингредиента из пиццы его название должно совпадать с описанием.</p><form id="editBook"><div id="parts"></div><button type="button" id="newPart">+ Строка</button><h3 id="unitCost"></h3><button id="submitBook" class="red">Сохранить</button></form>`,
  );
  function read() {
    const recipe = Object.create(null);
    for (const line of $("parts").children) {
      const name = line.querySelector("select").value;
      recipe[name] =
        (recipe[name] || 0) + Number(line.querySelector("input").value);
    }
    $("unitCost").innerHTML = money(
      Object.entries(recipe).reduce(
        (v, [k, g]) => v + (g * book.stock[k].price) / 1000,
        0,
      ),
    );
    return recipe;
  }
  function line(name, g) {
    const div = document.createElement("div");
    div.className = "recipeRow";
    div.innerHTML = `<select>${names.map((v) => `<option ${v === name ? "selected" : ""}>${esc(v)}</option>`).join("")}</select><input type="number" min="1" max="10000000" required value="${g}"><button type="button">×</button>`;
    div.querySelector("button").onclick = () => {
      div.remove();
      read();
    };
    $("parts").append(div);
    read();
  }
  Object.entries(book.recipes[code] || {}).forEach(([name, g]) =>
    line(name, g),
  );
  $("newPart").onclick = () => line(names[0], 10);
  $("editBook").oninput = read;
  $("editBook").onsubmit = (e) => {
    e.preventDefault();
    const recipe = read();
    if (!Object.keys(recipe).length)
      return message("Добавьте хотя бы один ингредиент");
    saveBook({ action: "recipe", code, recipe });
  };
}
function expenseEdit() {
  popup(
    `<h2>Новый расход</h2><form id="editBook"><label>Дата<input type="date" id="spentOn" value="${localDay(new Date())}" required></label><label>Статья<input id="expenseLabel" maxlength="80" required placeholder="Аренда"></label><label>Сумма, ${esc(c.currency)}<input id="expenseAmount" type="number" min=".01" step=".01" required></label><button id="submitBook" class="red">Сохранить</button></form>`,
  );
  $("editBook").onsubmit = (e) => {
    e.preventDefault();
    const label = $("expenseLabel").value.trim();
    if (!label) return message("Укажите статью");
    saveBook({
      action: "expense",
      date: $("spentOn").value,
      label,
      amount: +$("expenseAmount").value,
    });
  };
}

function samples() {
  const list = JSON.parse(localStorage.demoOrders || "[]").filter(
    (o) => !o.sample,
  );
  const items = c.items.filter((i) => !i.hidden);
  if (!items.length) return message("Добавьте товар");
  let id = Math.max(0, ...list.map((o) => o.id));
  for (let j = 0; j < 17; j++) {
    const i = items[j % items.length],
      qty = 1 + (j % 3);
    list.unshift({
      sample: true,
      ...costPlan({ [i.id]: qty }, localPantry(null, [])),
      id: ++id,
      name: ["София", "Маттео", "Лео", "Анна", "Марта"][j % 5],
      phone: "00000000" + (1 + (j % 5)),
      card: j % 3 === 0,
      fee: j % 2 ? c.fee : 0,
      comment: "",
      address: "Демо",
      delivery: j % 2,
      created: new Date(Date.now() - (j % 7) * 86400000)
        .toISOString()
        .slice(0, 19)
        .replace("T", " "),
      lines: [i.name + " × " + qty],
      total: i.price * qty + (j % 2 ? c.fee : 0),
      currency: c.currency,
      status: j === 16 ? 0 : j === 15 ? 3 : j === 13 ? 4 : j === 12 ? 6 : 5,
      courier: j === 13 ? 1 : 0,
      review:
        j >= 12 || j % 4 ? null : { rating: j % 3 ? 5 : 4, text: "Демоотзыв" },
    });
  }
  localStorage.demoOrders = JSON.stringify(list);
  orders();
}
const localDay = (date) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: c.timezone }).format(date);
const dateOf = (o) => localDay(new Date(o.created.replace(" ", "T") + "Z"));
const shiftDay = (day, n) =>
  new Date(Date.parse(day + "T12:00Z") + n * 86400000)
    .toISOString()
    .slice(0, 10);
let rangeStart = "",
  rangeEnd = "",
  drivers = [],
  snapshot = "",
  generation = 0;
const sumOf = (rows, field = "total") =>
  rows.reduce((v, o) => v + Math.round((o[field] || 0) * 100), 0) / 100;
function finance(rows) {
  const today = localDay(new Date());
  rangeEnd ||= today;
  rangeStart ||= shiftDay(today, -6);
  $("view").innerHTML =
    `<h2>Продажи</h2><div class="range"><label>С<input type="date" id="since" value="${rangeStart}"></label><label>По<input type="date" id="until" value="${rangeEnd}"></label><button id="apply">Показать</button><button id="week">7 дней</button><button id="month">30 дней</button><button id="exportSales">CSV ↓</button></div><div id="report"></div>`;
  function apply(span) {
    const end = span ? today : $("until").value,
      start = span ? shiftDay(today, 1 - span) : $("since").value;
    if (!start || !end || end < start || shiftDay(start, 365) < end)
      return message("Выберите период от 1 до 366 дней");
    rangeStart = start;
    rangeEnd = end;
    finance(rows);
  }
  $("apply").onclick = () => apply();
  $("week").onclick = () => apply(7);
  $("month").onclick = () => apply(30);
  const period = rows.filter(
    (o) =>
      o.currency === c.currency &&
      dateOf(o) >= rangeStart &&
      dateOf(o) <= rangeEnd,
  );
  const done = period.filter((o) => o.status === 5);
  const groups = {};
  for (let day = rangeStart; day <= rangeEnd; day = shiftDay(day, 1))
    groups[day] = [];
  for (const o of done) groups[dateOf(o)].push(o);
  const expenses = book.expenses.filter(
    (e) =>
      !e.void &&
      e.currency === c.currency &&
      e.date >= rangeStart &&
      e.date <= rangeEnd,
  );
  function profit(set, expenses) {
    const spent = sumOf(expenses, "amount");
    if (set.some((o) => o.cost == null)) return ["", spent, ""];
    const cost = sumOf(set, "cost");
    return [cost, spent, Number((sumOf(set) - cost - spent).toFixed(2))];
  }
  const [cost, spent, net] = profit(done, expenses);
  const buckets = Object.entries(groups).map(([day, orders]) => [
    day,
    orders.length,
    sumOf(orders),
    sumOf(orders.filter((o) => o.card)),
    sumOf(orders.filter((o) => !o.card)),
    sumOf(orders, "fee"),
    ...profit(
      orders,
      expenses.filter((e) => e.date === day),
    ),
  ]);
  $("exportSales").onclick = () => {
    const csv = [
      [
        "Дата",
        "Выполнено",
        "Выручка",
        "Карта",
        "Наличные",
        "В том числе доставка",
        "Себестоимость",
        "Прочие расходы",
        "Расчётная прибыль",
      ],
      ...buckets,
    ]
      .map((r) => r.join(";"))
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
    );
    a.download = "Karalis-" + rangeStart + "-" + rangeEnd + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const fees = sumOf(done, "fee");
  const split = [
    ["Карта", money(sumOf(done.filter((o) => o.card)))],
    ["Наличные", money(sumOf(done.filter((o) => !o.card)))],
    ["В т. ч. доставка", money(fees)],
    ["Отменено", period.filter((o) => o.status === 6).length],
  ];
  $("report").innerHTML =
    `<div class="stats profit"><article>Расчётная прибыль<h3>${net === "" ? "—" : money(net)}</h3></article><article>Себестоимость<h3>${cost === "" ? "—" : money(cost)}</h3></article><article>Прочие расходы<h3>${money(spent)}</h3></article></div><p>${net === "" ? "Есть заказы без данных о себестоимости. Прибыль за период не рассчитана." : "Выручка минус ингредиенты и внесённые расходы. Неучтённые расходы и налоги не вычитаются."}</p>` +
    dashboard(period, groups) +
    `<div class="stats">${split.map(([k, v]) => `<article>${k}<h3>${v}</h3></article>`).join("")}</div><p>По дате создания заказа · ${esc(c.timezone)}. Способ оплаты указан покупателем. Оплаты с банком не сверяются.</p>`;
}
function customers(rows) {
  const clients = new Map();
  for (const o of rows) {
    const id = o.phone?.replace(/\D/g, "") || "id-" + o.id;
    if (!clients.has(id)) clients.set(id, []);
    clients.get(id).push(o);
  }
  const records = [...clients.values()].map((orders) => {
    const done = orders.filter(
      (o) => o.status === 5 && o.currency === c.currency,
    );
    return { orders, person: orders[0], done, total: sumOf(done) };
  });
  $("view").innerHTML =
    `<h2>Клиенты · ${records.length}</h2><p>Группировка по телефону · сумма выполненных заказов в ${esc(c.currency)}</p><div class="tools"><input id="findClient" placeholder="Имя или телефон"><select id="segment"><option>Все клиенты</option><option>Повторные покупки</option><option>От трёх покупок</option></select></div><div id="clients"></div>`;
  function show() {
    const term = $("findClient").value.trim().toLowerCase(),
      min = [0, 2, 3][$("segment").selectedIndex];
    $("clients").innerHTML =
      records
        .map(({ orders, person, done, total }, i) => {
          if (
            done.length < min ||
            !orders.some((o) =>
              (o.name + " " + o.phone).toLowerCase().includes(term),
            )
          )
            return "";
          return `<article class="ticket"><div class="row"><h3>${esc(person.name)}</h3><b>${money(total)}</b></div><p>${esc(person.phone)} · Выполнено ${done.length}</p><p>Последний заказ · ${dateOf(person)}</p><button data-client="${i}">История · ${orders.length}</button></article>`;
        })
        .join("") || "<p>Клиенты не найдены</p>";
    document.querySelectorAll("[data-client]").forEach(
      (button) =>
        (button.onclick = () => {
          const r = records[button.dataset.client];
          popup(
            `<h2>${esc(r.person.name)}</h2><p>${esc(r.person.phone)}</p>` +
              r.orders
                .map(
                  (o) =>
                    `<hr><b>№${o.id} · ${states[o.status]} · ${formatAmount(o.total)} ${esc(o.currency)}</b><p>${dateOf(o)}</p>${esc(o.lines.join(", "))}`,
                )
                .join(""),
          );
        }),
    );
  }
  $("findClient").oninput = $("segment").onchange = show;
  show();
}
function dispatchPicker(o) {
  const name = drivers.find((d) => d.id === o.courier)?.name;
  return `<button class="dispatch" onclick="pickDriver(${o.id},${o.courier || 0})">${name ? "Курьер · " + esc(name) : "Назначить курьера"}</button>`;
}
function pickDriver(n, previous) {
  popup(
    `<h2>Доставка №${n}</h2>` +
      (drivers.length
        ? drivers
            .map(
              (d) =>
                `<div class="row"><b>${esc(d.name)}</b><button onclick="assignDriver(${n},${d.id},${previous})">${previous === d.id ? "Назначен" : "Выбрать"}</button></div>`,
            )
            .join("")
        : "<p>Владелец может добавить курьера в разделе «Сотрудники».</p>") +
      (previous
        ? `<button onclick="assignDriver(${n},0,${previous})">Снять назначение</button>`
        : ""),
  );
}
async function assignDriver(n, courier, previous) {
  await api("dispatch/" + n, { courier, previous }, "PUT");
  modal.close();
  await orders();
}
async function refreshStaff(auto = false) {
  const token = ++generation,
    tab = panelTab;
  const dispatch = ["owner", "operator"].includes(member.role);
  const archive = tab === "clients" || tab === "stats";
  const [list, people, inventoryData] = await Promise.all([
    tab === "stock" ? [] : api(archive ? "records" : "orders"),

    dispatch && !archive && tab !== "stock" ? api("couriers") : [],
    ["stock", "stats"].includes(tab) ? api("pantry") : null,
  ]);
  if (token !== generation || tab !== panelTab) return;
  if (
    auto &&
    (modal.open || document.activeElement?.matches("input,select,textarea"))
  )
    return;
  if (inventoryData) book = inventoryData;
  const current = JSON.stringify([tab, list, people]);
  if (!auto || snapshot !== current) {
    drivers = people;
    renderPanel(list);
    snapshot = current;
  }
  if ($("sync"))
    $("sync").textContent =
      (tab === "stock" ? "Склад · " : archive ? "Отчёт · " : "Авто · 10 с · ") +
      new Date().toLocaleTimeString("ru", { timeZone: c.timezone });
}
setInterval(async () => {
  if(!staff&&!document.hidden&&modal.open&&$("tracking")){
    try {await orders(true)}catch(e){if($("tracking"))message(e.message)}
    return;
  }
  if (
    !staff ||
    !$("sync") ||
    document.hidden ||
    modal.open ||
    !["queue", "delivery"].includes(panelTab)
  )
    return;
  try {
    await refreshStaff(true);
  } catch (e) {
    if ($("sync"))
      $("sync").textContent = "Не удалось обновить · повтор через 10 с";
  }
}, 10000);

function dashboard(list, groups) {
  const done = list.filter((o) => o.status === 5 && o.currency === c.currency);
  const sales = sumOf(done);
  const ratings = done.filter((o) => o.review);
  const date = new Intl.DateTimeFormat("sv-SE", { timeZone: c.timezone });
  const days = {};
  for (const d of Object.keys(groups)) days[d] = 0;
  const products = Object.create(null);
  for (const o of done) {
    const d = date.format(new Date(o.created.replace(" ", "T") + "Z"));
    if (d in days) days[d] += o.total;
    for (const line of o.lines) {
      const [variantName, q] = line.split(" × ");
      const name = variantName.split(/ (?:· |\()\d+ (?:см|cm|სმ)/)[0];
      products[name] = (products[name] || 0) + Number(q);
    }
  }
  const peak = Math.max(1, ...Object.values(days));
  const stats = [
    ["Выручка", money(sales)],
    ["Выполнено", done.length],
    ["Средний чек", money(sales / (done.length || 1))],
    [
      "Оценка",
      ratings.length
        ? (
            ratings.reduce((a, o) => a + o.review.rating, 0) / ratings.length
          ).toFixed(1) + " / 5"
        : "—",
    ],
  ];
  return ` <p>Выполненные заказы · ${esc(c.currency)}</p>
 <div class="stats">${stats.map(([name, v]) => `<article>${name}<h3>${v}</h3></article>`).join("")}</div>
 <div class="report"><h3>Продажи по дням</h3><p>По дате заказа · ${esc(c.city)}</p>
 ${Object.entries(days)
   .map(
     ([d, v]) =>
       `<div class="bar">${d.slice(8)}.${d.slice(5, 7)}<div><i style="width:${(100 * v) / peak}%"></i></div>${money(v)}</div>`,
   )
   .join("")}
 <hr><h3>Популярные товары</h3>${
   Object.entries(products)
     .sort((a, b) => b[1] - a[1])
     .slice(0, 5)
     .map(
       ([name, q]) =>
         `<div class="row">${esc(name)}<b style="text-align:right">${q} шт.</b></div>`,
     )
     .join("") || "Пока нет продаж"
 }</div>`;
}

let member = { role: "owner", name: "Владелец" },
  panelTab = "queue",
  queueFilter = "all",
  searchTerm = "";
const roleNames = {
  owner: "Владелец",
  operator: "Оператор",
  courier: "Курьер",
  kitchen: "Кухня",
};
async function login() {
  key = $("pass").value.trim();
  if (!key) return message("Введите ключ");
  member = await api("me");
  if (member.role === "owner") c = await ownerProfile();
  await orders();
}
function renderPanel(list) {
  const owner = member.role === "owner",
    kitchen = member.role === "kitchen";
  const active = list.filter((o) => o.status < 5);
  const tabs = [
    ["queue", panelTab === "queue" ? "Заказы · " + active.length : "Заказы"],
  ];
  const canDispatch = owner || member.role === "operator";
  if (canDispatch)
    tabs.push([
      "delivery",
      ["queue", "delivery"].includes(panelTab)
        ? "Доставка · " + active.filter((o) => o.delivery).length
        : "Доставка",
    ]);
  if (owner)
    tabs.push(
      ["clients", "Клиенты"],
      ["stats", "Аналитика"],
      ["stock", "Склад и расходы"],
    );
  if (panelTab === "delivery") list = active.filter((o) => o.delivery);

  const controls = demo
    ? '<button onclick="switchMode(false)">В магазин</button><button onclick="samples()">Пример данных</button><button onclick="resetDemo()">Сбросить демо</button>'
    : '<button onclick="location.reload()">Выйти</button>';
  root.innerHTML = `<small>${owner ? esc(c.name) : esc(member.name)} · ${roleNames[member.role]}</small> <small id="sync"></small><div class="row"><h2>${kitchen ? "Кухня" : "Управление"}</h2><button onclick="orders()">Обновить</button></div>
 <nav>${tabs.map(([id, title]) => `<button class="${panelTab === id ? "on" : ""}" onclick="panelTab='${id}';searchTerm='';queueFilter='all';orders()">${title}</button>`).join("")}
 </nav><div class="actions">${demo&&owner?'<button onclick="qrMenu()">QR-меню</button>':""}${owner ? '<button class="launchBuilder" onclick="wizard()">Конструктор</button><button onclick="openSettings()">Меню и город</button>' : ""}
 ${owner && !demo ? '<button onclick="team()">Сотрудники</button><button onclick="audit()">Журнал</button>' : ""}${controls}</div><div id="view"></div>`;
  if (owner && panelTab === "stock") return inventory();
  if (owner && panelTab === "stats") return finance(list);
  if (owner && panelTab === "clients") return customers(list);
  $("view").innerHTML =
    `<div class="tools"><input id="query" placeholder="${kitchen ? "Номер или блюдо" : "Номер, блюдо, имя или телефон"}" value="${esc(searchTerm)}"><select id="filter"><option value="all">Все заказы</option><option value="active">В работе</option>${states.map((v, j) => `<option value="${j}">${v}</option>`).join("")}</select></div><div id="tickets"></div>`;
  $("filter").value = queueFilter;
  function refresh() {
    searchTerm = $("query").value;
    queueFilter = $("filter").value;
    const visible = list
      .filter(
        (o) =>
          (queueFilter === "all" ||
            (queueFilter === "active"
              ? o.status < 5
              : o.status === +queueFilter)) &&
          [o.id, o.name, o.phone, ...o.lines]
            .join(" ")
            .toLowerCase()
            .includes(searchTerm.trim().toLowerCase()),
      )
      .sort((a, b) => Number(a.status >= 5) - Number(b.status >= 5));
    $("tickets").innerHTML =
      visible
        .map((o) => {
          const next = o.status === 3 && !o.delivery ? 5 : o.status + 1;
          const date = new Date(
            o.created.replace(" ", "T") + "Z",
          ).toLocaleString("ru", {
            timeZone: c.timezone,
            dateStyle: "short",
            timeStyle: "short",
          });
          return `<article class="ticket"><div class="row"><h3>№${o.id}</h3><span class="badge status${o.status}">${states[o.status]}</span><small>${esc(date)}</small></div>
   ${kitchen&&o.tableNo?"<strong>"+esc(methodText(o))+"</strong><br>":""}<b>${o.lines.map(esc).join(" · ")}</b>
   ${kitchen ? "" : `<p>${esc(o.name)} · ${esc(o.phone)}</p><p>${o.delivery ? "Доставка · " + esc(methodText(o)) : esc(methodText(o))} · ${o.card ? "Карта" : "Наличные"} · <b>${formatAmount(o.total)} ${esc(o.currency)}</b></p>`}
   ${canDispatch && o.delivery && o.status < 5 ? dispatchPicker(o) : ""}
   ${o.slot ? "<b>К " + esc(o.slot.replace("T", " ")) + "</b>" : ""}
   ${o.comment ? "<p>" + esc(o.comment) + "</p>" : ""}
   ${o.review ? "<p>★ " + o.review.rating + " · " + esc(o.review.text) + "</p>" : ""}
   <div class="row">${o.status < 3 && !kitchen ? `<button onclick="cancelOrder(${o.id})">Отменить</button>` : ""}${o.status < 5 ? `<button class="red" onclick="update(${o.id},${next})">${["","Принять заказ","Начать готовить","Заказ готов","Передать курьеру","Завершить заказ"][next]}</button>` : ""}</div></article>`;
        })
        .join("") ||
      '<div class="empty"><h3>Нет заказов</h3><p>Попробуйте другой фильтр или обновите список.</p></div>';
  }
  $("query").oninput = $("filter").onchange = refresh;
  refresh();
}
function cancelOrder(id) {
  popup(
    `<h2>Отменить №${id}?</h2><p>Вернуть заказ в работу будет нельзя.</p><button onclick="modal.close()">Назад</button> <button class="red" onclick="modal.close();update(${id},6)">Подтверждаю</button>`,
  );
}
async function team() {
  const list = await api("team");
  popup(`<h2>Сотрудники</h2>${list.map((u) => `<div class="row">${esc(u.name)} · ${roleNames[u.role]}<button onclick="revoke(${u.id})">Отозвать</button></div>`).join("")}
 <hr><input id="employee" placeholder="Имя сотрудника" maxlength="60"><select id="position"><option value="operator">Оператор</option><option value="kitchen">Кухня</option><option value="courier">Курьер</option></select><p>Курьер видит свои готовые заказы и заказы в пути. Оператор видит историю и контакты. Кухня видит состав, время и комментарий к принятым заказам.</p><button onclick="hire()">Создать ключ</button>`);
}
async function hire() {
  const result = await api("team", {
    name: $("employee").value.trim(),
    role: $("position").value,
  });
  popup(
    `<h2>Ключ сотрудника</h2><p>Показывается один раз. Передайте лично сотруднику для входа через /admin.</p><input readonly onclick="this.select()" value="${esc(result.key)}">`,
  );
}
async function revoke(id) {
  if (confirm("Отключить доступ сотрудника?")) {
    await api("team/" + id, undefined, "DELETE");
    await team();
  }
}
async function audit() {
  const rows = await api("log");
  popup(
    "<h2>Журнал статусов</h2>" +
      (rows
        .map(
          (r) =>
            `<hr>№${r.order_id} · ${states[r.status]}<p>${esc(r.actor)} · ${r.created} UTC</p>`,
        )
        .join("") || "Пока нет изменений"),
  );
}
start();

function resetDemo() {
  if (
    !demo ||
    !confirm(
      "Сбросить склад, расходы, тестовые заказы и вернуть исходное меню в этом браузере?",
    )
  )
    return;
  for (const k of ["demoOrders", "demoConfig", "cart", "fav", "recentDishes", "pantry8"])
    localStorage.removeItem(k);
  switchMode(false);
}
