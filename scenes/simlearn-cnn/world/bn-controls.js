import { bnDefaults, normSelection } from '../state/bn-run.js';
import { cellAddress } from '../state/neuron-run.js';
import { valueText as val } from './design.js';

const sources={s05:'S05 · Kaynak örneği',conv:'L027 · Konvolüsyon çıkışı',
  comparison:'S05 · Kaydırılmış örnekler',singleton:'S05 · Tek değer probu'};
const modes={paired:'Train → eval',train:'Yalnız train',eval:'Yalnız eval'};
const methods={batch:'BatchNorm',group:'GroupNorm'};
const vector=values=>'['+values.map(val).join(', ')+']';
const bufferPair=(buffer,c)=>vector([buffer.mean[c],buffer.variance[c]]);

export function bnReadout(frame) {
  const {snapshot,config,result,error,historical}=frame;
  const caption=snapshot.scenario_id+' · '+(config.source==='s05'?'Analitik örnek':'Analitik türetim')+
    ' / O11 · '+methods[config.method]+(historical?' / GEÇMİŞ':'');
  const emit=(text,meta='')=>({caption,text,meta,fault:!!error});
  if (error) return emit(error,frame.stale?'L028 · Çıkış geçersiz.':'Q01 · Çıkış bekliyor.');

  const {pass,cell,unit}=normSelection(frame);
  const {shape,mode,method,epsilon}=pass;
  const address=cellAddress(shape,cell.i);
  const [,c]=address;
  const coord='NCHW '+vector(address);
  const lane=method==='batch'?'Kanal '+c:'Örnek '+address[0]+' · Grup '+(unit.unit%pass.groups);
  const statistics='μ '+val(unit.mean)+' · v '+val(unit.variance);
  const affine=val(cell.gamma)+' × '+val(cell.hat)+' + ('+val(cell.beta)+') = '+val(cell.y);
  const normalize='('+val(cell.x)+' − '+val(unit.mean)+') / √('+val(unit.variance)+' + '+val(epsilon)+') = '+val(cell.hat);
  const upstream=result.upstream?' · L027 '+result.upstream.snapshot_id:'';
  switch (snapshot.type) {
    case 'ready':
      return emit(result.title+' · '+modes[config.mode],shape.join(' × ')+' · '+lane+upstream);
    case 'samples':
      return emit(coord+' · x = '+val(cell.x),lane+' · '+unit.count+' değer · '+(method==='batch'?'N × H × W':'C/G × H × W'));
    case 'mean':
      return emit('μ = Σx / '+unit.count+' = '+val(unit.mean),lane+' · '+coord+' · x = '+val(cell.x));
    case 'variance':
      return emit('Σ(x−μ)² = '+val(unit.squareSum)+' · v = '+val(unit.squareSum)+' / '+unit.count+' = '+val(unit.variance),
        unit.unbiased===null?lane:'Running varyansı için '+val(unit.squareSum)+' / '+(unit.count-1)+' = '+val(unit.unbiased));
    case 'normalize':
    case 'eval-normalize':
      return emit(normalize,coord+' · x̂ · '+(unit.fixed?'Sabit running '+pass.running.version:lane));
    case 'affine':
    case 'eval-affine':
      return emit('y = '+affine,coord+' · γx̂ + β · '+mode);
    case 'pending':
      return emit('Running [μ, v] '+bufferPair(pass.running,c)+' → '+bufferPair(pass.pending,c),
        '(1−m) × önceki + m × [μ, vᵤ] · BN m='+val(pass.momentum)+' · Aday '+pass.pending.version);
    case 'eval-read':
      return emit(unit.fixed?'Sabit running [μ, v] = '+bufferPair(pass.running,c):'Örneğe ait grup istatistiği · '+statistics,
        unit.fixed?pass.running.version+' · Eval yazımı: 0 · x='+val(cell.x):lane+' · Running buffer yok');
    case 'backward': {
      const term=result.gradient.terms[cell.i], totals=result.gradient.totals[cell.unit];
      return emit('dx = '+val(unit.invstd)+'/'+unit.count+' × ('+unit.count+' × '+val(term.dHat)+' − ('+val(totals.sum)+') − '+val(cell.hat)+' × '+val(totals.sumHat)+') = '+val(term.dx),
        'dŷ = dy × γ · dy '+val(term.dy)+' · dγ['+c+'] '+val(result.gradient.dgamma[c])+' · dβ['+c+'] '+val(result.gradient.dbeta[c])+' · '+coord);
    }
    case 'eval-derivative': {
      const term=result.evalGradient.terms[cell.i];
      return emit('dx = '+val(term.dy)+' × '+val(cell.gamma)+' × '+val(unit.invstd)+' = '+val(term.dx),
        coord+' · Sabit running · Yerel giriş türevi · Eval yazımı: 0');
    }
    case 'publish':
      return emit('L028 · '+mode+' y = '+val(cell.y)+' · '+coord,
        snapshot.snapshot_id+' · '+(pass.running?.version??'GroupNorm · Running buffer yok')+
        (result.train?.pending?' · fwd.bn_pending hazır':'')+upstream);
  }
}

const options=items=>Object.entries(items).map(([id,label])=>'<option value="'+id+'">'+label+'</option>').join('');
export function bnPanelMarkup() {
  return '<details class="sl-window sl-intake sl-bn" hidden><summary>Normalizasyon ayarları</summary><div class="sl-intake-body">'+
    '<form class="sl-split-form"><div class="sl-select-grid">'+
    '<label>Girdi<select class="sl-select" name="source">'+options(sources)+'</select></label>'+
    '<label>Yöntem<select class="sl-select" name="method">'+options(methods)+'</select></label>'+
    '<label>Model modu<select class="sl-select" name="mode">'+options(modes)+'</select></label>'+
    '<label>Gruplar<input name="groups" type="number" required step="1" min="1"></label>'+
    '<label>BN momentumu<input name="momentum" type="number" required step="any" min="0" max="1"></label>'+
    '<label>Epsilon ε<input name="epsilon" type="number" required step="any" min="0"></label>'+
    '<label>Ölçek γ<input name="gamma" type="number" required step="any"></label>'+
    '<label>Kaydırma β<input name="beta" type="number" required step="any"></label>'+
    '<label>Tek hücrelik dy probu<input name="grad" type="number" required step="any"></label>'+
    '<label>Eval giriş türevi<select class="sl-select" name="evalDerivative"><option value="false">Kapalı</option><option value="true">Açık prob</option></select></label>'+
    '</div><p class="sl-bn-note"></p><button type="submit" class="sl-controls-button">Deney dalını uygula</button></form>'+
    '<div class="sl-select-grid"><label>NCHW hücresi<select class="sl-select" name="inspect"></select></label></div></div></details>';
}

export function attachBNPanel(panel,session,signal) {
  const form=panel.querySelector('form');
  const inspector=panel.querySelector('[name=inspect]');
  const field=name=>form.elements.namedItem(name);
  const note=panel.querySelector('.sl-bn-note');
  let branch,pass;
  function fields() {
    const group=field('method').value==='group';
    const mode=field('mode').value;
    for (const [name,show] of Object.entries({groups:group,momentum:!group&&mode!=='eval',
      evalDerivative:!group&&mode!=='train',grad:mode!=='eval'||!group&&field('evalDerivative').value==='true'})) {
      field(name).disabled=!show;
      field(name).closest('label').hidden=!show;
    }
    note.textContent=group?'N içinde C/G × H × W · Ayrı running buffer kullanılmaz.':
      'BN momentumu yalnız running istatistiğine uygulanır. dy probu tek bir çıktı hücresine verilir.';
  }
  form.addEventListener('change',fields,{signal});
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const values=Object.fromEntries(Object.entries(bnDefaults).map(([name,fallback])=>{
      const element=field(name);
      return [name,typeof fallback==='number'?element.valueAsNumber:typeof fallback==='boolean'?element.value==='true':element.value];
    }));
    session.configureBN(values);
  },{signal});
  inspector.addEventListener('change',()=>session.select(Number(inspector.value)),{signal});
  return frame=>{
    if (branch!==frame.snapshot.branch_id) {
      branch=frame.snapshot.branch_id;
      for (const [name,value] of Object.entries(frame.config)) field(name).value=String(value);
      fields();
    }
    const selected=frame.error?null:normSelection(frame);
    const next=selected?.pass;
    if (pass!==next) {
      pass=next;
      inspector.replaceChildren(...(pass?.cells.map(({i})=>new Option(vector(cellAddress(pass.shape,i)),String(i)))??[]));
    }
    inspector.parentElement.hidden=!selected;
    if (selected) inspector.value=String(selected.cell.i);
  };
}
