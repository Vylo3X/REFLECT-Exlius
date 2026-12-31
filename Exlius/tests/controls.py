from playwright.sync_api import sync_playwright
from pathlib import Path
import os
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROME'),args=['--no-sandbox'])
 p=b.new_page(viewport={'width':360,'height':740})
 p.add_init_script('window.Launcher={send:a=>window.act=a}')
 p.goto(Path('assets/index.html').resolve().as_uri())
 for status,latest,label in [('idle','a','Play REFLECT'),('idle','b','Update REFLECT'),('offline','','Retry version check'),('paused','b','Resume'),('checking','','Checking…'),('loading','b','Pause download')]:
  p.evaluate("([status,latest])=>{act='';tab(0);render({status,active:'a',latest,size:15,count:1,bytes:15})}",[status,latest])
  assert p.inner_text('#primary')==label
  if not p.is_disabled('#primary'):p.click('#primary')
  assert (p.evaluate('act')=='play')==(label=='Play REFLECT')
  p.evaluate('tab(2)')
  if not p.is_disabled('#profile'):p.click('#profile')
  assert (p.evaluate('act')=='profile')==(label=='Play REFLECT')
  assert not p.locator('#old').count()
  print(status,label,'OK')
 b.close()
