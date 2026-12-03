import concepts from '../assets/concepts.json' with {type:'json'};
import mechanisms from '../assets/mechanisms.json' with {type:'json'};
import source from '../assets/simulation.json' with {type:'json'};

const operationStations=Object.freeze({
  O01:'intake',O02:'intake',O03:'intake',O04:'split',O05:'rgb',O06:'rgb',
  O07:'neuron',O08:'neuron',O09:'convolution',O10:'pooling',O11:'bn',O12:'backbone',
  O13:'neuron',O14:'loss',O15:'training',O16:'backward',O17:'optimizer',O18:'training',
  O19:'validation',O20:'transfer',O21:'imbalance',O22:'inference',O23:'metrics',O24:'errors',
  O25:'calibration',O26:'checkpoint',O27:'rgb',O28:'backbone',O29:'training',O30:'validation',
  O31:'rgb',
});
const operations=new Map(source.operations.map(operation=>[operation.id,Object.freeze(operation)]));
const nodes=new Map(concepts.nodes.map(node=>[node.id,node]));
export const operationLinks=Object.freeze(source.connections.map(link=>Object.freeze({
  ...link,from:operationStations[link.from_operation],to:operationStations[link.to_operation],
})));

export function sectionRelationships(mode){
  const ids=mode==='live'?['O20','O22','O26','O28','O29','O30']:
    Object.keys(operationStations).filter(id=>operationStations[id]===mode);
  const scope=new Set(mechanisms.mechanisms.filter(item=>item.operation_ids.some(id=>ids.includes(id)))
    .flatMap(item=>item.concept_ids));
  return {
    links:operationLinks.filter(link=>ids.includes(link.from_operation)||ids.includes(link.to_operation)),
    concepts:concepts.edges.filter(link=>scope.has(link.source_id)||scope.has(link.target_id)),
  };
}

function element(tag,value){
  const item=document.createElement(tag);
  item.textContent=value;
  return item;
}

export function relationshipPanel(panel,navigation,session,signal){
  const linkSelect=panel.querySelector('select');
  const detail=panel.querySelector('.sl-link-readout');
  const conceptList=panel.querySelector('ul');
  const context=panel.querySelector('dl');
  const show=panel.querySelector('[name=showLink]');
  const visit=panel.querySelector('[name=visitLink]');
  for(const node of nodes.values()){
    if(node.scope_category==='A')continue;
    context.append(element('dt',node.id+' · '+node.name),
      element('dd',node.description+' Sınır: '+node.stop_boundary));
  }
  let links=[],selected=null,mode;
  function select(){
    selected=links.find(link=>link.id===linkSelect.value);
    navigation.clearLink();
    if(!selected)return;
    const link=selected;
    detail.replaceChildren(element('strong',link.source_field+' → '+link.target_field),
      element('p',operations.get(link.from_operation).name+' → '+operations.get(link.to_operation).name),
      element('p',link.description),element('p','Kaynak koşulu: '+link.condition));
    show.disabled=link.from===link.to;
    visit.hidden=link.from===link.to;
  }
  linkSelect.addEventListener('change',select,{signal});
  panel.addEventListener('toggle',()=>{if(!panel.open)navigation.clearLink();},{signal});
  show.addEventListener('click',()=>{if(selected)navigation.showLink(selected);},{signal});
  visit.addEventListener('click',()=>{
    if(!selected)return;
    session.switchMode(selected.from===mode?selected.to:selected.from);
    navigation.focus();
  },{signal});
  return next=>{
    mode=next;
    const related=sectionRelationships(mode);
    links=related.links;
    linkSelect.replaceChildren(...links.map(link=>new Option(
      link.id+' · '+operations.get(link.from_operation).id+' → '+operations.get(link.to_operation).id+
        ' · '+link.target_field,link.id)));
    conceptList.replaceChildren(...related.concepts.map(link=>element('li',
      link.id+' · '+nodes.get(link.source_id).name+' → '+nodes.get(link.target_id).name+'. '+link.description)));
    select();
  };
}
