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
