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
