// Presentation only: do not change validation rules or status counts.
export const isPsetOnly=r=>r.prop==='(Pset eksisterer)'&&r.pset&&r.pset!=='Attributter';
export const targetLabel=r=>isPsetOnly(r)?'Hele Pset: '+r.pset:r.prop||'–';
export function explain(r){const p=r.pset||'Pset',prop=r.prop||'egenskap',attr=p==='Attributter';
switch(r.status){
case 'Mangler Pset':return isPsetOnly(r)?'Hele Pset '+p+' mangler på objektet. Tilordne Pset i fagmodellen. Ingen enkeltegenskaper er definert i denne regelen.':'Pset '+p+' mangler, derfor kan '+prop+' ikke kontrolleres. Tilordne Pset og egenskapen.';
case 'Mangler egenskap':if(r.foundNames?.length)return 'Eksakt egenskapsnavn '+prop+' mangler i Pset '+p+'. Fant '+r.foundNames.join(', ')+'. Rett egenskapsnavnet i modellen; mellomrom og understrek er ikke likeverdige.';return 'Egenskap '+prop+' mangler i Pset '+p+'. Legg den til.';
case 'Mangler attributt':return 'IFC-attributtet '+prop+' mangler.';
case 'Mangler IFCEntity':if(r.scope==='Modellnivå (automatisk)')return 'Fant ingen relevant IfcFacility, IfcRoad, IfcBridge, IfcBuilding, IfcRailway eller IfcMarineFacility direkte under IfcSite via IfcRelAggregates. Kontroller modellstrukturen.';return 'Påkrevd IFC-entitet '+(r.scope||r.type)+' finnes ikke i modellen.';
case 'Tom verdi':return (attr?'Attributtet ':'Egenskapen ')+prop+' finnes, men er tom. Fyll inn en verdi.';
case 'Feil verdi':return (attr?'Attributtet ':'Egenskapen ')+prop+' har en verdi som ikke oppfyller kravet. Se krav og funnet verdi.';
case 'Lesefeil':return 'IFC-filen kunne ikke kontrolleres fullstendig. Se funnet verdi for feilmelding.';
case 'Ikke relevant':return String(r.actual||'Kontrollkravet gjelder ikke objektet.');
case 'Godkjent':return isPsetOnly(r)?'Pset '+p+' finnes. Innholdet er ikke kontrollert av denne regelen.':'Kravet er oppfylt.';
default:return String(r.status||'Ukjent resultat');
}}
export function category(r){if(r.status==='Godkjent')return 'ok';if(r.status==='Ikke relevant')return 'na';if(String(r.status).startsWith('Mangler'))return 'missing';if(r.status==='Tom verdi')return 'empty';if(r.status==='Feil verdi')return 'wrong';return 'other';}
export function matchesDetail(r,filter){return filter==='all'||(filter==='errors'? !['ok','na'].includes(category(r)):category(r)===filter);}
