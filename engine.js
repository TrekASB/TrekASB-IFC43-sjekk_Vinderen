export const OK='Godkjent';
export function evaluate(actual,exists,mode,want){if(!exists)return 'Mangler egenskap';if(mode==='Må eksistere')return OK;if(actual==null||String(actual).trim()==='')return 'Tom verdi';if(mode==='En av verdiene'){const allowed=String(want).split(',').map(s=>s.trim().toLowerCase()).filter(Boolean);return allowed.includes(String(actual).trim().toLowerCase())?OK:'Feil verdi'}return mode==='Må ha verdi'||String(actual)===want?OK:'Feil verdi'}
// Explicit mappings; do not infer discipline from file names.
const normalizeDiscipline=value=>String(value??'').trim().toUpperCase();
const disciplineSets=Object.freeze({
  IFC_VEI:new Set(['VEI']),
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
for(const [scope,pset,prop,mode,want] of rules){if(mode==='Valgfri')continue;const target=Object.hasOwn(disciplineSets,pset)?disciplineSets[pset]:null;const entity=scope; if(!cache.has(entity)){const code=W[entity.toUpperCase()];if(!code)throw Error('Ukjent IFC-entitet: '+entity);cache.set(entity,ids(code,true))}const objects=cache.get(entity);const base={file,scope:entity,pset:pset||'Attributter',prop:prop||'(Pset eksisterer)',want:mode==='Eksakt verdi'||mode==='En av verdiene'?want:mode};if(!objects.length){if(target)continue;result.push({...base,type:entity,guid:'',name:'',actual:'',status:'Mangler IFCEntity'});continue}for(const n of objects){if(target&&!target.has(normalizeDiscipline(sets.get(n)?.get('IFC_Felles')?.get('A200_Fagkode'))))continue;const o=line(n),m=sets.get(n)?.get(pset);let actual,status;if(pset&&!m)status='Mangler Pset';else if(pset&&!prop){actual='Finnes';status=OK}else if(pset){actual=m.get(prop);status=evaluate(actual,m.has(prop),mode,want)}else{actual=val(o[prop]);status=evaluate(actual,prop in o,mode,want);if(status==='Mangler egenskap')status='Mangler attributt'}result.push({...base,type:api.GetNameFromTypeCode(o.type),guid:val(o.GlobalId)||'',name:val(o.Name)||'',actual:actual??'',status,express:n})}}return result}
