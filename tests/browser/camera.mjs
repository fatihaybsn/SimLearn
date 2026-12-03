import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { stationCenters, stationCorridors } from '../../scenes/simlearn-cnn/world/station-layout.js';

const base=process.env.SIMLEARN_BROWSER_URL??'http://127.0.0.1:3471';
const output=process.env.SIMLEARN_BROWSER_OUTPUT;
const browser=await chromium.launch({
  executablePath:process.env.SIMLEARN_CHROMIUM_PATH,
  args:process.env.SIMLEARN_SOFTWARE_GL==='1'?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[],
});
const page=await browser.newPage({viewport:{width:1366,height:768}});
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
const root=page.locator('.simlearn-controls');
const canvas=page.locator('canvas[aria-label="SimLearn 3B çalışma alanı"]');
const snapshot=()=>root.getAttribute('data-snapshot');
const waitMode=mode=>page.waitForFunction(mode=>
  document.querySelector('canvas[aria-label]')?.dataset.detailStation===mode,mode);

async function pose(){
  return page.evaluate(()=>{
    const camera=window.simLearnCameraUnderTest;
    return {p:camera.position.toArray(),q:camera.quaternion.toArray(),forward:camera.getWorldDirection(camera.position.clone()).toArray()};
  });
}
const distance=(a,b)=>Math.hypot(...a.map((value,i)=>value-b[i]));
const delta=(a,b)=>a.map((value,i)=>value-b[i]);
const dot=(a,b)=>a.reduce((sum,value,i)=>sum+value*b[i],0);
const closer=(next,previous)=>dot(delta(next.p,previous.p),previous.forward);

async function drag(button,dx,dy,alt=false,steps=5){
  const frame=await canvas.boundingBox();
  const x=frame.x+frame.width*.49,y=frame.y+frame.height*.46;
  await page.mouse.move(x,y);
  if(alt)await page.keyboard.down('Alt');
  await page.mouse.down({button});
  await page.mouse.move(x+dx,y+dy,{steps});
  await page.mouse.up({button});
  if(alt)await page.keyboard.up('Alt');
}
async function image(name){
  if(!output)return;
  await mkdir(output,{recursive:true});
  await page.screenshot({path:join(output,name+'.png')});
}
try{
  await page.route('**/simlearn-cnn/host.js*',async route=>{
    const response=await route.fetch();
    const signature='export function bindInput(canvas, camera) {';
    const original=await response.text();
    assert.ok(original.includes(signature));
    await route.fulfill({response,body:original.replace(signature,signature+'\n  window.simLearnCameraUnderTest = camera;')});
  });
  await page.goto(new URL('/?scene=simlearn-cnn',base).href);
  await page.getByText('Explore',{exact:true}).click();
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  await page.waitForFunction(()=>Boolean(window.simLearnCameraUnderTest));

  const [worldX,worldZ]=stationCenters.bn;
  const badge=await canvas.evaluate((element,[x,y,z])=>{
    const frame=element.getBoundingClientRect(),camera=window.simLearnCameraUnderTest;
    const point=camera.position.clone().set(x,y,z).project(camera);
    return {x:frame.x+(point.x+1)*frame.width/2,y:frame.y+(1-point.y)*frame.height/2};
  },[worldX,stationCorridors.bn.height+5.85,worldZ]);
  await page.mouse.click(badge.x,badge.y);
  await waitMode('bn');
  assert.equal(await root.getAttribute('data-mode'),'bn');
  await page.waitForTimeout(700);
  const observed=await snapshot();

  const beforeOrbit=await pose();
  await drag('left',58,33);
  const orbited=await pose();
  assert.ok(distance(beforeOrbit.p,orbited.p)>3);
  assert.ok(distance(beforeOrbit.q,orbited.q)>.06);
  await drag('left',22,0,false,25);
  const slowOrbit=await pose();
  assert.ok(distance(orbited.q,slowOrbit.q)>.02);
  await drag('right',51,-20);
  const panned=await pose();
  assert.ok(distance(slowOrbit.p,panned.p)>1);
  assert.ok(distance(slowOrbit.q,panned.q)<1e-8);
  await drag('left',44,0,true);
  const freeLook=await pose();
  assert.ok(distance(panned.q,freeLook.q)>.04);
  assert.ok(distance(panned.p,freeLook.p)<1e-8);

  await page.mouse.wheel(0,-100);
  await page.waitForFunction(previous=>{
    const camera=window.simLearnCameraUnderTest;
    return camera.position.distanceToSquared(camera.position.clone().fromArray(previous))>.1;
  },freeLook.p);
  const zoomed=await pose();
  assert.ok(closer(zoomed,freeLook)>.4);
  await page.keyboard.press('Minus');
  const zoomedOut=await pose();
  assert.ok(closer(zoomedOut,zoomed)<-.3);

  await page.keyboard.press('w');
  const walked=await pose();
  assert.ok(closer(walked,zoomedOut)>.4);
  assert.ok(Math.abs(walked.p[1]-zoomedOut.p[1])<1e-8);
  await page.keyboard.press('s');
  const backed=await pose();
  assert.ok(closer(backed,walked)<-.4);
  await page.keyboard.press('d');
  const right=await pose();
  const planarRight=[-backed.forward[2],0,backed.forward[0]];
  assert.ok(dot(delta(right.p,backed.p),planarRight)>.4);
  await page.keyboard.press('a');
  const left=await pose();
  assert.ok(dot(delta(left.p,right.p),planarRight)<-.4);
  await page.keyboard.press('e');
  const risen=await pose();
  assert.ok(risen.p[1]-left.p[1]>.4);
  assert.ok(Math.hypot(risen.p[0]-left.p[0],risen.p[2]-left.p[2])<1e-8);
  await page.keyboard.press('q');
  const lowered=await pose();
  assert.ok(lowered.p[1]-risen.p[1]<-.4);
  await page.keyboard.press('ArrowRight');
  const turned=await pose();
  assert.ok(dot(turned.forward,planarRight)>0);
  assert.ok(distance(turned.p,lowered.p)<1e-8);
  await page.keyboard.press('ArrowLeft');
  const turnedBack=await pose();
  assert.ok(dot(turnedBack.forward,planarRight)<dot(turned.forward,planarRight));
  await page.keyboard.press('ArrowUp');
  const lookedUp=await pose();
  assert.ok(lookedUp.forward[1]>turnedBack.forward[1]);
  await page.keyboard.press('ArrowDown');
  const lookedDown=await pose();
  assert.ok(lookedDown.forward[1]<lookedUp.forward[1]);

  const controls=root.locator('.sl-camera');
  await controls.locator('summary').click();
  await controls.getByRole('button',{name:'İleri git',exact:true}).click();
  const buttonWalk=await pose();
  assert.ok(closer(buttonWalk,lookedDown)>.4);
  await page.keyboard.press('w');
  const focusedButtonWalk=await pose();
  assert.ok(closer(focusedButtonWalk,buttonWalk)>.4);
  await controls.getByRole('button',{name:'Yakınlaştır',exact:true}).click();
  assert.ok(closer(await pose(),focusedButtonWalk)>.4);
  await image('kamera-paneli');
  await controls.locator('summary').click();
  const speed=root.getByRole('combobox',{name:'Hesap oynatma hızı'});
  await speed.focus();
  assert.equal(await speed.evaluate(element=>document.activeElement===element),true);
  const beforeTyping=await pose();
  await page.keyboard.press('w');
  assert.ok(distance(beforeTyping.p,(await pose()).p)<1e-8);

  assert.equal(await snapshot(),observed);
  await root.locator('[data-action=resetView]').click();
  await page.waitForFunction(()=>document.querySelector('canvas[aria-label]')?.dataset.view==='overview');
  assert.equal(await snapshot(),observed);
  for(const [width,height] of [[960,720],[1920,1080]]){
    await page.setViewportSize({width,height});
    await root.locator('[data-action=focus]').click();
    await waitMode('bn');
    await controls.locator('summary').click();
    const panel=await controls.locator('.sl-camera-panel').boundingBox();
    const frame=await canvas.boundingBox();
    assert.ok(panel.x>=frame.x&&panel.x+panel.width<=frame.x+frame.width+1&&panel.y>=0&&panel.y+panel.height<=height);
    await image('kamera-paneli-'+width);
    await controls.locator('summary').click();
  }
  assert.equal(await snapshot(),observed);
  assert.deepEqual(errors,[]);
  console.log('Camera selection, orbit, pan, free look, wheel, keyboard, visible controls and pause isolation passed at 960/1366/1920 px.');
}finally{
  await browser.close();
}
