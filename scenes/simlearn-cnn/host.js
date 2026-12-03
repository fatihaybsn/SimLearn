import { correlationFor, defaults } from './state/contract.js';
import { currentSession } from './state/session.js';
import { bindNavigation } from './world/navigation.js';
import { attachControls } from './world/controls.js';

export const host = { camera:false, helpers:false, lights:false, playback:true, view:'3d' };

const sections = {
  'Veri kökeni':'intake',
  'Gruplu bölme':'split',
  'RGB ve tensör':'rgb',
  Konvolüsyon:'convolution',
  BatchNorm:'bn',
  'Nöron ve aktivasyon':'neuron',
  'Pooling ve alıcı alan':'pooling',
  'CNN topolojisi':'backbone',
  'Karar ve kayıp':'loss',
  'Geri yayılım':'backward',
  'Optimizer ve LR':'optimizer',
  'Mini-batch':'training',
  'Sınıf dengesizliği':'imbalance',
  Doğrulama:'validation',
  Checkpoint:'checkpoint',
  Kalibrasyon:'calibration',
  'Kilitli test':'inference',
  Metrikler:'metrics',
  'Hata dilimleri':'errors',
  'Canlı CNN':'live',
  ResNet18:'transfer',
};
const sectionPrompt = 'Bölüm seç…';

export function params() {
  return [{ type:'card', title:'SimLearn bölümleri', children:[
    { type:'select', key:'section', label:'Bölüme git', options:[sectionPrompt,...Object.keys(sections)], default:sectionPrompt },
    { type:'note', text:'İlk deneme için Konvolüsyon’u seç. Duraklat, ardından sahnenin altındaki Tek adım düğmesine bas. Ayrıntı için 3B sahnedeki bir çıkış hücresine tıkla.' },
  ] }];
}

export function onParamsChange(values, change) {
  if (change.key!=='section') return values;
  if (Object.hasOwn(sections,change.value)) {
    currentSession()?.switchMode(sections[change.value]);
    navigation?.focus();
  }
  // Bu seçim tek seferlik bir gezinme komutu. Etkin bölüm sahne başlığında gösterilir.
  return { ...values, section:sectionPrompt };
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
