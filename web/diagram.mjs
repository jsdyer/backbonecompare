import {cities,examples,pageSize} from './explorer-settings.mjs';
import {diagram,findRows,lenses,scopes,records} from './diagram-model.mjs';
import {commonFamily,familyGroups} from './model.mjs';

const $=id=>document.getElementById(id);
function el(tag,text,cls) {
  const n=document.createElement(tag);
  if(text!==undefined)n.textContent=text;
  if(cls)n.className=cls;
  return n;
}
function button(label,fn,cls) {
  const b=el('button',label,cls);b.type='button';b.onclick=fn;return b;
}
function link(title,url) {const a=el('a',title);a.href=url;return a;}
const date=value=>value?new Date(value).toISOString().slice(0,10):'date unavailable';
function diagramURL(numbers,lens,id,scope='all',family='any',uncertain=false) {
  const url=new URL(location.pathname,location.origin);
  url.search=new URLSearchParams({a:numbers[0],b:numbers[1],show:lens,scope,family});
  if(id)url.searchParams.set('record',id);
  if(uncertain)url.searchParams.set('uncertain','1');
  url.hash='explore';return url.href;
}
export function explorer(published,provider,neighbourName,switchPair) {
  const params=new URL(location.href).searchParams;
  let lens=Object.hasOwn(lenses,params.get('show'))?params.get('show'):'exchanges';
  let scope=Object.hasOwn(scopes,params.get('scope'))?params.get('scope'):'all';
  let selected=Number(params.get('record')),pair=[],family,uncertain,data,offset=0;
  let initial=selected;
  const byNumber=new Map(published.map(n=>[n.asn,n]));
  for(const [a,b,view,id,title] of examples) {
    if([a,b].every(n=>byNumber.has(n)&&records(byNumber.get(n),view,'any',false)?.has(id)))
      $('examples').append(link(title,diagramURL([a,b],view,id)));
  }
  function reset(){selected=0;offset=0;$('find-record').value='';}
  function choose(key) {
    lens=key;scope='all';reset();update(pair,family,uncertain);
  }
  for(const [key,[name]] of Object.entries(lenses)) {
    const b=button(name,()=>choose(key));b.dataset.lens=key;$('lenses').append(b);
  }
  for(const [key,name] of Object.entries(scopes)) {
    const b=button(name,()=>{scope=key;selected=0;offset=0;draw();});
    b.dataset.scope=key;$('scopes').append(b);
  }
  $('find-record').oninput=()=>{selected=0;offset=0;draw();};
  $('earlier').onclick=()=>{offset=Math.max(0,offset-pageSize);selected=0;draw();};
  $('later').onclick=()=>{offset+=pageSize;selected=0;draw();};

  function update(next,f,u) {
    if(pair.length&&next.some((n,i)=>pair[i].asn!==n.asn)) {
      // A provider chosen in the inspector keeps the point of interest.
      if(!switching)reset();
      scope='all';
    }
    pair=next;family=f;uncertain=u;
    data=diagram(pair,published,lens,family,uncertain,neighbourName);
    $('diagram-caption').textContent=lenses[lens][1]+(lens==='bgp'?
      (uncertain?' Includes uncertain observations.':' Uncertain observations are excluded.'):'');
    for(const b of $('lenses').children)b.setAttribute('aria-pressed',b.dataset.lens===lens);
    const shared=data.rows.filter(r=>r.side==='shared').length;
    const countA=data.rows.filter(r=>r.a).length,countB=data.rows.filter(r=>r.b).length;
    const unit={exchanges:'exchanges',facilities:'facilities',bgp:'neighbouring networks'}[lens];
    const statement=lens==='bgp'?'RIPE observed':'PeeringDB lists';
    $('jump-diagram').hidden=false;
    $('diagram-insight').textContent=data.missing.length?'':statement+' '+countA+' '+(countA===1?({exchanges:'exchange',facilities:'facility',bgp:'neighbouring network'})[lens]:unit)+' for A and '+countB+' for B. The two sets share '+shared+' out of '+data.rows.length+' distinct records.';
    $('endpoints').replaceChildren(...pair.map((n,i)=>{
      const div=el('div',undefined,i?'end-b':'end-a');
      const source=lens==='bgp'?n.bgp:n.directory;
      div.append(el('strong',(i?'B · ':'A · ')+provider(n)),el('small','AS'+n.asn+' · '+
        (source?.ok?(lens==='bgp'?'Observed '+date(source.observed_at):'Checked '+date(source.checked_at)):'Source unavailable')+
        (source?.ok&&source.error?' · Older result retained':'')));
      return div;
    }));
    draw();
  }
  let switching=false;
  async function replace(other,keep) {
    if(switching)return;
    switching=true;
    try {
      $('find-record').value='';scope='all';
      await switchPair(keep===0?[pair[0],other]:[other,pair[1]]);
      $('explore-heading').focus();
    } finally {switching=false;}
  }
  function inspect(row) {
    const panel=$('inspector');panel.replaceChildren();
    if(!row){panel.append(el('p','Choose a different filter or network pair to explore more records.'));return;}
    panel.append(el('small',lenses[lens][0]+' · '+row.key,'kicker'),el('h3',row.name));
    if(row.city)panel.append(el('p',row.city+(lens==='exchanges'?' · IX Ledger directory city':'')));
    for(const [i,r] of [row.a,row.b].entries()) {
      const box=el('div',undefined,'reading');
      box.append(el('strong',(i?'B · ':'A · ')+provider(pair[i])));
      const flags=r&&[r.ipv4?'IPv4':'',r.ipv6?'IPv6':''].filter(Boolean).join(' and ');
      let detail='No matching record in this capture with these settings.';
      if(r) {
        if(lens==='bgp')detail='Observed as neighbours'+(flags?' for '+flags:'')+'.';
        else detail=(lens==='facilities'?'Listed at this facility':flags?'Lists '+flags:'Listed without an address family')+'.';
        if(lens!=='bgp'&&r.name!==row.name)detail+=' Listed as '+r.name+'.';
      }
      box.append(el('div',detail));panel.append(box);
    }
    if(row.a&&row.b&&lens!=='facilities')panel.append(el('p','Common address families · '+familyGroups[commonFamily(row)]));
    const source=lens==='bgp'?'https://stat.ripe.net/AS'+row.id:
      'https://www.peeringdb.com/'+(lens==='exchanges'?'ix':'fac')+'/'+row.id;
    panel.append(link(lens==='bgp'?'Open RIPEstat ↗':'Open PeeringDB ↗',source));
    if(lens==='exchanges'&&cities[row.id])
      panel.append(link('Explore this exchange over time in IX Ledger →','https://coolcode.ca/ix-ledger/?exchange='+row.id+'#main'));
    panel.append(el('h4','Who else appears here?'));
    panel.append(el('p',row.matches.length?
      'Select another provider to replace '+(row.a?'B':'A')+'. These matches use the published Canadian sample and the same filters.':
      'No other match in the published Canadian sample with these settings. Other providers may appear outside this sample.'));
    const more=el('div',undefined,'others');
    for(const n of row.matches) {
      const b=button(provider(n)+' · AS'+n.asn,()=>replace(n,row.a?0:1),'secondary');
      b.dataset.asn=n.asn;more.append(b);
    }
    panel.append(more,button('↑ Back to the diagram',()=>$('wires').querySelector('[aria-pressed=true]')?.focus(),'back-to-lines'));
  }
  function draw(){
    const missing=data.missing.length>0;
    for(const b of $('scopes').children) {
      const key=b.dataset.scope;
      b.setAttribute('aria-pressed',key===scope);
      b.textContent=scopes[key]+' '+(key==='all'?data.rows.length:data.rows.filter(r=>r.side===key).length).toLocaleString('en-CA');
    }
    $('scopes').hidden=missing;$('find-record').hidden=missing;
    const rows=findRows(data.rows,scope,$('find-record').value);
    const pos=rows.findIndex(r=>r.id===selected);
    if(pos>=0)offset=Math.floor(pos/pageSize)*pageSize;
    if(offset>=rows.length)offset=0;
    const slice=rows.slice(offset,offset+pageSize);
    const active=rows[pos]||slice[0];
    const unavailable=initial&&selected===initial&&pos<0;
    initial=0;selected=active?.id||0;
    $('diagram-summary').textContent=missing?
      'Cannot compare this view. '+data.missing.map(n=>'AS'+n).join(', ')+' lacks '+(lens==='bgp'?'a usable RIPE capture.':'a PeeringDB listing or usable capture. Try network neighbours.') :
      !rows.length?'No matching records in this view. Try All, clear the search or change the evidence type.':
      (unavailable?'The linked record is unavailable with these settings. ':'')+
      'Select a record to see who else appears there. Shared records come first.';
    const wires=$('wires');wires.replaceChildren();
    for(const row of slice) {
      const b=button(undefined,()=>{
        selected=row.id;draw();
        const target=matchMedia('(max-width: 760px)').matches?$('inspector'):wires.querySelector('[aria-pressed=true]');
        target.focus({preventScroll:true});
        if(target===$('inspector'))target.scrollIntoView({block:'start'});
      },'wire');
      b.dataset.id=row.id;b.setAttribute('aria-pressed',row.id===selected);
      b.setAttribute('aria-controls','inspector');
      const title=el('span',undefined,'record');
      title.append(el('strong',row.name),el('small',[row.city,row.key,scopes[row.side]].filter(Boolean).join(' · ')));
      for(const side of ['a','b']) {
        const line=el('span',undefined,'line '+side+(row[side]?' present':''));
        line.setAttribute('aria-hidden','true');line.append(el('span',row[side]?side.toUpperCase():''));
        if(side==='b')b.append(title);
        b.append(line);
      }
      wires.append(b);
    }
    $('earlier').disabled=offset===0;$('later').disabled=offset+pageSize>=rows.length;
    $('diagram-pages').hidden=rows.length<=pageSize;
    $('range').textContent=(offset+1)+'–'+(offset+slice.length)+' of '+rows.length;
    $('diagram-link').href=diagramURL(pair.map(n=>n.asn),lens,selected,scope,family,uncertain);
    inspect(active);
  }
  return update;
}
