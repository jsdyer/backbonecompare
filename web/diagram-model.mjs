import {observed, locations, overlap} from './model.mjs';
import {cities} from './explorer-settings.mjs';

export const lenses = {
  exchanges: ['Internet exchanges', 'Each line means a provider lists membership at that exchange. Two lines do not tell us whether those providers exchange traffic there.'],
  facilities: ['Facilities', 'Each line means a provider lists a presence at that facility. Two lines cannot tell us whether they share equipment or fibre. Facilities cover all address families.'],
  bgp: ['Network neighbours', 'Each line means RIPE saw the two network numbers next to each other in a routing announcement. The diagram cannot trace your traffic or identify who pays whom.'],
};
export const scopes = {all:'All',shared:'Both',left:'A only',right:'B only'};
const fold = s => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
export function records(n,lens,family,uncertain) {
  if (lens === 'bgp') return observed(n,family,uncertain);
  return n.directory?.listed ? locations(n,lens,family) : null;
}
export function diagram(pair,published,lens,family,uncertain,neighbourName) {
  const sets=pair.map(n=>records(n,lens,family,uncertain));
  const missing=pair.filter((_,i)=>!sets[i]).map(n=>n.asn);
  if(missing.length)return {missing,rows:[]};
  const data=overlap(...sets);
  const others=new Map();
  for(const n of published) {
    if(pair.some(p=>p.asn===n.asn))continue;
    for(const id of records(n,lens,family,uncertain)?.keys()||[]) {
      if(!sets.some(set=>set.has(id)))continue;
      if(!others.has(id))others.set(id,[]);
      others.get(id).push(n);
    }
  }
  const rows=[];
  for(const side of ['shared','left','right']) {
    const part=data[side].map(row=>{
      const {id,a,b}=row, record=a||b;
      const name=(lens==='bgp'?neighbourName(id):record.name)||record.name||'#'+id;
      const city=lens==='facilities'?[record.city,record.country].filter(Boolean).join(', '):
        lens==='exchanges'?cities[id]||'':'';
      const key=lens==='bgp'?'AS'+id:'ID '+id;
      const matches=others.get(id)||[];
      const terms=fold([name,key,city,a?.name,b?.name,a?.city,b?.city].join(' '));
      return {...row,name,city,key,side,matches,terms};
    });
    part.sort((a,b)=>b.matches.length-a.matches.length||a.name.localeCompare(b.name,'en')||a.id-b.id);
    rows.push(...part);
  }
  return {missing,rows};
}
export function findRows(rows,scope,query) {
  const words=fold(query).trim().split(/\s+/);
  return rows.filter(r=>(scope==='all'||r.side===scope)&&words.every(w=>r.terms.includes(w)));
}
