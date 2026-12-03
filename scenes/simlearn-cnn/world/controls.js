import { isDerived, presets, presetNames, technicalKeys } from '../state/contract.js';
import { attachFlow, flowMarkup } from './flow-controls.js';
import { relationshipPanel } from './relationships.js';
import { windowDescription } from './correlation-view.js';
import { attachIntakePanel,intakeReadout } from './intake-controls.js';
import { attachSplitPanel,splitPanelMarkup,splitReadout } from './split-controls.js';
import { attachRGBPanel,rgbPanelMarkup,rgbReadout } from './rgb-controls.js';
import { attachNeuronPanel,neuronPanelMarkup,neuronReadout } from './neuron-controls.js';
import { attachPoolingPanel,poolingPanelMarkup,poolingReadout } from './pooling-controls.js';
import { attachBNPanel,bnPanelMarkup,bnReadout } from './bn-controls.js';
import { attachBackbonePanel,backbonePanelMarkup,backboneReadout } from './backbone-controls.js';
import { attachLossPanel,lossPanelMarkup,lossReadout } from './loss-controls.js';
import { attachBackwardPanel,backwardPanelMarkup,backwardReadout } from './backward-controls.js';
import { attachOptimizerPanel,optimizerPanelMarkup,optimizerReadout } from './optimizer-controls.js';
import { attachTrainingPanel,trainingPanelMarkup,trainingReadout } from './training-controls.js';
import { attachImbalancePanel,imbalancePanelMarkup,imbalanceReadout } from './imbalance-controls.js';
import { attachMetricPanel,metricPanelMarkup,metricReadout } from './metric-controls.js';
import { attachTransferPanel,transferPanelMarkup,transferReadout } from './transfer-controls.js';
import { attachLivePanel,livePanelMarkup,liveReadout } from './live-controls.js';
import { attachErrorPanel,errorPanelMarkup,errorReadout } from './error-controls.js';
import { attachInferencePanel,inferencePanelMarkup,inferenceReadout } from './inference-controls.js';
import { attachCalibrationPanel,calibrationPanelMarkup,calibrationReadout } from './calibration-controls.js';
import { attachCheckpointPanel,checkpointPanelMarkup,checkpointReadout } from './checkpoint-controls.js';
import { attachValidationPanel,validationPanelMarkup,validationReadout } from './validation-controls.js';

const cameraButton=(action,text,label,key)=>'<button type="button" class="sl-controls-button" data-camera="'+action+
  '" aria-label="'+label+'" title="'+label+'" aria-keyshortcuts="'+key+'">'+text+'</button>';
const cameraMarkup=()=>{
  const travel=[
    ['forward','İleri','İleri git','W'],['back','Geri','Geri git','S'],
    ['left','Sola','Sola kay','A'],['right','Sağa','Sağa kay','D'],
    ['up','Yukarı','Yüksel','E'],['down','Aşağı','Alçal','Q'],
  ];
  const look=[
    ['turnLeft','↶','Sola dön','ArrowLeft'],['turnRight','↷','Sağa dön','ArrowRight'],
    ['lookUp','↑','Yukarı bak','ArrowUp'],['lookDown','↓','Aşağı bak','ArrowDown'],
    ['zoomIn','+','Yakınlaştır','+'],['zoomOut','−','Uzaklaştır','-'],
  ];
  return '<details class="sl-camera"><summary class="sl-controls-button">Kamera</summary>'+
    '<div class="sl-camera-panel"><div class="sl-camera-buttons" role="group" aria-label="Kamerayı hareket ettir">'+
    travel.map(button=>cameraButton(...button)).join('')+'</div>'+
    '<div class="sl-camera-buttons" role="group" aria-label="Dönüş ve yakınlık">'+
    look.map(button=>cameraButton(...button)).join('')+'</div>'+
    '<p>Sol tıkla seç • Sol sürükle dön • Sağ sürükle kaydır • Tekerlekle yakınlaş</p>'+
    '<p>W A S D hareket • Q E yükseklik • Ok tuşları bakış • Shift hızlı hareket</p></div></details>';
};

export function attachControls(canvas, navigation, session, signal) {
  const root = document.createElement('section');
  const axes = [
    ['sh','Stride H',1,4],['sw','Stride W',1,4],['ph','Padding H',0,2],['pw','Padding W',0,2],
    ['dh','Dilation H',1,4],['dw','Dilation W',1,4],['groups','Groups',1,2],
  ];
  root.className = 'simlearn-controls';
  root.setAttribute('aria-label','SimLearn kontrolleri');
  root.innerHTML = [
    '<style>',
    '.simlearn-controls{position:absolute;inset:0;z-index:6;pointer-events:none;container-type:inline-size;color:#eeeaf0;font:500 13px/1.38 system-ui,sans-serif}',
    '.simlearn-controls *{box-sizing:border-box}',
    '.simlearn-controls :is(button,select,input){color-scheme:dark}',
    '.sl-brand{position:absolute;left:26px;top:24px;padding:13px 20px 14px 16px;border:1px solid #564f56;border-left:4px solid #ffae62;background:#201e21f5}',
    '.sl-brand small,.sl-kicker{display:block;text-transform:uppercase;letter-spacing:.14em;font-weight:750;font-size:10px;color:#ffc386}',
    '.sl-brand h1{font-weight:720;letter-spacing:-.045em;font-size:32px;margin:0;line-height:1.13}',
    '.sl-brand p{color:#c7bfc8;margin:5px 0 0;font-size:12px}',
    '.sl-deck{position:absolute;left:50%;bottom:20px;transform:translateX(-50%);width:min(910px,calc(100% - 38px));',
    'background:#1d1b1ef5;border:1px solid #5f565e;border-top:3px solid #ffae62;box-shadow:0 10px 30px #07060880;padding:11px 14px;',
    'display:grid;grid-template-columns:minmax(0,1fr) auto;gap:7px 14px;pointer-events:auto}',
    '.sl-flow{grid-column:1/-1;border-bottom:1px solid #474147;padding-bottom:7px}',
    '.sl-flow-actions{display:flex;align-items:center;gap:6px 10px;flex-wrap:wrap}',
    '.sl-flow-actions label,.sl-flow-actions summary{font-weight:700;font-size:12px}',
    '.sl-flow-actions summary{cursor:pointer}',
    '.sl-flow-ports{position:absolute;right:0;bottom:100%;z-index:2;width:min(420px,78cqw);padding:10px 12px;',
    'margin:0;border:1px solid #615861;background:#252226;box-shadow:0 6px 18px #08070980;display:grid;grid-template-columns:49px 1fr;gap:5px}',
    '.sl-flow-ports dt{font-weight:750}.sl-flow-ports dd{margin:0;overflow-wrap:anywhere}',
    '.sl-flow-position{margin:4px 0 0;color:#d1c8d0;font-size:12px;overflow-wrap:anywhere}',
    '.sl-flow-actions button[hidden],.sl-flow-position[hidden]{display:none}',
    '.sl-readout{min-width:0}.sl-formula{margin:0;font:700 14px/1.45 Consolas,monospace;overflow-wrap:anywhere}',
    '.sl-meta{color:#bfb6c0;font-size:11px;margin:2px 0 0}.sl-meta[data-fault=true]{color:#ffad95;font-weight:750}',
    '.sl-actions,.sl-history,.sl-view{display:flex;align-items:center;gap:6px;flex-wrap:wrap}',
    '.sl-actions{justify-content:flex-end;align-self:start}.sl-seek{min-width:70px;flex:1;accent-color:#ffae62}',
    '.sl-controls-button,.sl-select{appearance:auto;color:#f2eef3;background:#302c31;border:1px solid #645c65;',
    'font:650 12px system-ui;border-radius:3px;padding:5px 8px;cursor:pointer;min-height:28px}',
    '.sl-controls-button:disabled{opacity:.47;cursor:default}',
    '.sl-controls-button:hover:not(:disabled),.sl-select:hover{background:#443c44}.sl-controls-button:focus-visible,.sl-select:focus-visible{outline:2px solid #69e2b8;outline-offset:2px}',
    '.sl-controls-button[data-primary]{background:#ffaf6a;border-color:#ffaf6a;color:#23130a}',
    '.sl-controls-button[data-primary]:hover{background:#ffc387}.sl-view{justify-content:flex-end}',
    '.sl-camera summary{display:list-item}.sl-camera[open] summary{border-color:#ffae62}',
    '.sl-camera-panel{position:absolute;bottom:calc(100% + 6px);right:0;z-index:3;width:min(440px,100%);',
    'background:#252226;border:1px solid #645c65;box-shadow:0 6px 18px #08070980;padding:9px}',
    '.sl-camera-buttons{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px;margin-bottom:5px}',
    '.sl-camera-buttons button{min-height:34px;padding:4px 2px}.sl-camera-panel p{font-size:11px;margin:4px 0;color:#d1c8d0}',
    '.sl-phase{font:650 11px Consolas,monospace;color:#bdb4bf;white-space:nowrap}',
    '.sl-window{pointer-events:auto;position:absolute;right:28px;top:55px;background:#252226;border:1px solid #5f565e;',
    'font-size:13px;color:#f0edf2;max-width:calc(100% - 40px);box-shadow:0 7px 18px #08070980}',
    '.sl-window{max-height:calc(100% - 185px);overflow:auto}',
    '.sl-links{right:auto;left:26px;top:130px;width:min(355px,calc(100% - 40px));max-height:calc(100% - 280px)}',
    '.sl-links:not([open]){width:auto}',
    '.sl-links .sl-select{width:100%;text-overflow:ellipsis}.sl-links ul{margin:4px 0;padding-left:18px}',
    '.sl-links dl{margin:0}.sl-links dt{font-weight:700}.sl-links dd{margin:0 0 8px}',
    '.sl-links summary{padding:6px 9px}.sl-links button[hidden]{display:none}',
    '.sl-window summary{padding:8px 12px;font-weight:720;cursor:pointer}.sl-window[open] summary{border-bottom:1px solid #49414a}',
    '.sl-parameters{width:257px;max-width:100%;padding:10px 12px}.sl-parameters label{display:grid;gap:3px;font-size:11px;font-weight:700}',
    '.sl-axes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:8px 0}',
    '.sl-axes input{width:100%;background:#211f22;color:#f6f3f6;border:1px solid #645c65;font:680 14px Consolas,monospace;',
    'padding:4px 6px;min-height:27px;border-radius:3px}.sl-parameters p{margin:7px 0;color:#c7bdc8;font-size:11px}',
    '.sl-select-grid[hidden],.sl-select-grid label[hidden]{display:none}',
    '.sl-split-form input{width:100%;box-sizing:border-box;color:#f2eef3;background:#211f22;border:1px solid #645c65;padding:5px 7px;border-radius:3px}',
    '.sl-split-form{border-bottom:1px solid #504850;padding-bottom:8px}.sl-split-form .sl-split-help{margin:7px 0}',
    '.sl-intake{width:min(320px,calc(100% - 36px));max-height:calc(100% - 185px);overflow:auto}',
    '.sl-intake[hidden],.sl-window[hidden]{display:none}',
    '.sl-intake-body{padding:10px 12px;display:grid;gap:8px}',
    '.sl-select-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}',
    '.sl-select-grid label,.sl-intake-form label{display:grid;gap:3px;font-size:11px;font-weight:700;min-width:0}',
    '.sl-select-grid select{width:100%;text-overflow:ellipsis}',
    '.sl-evidence{margin:0;padding:2px 0;font-size:11px}.sl-evidence div{display:grid;grid-template-columns:89px 1fr;',
    'gap:4px;border-bottom:1px solid #474147;padding:3px 0}.sl-evidence dt{font-weight:750}.sl-evidence dd{margin:0;overflow-wrap:anywhere}',
    '.sl-intake-form[hidden]{display:none}.sl-intake-form{display:grid;gap:5px;padding:8px 0}.sl-intake-form input{max-width:100%}',
    '.sl-intake-form p,.sl-intake-body p{font-size:11px;margin:2px 0;color:#c6bdc6}',
    '.sl-source-preview{display:block;max-width:100%;max-height:125px;object-fit:contain;background:#343035}.sl-source-preview[hidden]{display:none}',
    '@container(max-width:690px){.sl-deck{grid-template-columns:1fr;padding:7px 9px;gap:5px;bottom:12px}.sl-actions,.sl-view{justify-content:flex-start}',
    '.sl-brand{top:12px;left:12px}.sl-brand h1{font-size:23px}.sl-brand p{display:none}',
    '.sl-links{left:12px;top:95px;z-index:1}.sl-window:not(.sl-links){top:131px;right:12px;max-height:calc(100% - 345px)}}',
    '@container(min-width:560px) and (max-width:690px){',
    '.simlearn-controls:is([data-mode="rgb"],[data-mode="backbone"],[data-mode="loss"]) .sl-window:not(.sl-links){top:12px}}',
    '</style>',
    '<header class="sl-brand"><small>SimLearn / CNN</small><h1>Konvolüsyon</h1>',
    '<p>Genel görünümde bölüm etiketlerini seç.</p></header>',
    '<details class="sl-window sl-links"><summary>Teknik bağlantılar</summary><div class="sl-intake-body">',
    '<label>Port bağlantısı <select class="sl-select" name="link"></select></label>',
    '<div class="sl-link-readout"></div><div class="sl-actions">',
    '<button type="button" class="sl-controls-button" name="showLink">3B bağlantıyı göster</button>',
    '<button type="button" class="sl-controls-button" name="visitLink">Bağlı bölüme git</button></div>',
    '<details><summary>Kavram ilişkileri</summary><ul></ul></details>',
    '<details><summary>Araştırma kapsamı ve bağlam</summary><dl></dl></details></div></details>',
    '<details class="sl-window"><summary>Pencere ayarları</summary><form class="sl-parameters">',
    '<label>Deney<select class="sl-select sl-preset" name="preset">',
    ...Object.entries(presetNames).map(([id,name])=>'<option value="'+id+'">'+name+'</option>'),
    '</select></label><div class="sl-axes">',
    ...axes.map(([id,label,min,max])=>'<label>'+label+'<input name="'+id+'" type="number" required step="1" min="'+min+'" max="'+max+'"></label>'),
    '<label>Çekirdek<select class="sl-select" name="kernel"><option>2×2</option><option>1×1</option></select></label>',
    '</div><p>1×1: S04 çekirdeklerinin üst satır toplamı. Groups: her filtre yalnız kendi giriş grubunu okur.</p>',
    '<button class="sl-controls-button" type="submit">Ayarları uygula</button></form></details>',
    '<details class="sl-window sl-intake" hidden><summary>Kaynak ve denetim</summary><div class="sl-intake-body">',
    '<div class="sl-select-grid"><label>Karar kaydı<select class="sl-select" name="cases"></select></label>',
    '<label>Fiziksel grup<select class="sl-select" name="groups"></select></label>',
    '<label>Örnek kimliği<select class="sl-select" name="samples"></select></label>',
    '<label>Sınıf filtresi<select class="sl-select" name="classes"><option value="all">Tüm sınıflar</option><option value="0">Cıvata</option><option value="1">Somun</option><option value="2">Pul</option></select></label>',
    '<label>Çekim dilimi<select class="sl-select" name="field"><option value="camera">Kamera</option><option value="lighting">Işık</option><option value="background">Arka plan</option></select></label>',
    '<label>Dilim değeri<select class="sl-select" name="value"></select></label></div>',
    '<img class="sl-source-preview" alt="Seçili yerel kare" hidden><dl class="sl-evidence"></dl>',
    '<details><summary>Yerel manifest bağla</summary><form class="sl-intake-form">',
    '<label>Manifest JSON<input name="manifest" type="file" accept=".json,application/json" required></label>',
    '<label>İsteğe bağlı JPEG / PNG kareleri<input name="images" type="file" accept="image/jpeg,image/png" multiple></label>',
    '<button type="submit" class="sl-controls-button">Yeni sürümü bağla</button>',
    '<p>Dosyalar bu tarayıcıda okunur. Örnek kimliği ve alan sözleşmesi proje planında.</p><p class="sl-upload-status" role="status"></p></form></details></div></details>',
    splitPanelMarkup(),
    rgbPanelMarkup(),
    neuronPanelMarkup(),
    poolingPanelMarkup(),
    bnPanelMarkup(),
    backbonePanelMarkup(),
    lossPanelMarkup(),
    backwardPanelMarkup(),
    optimizerPanelMarkup(),
    trainingPanelMarkup(),
    imbalancePanelMarkup(),
    metricPanelMarkup(),
    validationPanelMarkup(),
    checkpointPanelMarkup(),
    calibrationPanelMarkup(),
    inferencePanelMarkup(),
    errorPanelMarkup(),
    livePanelMarkup(),
    transferPanelMarkup(),
    '<div class="sl-deck">',flowMarkup(),
    '<div class="sl-readout"><span class="sl-kicker"></span><p class="sl-formula"></p><p class="sl-meta"></p></div>',
    '<div class="sl-actions">',
    '<button class="sl-controls-button" data-primary data-action="focus" type="button">Odaklan · F</button>',
    '<button class="sl-controls-button" data-action="step" type="button">Tek adım · N</button>',
    '<button class="sl-controls-button" data-action="restart" type="button">Baştan başlat</button>',
    '<select class="sl-select sl-speed" aria-label="Hesap oynatma hızı"><option value="0.25">0,25×</option><option value="0.5">0,5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select>',
    '</div>',
    '<div class="sl-history"><select class="sl-select sl-branch" aria-label="Deneme dalı"></select>',
    '<input class="sl-seek" type="range" aria-label="Hesap geçmişi" min="0" max="0" value="0">',
    '<span class="sl-phase"></span><button class="sl-controls-button" data-action="follow" type="button">Günceli izle</button></div>',
    '<div class="sl-view">',cameraMarkup(),'<button class="sl-controls-button" data-action="overview" type="button">Genel · G</button>',
    '<button class="sl-controls-button" data-action="resetView" type="button">Kamerayı sıfırla</button></div></div>',
  ].join('');
  canvas.parentElement.append(root);
  signal.addEventListener('abort', () => root.remove(), { once:true });
  const find = (selector) => root.querySelector(selector);
  const renderFlow=attachFlow(find('.sl-flow'),session,navigation,signal);
  const renderRelationships=relationshipPanel(find('.sl-links'),navigation,session,signal);
  const branch = find('.sl-branch');
  const seek = find('.sl-seek');
  const speed = find('.sl-speed');
  const caption = find('.sl-kicker');
  const formula = find('.sl-formula');
  const meta = find('.sl-meta');
  const phase = find('.sl-phase');
  const form = find('.sl-parameters');
  const renderIntake=attachIntakePanel(root,session,signal);
  const intakePanel=find('.sl-intake');
  const splitPanel=find('.sl-split');
  const renderSplit=attachSplitPanel(root,session,signal);
  const rgbPanel=find('.sl-rgb');
  const renderRGB=attachRGBPanel(rgbPanel,session,signal);
  const neuronPanel=find('.sl-neuron');
  const renderNeuron=attachNeuronPanel(neuronPanel,session,signal);
  const poolingPanel=find('.sl-pooling');
  const renderPooling=attachPoolingPanel(poolingPanel,session,signal);
  const bnPanel=find('.sl-bn');
  const renderBN=attachBNPanel(bnPanel,session,signal);
  const backbonePanel=find('.sl-backbone');
  const renderBackbone=attachBackbonePanel(backbonePanel,session,signal);
  const lossPanel=find('.sl-loss');
  const renderLoss=attachLossPanel(lossPanel,session,signal);
  const backwardPanel=find('.sl-backward');
  const renderBackward=attachBackwardPanel(backwardPanel,session,signal);
  const optimizerPanel=find('.sl-optimizer');
  const renderOptimizer=attachOptimizerPanel(optimizerPanel,session,signal);
  const trainingPanel=find('.sl-training');
  const renderTraining=attachTrainingPanel(trainingPanel,session,signal);
  const imbalancePanel=find('.sl-imbalance');
  const renderImbalance=attachImbalancePanel(imbalancePanel,session,signal);
  const metricPanel=find('.sl-metrics');
  const renderMetric=attachMetricPanel(metricPanel,session,signal);
  const transferPanel=find('.sl-transfer');
  const renderTransfer=attachTransferPanel(transferPanel,session,navigation,signal);
  const livePanel=find('.sl-live');
  const renderLive=attachLivePanel(livePanel,session,signal);
  const errorPanel=find('.sl-errors');
  const renderErrors=attachErrorPanel(errorPanel,session,signal);
  const inferencePanel=find('.sl-inference');
  const renderInference=attachInferencePanel(inferencePanel,session,signal);
  const calibrationPanel=find('.sl-calibration');
  const renderCalibration=attachCalibrationPanel(calibrationPanel,session,signal);
  const checkpointPanel=find('.sl-checkpoint');
  const renderCheckpoint=attachCheckpointPanel(checkpointPanel,session,signal);
  const validationPanel=find('.sl-validation');
  const renderValidation=attachValidationPanel(validationPanel,session,signal);
  const windowPanel=form.closest('details');
  const preset = find('.sl-preset');
  const fields = Object.fromEntries(technicalKeys.map((key) => [key,form.elements.namedItem(key)]));
  let configuredBranch;
  function loadFields(config) {
    for (const key of technicalKeys) fields[key].value = config[key];
    preset.value = Object.keys(presets).find((id)=>technicalKeys.every((key)=>presets[id][key]===config[key])) ?? 'custom';
  }
  form.addEventListener('submit',(event)=>{
    event.preventDefault();
    const values = Object.fromEntries(technicalKeys.map((key)=>[key,key==='kernel'?fields[key].value:fields[key].valueAsNumber]));
    session.configure(values);
    windowPanel.open = false;
  },{ signal });
  form.addEventListener('change',(event)=>{
    if (event.target === preset) {
      if (presets[preset.value]) {
        loadFields(presets[preset.value]);
        session.configure(presets[preset.value]);
      }
    } else {
      preset.value = 'custom';
    }
  },{ signal });
  const actions = {
    focus:navigation.focus, overview:navigation.overview, resetView:navigation.reset,
    step:session.step, restart:session.restart, follow:session.follow,
  };
  root.addEventListener('click',(event) => {
    const cameraAction=event.target.closest('button[data-camera]')?.dataset.camera;
    if(cameraAction){
      navigation.nudge(cameraAction);
      return;
    }
    const name = event.target.closest('button[data-action]')?.dataset.action;
    if (name) actions[name]();
  }, { signal });
  speed.addEventListener('change',() => session.speed(Number(speed.value)),{ signal });
  branch.addEventListener('change',() => {
    const info = session.branches().find(({ id })=>id===branch.value);
    if (info) session.seek(info.latest,info.id);
  },{ signal });
  seek.addEventListener('input',() => session.seek(Number(seek.value),branch.value),{ signal });

  const phaseNames = {
    ready:'Hazır', window:'Pencere', multiply:'Çarpım ve birikim', subtotal:'Kanal toplamı', bias:'Bias ekleme', commit:'Çıkışa yaz',
  };
  let branchKey='';
  let shownMode;
  return (frame) => {
    renderFlow(frame);
    const { snapshot, error, engine, config, totalSteps, latestIndex, historical } = frame;
    const intake=frame.mode==='intake';
    const splitting=frame.mode==='split';
    const rgb=frame.mode==='rgb';
    const neuron=frame.mode==='neuron';
    const pooling=frame.mode==='pooling';
    const bn=frame.mode==='bn';
    const backbone=frame.mode==='backbone';
    const loss=frame.mode==='loss';
    const backward=frame.mode==='backward';
    const optimizer=frame.mode==='optimizer';
    const training=frame.mode==='training';
    const imbalance=frame.mode==='imbalance';
    const metrics=frame.mode==='metrics';
    const validation=frame.mode==='validation';
    const checkpoint=frame.mode==='checkpoint';
    const calibration=frame.mode==='calibration';
    const inference=frame.mode==='inference';
    const errors=frame.mode==='errors';
    const live=frame.mode==='live';
    const transfer=frame.mode==='transfer';
    const convolution=frame.mode==='convolution';
    windowPanel.hidden=!convolution||snapshot.scenario_id==='S07';
    if(windowPanel.hidden)windowPanel.open=false;
    if (shownMode!==frame.mode) {
      shownMode=frame.mode;
      root.dataset.mode=frame.mode;
      renderRelationships(frame.mode);
      find('h1').textContent={intake:'Veri kökeni ve kalite',split:'Gruplu bölme ve sızıntı',rgb:'RGB giriş izi',
        neuron:'Nöron ve aktivasyon',pooling:'Pooling ve alıcı alan',bn:'BatchNorm ve running durum',backbone:'CNN topolojisi ve backbone',
        loss:'Karar ve kayıp',backward:'Geri yayılım',optimizer:'Optimizer ve öğrenme oranı',convolution:'Konvolüsyon',
        training:'Mini-batch ve eğitim',imbalance:'Sınıf dengesizliği',metrics:'Sınıflandırma metrikleri',validation:'Doğrulama ve seçim',checkpoint:'Checkpoint ve sürdürme',calibration:'Kalibrasyon ve reddetme',inference:'Dondurulmuş çıkarım ve test',errors:'Hata dilimleri ve grup belirsizliği',live:'Canlı CNN eğitimi',transfer:'ResNet18 transferi'}[frame.mode];
      intakePanel.hidden=!intake;
      splitPanel.hidden=!splitting;
      rgbPanel.hidden=!rgb;
      neuronPanel.hidden=!neuron;
      poolingPanel.hidden=!pooling;
      bnPanel.hidden=!bn;
      backbonePanel.hidden=!backbone;
      lossPanel.hidden=!loss;
      backwardPanel.hidden=!backward;
      optimizerPanel.hidden=!optimizer;
      trainingPanel.hidden=!training;
      imbalancePanel.hidden=!imbalance;
      metricPanel.hidden=!metrics;
      validationPanel.hidden=!validation;
      checkpointPanel.hidden=!checkpoint;
      calibrationPanel.hidden=!calibration;
      inferencePanel.hidden=!inference;
      errorPanel.hidden=!errors;
      livePanel.hidden=!live;
      transferPanel.hidden=!transfer;
    }
    const branches=session.branches();
    const key=branches.map(({ id })=>id).join('/');
    if (branchKey!==key) {
      branchKey=key;
      branch.replaceChildren(...branches.map(({ id })=>new Option(id,id)));
    }
    if (convolution && snapshot.branch_id === frame.activeBranch && configuredBranch !== frame.activeBranch) {
      loadFields(config);
      configuredBranch = frame.activeBranch;
    }
    branch.value = snapshot.branch_id;
    seek.max = String(latestIndex);
    seek.value = String(snapshot.index);
    seek.disabled = latestIndex === 0;
    root.dataset.snapshot = snapshot.snapshot_id;
    root.dataset.phase = convolution?frame.phase.type:snapshot.type;
    root.dataset.state = snapshot.state;
    root.dataset.event = snapshot.event_id;
    root.dataset.operation = snapshot.op_id;
    root.dataset.committed=intake?(snapshot.state==='Q08'?String(frame.data.product.accepted.length):'0'):
      splitting?(snapshot.state==='Q08'&&frame.result?.output?'1':'0'):
      rgb?(snapshot.state==='Q08'&&!frame.stale?String(frame.result.items.length):'0'):
      optimizer&&frame.result?.next?(!frame.stale&&['commit','forward','loss','publish'].includes(snapshot.type)?'1':'0'):
      convolution?String(snapshot.committed):((snapshot.state==='Q08'||(validation||calibration)&&snapshot.state==='Q05')&&!frame.stale?'1':'0');
    phase.textContent=snapshot.index+'/'+totalSteps;
    if (intake) {
      const readout=intakeReadout(frame);
      caption.textContent=readout.caption;
      formula.textContent=readout.text;
      meta.dataset.fault='false';
      meta.textContent=readout.meta;
      renderIntake(frame);
      return;
    }
    if (splitting) {
      const readout=splitReadout(frame);
      caption.textContent=readout.caption;
      formula.textContent=readout.text;
      meta.dataset.fault=String(readout.fault);
      meta.textContent=readout.meta;
      renderSplit(frame);
      return;
    }
    if (rgb) {
      const readout=rgbReadout(frame);
      caption.textContent=readout.caption;
      formula.textContent=readout.text;
      meta.dataset.fault=String(readout.fault);
      meta.textContent=readout.meta;
      renderRGB(frame);
      return;
    }
    if (neuron) {
      const readout=neuronReadout(frame);
      caption.textContent=readout.caption;
      formula.textContent=readout.text;
      meta.dataset.fault=String(readout.fault);
      meta.textContent=readout.meta;
      renderNeuron(frame);
      return;
    }
    if (pooling) {
      const readout=poolingReadout(frame);
      caption.textContent=readout.caption;
      formula.textContent=readout.text;
      meta.dataset.fault=String(readout.fault);
      meta.textContent=readout.meta;
      renderPooling(frame);
      return;
    }
    if (bn) {
      const readout=bnReadout(frame);
      caption.textContent=readout.caption;
      formula.textContent=readout.text;
      meta.dataset.fault=String(readout.fault);
      meta.textContent=readout.meta;
      renderBN(frame);
      return;
    }
    if (backbone) {
      const readout=backboneReadout(frame);
      caption.textContent=readout.caption;
      formula.textContent=readout.text;
      meta.dataset.fault=String(readout.fault);
      meta.textContent=readout.meta;
      renderBackbone(frame);
      return;
    }
    if (loss) {
      const readout=lossReadout(frame);
      caption.textContent=readout.caption;
      formula.textContent=readout.text;
      meta.dataset.fault=String(readout.fault);
      meta.textContent=readout.meta;
      renderLoss(frame);
      return;
    }
    if (backward) {
      const readout=backwardReadout(frame);
      caption.textContent=readout.caption;
      formula.textContent=readout.text;
      meta.dataset.fault=String(readout.fault);
      meta.textContent=readout.meta;
      renderBackward(frame);
      return;
    }
    if (optimizer) {
      const readout=optimizerReadout(frame);
      caption.textContent=readout.caption;
      formula.textContent=readout.text;
      meta.dataset.fault=String(readout.fault);
      meta.textContent=readout.meta;
      renderOptimizer(frame);
      return;
    }
    if (training) {
      const readout=trainingReadout(frame);
      caption.textContent=readout.caption;
      formula.textContent=readout.text;
      meta.dataset.fault=String(readout.fault);
      meta.textContent=readout.meta;
      renderTraining(frame);
      return;
    }
    if (imbalance) {
      const readout=imbalanceReadout(frame);
      caption.textContent=readout.caption;
      formula.textContent=readout.text;
      meta.dataset.fault=String(readout.fault);
      meta.textContent=readout.meta;
      renderImbalance(frame);
      return;
    }
    if (metrics) {
      const readout=metricReadout(frame);
      caption.textContent=readout.caption;
      formula.textContent=readout.text;
      meta.dataset.fault=String(readout.fault);
      meta.textContent=readout.meta;
      renderMetric(frame);
      return;
    }
    if (transfer) {
      const readout=transferReadout(frame);
      caption.textContent=readout.caption;
      formula.textContent=readout.text;
      meta.dataset.fault=String(readout.fault);
      meta.textContent=readout.meta;
      renderTransfer(frame);
      return;
    }
    if (live) {
      const readout=liveReadout(frame);
      caption.textContent=readout.caption;
      formula.textContent=readout.text;
      meta.dataset.fault=String(readout.fault);
      meta.textContent=readout.meta;
      renderLive(frame);
      return;
    }
    if (errors) {
      const readout=errorReadout(frame);
      caption.textContent=readout.caption;
      formula.textContent=readout.text;
      meta.dataset.fault=String(readout.fault);
      meta.textContent=readout.meta;
      renderErrors(frame);
      return;
    }
    if (inference) {
      const readout=inferenceReadout(frame);
      caption.textContent=readout.caption;
      formula.textContent=readout.text;
      meta.dataset.fault=String(readout.fault);
      meta.textContent=readout.meta;
      renderInference(frame);
      return;
    }
    if (calibration) {
      const readout=calibrationReadout(frame);
      caption.textContent=readout.caption;
      formula.textContent=readout.text;
      meta.dataset.fault=String(readout.fault);
      meta.textContent=readout.meta;
      renderCalibration(frame);
      return;
    }
    if (checkpoint) {
      const readout=checkpointReadout(frame);
      caption.textContent=readout.caption;
      formula.textContent=readout.text;
      meta.dataset.fault=String(readout.fault);
      meta.textContent=readout.meta;
      renderCheckpoint(frame);
      return;
    }
    if (validation) {
      const readout=validationReadout(frame);
      caption.textContent=readout.caption;
      formula.textContent=readout.text;
      meta.dataset.fault=String(readout.fault);
      meta.textContent=readout.meta;
      renderValidation(frame);
      return;
    }
    caption.textContent = snapshot.scenario_id+' · ' + (isDerived(config) ? 'Analitik türetim' : 'Analitik örnek') + ' / O09' +
      (historical ? ' / GEÇMİŞ' : '');
    formula.textContent = error ?? (engine ? windowDescription(frame) : 'batch.X veya filtre ağırlığı bekleniyor.');
    const options = 's=' + config.sh + '×' + config.sw + '  p=' + config.ph + '×' + config.pw + '  d=' + config.dh + '×' + config.dw + '  groups=' + config.groups;
    meta.dataset.fault = String(!engine);
    meta.textContent = engine ? options + '  ·  ' + snapshot.committed + '/' + engine.size + ' çıktı  ·  ' +
      phaseNames[frame.phase.type] + (snapshot.state === 'Q08' ? '  ·  fwd.conv hazır' : '')
      : 'Q01 · Bu dalın çıktısı bekliyor. Pencere eksenlerini kontrol et.';
  };
}
