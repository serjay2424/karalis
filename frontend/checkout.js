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
 ${intakeBanner(c.intakeNotice)}<button class="red" id="continueOrder" ${c.intakeNotice?"disabled":""}>${tr("Далее")} →</button></div>
 <form id="pay" hidden><div id="detailsStep">
 <select name="method" aria-label="${tr("Получение")}">${tableNo?`<option value="t">${tr("Столик")} №${tableNo}</option>`:""}${c.delivery ? `<option value="d">${tr("Доставка")}</option>` : ""}${c.pickup ? `<option value="p">${tr("Самовывоз")}</option>` : ""}</select>
 ${zonePicker()}<input name="address" placeholder="${tr("Улица, дом, квартира")}" maxlength="250">
 <input name="name" placeholder="${tr("Имя")}" required maxlength="80" value="${esc(tg?.initDataUnsafe?.user?.first_name)}">
 <input name="phone" aria-label="${tr("Телефон")}" type="tel" placeholder="${esc(c.phonePrefix)}…" required pattern="[+]?[0-9]{7,15}">
 <input name="comment" placeholder="${tr("Комментарий")}" maxlength="300">
 <input name="promo" placeholder="${tr("Промокод")} / ${tr("Сертификат")}" maxlength="40">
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
  let special = null;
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
    const rate=Math.max(rewards.discount,special?.rate||0,promo && promo===c.promo.toUpperCase()?c.percent:0);
    const saving=Math.max(sum*rate,comboBase()*10);
    const due=(sum+fee)*100-saving;
    const giftCents=Math.min(due,special?.balance||0);
    const expected=(due-giftCents)/100;
    $("subtotal").textContent = tr("Стоимость блюд") + " · " + money(sum);
    $("summary").innerHTML =
      (saving?tr("Лучшая скидка")+" −"+money(saving/100)+"<br>":"")+
      (giftCents?tr("Сертификат")+" −"+money(giftCents/100)+"<br>":"")+
      (fee?tr("До бесплатной доставки")+" · "+money(c.free-sum)+"<br>":"")+
      rewardLabel(rewards) +
      "<br>" +
      (delivery ? tr("Доставка")+" "+money(fee) : f.elements.namedItem("method").selectedOptions[0].textContent) +
      " · <b>" +
      tr("Итого") +
      " " +
      money(expected) +
      "</b>";
    return { delivery, promo, expected, sum, giftCents };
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
  f.oninput = () => { special = null; calc(); };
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
    const code = f.promo.value.trim().toUpperCase();
    if (step === 2 && code.startsWith("K-")) {
      const phone = f.phone.value;
      next.disabled = back.disabled = true;
      try {
        const result = await api("vouchers/check",{code,phone});
        if (code !== f.promo.value.trim().toUpperCase() || phone !== f.phone.value) return;
        special = result;
      } catch { return message(tr("Проверьте промокод")); }
      finally { next.disabled = back.disabled = false; }
    }
    const { delivery, promo, expected, sum, giftCents } = calc();
    if (special?.rate && (special.rate<=rewards.discount || sum*special.rate<=comboBase()*10))
      return message(tr("Уже действует более выгодная скидка"));
    if ((c.hours && Object.keys(c.hours).length || f.slot.value) && !validVisit(f.slot.value,0,7))
      return message(tr("Выберите другую дату или время"));
    if (promo && !special && promo !== c.promo.toUpperCase())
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
        address: delivery ? f.address.value : "",
        menuRevision: c.revision ?? 0,
        ...(demo?{tableNo:f.elements.namedItem("method").value==="t"?tableNo:0,area:delivery?area:null}:{}),
        cart,
        request: attempt,
        delivery,
        promo,
        expected,
        ...(demo ? {giftCents} : {}),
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
      if (error.status === 423) {
        if (!demo) delete sessionStorage.pendingOrder;
        request = uid();
        return message(tr(error.message));
      }
      if (error.status === 412) {
        if (!demo) delete sessionStorage.pendingOrder;
        request = uid();
        popup(`<h2>${tr("Меню изменилось")}</h2>
          <p>${tr("Проверьте состав и цены перед отправкой. Заказ не создан.")}</p>
          <button class="red" onclick="location.reload()">${tr("Обновить")}</button>`);
        return;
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
