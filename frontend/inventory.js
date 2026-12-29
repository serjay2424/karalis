let book,
  stockPage = "stock";
function costPlan(cart, b, profile = c) {
  const usage = Object.create(null);
  for (const [key, qty] of Object.entries(cart)) {
    const i = profile.items.find(d => d.id === parseInt(key)),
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
    const extra = profile.extra.trim().toLowerCase();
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
  if (!b.recipes[31] && isMarina((JSON.parse(localStorage.demoConfig || "null") || window.seed).items.find(i => i.id === 31))) {
    b.recipes[31] = structuredClone(window.pantrySeed.recipes[31]);
    for (const name of Object.keys(b.recipes[31])) {
      b.stock[name] ??= structuredClone(window.pantrySeed.stock[name]);
    }
  }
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
  <button onclick="purchasePanel()">Список закупок</button><div class="tools"><input type="search" id="stockTerm" placeholder="Найти ингредиент"><button class="red" id="newStock">+ Ингредиент</button></div>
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

// Warehouse costs are suggestions only. Changing stock prices never reprices a live menu.
async function creditEditor() {
  const [profile, pantry] = await Promise.all([ownerProfile(), api("pantry")]);
  const pizzas = profile.items.filter(i => i.category === "Пицца");
  function rows(i) {
    const recipe = Object.entries(pantry.recipes[i.id] || {});
    return ingredientNames(i).map((name, j, names) => {
      if (!name || names.indexOf(name) !== j) return "";
      const part = recipe.find(([key]) => key.toLowerCase() === name.toLowerCase());
      const cost = part && part[1] * pantry.stock[part[0]]?.price / 1000;
      const value = Object.hasOwn(i.removalCredits || {}, name) ? i.removalCredits[name] : 0;
      return `<label><span>${esc(name)}
        ${Number.isFinite(cost) ? `<small>По рецепту ≈ ${cost.toFixed(2)} ${esc(profile.currency)}</small>` : ""}
        </span><input type="number" inputmode="numeric" data-part="${j}" min="0" max="100000" required value="${esc(value)}"></label>`;
    }).join("");
  }
  popup(`<h2>Скидки за ингредиенты</h2>
    <form id="creditEditor">
      <label><input type="checkbox" name="enabled" ${profile.removalDiscounts !== false ? "checked" : ""}> Снижать цену при исключении ингредиентов</label>
      <p>Укажите скидку в ${esc(profile.currency)} для 30 см. Ноль оставляет цену без изменений.
      Для 25 и 35 см сумма пересчитывается по весу и округляется до целого.
      Предел — 40% цены пиццы до добавок. Промокоды применяются после пересчёта.</p>
      ${pizzas.map(i => `<details data-pizza="${i.id}"><summary>${esc(i.name)} · ${i.price} ${esc(profile.currency)}</summary>${rows(i)}</details>`).join("")}
      <button class="red">Сохранить</button>
    </form>`);
  const form = $("creditEditor");
  form.onsubmit = async event => {
    event.preventDefault();
    profile.removalDiscounts = form.elements.enabled.checked;
    for (const i of pizzas) {
      const names = ingredientNames(i);
      const inputs = form.querySelectorAll(`[data-pizza="${i.id}"] input`);
      i.removalCredits = Object.fromEntries(Array.from(inputs, input =>
        [names[input.dataset.part], input.valueAsNumber]));
    }
    const saveButton = form.querySelector("button");
    saveButton.disabled = true;
    try {
      c = await api("menu", profile, "PUT");
      modal.close();
      message("Настройки сохранены");
    } finally {
      saveButton.disabled = false;
    }
  };
}
