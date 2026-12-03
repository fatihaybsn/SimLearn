import { correlationFor, defaults } from './state/contract.js';
import { currentSession } from './state/session.js';
import { bindNavigation } from './world/navigation.js';
import { attachControls } from './world/controls.js';

export const host = { camera:false, helpers:false, lights:false, playback:true, view:'3d' };

export function params() {
  return [{ type:'card', title:'O09 · Konvolüsyon', children:[
    { type:'note', text:'Pencere menüsü stride, padding, dilation, groups ve filtre geometrisini ayarlar. Çıkış hücresini seçerek pencereyi inceleyebilirsin.' },
  ] }];
}

export function validateParams() {
  correlationFor(defaults);
  return [];
}

let navigation;
export function bindInput(canvas, camera) {
  const session = currentSession();
  if (!session) throw new Error('SimLearn çalışma zamanı yüklenemedi.');
  const signal = session.signal;
  navigation = bindNavigation(canvas,camera,session,signal);
  signal.addEventListener('abort',()=>{ navigation = undefined; },{ once:true });
  session.observe(attachControls(canvas,navigation,session,signal));
}

export function updateView(dt) {
  navigation?.update(dt);
}
