export const OK='Godkjent';
export const NA='Ikke relevant';
export const AUTO_MODEL='Modellnivå (automatisk)';
export const isDeviation=r=>r.status!==OK&&r.status!==NA;

export function evaluate(actual,exists,mode,want){if(!exists)return 'Mangler egenskap';if(mode==='Må eksistere')return OK;if(actual==null||String(actual).trim()==='')return 'Tom verdi';if(mode==='En av verdiene'){const allowed=String(want).split(',').map(s=>s.trim().toLowerCase()).filter(Boolean);return allowed.includes(String(actual).trim().toLowerCase())?OK:'Feil verdi'}return mode==='Må ha verdi'||String(actual)===want?OK:'Feil verdi'}
// Explicit mappings; do not infer discipline from file names.
const normalizeDiscipline=value=>String(value??'').trim().toUpperCase();
const disciplineSets=Object.freeze({
  IFC_VEI:new Set(['VEG']),
  IFC_VA:new Set(['VAO']),
  IFC_VAO:new Set(['VAO']),
  IFC_EL:new Set(['EL']),
  IFC_LARK:new Set(['LARK']),
  IFC_RIB:new Set(['KON']),
  IFC_KON:new Set(['KON']),
  IFC_ARK:new Set(['ARK']),
  IFC_GEO:new Set(['GEO']),
  IFC_SKILT:new Set(),
  IFC_OPPM:new Set()
});
export function check(api,id,file,rules,W){const result=[], cache=new Map(),sets=new Map();const ids=(type,inherit=false)=>{const v=api.GetLineIDsWithType(id,type,inherit);return Array.from({length:v.size()},(_,i)=>v.get(i))};const line=n=>api.GetLine(id,n,false);const val=x=>x==null?null:typeof x==='object'&&'value'in x?val(x.value):Array.isArray(x)?x.map(val).join(' | '):x;const refs=x=>Array.isArray(x)?x.flatMap(refs):x&&Array.isArray(x.value)?x.value.flatMap(refs):x&&typeof x.value==='number'?[x.value]:[];
for(const n of ids(W.IFCRELDEFINESBYPROPERTIES)){const rel=line(n);for(const p of refs(rel.RelatingPropertyDefinition)){const ps=line(p);if(ps.type!==W.IFCPROPERTYSET)continue;const name=val(ps.Name), props=new Map();for(const k of refs(ps.HasProperties)){const q=line(k);props.set(val(q.Name),q.NominalValue!==undefined?val(q.NominalValue):q.EnumerationValues!==undefined?val(q.EnumerationValues):q.ListValues!==undefined?val(q.ListValues):null)}for(const o of refs(rel.RelatedObjects)){if(!sets.has(o))sets.set(o,new Map());const m=sets.get(o);if(!m.has(name))m.set(name,props);else {const old=m.get(name);for(const [k,v] of props)old.set(k,old.has(k)&&old.get(k)!==v?'[Motstridende verdier]':v)}}}}
// Select facility nodes independently of Pset presence. Missing Psets must still fail.
const modelTypes=['IfcFacility','IfcRoad','IfcBridge','IfcBuilding','IfcRailway','IfcMarineFacility'];
const facilityIds=new Set();
for(const type of modelTypes){const code=W[type.toUpperCase()];if(code)for(const n of ids(code,true))facilityIds.add(n);}
const siteIds=new Set(W.IFCSITE?ids(W.IFCSITE,true):[]);
const modelIds=new Set();
if(W.IFCRELAGGREGATES)for(const n of ids(W.IFCRELAGGREGATES)){const r=line(n);if(siteIds.has(refs(r.RelatingObject)[0]))for(const k of refs(r.RelatedObjects))if(facilityIds.has(k))modelIds.add(k);}
const displayType=o=>modelTypes.find(t=>W[t.toUpperCase()]===o.type)||api.GetNameFromTypeCode(o.type);
// Name suggestions are diagnostics only; required property names remain exact.
const separatorKey=s=>String(s).replace(/^(A\d{3})[ _]+/,'$1 ');
function nameHints(m,prop){return /^A\d{3}[ _]/.test(prop)?[...m.keys()].filter(k=>k!==prop&&separatorKey(k)===separatorKey(prop)):[];}
// Only exempt decomposing IfcElement parents without their own Representation.
const elements=new Set(W.IFCELEMENT?ids(W.IFCELEMENT,true):[]), children=new Map(), aggregateParents=new Set();
if(W.IFCRELAGGREGATES)for(const n of ids(W.IFCRELAGGREGATES)){const r=line(n),p=refs(r.RelatingObject)[0],kids=refs(r.RelatedObjects).filter(k=>k!==p);if(elements.has(p)&&kids.length&&kids.every(k=>elements.has(k))){if(!children.has(p))children.set(p,new Set());for(const k of kids)children.get(p).add(k);}}
for(const p of children.keys()){const o=line(p);if(o&&Object.hasOwn(o,'Representation')&&o.Representation===null)aggregateParents.add(p);}
// A Quadri IfcGeomodel can be a representation-less host for terrain cuts.
// Exempt only a verified host of IfcEarthworksCut via IfcRelVoidsElement,
// and only for generic IfcElement Pset rules (not explicit IfcGeomodel rules).
const geomodelHelpers=new Set();
if(W.IFCGEOMODEL&&W.IFCRELVOIDSELEMENT&&W.IFCEARTHWORKSCUT){
  for(const n of ids(W.IFCRELVOIDSELEMENT)){
    const r=line(n),host=refs(r.RelatingBuildingElement)[0],cut=refs(r.RelatedOpeningElement)[0];
    if(!elements.has(host)||!elements.has(cut))continue;
    const o=line(host),c=line(cut);
    if(o?.type===W.IFCGEOMODEL&&Object.hasOwn(o,'Representation')&&o.Representation===null&&c?.type===W.IFCEARTHWORKSCUT)
      geomodelHelpers.add(host);
  }
}
function appliesToAggregate(n,target){const seen=new Set(),stack=[n];while(stack.length){const k=stack.pop();if(seen.has(k))continue;seen.add(k);if(target.has(normalizeDiscipline(sets.get(k)?.get('IFC_Felles')?.get('A200_Fagkode'))))return true;for(const c of children.get(k)||[])stack.push(c);}return false;}
for(const [scope,pset,prop,mode,want] of rules){if(mode==='Valgfri')continue;const target=Object.hasOwn(disciplineSets,pset)?disciplineSets[pset]:null;const entity=scope; if(entity===AUTO_MODEL)cache.set(entity,[...modelIds]);if(!cache.has(entity)){const code=W[entity.toUpperCase()];if(!code)throw Error('Ukjent IFC-entitet: '+entity);cache.set(entity,ids(code,true))}const objects=cache.get(entity);const base={file,scope:entity,pset:pset||'Attributter',prop:prop||'(Pset eksisterer)',want:mode==='Eksakt verdi'||mode==='En av verdiene'?want:mode};if(!objects.length){if(target)continue;result.push({...base,type:entity,guid:'',name:'',actual:'',status:'Mangler IFCEntity'});continue}for(const n of objects){const o=line(n),m=sets.get(n)?.get(pset),aggregateExempt=!!pset&&aggregateParents.has(n),geoExempt=!!pset&&entity==='IfcElement'&&geomodelHelpers.has(n),exempt=aggregateExempt||geoExempt;if(target&&!(aggregateExempt?appliesToAggregate(n,target):target.has(normalizeDiscipline(sets.get(n)?.get('IFC_Felles')?.get('A200_Fagkode')))))continue;let actual,status,foundNames=[];const actualType=displayType(o),rowBase=entity===AUTO_MODEL?{...base,scope:actualType,ruleScope:entity}:base;if(exempt){result.push({...base,type:api.GetNameFromTypeCode(o.type),guid:val(o.GlobalId)||'',name:val(o.Name)||'',actual:geoExempt?'IfcGeomodel uten egen geometrirepresentasjon – hjelpevert for IfcEarthworksCut (IfcRelVoidsElement)':'Samleobjekt uten egen geometrirepresentasjon (IfcRelAggregates)',status:NA,express:n});continue;}if(pset&&!m)status='Mangler Pset';else if(pset&&!prop){actual='Finnes';status=OK}else if(pset){actual=m.get(prop);status=evaluate(actual,m.has(prop),mode,want);if(status==='Mangler egenskap')foundNames=nameHints(m,prop)}else{actual=val(o[prop]);status=evaluate(actual,prop in o,mode,want);if(status==='Mangler egenskap')status='Mangler attributt'}result.push({...rowBase,type:actualType,guid:val(o.GlobalId)||'',name:val(o.Name)||'',actual:actual??'',status,express:n,foundNames})}}return result}
