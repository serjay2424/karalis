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
const tg = window.Telegram?.WebApp,
  demo = !!window.seed,
  staff =
    location.pathname === "/admin" || (demo && location.hash === "#admin");
const languages = ["ru", "en", "uk", "it", "ka"];
function supportedLanguage(locale) {
  const code = typeof locale === "string" && locale.toLowerCase().split(/[-_]/, 1)[0];
  return languages.includes(code) ? code : null;
}
const preference = supportedLanguage(localStorage.language)
  || supportedLanguage(tg?.initDataUnsafe?.user?.language_code)
  || supportedLanguage(window.navigator?.language);
let lang = staff ? "ru" : preference || defaults.language;
function tr(value) {
  if(lang==="ru" && Object.hasOwn(russianCopy,value))return russianCopy[value];
  return Object.hasOwn(translations, value)
    ? (translations[value]?.[languages.indexOf(lang) - 1] ?? value)
    : value;
}
tg?.ready();
tg?.expand();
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
  if (safePhoto(i.image)) return i.image;
  if (i.photo === 0) return dishPlaceholder(i);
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
    `<button class="close" aria-label="${tr("Закрыть")}" onclick="modal.close()">✕</button>` +
    html +
    '<p id="err" class="error" role="alert"></p>';
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
async function api(path, body, method) {
  // Drop stale rates after the owner renames or removes ingredients.
  if (path === "menu" && method === "PUT") {
    for (const dish of body.items) {
      if (!dish.removalCredits) continue;
      const names = ingredientNames(dish);
      dish.removalCredits = Object.fromEntries(Object.entries(dish.removalCredits)
        .filter(([name]) => names.includes(name)));
    }
  }
  if (path === "menu" && body && new Blob([JSON.stringify(body)]).size > 1500000)
    throw Error("Меню больше 1,5 МБ. Уменьшите или удалите часть фотографий");
  if (demo) {
    let list = JSON.parse(localStorage.demoOrders || "[]");
    if (path.startsWith("bookings")) return demoBookings(path,body);
    if (path.startsWith("vouchers")) return demoVouchers(path,body,list);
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
    if (path === "menu" || path === "manage") {
      if (body) {
        const revision = JSON.parse(localStorage.demoConfig || "null")?.revision ?? 0;
        if ((body.revision ?? 0) !== revision) throw Error("Настройки уже обновлены. Откройте их заново");
        localStorage.demoConfig = JSON.stringify({...body, revision:revision+1});
      }
      const saved = JSON.parse(localStorage.demoConfig || "null");
      if (
        saved &&
        [6, 30].includes(saved.items.length) &&
        saved.name === window.seed.name &&
        saved.items.every(
          (v, j) => v.id === j + 1 && v.name === window.seed.items[j].name,
        )
      ) {
        saved.items.push(...window.seed.items.slice(saved.items.length));
        localStorage.demoConfig = JSON.stringify(saved);
      }
      if (saved && saved.currency === window.seed.currency && saved.removalDiscounts === undefined) {
        for (const dish of saved.items) {
          const original = window.seed.items.find(i => i.id === dish.id);
          if (original?.removalCredits && original.name === dish.name &&
              original.description === dish.description && original.category === dish.category)
            dish.removalCredits ??= original.removalCredits;
        }
      }
      const profile = saved || window.seed;
      return body || path === "manage" ? profile : demoAvailability(profile, list);
    }
    if (path === "pantry?available=true") return demoRemaining(list);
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
    if (path === "orders") {
      const current = JSON.parse(localStorage.demoConfig || "null");
      if ((current?.revision ?? 0) !== body.menuRevision)
        throw Object.assign(new Error("Menu changed"), {status:412});
      demoAvailability(current || window.seed, list, body.cart);
      if (body.promo?.startsWith("K-")) {
        const v = demoVouchers("vouchers/check",{code:body.promo,phone:body.phone},list);
        if (v.balance < body.giftCents) throw Error(tr("Проверьте промокод"));
      }
      const stock = localPantry(null,list);
      list.unshift({
        ...body,
        ...costPlan(cart, stock),
        dishSales:Object.entries(cart).map(([k,qty])=>({
          name:label(k),qty,gross:variant(k).price*qty,cost:costPlan({[k]:qty},stock).cost
        })),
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
    } else {
      const [, id, status] = path.split("/");
      const row = list.find((o) => o.id == id);
      const next = row.status === 3 && !row.delivery ? 5 : row.status + 1;
      if (
        row.status >= 5 ||
        (+status !== next && !(+status === 6 && row.status < 3))
      )
        throw Error("Статус уже изменён");
      row.status = +status;
      row.stageAt = new Date().toISOString().slice(0,19).replace("T"," ");
      if (row.status === 5) row.postedAt = new Date().toISOString();
    }
    localStorage.demoOrders = JSON.stringify(list);
    return list[0].id;
  }
  const r = await fetch("/api/" + path, {
    redirect: "error",
    credentials: "omit",
    method: method || (body ? "POST" : "GET"),
    headers: {
      "Content-Type": "application/json",
      "X-Key": staff || tg?.initData ? "" : session,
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
    ["orders", "login", "me", "records", "pantry", "pantry?available=true", "manage", "couriers", "team", "log", "bookings", "vouchers"].includes(path)
  ) {
    key = "";
    generation++;
    modal.close();
    root.innerHTML =
      '<p>Доступ закрыт. Проверьте ключ.</p><button onclick="location.reload()">Вернуться ко входу</button>';
  }
  if (r.status === 423) throw Object.assign(Error(data.detail), {status:423});
  if (path === "orders" && body && r.status === 412)
    throw Object.assign(new Error("Menu changed"), {status:412});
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
    const dish = item(img.dataset.dish);
    const photoId = dish.photo || dish.id;
    if (!safePhoto(dish.image) && dish.photo !== 0 && [1, 2, 3, 4, 31].includes(Number(photoId)) && matchMedia("(max-width: 480px)").matches) {
      img.src = imageFor({id: photoId + "-small"});
    } else {
      img.src = imageFor(dish);
    }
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
function banner(profile) {
  const src = heroPhoto(profile);
  if (!src) return "";
  const image = `<img fetchpriority="high" src="${src}" alt="">`;
  if (src !== imageFor({id: "hero"})) return image;
  return `<picture><source media="(max-width: 480px)" srcset="${imageFor({id:"hero-mobile"})}">${image}</picture>`;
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
  root.innerHTML = `${tableBar()}${intakeBanner(c.intakeNotice || (!c.items.length && "Нет доступных блюд"))}<div class="hero">${banner(c)}<small>${esc(c.tagline)}</small><br><small>${esc(tr(c.city).toUpperCase())} · ${hoursText()}</small><h1>${esc(tr(c.headline))}<br><i>${esc(tr(c.subtitle))}</i></h1><button onclick="info()">${tr("Доставка и адрес")}</button> <button class="story" onclick="story()">${tr("О нас")}</button></div>
 <button class="bookLink" onclick="bookingPanel()">${tr("Забронировать столик")} ↗</button>
 ${offers()}<div class="menuhead" id="menu" tabindex="-1"><h2>${tr("Меню")}</h2><input type="search" id="findDish" aria-label="${tr("Поиск по меню")}" placeholder="${tr("Поиск по меню")}" oninput="filterMenu()"></div>
 ${foodFilters()}<details class="foodfilter" id="personal" hidden><summary>${tr("Для вас")}</summary><div id="pickList"></div></details><nav>${cats.map((v, j) => `<button data-cat="${j}" class="${v === cat ? "on" : ""}">${v==="♡"?heartIcon+" "+esc(tr("Избранное")):esc(tr(v))}</button>`).join("")}</nav>
 <section>${c.items
   .filter(
     (i) =>
       !i.hidden &&
       (cat === "Все" ||
         i.category === cat ||
         (cat === "♡" && fav.includes(i.id))),
   )
   .sort((a,b) => Number(isMarina(b)) - Number(isMarina(a)))
   .map(
     (i) =>
       `<article>${photo(i)}${isMarina(i) ? `<span class="signature">✦ ${tr("Фирменная")}</span>` : ""}<button class="fav" id="fav${i.id}" aria-label="${tr("Избранное")} · ${esc(dishName(i))}" aria-pressed="${fav.includes(i.id)}" onclick="like(${i.id})">${heartIcon}</button><div><h3 class="${dishName(i).split(/\s+/).some(w=>w.length>=11)?"longDish":""}">${esc(displayTitle(dishName(i)))}${dishName(i)!==i.name?`<small class="originalName">${esc(i.name)}</small>`:""}</h3><p>${esc(tr(i.description))}</p></div><footer><b>${money(i.price)}</b><button class="red" onclick="detail(${i.id})">+ ${tr(i.category === "Пицца" ? "Выбрать" : "Добавить")}</button></footer></article>`,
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
function weekHours() {
  const today = localDay(new Date());
  return Array.from({length:7},(_,i)=>{
    const day = shiftDay(today,i);
    const label = new Date(day+"T12:00Z").toLocaleDateString(lang,{weekday:"short",day:"numeric",month:"short",timeZone:"UTC"});
    return `<div class="row"><b>${esc(label)}</b><span>${hoursText(day)}</span></div>`;
  }).join("");
}
function info() {
  popup(
    `<h2>${esc(c.name)}</h2>${esc(tr(c.city))} · ${esc(tr(c.address))}<div class="bookingCard">${weekHours()}</div>${c.delivery ? tr("Доставка") + (demo&&lang==="ru"?" от ":" ") + money(c.fee) + " " + (lang==="ru"?"· минимальный заказ":tr("при заказе от")) + " " + money(c.minimum) + ". " + tr("Бесплатно от") + " " + money(c.free) : tr("Только самовывоз")}<p>${c.promo ? tr("Скидка") + " " + c.percent + "% " + tr("по коду") + " " + esc(c.promo) : ""}</p>`,
  );
  if(demo&&c.delivery){$("err").insertAdjacentHTML("beforebegin",zonePicker());bindZones();}
}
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
  popup(`<form id="options"><div class="dishScroll"><div class="dishPreview${isMarina(i) ? " seaPizza" : ""}"><img class="dish" src="${imageFor(i)}" alt=""><img class="dish" id="halfPhoto" alt="" hidden></div><h2>${esc(displayTitle(dishName(i)))}</h2>${isMarina(i) ? `<div class="marinaNote">${tr("Цедру и боттаргу из икры кефали добавляем после печи, чтобы сохранить аромат лимона и вкус моря.")}</div>` : ""}<p>${esc(tr(i.description))}</p>
 <div id="facts"></div>${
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
       `<label><input type="checkbox" name="minus" value="${1 << j}"><span>${esc(title)}</span><b class="creditHint"></b></label>`,
   )
   .join("")}</details>`
     : ""
 }
 </div><div class="purchase"><div class="creditSlot" aria-live="polite"><div id="creditSummary" hidden></div></div><button type="button" id="less">−</button><b id="qty">1</b><button type="button" id="more">+</button><button class="red" id="buy"></button></div></form>`);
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
    const { price, credit, base } = variant(code);
    if (pizza && !half) {
      const size = data.get("diameter"), maskNow = mask("minus");
      form.querySelectorAll('[name="minus"]').forEach(input => {
        const change = removalCredit(i, size, maskNow ^ Number(input.value), base);
        const delta = Math.abs(change - credit);
        const hint = input.parentElement.querySelector(".creditHint");
        hint.innerHTML = delta ? "−" + money(delta) : tr("Без скидки");
        hint.classList.toggle("noCredit", !delta);
      });
    }
    const summary = $("creditSummary");
    summary.parentElement.hidden = !pizza || !!half;
    summary.hidden = !credit;
    summary.innerHTML = credit
      ? `<s>${money(qty * (price + credit))}</s> → <b>${money(qty * price)}</b> · ${tr("Экономия")} ${money(qty * credit)}`
      : "";
    const buy = $("buy"), previous = buy.innerHTML;
    buy.innerHTML = tr("В корзину") + " · " + money(qty * price);
    if (previous && previous !== buy.innerHTML && matchMedia("(prefers-reduced-motion: no-preference)").matches)
      buy.animate([{scale: ".97"}, {scale: "1"}], {duration: 180});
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
  $("theme").setAttribute("aria-pressed", String(document.body.classList.contains("night")));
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
  c = settingsDraft();
  c.items.push({
    id: Math.max(0, ...c.items.map((i) => i.id)) + 1,
    name: "Новый товар",
    price: 1,
    category: "Пицца",
    description: "",
    photo: 0,
    hidden: true,
  });
  settings();
}
function settingsDraft() {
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
  return copy;
}
async function save() {
  c = await api("menu", settingsDraft(), "PUT");
  paintBrand(c);
  modal.close();
  message("Сохранено");
}
function animateBrand(home) {
  if (!matchMedia("(prefers-reduced-motion: no-preference)").matches ||
      performance.getEntriesByType("navigation")[0]?.type === "reload" ||
      location.hash || sessionStorage.brandShown) return;
  sessionStorage.brandShown = "1";
  if (!navigator.standalone && !matchMedia("(display-mode: standalone)").matches) {
    home.classList.add("arrive");
    return;
  }
  const intro = document.createElement("div");
  intro.className = "launch";
  intro.setAttribute("aria-hidden", "true");
  const icon = ($("companyLogo") || home.querySelector("svg")).cloneNode(true);
  icon.removeAttribute("id");
  const name = document.createElement("strong");
  name.textContent = c.name;
  intro.append(icon, name);
  intro.onanimationend = event => {
    if (event.target === intro) intro.remove();
  };
  document.body.append(intro);
  setTimeout(() => intro.remove(), 1100);
}

async function start() {
  c = { ...defaults, ...(await api(demo && staff ? "manage" : "menu")) };
  if (!staff && !preference) lang = supportedLanguage(c.language) || defaults.language;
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
    const language = languageButton();
    document.querySelector("header").after(language);
    language.insertAdjacentHTML(
      "afterend",
      `<button id="theme" aria-label="${tr("Тёмная тема")}" aria-pressed="${localStorage.night === "1"}" onclick="theme()">◐</button>`,
    );
    if (localStorage.night === "1") document.body.classList.add("night");
    animateBrand(home);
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
        if (key && Date.now() - lastActive >= 15 * 60 * 1000) logout();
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
        `<button id="theme" aria-label="${tr("Тёмная тема")}" aria-pressed="${localStorage.night === "1"}" onclick="theme()">◐</button>`,
      );
    if (demo) return orders();
    root.innerHTML =
      '<h2>Управление</h2><input id="pass" type="password" autocomplete="off" placeholder="Личный ключ"><input id="ownerOtp" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="Код 2FA, если включён"><button onclick="login()">Войти</button>';
  } else {
    for (const k of Object.keys(cart)) if (!available(k)) delete cart[k];
    shop();
    const toolbar=document.createElement("div");
    toolbar.className="storeTools";
    root.before(toolbar);
    if(demo)toolbar.innerHTML=`<span class="versionLabel">${lang==="ru"?"Демо":"Demo"} · v16.5</span><div class="demo"><button onclick="switchMode(true)">${tr("Управление")}</button></div>`;
    const language=document.querySelector(".language");
    toolbar.append($("theme"),language);
    if (location.hash === "#marina" && isMarina(item(31)) && !item(31).hidden) {
      detail(31);
      modal.addEventListener("close", () => {
        if (location.hash === "#marina") history.replaceState(null, "", location.pathname + location.search);
      }, {once:true});
    }
    if(location.hash==="#menu"){
      history.replaceState(null,"",location.pathname+location.search);
      requestAnimationFrame(()=>openMenu());
    }
    if(lang==="ru"){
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
      dishSales:[{name:i.name,qty,gross:i.price*qty,cost:costPlan({[i.id]:qty},localPantry(null,[])).cost}],
      ...costPlan({ [i.id]: qty }, localPantry(null, [])),
      id: ++id,
      name: ["София", "Маттео", "Лео", "Анна", "Марта"][j % 5],
      phone: "00000000" + (1 + (j % 5)),
      card: j % 3 === 0,
      fee: j % 2 ? c.fee : 0,
      comment: "",
      address: "Демо",
      delivery: j % 2,
      created: new Date(Date.now() - ([11,14].includes(j)?18*60000:(j % 7) * 86400000))
        .toISOString()
        .slice(0, 19)
        .replace("T", " "),
      lines: [i.name + " × " + qty],
      total: i.price * qty + (j % 2 ? c.fee : 0),
      currency: c.currency,
      stageAt: new Date(Date.now() - (j === 14 ? 2 : 17)*60000).toISOString().slice(0,19).replace("T"," "),
      status: j === 14 ? 1 : j === 11 ? 2 : j === 16 ? 0 : j === 15 ? 3 : j === 13 ? 4 : j === 12 ? 6 : 5,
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
function finance(source) {
  const rows = source.map(o=>({...o,due:o.total,total:o.total+(o.giftCents||0)/100}));
  const today = localDay(new Date());
  rangeEnd ||= today;
  rangeStart ||= shiftDay(today, -6);
  $("view").innerHTML =
    `<h2>Продажи</h2><div class="range"><label>С<input type="date" id="since" value="${rangeStart}"></label><label>По<input type="date" id="until" value="${rangeEnd}"></label><button id="apply">Показать</button><button id="week">7 дней</button><button id="month">30 дней</button><button id="exportSales">CSV ↓</button><button id="exportBook">Excel XML ↓</button></div><div id="report"></div>`;
  function apply(span) {
    const end = span ? today : $("until").value,
      start = span ? shiftDay(today, 1 - span) : $("since").value;
    if (!start || !end || end < start || shiftDay(start, 365) < end)
      return message("Выберите период от 1 до 366 дней");
    rangeStart = start;
    rangeEnd = end;
    finance(source);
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
  const hours = hourlySales(done, c.timezone);
  const low = Object.entries(book.stock).filter(([,s]) => s.qty <= s.low)
    .sort((a,b) => (a[1].qty-a[1].low)-(b[1].qty-b[1].low));
  const daily = [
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
    ];
  $("exportBook").onclick = () => downloadWorkbook(daily, hours, low);
  $("exportSales").onclick = () => {
    const csv = daily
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
    ["Карта", money(sumOf(done.filter((o) => o.card),"due"))],
    ["Наличные", money(sumOf(done.filter((o) => !o.card),"due"))],
    ["Сертификаты", money(sumOf(done,"giftCents")/100)],
    ["В т. ч. доставка", money(fees)],
    ["Отменено", period.filter((o) => o.status === 6).length],
  ];
  $("report").innerHTML =
    `<div class="stats profit"><article>Расчётная прибыль<h3>${net === "" ? "—" : money(net)}</h3></article><article>Себестоимость<h3>${cost === "" ? "—" : money(cost)}</h3></article><article>Прочие расходы<h3>${money(spent)}</h3></article></div><p>${net === "" ? "Есть заказы без данных о себестоимости. Прибыль за период не рассчитана." : "Выручка минус ингредиенты и внесённые расходы. Неучтённые расходы и налоги не вычитаются."}</p>` +
    dishReport(done) +
    dashboard(period, groups) +
    salesHighlights(hours, buckets, low) +
    `<div class="stats">${split.map(([k, v]) => `<article>${k}<h3>${v}</h3></article>`).join("")}</div><p>По дате создания заказа · ${esc(c.timezone)}. Способ оплаты указан покупателем. Оплаты с банком не сверяются.</p>`;
  if ($("openLow")) $("openLow").onclick = async () => {
    panelTab = stockPage = "stock";
    await orders();
    if ($("onlyLow")) $("onlyLow").click();
  };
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
    !["queue", "delivery", "kitchen"].includes(panelTab)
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
async function logout() {
  const ending = api("logout",{}).catch(()=>{});
  key = "";
  generation++;
  modal.close();
  root.replaceChildren();
  await Promise.race([ending,new Promise(resolve=>setTimeout(resolve,1500))]);
  location.reload();
}
async function login() {
  key = $("pass").value.trim();
  $("pass").value = "";
  if (!key) return message("Введите ключ");
  const otp = $("ownerOtp").value.trim();
  $("ownerOtp").value = "";
  const auth = await api("login",{otp});
  key = auth.session || key;
  member = auth.member;
  panelTab = "queue";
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
  if (owner || member.role === "operator") tabs.push(["kitchen","Кухня"]);
  if (kitchen) tabs[0][1] = "Кухня · " + active.length;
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

  const load = kitchenLoad(active);
  const notice = c.paused ? "Приём заказов приостановлен" :
    c.kitchenLimit && panelTab === "delivery" ?
      (load >= c.kitchenLimit ? "Кухня загружена" : "На кухне") + " · " + load + " / " + c.kitchenLimit : "";
  const controls = demo
    ? '<button onclick="switchMode(false)">В магазин</button><button onclick="samples()">Пример данных</button><button onclick="resetDemo()">Сбросить демо</button>'
    : '<button onclick="logout()">Выйти</button>';
  root.innerHTML = `<small>${owner ? esc(c.name) : esc(member.name)} · ${roleNames[member.role]}</small> <small id="sync"></small><div class="row"><h2>${kitchen ? "Кухня" : "Управление"}</h2><button onclick="orders()">Обновить</button></div>
 <nav>${tabs.map(([id, title]) => `<button class="${panelTab === id ? "on" : ""}" onclick="panelTab='${id}';searchTerm='';queueFilter='all';orders()">${title}</button>`).join("")}
 </nav><div class="actions">${demo&&owner?'<button onclick="qrMenu()">QR-меню</button>':""}${owner ? '<button onclick="intakeSettings()">Приём заказов</button><button onclick="bookingPanel()">Брони</button><button onclick="voucherPanel()">Промокоды и сертификаты</button><button onclick="hoursEditor()">График</button><button class="launchBuilder" onclick="wizard()">Конструктор</button><button onclick="openSettings()">Меню и город</button><button onclick="creditEditor()">Скидки за ингредиенты</button>' : ""}
 ${owner && !demo ? '<button onclick="team()">Сотрудники</button><button onclick="audit()">Журнал</button>' : ""}${controls}</div>${owner && notice ? `<div class="intakeNotice" role="status">${esc(notice)}</div>` : ""}${owner && ["queue","kitchen"].includes(panelTab) ? kitchenOverview(active,c.kitchenLimit) : ""}<div id="view"></div>`;
  if (kitchen || panelTab === "kitchen") return kitchenBoard(list);
  kitchenSeen = null;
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
  for (const k of ["demoOrders", "demoConfig", "cart", "fav", "recentDishes", "pantry8", "bookings", "vouchers"])
    localStorage.removeItem(k);
  switchMode(false);
}
