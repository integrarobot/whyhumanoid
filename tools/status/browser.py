from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
import threading,json
class H(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
s=ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=s.serve_forever,daemon=True).start()
url='http://127.0.0.1:%s/status/'%s.server_port
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for w in [320,375,1280]:
  p=b.new_page(viewport={'width':w,'height':820});p.set_default_timeout(3000);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto(url);p.wait_for_timeout(350);print(w,p.inner_text('#stamp'),errors,p.locator('tbody tr').count(),p.evaluate('document.documentElement.scrollWidth'),flush=True)
  print(p.locator("thead").first.inner_text());assert p.locator("thead th:visible").count()==5*p.locator("table").count()
  assert p.locator('tbody tr').count()==len(json.load(open('status/history.json'))['metrics'])
  p.fill('#search','Deployment evidence');p.locator('td summary').first.click()
  assert p.locator('td details a').first.get_attribute('href')=='/deployments/'
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  assert not errors
  p.fill("#search","")
  sample=json.load(open("status/history.json")); day=sample["days"][0];day["utc"]="2001-01-01T00:00:00Z";sample["days"]=[day,dict(day,utc="2001-01-02T00:00:00Z",delta={"cases":[2,1,2]})]
  p.route("**/history.json",lambda route:route.fulfill(json=sample));p.reload();p.locator("#filter").select_option("changed");assert p.locator("tbody tr").count()==1 and "36 hours" in p.inner_text("#error")
  p.select_option("#day","0");assert "Historical" in p.inner_text("#stamp")
  p.close()
