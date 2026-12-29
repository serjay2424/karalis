import os
from .test_orders import client,admin,data,user
from playwright.sync_api import sync_playwright
from urllib.parse import urlsplit
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
 def attach(key):
  t=b.new_page(viewport={'width':390,'height':820})
  t.set_default_timeout(3300)
  def respond(route):
   req=route.request
   r=client.request(req.method,urlsplit(req.url).path,headers={k:v for k,v in req.headers.items() if k.startswith("x-") or k=="content-type"},content=req.post_data_buffer)
   route.fulfill(status=r.status_code,body=r.content,content_type=r.headers["content-type"])
  t.route("**/*",respond)
  t.on("pageerror",lambda e:print("ERROR",e))
  t.goto("http://testserver/admin")
  t.fill("#pass",key);t.click("main button");t.wait_for_selector("#sync")
  return t
 driver=client.post('/api/team',headers=admin,json={"name":"Demo","role":"courier"}).json()
 t=attach(admin["X-Admin"])
 u=attach(driver['key'])
 n=client.post('/api/orders',headers=user,json=data).json()
 t.wait_for_selector('.ticket',timeout=14000)
 print('queue sync ok',flush=True)
 t.click('.dispatch')
 t.click('dialog .row button')
 t.wait_for_selector('.dispatch:text("Demo")')
 for s in range(1,4):
  t.click('.ticket .red')
  t.wait_for_selector('.status'+str(s))
 u.wait_for_selector('.status3',timeout=14000)
 u.click('.ticket .red')
 u.wait_for_selector('.status4')
 print('driver sync ok',flush=True)
 client.delete('/api/team/'+str(driver['id']),headers=admin)
 u.wait_for_selector('text=Доступ закрыт',timeout=14000)
 print('revocation ok',flush=True)
