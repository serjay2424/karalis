// A preset only changes the wizard draft. Keep existing IDs for recipes and order history.
const menuPresets = {
  pizza: {items:[31,1,2,3,4,9,5,6,24]},
  cafe: {items:[22,23,5,19,20,21,24]},
  bakery: {items:[15,20,21,22,23], extra:[
    ["Круассан","Выпечка",6,"Слоёное тесто, сливочное масло"],
    ["Булочка с корицей","Выпечка",7,"Корица, сахар, сливочная глазурь"]
  ]},
  restaurant: {items:[13,14,16,17,18,28,29,30,19,22,24]},
  burger: {items:[6,24], extra:[
    ["Классический бургер","Бургеры",19,"Говядина, салат, томат, лук"],
    ["Чизбургер","Бургеры",21,"Говядина, чеддер, огурцы, соус"],
    ["Картофель фри","Закуски",7,"Картофель, соль"]
  ]},
  sushi: {items:[24], extra:[
    ["Филадельфия","Роллы",26,"Лосось, сливочный сыр, рис, нори"],
    ["Маки с огурцом","Роллы",12,"Огурец, рис, нори"],
    ["Нигири с лососем","Суши",14,"Лосось, рис"]
  ]}
};
function presetItems(items, kind) {
  const preset = menuPresets[kind];
  const next = items.map(item => ({...item, hidden:true}));
  let id = Math.max(31,...next.map(i=>i.id));
  for (const code of preset.items) {
    const original = next.find(i => i.id === code && i.name === sampleFood[code]?.name);
    if (original) original.hidden = false;
  }
  for (const [name,category,price,description] of preset.extra || []) {
    const existing = next.find(i=>i.name === name && i.category === category);
    if (existing) existing.hidden = false;
    else next.unshift({id:++id,name,category,price,description,photo:0,hidden:false});
  }
  return next.some(i=>!i.hidden) ? next : null;
}
function presetControls() {
  const preset = menuPresets[draft.kind];
  if (!preset) return "";
  const names = [...(preset.extra || []).map(row=>row[0]),...preset.items.map(id=>sampleFood[id].name)];
  return `<div class="preset"><b>${types[draft.kind][0]} · пример меню</b><p>${names.map(esc).join(" · ")}</p>
  <p>Другие позиции будут скрыты, но останутся в каталоге. Проверьте цены и рецептуры до запуска.</p>
  <button type="button" id="applyPreset">Применить к черновику</button>
  <button type="button" id="undoPreset" hidden>Отменить шаблон</button></div>`;
}
function bindPreset() {
  if (!$("applyPreset")) return;
  const before = draft.items;
  $("applyPreset").onclick = () => {
    const next = presetItems(draft.items, draft.kind);
    if (!next) return message("В каталоге нет подходящих позиций");
    draft.items = next;
    showWizard();
    $("applyPreset").hidden = true;
    $("undoPreset").hidden = false;
    $("undoPreset").onclick = () => {
      draft.items = before;
      showWizard();
    };
  };
}
function dishPlaceholder(i) {
  const icon = new Map([["Бургеры","🍔"],["Суши","🍣"],["Роллы","🍣"],["Выпечка","🥐"],["Закуски","🍟"]]).get(i.category) || "🍽";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="360"><rect width="100%" height="100%" fill="#f7e9d0"/><text x="250" y="226" text-anchor="middle" font-size="142">${icon}</text></svg>`;
  return "data:image/svg+xml,"+encodeURIComponent(svg);
}
