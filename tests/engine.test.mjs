import {test} from 'node:test';
import assert from 'node:assert/strict';
import {check, OK, NA, isDeviation} from '../engine.js';
import {defaults} from '../rules.js';

const types=['IFCELEMENT','IFCGEOMODEL','IFCEARTHWORKSCUT','IFCEARTHWORKSFILL',
  'IFCOPENINGELEMENT','IFCRELVOIDSELEMENT','IFCRELAGGREGATES','IFCRELDEFINESBYPROPERTIES',
  'IFCPROPERTYSET','IFCPROPERTYSINGLEVALUE'];
const W=Object.fromEntries(types.map((type,index)=>[type,index+1]));
const ref=value=>({value});
const elementTypes=[W.IFCGEOMODEL,W.IFCEARTHWORKSCUT,W.IFCEARTHWORKSFILL,W.IFCOPENINGELEMENT];
function apiFor(lines){
  return {
    GetLineIDsWithType(_id,type,inherit){
      const ids=[...lines.keys()].filter(n=>lines.get(n).type===type||
        (inherit&&type===W.IFCELEMENT&&elementTypes.includes(lines.get(n).type)));
      return {size:()=>ids.length,get:i=>ids[i]};
    },
    GetLine(_id,n){return lines.get(n)},
    GetNameFromTypeCode(type){return types[type-1]}
  };
}
const product=(type,Representation)=>({type,Representation,Name:ref('Test'),GlobalId:ref('guid')});
const voids=(host,child)=>({type:W.IFCRELVOIDSELEMENT,RelatingBuildingElement:ref(host),RelatedOpeningElement:ref(child)});
const rules=[['IfcElement','IFC_Felles','A200_Fagkode','En av verdiene','veg, vao'],
             ['IfcElement','IFC_Felles','A201_MMI','Eksakt verdi','350']];
function run(lines, selected=rules){return check(apiFor(lines),0,'synthetic.ifc',selected,W)}
function example(hostRepresentation=null,childType=W.IFCEARTHWORKSCUT,withRel=true){
  const lines=new Map([[1,product(W.IFCGEOMODEL,hostRepresentation)],
    [2,product(childType,ref(999))],[3,{type:W.IFCPROPERTYSINGLEVALUE,Name:ref('A200_Fagkode'),NominalValue:ref('veg')}],
    [4,{type:W.IFCPROPERTYSINGLEVALUE,Name:ref('A201_MMI'),NominalValue:ref('350')}],
    [5,{type:W.IFCPROPERTYSET,Name:ref('IFC_Felles'),HasProperties:[ref(3),ref(4)]}],
    [6,{type:W.IFCRELDEFINESBYPROPERTIES,RelatingPropertyDefinition:ref(5),RelatedObjects:[ref(2)]}]]);
  if(withRel)lines.set(7,voids(1,2));
  return lines;
}
test('geometry-less IfcGeomodel void host is NA; EarthworksCut remains checked',()=>{
  const rows=run(example());
  assert.deepEqual(rows.filter(r=>r.express===1).map(r=>r.status),[NA,NA]);
  assert.ok(rows.filter(r=>r.express===1).every(r=>r.actual.includes('IfcRelVoidsElement')));
  assert.deepEqual(rows.filter(r=>r.express===2).map(r=>r.status),[OK,OK]);
  assert.equal(rows.filter(isDeviation).length,0);
});
test('IfcGeomodel with representation is checked',()=>{
  assert.deepEqual(run(example(ref(999))).filter(r=>r.express===1).map(r=>r.status),['Mangler Pset','Mangler Pset']);
});
test('missing Representation field is not evidence of null',()=>{
  const lines=example();
  delete lines.get(1).Representation;
  assert.ok(run(lines).filter(r=>r.express===1).every(isDeviation));
});
test('missing void relation or different void member does not exempt',()=>{
  for(const lines of [example(null,W.IFCEARTHWORKSCUT,false),example(null,W.IFCOPENINGELEMENT)]){
    assert.ok(run(lines).filter(r=>r.express===1).every(isDeviation));
  }
});
test('unrelated geometry-less product is still checked',()=>{
  const lines=example();lines.set(1,product(W.IFCEARTHWORKSFILL,null));
  assert.ok(run(lines).filter(r=>r.express===1).every(isDeviation));
});
test('explicit IfcGeomodel Pset and generic attributes are still checked',()=>{
  const lines=example();
  assert.equal(run(lines,[['IfcGeomodel','IFC_Felles','A200_Fagkode','Må ha verdi','']])[0].status,'Mangler Pset');
  assert.equal(run(lines,[['IfcElement','','Name','Eksakt verdi','Different']]).find(r=>r.express===1).status,'Feil verdi');
});
test('existing aggregate-parent exemption remains in place',()=>{
  const lines=example();lines.set(8,product(W.IFCEARTHWORKSFILL,null));
  lines.set(9,{type:W.IFCRELAGGREGATES,RelatingObject:ref(8),RelatedObjects:[ref(2)]});
  const rows=run(lines);
  assert.ok(rows.filter(r=>r.express===8).every(r=>r.status===NA&&r.actual.includes('IfcRelAggregates')));
});
test('a missing Pset on the actual cut still creates deviations',()=>{
  const lines=example();lines.delete(6);
  const rows=run(lines);
  assert.ok(rows.filter(r=>r.express===1).every(r=>r.status===NA));
  assert.ok(rows.filter(r=>r.express===2).every(r=>r.status==='Mangler Pset'));
});

test('default fagkode uses veg, not vei; IFC_VEI is required for veg',()=>{
  const selected=defaults.filter(r=>r[2]==='A200_Fagkode'||r[1]==='IFC_VEI');
  const lines=example();
  let rows=run(lines,selected).filter(r=>r.express===2);
  assert.equal(rows.find(r=>r.prop==='A200_Fagkode').status,OK);
  assert.equal(rows.find(r=>r.pset==='IFC_VEI').status,'Mangler Pset');
  lines.set(8,{type:W.IFCPROPERTYSET,Name:ref('IFC_VEI'),HasProperties:[]});
  lines.set(9,{type:W.IFCRELDEFINESBYPROPERTIES,RelatingPropertyDefinition:ref(8),RelatedObjects:[ref(2)]});
  rows=run(lines,selected).filter(r=>r.express===2);
  assert.equal(rows.find(r=>r.pset==='IFC_VEI').status,OK);
  lines.get(3).NominalValue=ref('vei');
  rows=run(lines,selected).filter(r=>r.express===2);
  assert.equal(rows.find(r=>r.prop==='A200_Fagkode').status,'Feil verdi');
  assert.equal(rows.some(r=>r.pset==='IFC_VEI'),false);
  lines.get(3).NominalValue=ref(' VEG ');
  rows=run(lines,selected).filter(r=>r.express===2);
  assert.equal(rows.find(r=>r.prop==='A200_Fagkode').status,OK);
  assert.equal(rows.find(r=>r.pset==='IFC_VEI').status,OK);
});
