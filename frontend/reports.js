function hourlySales(orders, timezone) {
  const hour = new Intl.DateTimeFormat("en-GB", {timeZone:timezone, hour:"2-digit", hourCycle:"h23"});
  const rows = Array.from({length:24}, (_, i) => [String(i).padStart(2,"0")+":00",0,0]);
  for (const order of orders) {
    const row = rows[Number(hour.format(new Date(order.created.replace(" ","T")+"Z")))];
    row[1]++;
    row[2] = Math.round((row[2]+order.total)*100)/100;
  }
  return rows;
}

function salesHighlights(hours, days, low) {
  const best = Math.max(...hours.map(row=>row[1]));
  const maxNet = Math.max(1,...days.map(row=>Math.abs(row[8])));
  return `<div class="opsGrid">
    <div class="opsBox" id="hourly"><h3>Заказы по часам</h3>
    <p>Выполненные · время создания · ${esc(c.timezone)}</p>
    ${best ? hours.filter(row=>row[1]).map(([hour,n,sales]) =>
      `<div class="opsHours"><span>${hour}</span><progress value="${n}" max="${best}" aria-label="${n} заказов"></progress><span>${n} · ${money(sales)}</span></div>`).join("") : "Нет продаж"}
    </div>
    <div class="opsBox"><h3>Прибыль по дням</h3>
    <p>Красным показан убыток. Прочерк означает, что неизвестна себестоимость.</p>
    <div class="opsDays">${days.map(row=>`<div class="opsHours"><span>${row[0].slice(8)}.${row[0].slice(5,7)}</span>
      <progress class="${row[8]<0?"loss":""}" max="${maxNet}" value="${Math.abs(row[8])}" aria-label="Прибыль за ${row[0]}"></progress>
      <span>${row[8]===""?"—":money(row[8])}</span></div>`).join("")}</div>
    </div></div>
    ${low.length ? `<div class="opsBox"><h3>Пора пополнить · ${low.length}</h3>
    <p>Текущий остаток на пороге или ниже</p>
    ${low.slice(0,5).map(([name,s])=>`<p>${esc(name)} · ${amountText(s.qty)} из ${amountText(s.low)}</p>`).join("")}
    <button id="openLow">Проверить склад</button></div>` : ""}`;
}

// Excel 2003 XML supports typed cells and multiple worksheets without a remote library.
function salesWorkbook(sheets) {
  const xml = v => esc(String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,"")).replaceAll(">","&gt;");
  const cell = value => `<Cell><Data ss:Type="${typeof value==="number"?"Number":"String"}">${xml(value)}</Data></Cell>`;
  return '<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>' +
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
    Object.entries(sheets).map(([name,rows])=>`<Worksheet ss:Name="${xml(name)}"><Table>
      <Column ss:Width="130" ss:Span="${rows[0].length-1}"/>
      ${rows.map(row=>`<Row>${row.map(cell).join("")}</Row>`).join("")}
    </Table></Worksheet>`).join("")+"</Workbook>";
}

function downloadWorkbook(days, hours, low) {
  const data = salesWorkbook({
    "Продажи":days,
    "По часам":[["Время","Выполнено","Выручка"], ...hours],
    "Пополнение":[["Ингредиент","Остаток, г","Порог, г"],...low.map(([name,s])=>[name,s.qty,s.low])]
  });
  const link = document.createElement("a");
  link.download = `Karalis-${rangeStart}-${rangeEnd}.xml`;
  link.href = URL.createObjectURL(new Blob([data], {type:"application/xml"}));
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
