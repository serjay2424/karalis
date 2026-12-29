
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).then(reg=>{
    function notify(){
      if(!reg.waiting || !navigator.serviceWorker.controller || document.getElementById("refreshStore"))return;
      const button=document.createElement("button");
      button.id="refreshStore";
      button.textContent=({ru:"Обновить приложение",uk:"Оновити застосунок",en:"Update app",it:"Aggiorna app",ka:"აპის განახლება"})[lang];
      button.onclick=()=>{
        const url=new URL(location.href);
        url.searchParams.set("v",Date.now());
        if(!reg.waiting)return location.replace(url);
        button.disabled=true;
        navigator.serviceWorker.addEventListener("controllerchange",()=>location.replace(url),{once:true});
        reg.waiting.postMessage("activate-update");
      };
      document.querySelector("header").after(button);
    }
    function watchUpdate(){
      notify();
      const worker=reg.installing;
      worker?.addEventListener("statechange",()=>{
        if(worker.state==="installed")setTimeout(notify,0);
      });
    }
    reg.addEventListener("updatefound",watchUpdate);
    watchUpdate();
    document.addEventListener("visibilitychange",()=>{
      notify();
      if(!document.hidden)reg.update().catch(()=>{});
    });
  }).catch(()=>{});
  window.addEventListener("beforeinstallprompt",event=>{
    if(staff||!document.querySelector(".demo"))return;
    event.preventDefault();
    const button=document.createElement("button");
    button.textContent=tr("Установить");
    button.onclick=async()=>{button.remove();await event.prompt()};
    button.id="installApp";
    document.querySelector(".hero").append(button);
  });
}
