import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const base=process.env.SIMLEARN_BROWSER_URL??'http://127.0.0.1:3471';
const output=process.env.SIMLEARN_BROWSER_OUTPUT;
const report={sections:[],flows:[],errors:[]};
const browser=await chromium.launch({
  executablePath:process.env.SIMLEARN_CHROMIUM_PATH,
  args:process.env.SIMLEARN_SOFTWARE_GL==='1'?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[],
});
const page=await browser.newPage({viewport:{width:1366,height:768}});
page.setDefaultTimeout(25_000);
page.on('pageerror',error=>report.errors.push(error.message));
page.on('console',message=>{if(message.type()==='error')report.errors.push(message.text());});
page.on('response',response=>{if(response.status()>=400)report.errors.push(response.status()+' '+response.url());});
const root=page.locator('.simlearn-controls');
const canvas=page.locator('canvas[aria-label="SimLearn 3B çalışma alanı"]');
const action=name=>root.locator('[data-action="'+name+'"]').click();
const attribute=name=>root.getAttribute('data-'+name);
const content=()=>root.locator('.sl-formula').textContent();
const waitFor=async (name,value)=>page.waitForFunction(({name,value})=>
  document.querySelector('.simlearn-controls')?.getAttribute('data-'+name)===value,{name,value});
const panel=name=>root.locator('.sl-'+name);
const open=async item=>{if(!await item.getAttribute('open').then(value=>value!==null))await item.locator(':scope > summary').click();};
const submit=item=>item.locator('form button[type=submit]').first().click();
const tab=page.getByRole('combobox').filter({hasText:'Bölüm seç…'});
const menu=page.getByRole('listbox');
const go=async title=>{
  await tab.click();
  await menu.getByRole('option',{name:title,exact:true}).click();
};
async function screenshot(name){
  if(output)await page.screenshot({path:join(output,name+'.png')});
}
async function finish(expected){
  // Use the ordinary click handlers. Stepping in one task avoids waiting for a GPU frame between operands.
  const state=await root.evaluate(node=>{
    const step=node.querySelector('[data-action=step]');
    for(let i=0;i<200;i++){
      const before=node.dataset.snapshot;
      step.click();
      if(node.dataset.snapshot===before)break;
    }
    return node.dataset.state;
  });
  assert.equal(state,expected);
}
async function publishTest(inference){
  await action('step');
  await inference.locator('[name=freeze]').click();
  await waitFor('state','Q06');
  await inference.locator('[name=test]').click();
  await waitFor('state','Q07');
  await finish('Q08');
}
async function profile(){
  await page.waitForFunction(()=>document.querySelector('canvas[aria-label]')?.dataset.frameProfile,undefined,{timeout:85_000});
  return JSON.parse(await canvas.getAttribute('data-frame-profile'));
}
async function ready(mode=''){
  await page.goto(new URL('/?scene=simlearn-cnn'+(mode?'&mode='+mode:''),base).href);
  await page.getByText('Explore',{exact:true}).click();
  await page.getByRole('button',{name:'Pause',exact:true}).click();
}
try{
  if(output)await mkdir(output,{recursive:true});
  if(process.env.SIMLEARN_BROWSER_LIVE==='1'){
    await ready('inference');
    const inference=panel('inference');
    await open(inference);
    await publishTest(inference);
    assert.match(await content(),/80\/100/);
    await go('Canlı CNN');
    const live=panel('live');
    await open(live);
    await submit(live);
    await waitFor('state','Q02');
    for(let i=0;i<2;i++){
      await action('step');
      await page.waitForFunction(()=>document.querySelector('.sl-formula').textContent.includes('Aday hesaplandı'));
      const draft=await attribute('snapshot');
      await action('step');
      await page.waitForFunction(previous=>document.querySelector('.simlearn-controls').dataset.snapshot!==previous,draft);
    }
    // Validation may follow the displayed epoch boundary, depending on the server's batch size.
    for(let i=0;i<20&&await live.locator('[name=seal]').isDisabled();i++){
      await action('step');
      await page.waitForFunction(()=>!document.querySelector('.sl-live [role=status]').textContent.includes('yanıtı'));
    }
    assert.equal(await attribute('event'),'E06');
    await live.locator('[name=seal]').click();
    await waitFor('state','Q06');
    await live.locator('[name=test]').click();
    await waitFor('state','Q08');
    assert.match(await content(),/0 güncelleme/);
    await screenshot('canli-cpu');
    await go('Kilitli test');
    assert.match(await content(),/80\/100/);
    await go('Metrikler');
    const metrics=panel('metrics');
    await open(metrics);
    await metrics.locator('[name=experiment]').selectOption('frozen');
    await submit(metrics);
    assert.match(await root.locator('.sl-kicker').textContent(),/CPU analitik QA/);
    assert.match(await content(),/3 tahmin kaydı/);
    await finish('Q08');
    report.flows.push('PyTorch CPU E04–E09 and L064 across sections');
    await go('ResNet18');
    const transfer=panel('transfer');
    await open(transfer);
    await transfer.locator('[name=weights]').click();
    await page.waitForFunction(()=>/[a-f0-9]{64}$/.test(document.querySelector('.sl-transfer [role=status]').textContent));
    await screenshot('resnet18');
    report.flows.push('O20 official weights verified through the browser gateway');
  }else{
    await ready();
    await action('overview');
    report.overview=await profile();
    await screenshot('genel');
    await tab.click();
    await menu.getByRole('option',{name:'ResNet18',exact:true}).waitFor();
    const names=(await menu.getByRole('option').allTextContents()).slice(1);
    assert.equal(names.length,21);
    await page.keyboard.press('Escape');
    for(const [index,title] of names.entries()){
      await go(title);
      const mode=await attribute('mode');
      const expected=await attribute('snapshot');
      await page.waitForFunction(mode=>document.querySelector('canvas[aria-label]')?.dataset.detailStation===mode,mode);
      assert.equal(await attribute('snapshot'),expected);
      const start=await attribute('state');
      if(start==='Q02')await action('step');
      const after=await attribute('state');
      if(start==='Q02')assert.notEqual(await attribute('snapshot'),expected,title);
      assert.ok((await content()).length>0,title);
      report.sections.push({title,mode,start,after});
      await screenshot(String(index+1).padStart(2,'0')+'-'+mode);
    }
    assert.equal(new Set(report.sections.map(({mode})=>mode)).size,21);
    await go('Konvolüsyon');
    await action('restart');
    const window=panel('parameters').locator('..');
    await open(window);
    await window.locator('[name=preset]').selectOption('stride');
    const before=await attribute('snapshot');
    const meta=await root.locator('.sl-meta').textContent();
    assert.match(meta,/s=2×2/);
    await go('BatchNorm');
    await finish('Q08');
    await screenshot('batchnorm-train-eval');
    await go('Konvolüsyon');
    assert.equal(await attribute('snapshot'),before);
    assert.equal(await root.locator('.sl-meta').textContent(),meta);
    await action('step');
    const stepped=await attribute('snapshot');
    assert.notEqual(stepped,before);
    await page.getByRole('slider',{name:'Hesap geçmişi'}).focus();
    await page.keyboard.press('Home');
    assert.equal(await attribute('snapshot'),before);
    await action('follow');
    assert.equal(await attribute('snapshot'),stepped);
    await action('resetView');
    await page.waitForFunction(()=>document.querySelector('canvas[aria-label]')?.dataset.view==='overview');
    assert.equal(await attribute('snapshot'),stepped);
    const links=panel('links');
    await open(links);
    await links.locator('[name=link]').selectOption('L027');
    assert.match(await links.locator('.sl-link-readout').textContent(),/fwd\.conv.*main_blocks/);
    await links.locator('[name=showLink]').click();
    await screenshot('port-baglantisi');
    await links.locator('[name=visitLink]').click();
    assert.equal(await attribute('mode'),'bn');
    await links.locator(':scope > summary').click();
    report.flows.push('E11 parameter and E13 timeline preserved during navigation, L027 route and reset');
    await go('Veri kökeni');
    await action('restart');
    const intake=await attribute('snapshot');
    await root.getByLabel('Hesap oynatma hızı').selectOption('4');
    await page.getByRole('button',{name:'Play',exact:true}).click();
    await waitFor('state','Q08');
    assert.notEqual(await attribute('snapshot'),intake);
    await page.getByRole('button',{name:'Pause',exact:true}).click();
    await go('Gruplu bölme');
    const split=panel('split');
    await open(split);
    await split.locator('[name=strategy]').selectOption('probe_unsafe');
    await submit(split);
    await finish('Q08');
    assert.match(await content(),/Sızıntı.*çıkış kapalı/i);
    await split.locator('[name=strategy]').selectOption('probe_safe');
    await submit(split);
    await finish('Q08');
    await screenshot('s01-grup');
    report.flows.push('S01 full playback, leakage block and isolated split');
    await go('Karar ve kayıp');
    await finish('Q08');
    await go('Geri yayılım');
    const back=panel('backward');
    await open(back);
    await back.locator('[name=source]').selectOption('linked');
    await submit(back);
    await finish('Q08');
    await go('Optimizer ve LR');
    const optimizer=panel('optimizer');
    await open(optimizer);
    await optimizer.locator('[name=experiment]').selectOption('micro');
    await optimizer.locator('[name=source]').selectOption('linked');
    await submit(optimizer);
    await finish('Q08');
    assert.match(await content(),/1[.,]0418/);
    await screenshot('s07-commit');
    report.flows.push('S07 O14→O16→O17 and loss after commit');
    await go('Doğrulama');
    await finish('Q05');
    await go('Kilitli test');
    const inference=panel('inference');
    await open(inference);
    await inference.locator('[name=source]').selectOption('s10');
    await submit(inference);
    await publishTest(inference);
    assert.match(await content(),/80\/100.*0 güncelleme/);
    await screenshot('s10-kilitli-test');
    await go('Metrikler');
    const metrics=panel('metrics');
    await open(metrics);
    await metrics.locator('[name=experiment]').selectOption('frozen');
    await submit(metrics);
    await finish('Q08');
    await go('Hata dilimleri');
    const errors=panel('errors');
    await open(errors);
    await submit(errors);
    await finish('Q08');
    assert.equal(await errors.locator('[name=record] option').count(),5);
    await screenshot('s13-hata-dilimi');
    await go('Kalibrasyon');
    const calibration=panel('calibration');
    await open(calibration);
    await calibration.locator('[name=experiment]').selectOption('frozen');
    await submit(calibration);
    await finish('Q08');
    report.flows.push('S10 validation→E07/E08/E09→L064/L065/L066/L067 frozen consumers');
    await go('Konvolüsyon');
    await action('focus');
    const bounds=await canvas.boundingBox();
    await page.mouse.move(bounds.x+bounds.width*.46,bounds.y+bounds.height*.44);
    await page.mouse.down({button:'right'});
    await page.mouse.move(bounds.x+bounds.width*.46+80,bounds.y+bounds.height*.44-35,{steps:4});
    await page.mouse.up({button:'right'});
    await page.mouse.wheel(0,-85);
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(220);
    await page.keyboard.up('KeyD');
    assert.equal(await attribute('snapshot'),stepped);
    await screenshot('farkli-kamera');
    for(const [width,height] of [[960,720],[1920,1080]]){
      await page.setViewportSize({width,height});
      await action('focus');
      await page.waitForFunction(()=>document.querySelector('canvas[aria-label]')?.dataset.detailStation==='convolution');
      const deck=await root.locator('.sl-deck').boundingBox();
      const frame=await canvas.boundingBox();
      assert.ok(deck.x>=frame.x&&deck.y>=0&&deck.x+deck.width<=frame.x+frame.width+1);
      assert.ok(deck.y+deck.height<=height);
      await screenshot('boyut-'+width);
    }
    report.flows.push('Camera drag, orbit, zoom, pan, and controls visible at 960/1366/1920 px');
    await page.reload();
    await root.waitFor();
    assert.equal(await attribute('mode'),'convolution');
    assert.equal(await root.count(),1);
    report.flows.push('One normal scene and control instance after reopening');
  }
  assert.deepEqual(report.errors,[]);
}finally{
  console.log(JSON.stringify(report,null,2));
  if(output)await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
  await browser.close();
}
