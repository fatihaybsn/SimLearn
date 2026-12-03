import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const browser=await chromium.launch({
  executablePath:process.env.SIMLEARN_CHROMIUM_PATH,
  args:process.env.SIMLEARN_SOFTWARE_GL==='1'?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[],
});
const base=process.env.SIMLEARN_BROWSER_URL??'http://127.0.0.1:3471';
const output=process.env.SIMLEARN_BROWSER_OUTPUT;
const page=await browser.newPage({viewport:{width:1366,height:768}});
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
page.on('response',response=>{if(response.status()>=400)errors.push(response.status()+' '+response.url());});
const root=page.locator('.simlearn-controls');
const next=root.locator('[name=continueFlow]');
const formula=root.locator('.sl-formula');
const ports=root.locator('.sl-flow-ports');
const panels=root.locator('.sl-flow-actions details');
async function attr(name){return root.getAttribute('data-'+name);}
async function forward(mode){
  assert.equal(await next.isEnabled(),true,await formula.textContent());
  await next.click();
  assert.equal(await attr('mode'),mode);
}
async function start(id,mode){
  await root.locator('[name=journey]').selectOption(id);
  await root.locator('[name=startFlow]').click();
  assert.equal(await attr('mode'),mode);
  assert.equal(await next.isDisabled(),true);
}
async function finish(state='Q08'){
  const phases=await root.evaluate(element=>{
    const step=element.querySelector('[data-action=step]');
    const operations=[];
    for(let i=0;i<160;i++){
      const before=element.dataset.snapshot;
      step.click();
      if(element.dataset.snapshot===before)break;
      operations.push(element.dataset.operation);
    }
    return operations;
  });
  assert.equal(await attr('state'),state,await formula.textContent());
  return phases;
}
async function shot(name){
  if(!output)return;
  await mkdir(output,{recursive:true});
  await page.screenshot({path:join(output,name+'.png')});
}
try{
  await page.goto(new URL('/?scene=simlearn-cnn',base).href);
  await page.getByText('Explore',{exact:true}).click();
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  await root.locator('[data-action=overview]').click();
  await page.waitForFunction(()=>document.querySelector('canvas[aria-label]')?.dataset.view==='overview');
  await shot('akisin-genel-gorunumu');
  await start('image','rgb');
  await finish();
  const rgbRevision=await attr('snapshot');
  await page.waitForFunction(()=>document.querySelector('canvas[aria-label]')?.dataset.detailStation==='rgb');
  await page.waitForTimeout(2000);
  await shot('fotoğraf-ve-sayısal-kanallar');
  await forward('backbone');
  await panels.locator('summary').click();
  assert.match(await ports.textContent(),/S02:procedural_rgb_fixture/);
  assert.ok((await ports.textContent()).includes(rgbRevision));
  await root.evaluate(element=>{
    const step=element.querySelector('[data-action=step]');
    for(let i=0;i<20&&element.dataset.operation!=='O09';i++)step.click();
  });
  assert.match(await formula.textContent(),/1 × 3 × 64 × 64 → 1 × 16 × 64 × 64/);
  await page.waitForFunction(()=>document.querySelector('canvas[aria-label]')?.dataset.detailStation==='backbone');
  await panels.locator('summary').click();
  await page.waitForTimeout(1500);
  await shot('aynı-tensorde-konvolusyon');
  const stages=await finish();
  const layers=stages.filter(op=>['O09','O11','O08','O10'].includes(op));
  assert.deepEqual(layers,['O11','O08','O10','O09','O11','O08','O10','O09','O11','O08','O10','O10']);
  assert.match(await formula.textContent(),/O07/);
  await forward('loss');
  await panels.locator('summary').click();
  assert.match(await ports.textContent(),/S02:procedural_rgb_fixture/);
  await finish();
  assert.match(await root.locator('.sl-flow-position').textContent(),/Akış tamamlandı/);
  assert.match(await ports.locator('dd').last().textContent(),/etiketsiz sınıf kararı/);
  await panels.locator('summary').click();
  await page.waitForFunction(()=>document.querySelector('canvas[aria-label]')?.dataset.detailStation==='loss');
  await page.waitForTimeout(1400);
  await shot('pikselden-karara');
  console.log('S02: gerçek RGB tensörü → üç CNN bloğu → aynı örnekte etiketsiz karar');

  await start('train','convolution');
  await finish();
  await forward('neuron');
  assert.match(await ports.textContent(),/S07\/sample\/0/);
  await finish();
  await forward('pooling');
  await finish();
  await forward('neuron');
  assert.match(await ports.textContent(),/S07\/sample\/0/);
  await finish();
  await forward('loss');
  await finish();
  await forward('backward');
  await finish();
  await forward('optimizer');
  await finish();
  assert.match(await formula.textContent(),/1\.6134 → 1\.0418/);
  console.log('S07: aynı konvolüsyon → ReLU → GAP → logit → kayıp → gradyan → ağırlık ve ikinci ileri geçiş');

  await start('data','intake');
  await finish();
  await forward('split');
  await finish();
  await forward('training');
  await finish();
  assert.equal(await next.isDisabled(),true);
  assert.match(await root.locator('.sl-flow-position').textContent(),/Train kareleri eksik/);
  console.log('S01: aynı manifest → split → train planı ve gerçek kare kapısı');

  await start('test','validation');
  await finish('Q05');
  await forward('inference');
  assert.equal(await next.isDisabled(),true);
  await root.locator('[data-action=step]').click();
  const inference=root.locator('.sl-inference');
  await inference.locator('summary').click();
  await inference.locator('[name=freeze]').click();
  await page.waitForFunction(()=>document.querySelector('.simlearn-controls')?.dataset.state==='Q06');
  await inference.locator('[name=test]').click();
  await page.waitForFunction(()=>document.querySelector('.simlearn-controls')?.dataset.state==='Q07');
  await finish();
  await forward('metrics');
  assert.match(await ports.textContent(),/SHA/);
  await finish();
  await forward('errors');
  await finish();
  assert.match(await root.locator('.sl-flow-position').textContent(),/Akış tamamlandı/);
  console.log('S10: checkpoint seçimi → kilit → aynı test raporunda metrik ve hata kaydı');
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
}
