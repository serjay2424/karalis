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
  31: {
    name: "Marina",
    description: "Осьминог на гриле, креветки, мидии, боттарга, Сан-Марцано, лимонная цедра, петрушка, оливковое масло",
    g: 570,
    k: 950,
    tags: ["пшеница", "моллюски", "ракообразные", "рыба"],
    weights: [70, 90, 60, 6, 80, 2, 4, 8],
  },
};
