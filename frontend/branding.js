const storyCopy = {
  ru: [
    "Ещё по кусочку?",
    "Представьте вечер в Кальяри. На крышах ещё держится солнце, с моря тянет прохладой. Кто-то уже собирает тарелки, но на столе остаётся последний кусочек. Его делят пополам. Вот за это мы любим долгие ужины.",
    "Две пиццы на двоих",
    "Начните с «Маргариты». Отломите кусочек бортика и обмакните его в соус из томатов Сан-Марцано. А потом попробуйте пиццу с грушей и горгонзолой. Сладкая груша смягчает остроту сыра, и рука сама тянется за вторым кусочком.",
    "У нас есть маленькое правило. Последний кусочек всегда можно разделить.",
    "К меню",
  ],
  uk: [
    "Ще по шматочку?",
    "Уявіть вечір у Кальярі. На дахах ще тримається сонце, з моря віє прохолодою. Хтось уже збирає тарілки, а на столі лишився останній шматочок. Його ділять навпіл. За це ми й любимо довгі вечері.",
    "Дві піци на двох",
    "Почніть із Margherita. Відламайте скоринку й зберіть нею соус із томатів Сан-Марцано. А потім спробуйте Pere e gorgonzola. Солодка груша пом’якшує гостроту сиру, і рука сама тягнеться за другим шматочком.",
    "У нас є маленьке правило. Останнім шматочком завжди можна поділитися.",
    "До меню",
  ],
  it: [
    "Ancora una fetta?",
    "Immagina una sera a Cagliari. Il sole indugia sui tetti e dal mare arriva un po’ di fresco. Qualcuno comincia a sparecchiare. Sul piatto resta una fetta e la si divide a metà. È per questo che amiamo le cene lunghe.",
    "Due pizze da dividere",
    "Comincia dalla Margherita. Stacca un pezzo di cornicione e raccogli il sugo di San Marzano. Poi assaggia la Pere e gorgonzola. La dolcezza della pera addolcisce la nota piccante del formaggio. Una fetta tira l’altra.",
    "Da noi c’è una piccola regola. L’ultima fetta si può sempre dividere.",
    "Vai al menù",
  ],
  en: [
    "One more slice?",
    "Picture an evening in Cagliari. The rooftops still catch the sun, but a cool breeze is coming off the sea. Someone starts clearing the table. One slice remains, so you cut it in two. That’s what we love about long dinners.",
    "Two pizzas to share",
    "Start with Margherita. Tear off a piece of crust and sweep it through the San Marzano tomato sauce. Then try Pere e gorgonzola. The sweet pear softens the sharp edge of the cheese. You’ll want another slice.",
    "We have one little rule. You can always share the last slice.",
    "Back to menu",
  ],
  ka: [
    "კიდევ ერთი ნაჭერი?",
    "წარმოიდგინეთ საღამო კალიარიში. სახურავებს ჯერ კიდევ ადგას მზე, ზღვიდან კი სიგრილე მოდის. ვიღაც თეფშებს ალაგებს. მაგიდაზე ბოლო ნაჭერი რჩება და მას შუაზე ყოფენ. სწორედ ამიტომ გვიყვარს ხანგრძლივი ვახშამი.",
    "ორი პიცა ორისთვის",
    "დაიწყეთ Margherita-თი. მოატეხეთ კიდე და ამოავლეთ სან მარცანოს პომიდვრის სოუსში. შემდეგ გასინჯეთ Pere e gorgonzola. ტკბილი მსხალი ყველის სიმძაფრეს არბილებს.",
    "ერთი პატარა წესი გვაქვს. ბოლო ნაჭერი ყოველთვის შეიძლება გაიყოს.",
    "მენიუ",
  ],
};
function story() {
  const [title, intro, pair, notes, quote, back] = storyCopy[lang];
  const original = c.kind === "pizza" && c.name === "Karalis" && !c.about;
  const picks = [1, 26].map(item).filter((i) => i && !i.hidden);
  const cover = original ? imageFor({ id: "about" }) : heroPhoto(c);
  popup(`<div class="storyBook"><img src="${cover}" alt=""><small>${esc(c.name)} · ${esc(tr(c.city))}</small>
 <h2>${original ? title : esc(c.name)}</h2><p>${original ? intro : esc(c.about || [c.headline, c.subtitle].join(" "))}</p>
 ${original && picks.length === 2 && picks[0].name === "Margherita" && picks[1].name === "Pere e gorgonzola" ? `<h3>${pair}</h3><p>${notes}</p><div class="pair">${picks.map((i) => `<button onclick="detail(${i.id})"><img src="${imageFor(i)}" alt="">${esc(dishName(i))}</button>`).join("")}</div>` : ""}
 ${original ? `<blockquote>${quote}</blockquote>` : ""}<p>${esc(tr(c.address))} · ${c.open}:00 – ${c.close}:00</p>
 <button class="red" onclick="modal.close();document.querySelector('.menuhead').scrollIntoView()">${back}</button></div>`);
}
const types = {
  pizza: [
    "Пиццерия",
    "PIZZERIA ✦ SARDEGNA",
    "#b5361c",
    "#193b30",
    "hero",
    "Вкус",
    "Сардинии",
  ],
  cafe: ["Кофейня", "CAFFÈ", "#824122", "#2d3328", 22, "Кофе", "и десерты"],
  bakery: [
    "Пекарня",
    "PANIFICIO",
    "#96461e",
    "#654230",
    15,
    "Свежая",
    "выпечка",
  ],
  restaurant: ["Ресторан", "TRATTORIA", "#8b392b", "#213d35", 28, "Итальянская", "кухня"],
  burger: [
    "Бургерная",
    "BURGER BAR",
    "#ab3513",
    "#222622",
    null,
    "Бургеры",
    "на заказ",
  ],
  sushi: [
    "Суши-бар",
    "SUSHI BAR",
    "#ac2642",
    "#1d3339",
    null,
    "Роллы",
    "и сеты",
  ],
  flowers: [
    "Цветы",
    "FLOWERS",
    "#9a3c65",
    "#305740",
    null,
    "Цветы",
    "с доставкой",
  ],
  shop: ["Магазин", "SHOP", "#2547a4", "#152a40", null, "Наш", "каталог"],
};
const defaults = {
  country: "Грузия",
  kind: "pizza",
  language: "ru",
  phonePrefix: "+995",
  logo: "",
  cover: "",
  about: "",
  tagline: types.pizza[1],
  accent: "#b5361c",
  secondary: "#193b30",
};
const safePhoto = (value) =>
  typeof value === "string" &&
  /^data:image\/(?:webp|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(value)
    ? value
    : "";
function heroPhoto(profile) {
  const fallback = types[profile.kind][4];
  return (
    safePhoto(profile.cover) || (fallback ? imageFor({ id: fallback }) : "")
  );
}
function ink(hex) {
  const linear = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722 > 0.179
    ? "#111111"
    : "#ffffff";
}
function paintBrand(profile) {
  brand.textContent = profile.name;
  document.title = demo && profile.kind === "pizza"
    ? [profile.name, tr("Демо пиццерии"), tr(profile.city)].join(" · ")
    : profile.name;
  city.textContent = tr(profile.city);
  const logo = safePhoto(profile.logo);
  document.querySelector("header svg").style.display = logo ? "none" : "";
  $("companyLogo")?.remove();
  if (logo) {
    const img = new Image();
    img.id = "companyLogo";
    img.src = logo;
    img.alt = "";
    brand.before(img);
  }
  for (const k of ["accent", "secondary"]) {
    const color = /^#[a-fA-F0-9]{6}$/.test(profile[k])
      ? profile[k]
      : defaults[k];
    document.body.style.setProperty("--" + k, color);
    document.body.style.setProperty("--" + k + "Ink", ink(color));
  }
}
async function picture(file, logo, dish = false) {
  if (
    !file ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 5000000
  )
    throw Error("Выберите PNG, JPEG или WebP до 5 МБ");
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width * bitmap.height > 24000000)
      throw Error("Максимум 24 мегапикселя");
    const scale = Math.min(
      1,
      (logo ? 240 : dish ? 640 : 1200) / Math.max(bitmap.width, bitmap.height),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas
      .getContext("2d")
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let src = canvas.toDataURL("image/webp", 0.8);
    if (dish && src.length > 80000) src = canvas.toDataURL("image/webp", 0.62);
    // Some mobile browsers decode WebP but only export PNG or JPEG.
    if (!safePhoto(src)) src = canvas.toDataURL("image/jpeg", dish ? 0.72 : 0.8);
    if (!safePhoto(src) || src.length > 300000)
      throw Error("Используйте изображение меньшего размера");
    return src;
  } finally {
    bitmap.close();
  }
}
let draft,
  wizardStep = 0;
async function ownerProfile() {
  return { ...defaults, ...(await api("manage")) };
}
async function wizard() {
  draft = structuredClone(await ownerProfile());
  wizardStep = 0;
  showWizard();
}
function showWizard() {
  const steps = ["Оформление", "Адрес и доставка", "Каталог", "Проверка"];
  const fields = (key, label, type = "text", max = 60) =>
    `<label>${label}<input data-prop="${key}" type="${type}" value="${esc(draft[key])}" maxlength="${max}" ${type === "number" ? 'min="0" max="100000"' : ""} ${["promo", "tagline", "subtitle", "address"].includes(key) ? "" : "required"}></label>`;
  const select = (key, label, options) =>
    `<label>${label}<select data-prop="${key}">${Object.entries(options)
      .map(
        ([value, name]) =>
          `<option value="${value}" ${draft[key] === value ? "selected" : ""}>${name}</option>`,
      )
      .join("")}</select></label>`;
  const upload = (key, label) =>
    `<label>${label}<input type="file" data-file="${key}" accept="image/png,image/jpeg,image/webp"></label>${draft[key] ? `<button type="button" data-remove="${key}">Удалить изображение</button>` : ""}`;
  let html = "";
  if (wizardStep === 0)
    html = `<div id="miniBrand"></div>${select("kind", "Тип заведения", Object.fromEntries(Object.entries(types).map(([k, v]) => [k, v[0]])))}<p>Тип меняет оформление. На шаге 3 можно применить пример меню или сохранить свой каталог.</p>${fields("name", "Название")}${fields("tagline", "Подпись над заголовком", "text", 80)}<div class="duo">${fields("headline", "Заголовок", "text", 55)}${fields("subtitle", "Вторая строка", "text", 55)}${fields("accent", "Кнопки", "color")}${fields("secondary", "Второй цвет", "color")}</div>${upload("logo", "Логотип")}${upload("cover", "Обложка")}<label>О нас<textarea data-prop="about" maxlength="1800" placeholder="Для Karalis оставьте пустым, чтобы использовать историю на пяти языках">${esc(draft.about)}</textarea></label>`;
  if (wizardStep === 1)
    html = `<div class="duo">${fields("country", "Страна")}${fields("city", "Город", "text", 80)}</div>${fields("address", "Адрес", "text", 200)}${fields("timezone", "Часовой пояс, например Europe/Rome", "text", 80)}
 <div class="duo">${select("language", "Язык витрины", { ru: "Русский", uk: "Українська", en: "English", it: "Italiano", ka: "ქართული" })}${fields("phonePrefix", "Код телефона", "text", 5)}${fields("currency", "Валюта", "text", 8)}${fields("open", "Открытие, час", "number")}${fields("close", "Закрытие, час", "number")}</div><p>Смена валюты не пересчитывает цены и склад. Для другой компании используйте отдельную базу.</p>
 ${["delivery", "pickup"].map((k, i) => `<label><input type="checkbox" data-prop="${k}" ${draft[k] ? "checked" : ""}> ${i ? "Самовывоз" : "Доставка"}</label>`).join("")}
 <div class="duo">${fields("fee", "Доставка", "number")}${fields("minimum", "Мин. заказ", "number")}${fields("free", "Бесплатно от", "number")}${fields("promo", "Промокод", "text", 40)}${fields("percent", "Скидка, %", "number")}</div>`;
  if (wizardStep === 2)
    html = `${presetControls()}<p>Оставьте отмеченными товары, которые должны быть на витрине. Можно изменить название, категорию и цену.</p><button type="button" id="createProduct">+ Новый товар</button>
 ${draft.items
   .map(
     (
       i,
       j,
     ) => `<div class="catalogLine"><input aria-label="Показывать" type="checkbox" data-show="${j}" ${i.hidden ? "" : "checked"}><details><summary>${esc(i.name)} · ${i.price} ${esc(draft.currency)}</summary>
 ${[
   ["name", "Название"],
   ["category", "Категория"],
   ["price", "Цена"],
   ["description", "Описание"],
 ]
   .map(
     ([k, label]) =>
       `<label>${label}<input data-product="${j}" data-field="${k}" type="${k === "price" ? "number" : "text"}" value="${esc(i[k])}" ${k === "price" ? 'min="1" max="100000"' : ""}></label>`,
   )
   .join("")}
 <div class="dishUpload">
 <label>Своё фото · до 5 МБ<input type="file" accept="image/png,image/jpeg,image/webp" data-dish-file="${j}"></label>
 <img alt="Своё фото" ${safePhoto(i.image)?`src="${i.image}"`:'hidden'}>
 <button type="button" ${safePhoto(i.image)?"":"hidden"}>Вернуть фото из каталога</button>
 </div>
 <label>Фото из каталога<select data-product="${j}" data-field="photo"><option value="0" ${i.photo===0?"selected":""}>Значок категории</option>${Array.from({ length: 30 }, (_, n) => `<option value="${n + 1}" ${(i.photo ?? i.id) === n + 1 ? "selected" : ""}>${n + 1} · ${esc(c.items.find((v) => v.id === n + 1)?.name || "Фото")}</option>`).join("")}</select></label></details></div>`,
   )
   .join("")}`;
  if (wizardStep === 3)
    html = `<div id="miniBrand"></div><h3>${esc(draft.name)}</h3><p>${esc(draft.country)}, ${esc(draft.city)} · ${esc(draft.address)}</p><p>${draft.open}:00 — ${draft.close}:00 · ${esc(draft.timezone)}</p><p>${draft.delivery ? "Доставка " + draft.fee + " " + esc(draft.currency) : ""} ${draft.pickup ? "Самовывоз" : ""}</p><hr>В каталоге · ${draft.items.filter((i) => !i.hidden).length}<p>${esc(
      draft.items
        .filter((i) => !i.hidden)
        .map((i) => i.name)
        .join(" · "),
    )}</p><p>${demo ? "Изменения останутся в этом браузере." : "После сохранения обновите витрину. Изменения затронут и меню бота."}</p>`;
  popup(
    `<small>КОНСТРУКТОР · ${wizardStep + 1} / 4</small><h2>${steps[wizardStep]}</h2><form id="builder">${html}<div class="wizardBar">${wizardStep ? '<button type="button" id="prevStep">Назад</button>' : ""}<button class="red" id="nextStep">${wizardStep === 3 ? "Сохранить" : "Далее"}</button></div></form>`,
  );
  const f = $("builder");
  function preview() {
    if (!$("miniBrand")) return;
    const cover = heroPhoto(draft);
    $("miniBrand").style.backgroundColor = draft.secondary;
    $("miniBrand").innerHTML =
      `` +
      (cover ? `<img class="miniCover" src="${cover}" alt="">` : "") +
      `<div>${safePhoto(draft.logo) ? `<img class="miniIcon" src="${draft.logo}" alt="">` : ""}<small>${esc(draft.name)}</small><h3>${esc(draft.headline)} <i>${esc(draft.subtitle)}</i></h3><span style="background:${draft.accent};color:${ink(draft.accent)}">Меню</span></div>`;
  }
  preview();
  f.oninput = (e) => {
    const v = e.target,
      d = v.dataset;
    if (d.prop)
      draft[d.prop] =
        v.type === "checkbox"
          ? v.checked
          : v.type === "number"
            ? Number(v.value)
            : v.value;
    if (d.show !== undefined) draft.items[d.show].hidden = !v.checked;
    if (d.product !== undefined)
      draft.items[d.product][d.field] = ["price", "photo"].includes(d.field)
        ? Number(v.value)
        : v.value;
    preview();
  };
  const kind = f.querySelector('[data-prop="kind"]');
  if (kind)
    kind.onchange = () => {
      const [, tagline, accent, secondary, , headline, subtitle] =
        types[kind.value];
      Object.assign(draft, {
        kind: kind.value,
        tagline,
        accent,
        secondary,
        headline,
        subtitle,
      });
      showWizard();
    };
  for (const input of f.querySelectorAll("[data-dish-file]")) {
    const dish = draft.items[input.dataset.dishFile];
    const box = input.closest(".dishUpload");
    const remove = box.querySelector("button"), img = box.querySelector("img");
    function updatePhoto(src) {
      if (src) dish.image = img.src = src;
      else { delete dish.image; img.removeAttribute("src"); }
      img.hidden = remove.hidden = !src;
      input.value = "";
    }
    remove.onclick = () => updatePhoto("");
    input.onchange = async () => {
      if (!input.files.length) return;
      const controls = f.querySelectorAll("[data-dish-file], .dishUpload button, #nextStep");
      controls.forEach(el => el.disabled = true);
      try {
        const src = await picture(input.files[0], false, true);
        if (f.isConnected) updatePhoto(src);
      } finally {
        controls.forEach(el => el.disabled = false);
      }
    };
  }
  f.querySelectorAll("[data-file]").forEach(
    (input) =>
      (input.onchange = async () => {
        if (!input.files.length) return;
        const key = input.dataset.file;
        $("nextStep").disabled = true;
        try {
          const src = await picture(input.files[0], key === "logo");
          if (f.isConnected) {
            draft[key] = src;
            showWizard();
          }
        } finally {
          if (f.isConnected) $("nextStep").disabled = false;
        }
      }),
  );
  f.querySelectorAll("[data-remove]").forEach(
    (btn) =>
      (btn.onclick = () => {
        draft[btn.dataset.remove] = "";
        showWizard();
      }),
  );
  if ($("prevStep"))
    $("prevStep").onclick = () => {
      wizardStep--;
      showWizard();
    };
  bindPreset();
  if ($("createProduct"))
    $("createProduct").onclick = () => {
      draft.items.unshift({
        id: Math.max(30, ...draft.items.map((i) => i.id)) + 1,
        name: "Новый товар",
        category: "Каталог",
        price: 1,
        description: "",
        photo: 1,
        hidden: false,
      });
      showWizard();
      $("builder").querySelector("details").open = true;
    };
  f.onsubmit = async (e) => {
    e.preventDefault();
    if (!draft.name.trim() || !draft.headline.trim())
      return message("Заполните название и заголовок");
    if (wizardStep === 1) {
      if (!draft.delivery && !draft.pickup)
        return message("Выберите способ получения");
      if (
        draft.open >= draft.close ||
        draft.close > 24 ||
        draft.percent > 100 ||
        !/^\+\d{1,4}$/.test(draft.phonePrefix)
      )
        return message("Проверьте часы, скидку и код телефона");
      try {
        new Intl.DateTimeFormat("ru", { timeZone: draft.timezone });
      } catch {
        return message("Проверьте часовой пояс");
      }
    }
    if (
      wizardStep === 2 &&
      (!draft.items.some((i) => !i.hidden) ||
        draft.items.some(
          (i) => !i.name.trim() || !i.category.trim() || i.price < 1,
        ))
    )
      return message("Проверьте товары, цены и видимость");
    if (wizardStep < 3) {
      wizardStep++;
      return showWizard();
    }
    $("nextStep").disabled = true;
    try {
      c = await api("menu", draft, "PUT");
      paintBrand(c);
      modal.close();
      await orders();
      message("Настройки сохранены");
    } finally {
      if ($("nextStep")) $("nextStep").disabled = false;
    }
  };
}
