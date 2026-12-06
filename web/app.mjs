import {explorer} from './diagram.mjs';
let updateExplorer, diagramState;
import {asn,bgp,directory,fromCapture,compare,commonFamily,familyCounts,familyGroups,pair,readPair,evidenceCsv,providers,matchingProviders,resolveProvider,providerLabel} from './model.mjs';
const $=id=>document.getElementById(id),KEY='coolcode:backbonecompare:pairs';
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
let baseline,config={},current=[],cache=new Map(),kind='bgp',pageIndex=0,busy=false;
const status=text=>$('status').textContent=text;
const formatDate=value=>value?new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'Not supplied';
const savedLimit=()=>Math.max(1,Math.min(50,Number(config.max_saved_pairs)||20));
function download(name,text,type){const url=URL.createObjectURL(new Blob([text],{type}));const a=node('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function link(text,url){const a=node('a',text);a.href=url;a.target='_blank';a.rel='noopener';return a;}
// Names help people choose. The ASN remains the identity in links and saved evidence.
const known=new Map();
function labelFor(net){
  return {asn:net.asn,name:net.directory?.name || known.get(net.asn)?.name || config.registered_names?.[net.asn] || ''};
}
function suggestions(){
  const options=matchingProviders([...known.values()],'').map(row=>{
    const option=node('option');
    option.value=providerLabel(row);
    const aliases=[row.aka,row.name_long].filter(Boolean).join(' · ');
    if(aliases)option.label=option.value+' · '+aliases;
    return option;
  });
  $('networks').replaceChildren(...options);
}
function remember(row){
  if(row.name)known.set(row.asn,{...known.get(row.asn),...row});
}
function showPair(){
  current.forEach((net,index)=>{
    const row=labelFor(net);
    remember(row);
    $('asn-'+(index?'b':'a')).value=providerLabel(row);
  });
  suggestions();
}
function chosen(side){
  const value=$('asn-'+side).value;
  try{return resolveProvider([...known.values()],value);}
  catch(error){
    $('directory').open=true;
    $('provider-query').value=value;
    renderProviders();
    $('provider-status').textContent=error.message+' '+$('provider-status').textContent;
    $('provider-query').focus();
    throw new Error('Network '+side.toUpperCase()+'. '+error.message);
  }
}
function neighbourName(number){
  return known.get(number)?.name || baseline?.labels?.names?.[number] || '';
}
function networkCards(){ $('network-cards').replaceChildren();for(const [i,net] of current.entries()){const card=node('article',undefined,'network-card');const heading=node('h3');heading.append(node('span',i===0?'A':'B',`side ${i===0?'a':'b'}`),document.createTextNode(labelFor(net).name || 'AS'+net.asn));card.append(heading,node('p',labelFor(net).name?'AS'+net.asn:'No name available','name'));
  for(const [key,title] of [['bgp','RIPE RIS'],['directory','PeeringDB']]){const source=net[key],row=node('p',undefined,'source-row');row.append(node('strong',title+' · '));if(source?.ok){row.append(document.createTextNode('checked '+formatDate(source.checked_at)));if(key==='bgp')row.append(node('br'),document.createTextNode('Observed '+formatDate(source.observed_at)));else if(!source.listed)row.append(node('br'),document.createTextNode('No directory record returned'));else row.append(node('br'),document.createTextNode('Network listing updated '+formatDate(source.updated_at)));}else row.append(document.createTextNode('Unavailable'));card.append(row);if(source?.error)card.append(node('p',source.ok?'Refresh failed; previous evidence retained. '+source.error:source.error,'error-note'));}
  const sourceLinks=node('p',undefined,'source-row');sourceLinks.append(link('RIPEstat ↗',`https://stat.ripe.net/AS${net.asn}`));if(net.directory?.net_id)sourceLinks.append(document.createTextNode(' · '),link('PeeringDB ↗',`https://www.peeringdb.com/net/${net.directory.net_id}`));card.append(sourceLinks);$('network-cards').append(card);}}

const overlapKinds = [
  ['bgp', 'BGP neighbours', 'RIPE RIS observations'],
  ['exchanges', 'Internet exchanges', 'PeeringDB listings'],
  ['facilities', 'Facilities', 'PeeringDB listings · all families'],
];
const overlapSides = [['left', 'A only'], ['shared', 'Shared'], ['right', 'B only']];
const integerFormat = new Intl.NumberFormat('en-CA');
const percentFormat = new Intl.NumberFormat('en-CA', {style:'percent', maximumFractionDigits:1});

function selectEvidence(type, side, match = '') {
  kind = type;
  $('relationship').value = side;
  $('family-match').value = match;
  $('filter').value = '';
  pageIndex = 0;
  render();
}

function renderOverlap(result) {
  const chart = $('summary');
  chart.replaceChildren();
  for (const [type, title, description] of overlapKinds) {
    const evidence = result[type];
    const row = node('section', undefined, 'overlap-row');
    row.dataset.evidence = type;
    const heading = node('h3', title);
    heading.id = 'overlap-' + type;
    row.setAttribute('aria-labelledby', heading.id);
    const label = node('div', undefined, 'overlap-label');
    label.append(heading, node('p', description));
    row.append(label);
    chart.append(row);

    const missing = type === 'bgp' ? [] : current.filter(net => net.directory?.ok && !net.directory.listed);
    if (!evidence.available || missing.length) {
      const reason = missing.length
        ? 'PeeringDB returned no network listing for ' + missing.map(net => 'AS' + net.asn).join(', ') + '.'
        : 'Both source captures are needed.';
      row.append(node('p', reason, 'overlap-unavailable'));
      continue;
    }

    const counts = overlapSides.map(([side]) => evidence[side].length);
    const total = counts[0] + counts[1] + counts[2];
    const shared = counts[1];
    const detail = node('div', undefined, 'overlap-detail');
    const track = node('div', undefined, 'overlap-track');
    track.setAttribute('aria-hidden', 'true');
    track.style.gridTemplateColumns = counts.map(count => `minmax(0, ${count}fr)`).join(' ');
    for (const [side] of overlapSides) track.append(node('span', undefined, 'overlap-fill ' + side));
    detail.append(track);

    const choices = node('div', undefined, 'overlap-choices');
    for (const [index, [side, caption]] of overlapSides.entries()) {
      const count = counts[index];
      const button = node('button', undefined, 'overlap-choice ' + side);
      button.type = 'button';
      button.disabled = count === 0;
      button.setAttribute('aria-label', `${title}, ${caption}: ${integerFormat.format(count)} ${count === 1 ? 'record' : 'records'}`);
      button.append(node('strong', integerFormat.format(count)), node('span', caption));
      button.onclick = () => {
        selectEvidence(type, side);
        $('tab-' + type).focus();
      };
      choices.append(button);
    }
    detail.append(choices);
    const fraction = total ? shared / total : 0;
    const percent = fraction > 0 && fraction < 0.001 ? 'Less than 0.1%' : percentFormat.format(fraction);
    const summary = total ? `${percent} shared across ${integerFormat.format(total)} distinct ${total === 1 ? 'ID' : 'IDs'}`
      : 'No records in either capture with these settings.';
    detail.append(node('p', summary, 'overlap-total'));
    row.append(detail);
  }
}

function renderFamilyBreakdown(all) {
  const body = $('family-totals');
  body.replaceChildren();
  for (const [type, label] of [['bgp','BGP neighbours'], ['exchanges','Exchanges']]) {
    const counts = familyCounts(all[type]);
    const row = body.insertRow();
    const heading = node('th',label);
    heading.scope = 'row';
    row.append(heading);
    if (type === 'exchanges') {
      const unlisted = current.filter(net=>net.directory?.ok && !net.directory.listed);
      if (unlisted.length) {
        const cell = row.insertCell();
        cell.colSpan = 4;
        cell.textContent = 'PeeringDB returned no network listing for ' + unlisted.map(net=>'AS'+net.asn).join(', ') + '.';
        continue;
      }
    }
    for (const [group, caption] of Object.entries(familyGroups)) {
      const cell = row.insertCell();
      if (!counts) { cell.textContent = 'Unavailable'; continue; }
      const total = counts[group];
      if (!total) { cell.textContent = '0'; continue; }
      const button = node('button',String(total),'text-button');
      button.type = 'button';
      button.setAttribute('aria-label', label + ', ' + caption + ': ' + total + (total === 1 ? ' record' : ' records'));
      button.onclick = () => {
        $('family').value = 'any';
        selectEvidence(type, 'shared', group);
        $('family-match').focus();
      };
      cell.append(button);
    }
  }
}

function updateViewLink(match) {
  const url = new URL(location.href);
  url.search = '';
  url.hash = 'results-heading';
  url.searchParams.set('a',current[0].asn);
  url.searchParams.set('b',current[1].asn);
  url.searchParams.set('kind',kind);
  url.searchParams.set('family',$('family').value);
  url.searchParams.set('side',$('relationship').value);
  if (match) url.searchParams.set('match',match);
  if ($('uncertain').checked) url.searchParams.set('uncertain','1');
  $('view-link').href = url.href;
}

function render(){if(current.length!==2)return;networkCards();
  const familyChoice=$('family').value, includeUncertain=$('uncertain').checked;
  if(!diagramState||diagramState.pair!==current||diagramState.family!==familyChoice||diagramState.uncertain!==includeUncertain) {
    updateExplorer(current,familyChoice,includeUncertain);
    diagramState={pair:current,family:familyChoice,uncertain:includeUncertain};
  }
  $('family-return').textContent=$('family').selectedOptions[0].text+' · Change ↑';
  const result=compare(...current,$('family').value,$('uncertain').checked);renderOverlap(result);
  for(const button of document.querySelectorAll('[data-kind]')){button.setAttribute('aria-selected',String(button.dataset.kind===kind));button.tabIndex=button.dataset.kind===kind?0:-1;}$('evidence-panel').setAttribute('aria-labelledby','tab-'+kind);$('uncertain-label').hidden=kind!=='bgp';
  const notes={bgp:'Left / right are AS-path positions, not commercial relationships. Uncertain collector-adjacent observations are excluded unless selected.',exchanges:'Distinct exchange IDs. IPv4 / IPv6 badges indicate listed addresses, not a connectivity test. Multiple LAN memberships are combined.',facilities:'Distinct facility IDs and directory-supplied locations. The address-family filter does not affect facilities.'};$('evidence-note').textContent=notes[kind];
  const family = $('family').value;
  renderFamilyBreakdown(family === 'any' ? result : compare(...current,'any',$('uncertain').checked));
  const source = result[kind], relationship = $('relationship').value, term = $('filter').value.trim().toLowerCase();
  const canSelectMatch = relationship === 'shared' && kind !== 'facilities' && family === 'any';
  $('family-match-label').hidden = !canSelectMatch;
  const match = canSelectMatch ? $('family-match').value : '';
  updateViewLink(match);
  const rows=source[relationship].filter(row=>!match || commonFamily(row)===match).filter(row=>[row.id,kind==='bgp'?neighbourName(row.id):'',row.a?.name,row.b?.name,row.a?.city,row.b?.city].filter(Boolean).join(' ').toLowerCase().includes(term)).sort((a,b)=>typeof a.id==='number'?a.id-b.id:String(a.id).localeCompare(String(b.id)));const pages=Math.max(1,Math.ceil(rows.length/25));pageIndex=Math.max(0,Math.min(pageIndex,pages-1));$('page-info').textContent=`${rows.length} records · page ${pageIndex+1} of ${pages}`;$('previous').disabled=pageIndex===0;$('next').disabled=pageIndex===pages-1;
  $('evidence-list').replaceChildren();if(!source.available){$('evidence-list').append(node('p','Both source captures are needed to compare this evidence. Refresh the pair to try the unavailable source again.','empty'));return;}if(!rows.length){$('evidence-list').append(node('p',term?'No captured records match this filter.':'No records in this evidence category. This is not proof that no real-world relationship exists.','empty'));return;}
  const head=node('div',undefined,'evidence-item evidence-head');head.append(node('span',kind==='bgp'?'Neighbour':'Listed location'),node('span',`A · ${providerLabel(labelFor(current[0]))}`),node('span',`B · ${providerLabel(labelFor(current[1]))}`));$('evidence-list').append(head);
  for(const row of rows.slice(pageIndex*25,(pageIndex+1)*25)){const item=node('div',undefined,'evidence-item'),first=node('div'),record=row.a||row.b;const url=kind==='bgp'?`https://stat.ripe.net/AS${row.id}`:`https://www.peeringdb.com/${kind==='exchanges'?'ix':'fac'}/${row.id}`;const name=kind==='bgp'?neighbourName(row.id):'';first.append(link(name||record.name||String(row.id),url));if(name)first.append(node('small','AS'+row.id));if(kind==='facilities')first.append(node('small',[record.city,record.country].filter(Boolean).join(', ')));if(kind!=='bgp')first.append(node('small',`Directory ID ${row.id}`));item.append(first);for(const key of ['a','b']){const side=node('div',undefined,'evidence-side'),r=row[key];if(!r)side.textContent='Not in this capture';else if(kind==='bgp'){side.append(document.createTextNode(r.types.join(' + ')));for(const [flag,label] of [['ipv4','IPv4'],['ipv6','IPv6']])if(r[flag])side.append(node('span',label,'family'));}else{side.append(document.createTextNode('Listed'));if(kind==='exchanges')for(const [flag,label] of [['ipv4','IPv4'],['ipv6','IPv6']])if(r[flag])side.append(node('span',label,'family'));side.append(node('small','Updated '+formatDate(r.updated_at)));}item.append(side);}$('evidence-list').append(item);}
}
async function fetchJson(url){const response=await fetch(url,{signal:AbortSignal.timeout(Math.min(120,Math.max(15,Number(config.request_timeout_seconds)||75))*1000)});if(response.status===429)throw new Error(`Source rate limit; retry after ${response.headers.get('Retry-After')||'a short wait'} seconds.`);if(!response.ok)throw new Error(`Source returned HTTP ${response.status}.`);return response.json();}
async function lookup(number,force){if(cache.has(number)&&!force)return cache.get(number);const previous=cache.get(number),result={asn:number};const now=new Date().toISOString();const fetched=await Promise.allSettled([fetchJson(`https://stat.ripe.net/data/asn-neighbours/data.json?resource=AS${number}`).then(body=>bgp(body,number,now)),fetchJson(`${config.peering_api_base||'https://www.peeringdb.com/api'}/net?asn__in=${number}&depth=2&limit=1`).then(body=>directory(body,number,now))]);for(const [i,key] of ['bgp','directory'].entries()){const response=fetched[i];if(response.status==='fulfilled')result[key]=response.value;else{const message=response.reason?.message||'Source request failed.';result[key]=previous?.[key]?.ok?{...previous[key],error:message}:{ok:false,error:message};}}cache.set(number,result);return result;}
async function run(force=false){if(busy)return;let numbers;try{numbers=[chosen('a'),chosen('b')];if(numbers[0]===numbers[1])throw new Error('Choose two different ASNs.');}catch(error){status(error.message);return;}$('directory').open=false;busy=true;for(const id of ['asn-a','asn-b'])$(id).readOnly=true;$('compare').disabled=true;$('refresh').disabled=true;status('Loading each network’s public evidence…');try{const change=current.length&&current.some((n,i)=>n.asn!==numbers[i]);current=await Promise.all(numbers.map(n=>lookup(n,force)));if(change){$('notes').value='';$('pair-label').value='';}showPair();pageIndex=0;render();$('workspace').hidden=false;const failures=current.flatMap(n=>[n.bgp,n.directory]).filter(s=>s.error).length;status(failures?`${failures} source request${failures===1?'':'s'} unavailable. Review the dated evidence and source messages below.`:'Comparison ready. Both providers can appear in a record even if they never exchange traffic directly.');}catch(error){status(error.message);}finally{busy=false;for(const id of ['asn-a','asn-b'])$(id).readOnly=false;$('compare').disabled=false;$('refresh').disabled=false;}}
let providerRows=[],remoteRows=[],providerBusy=false,providerQuery='',providerMessage='',providerCache=new Map();
function renderProviders(){
  const term=$('provider-query').value.trim(),all=new Map(known);
  if(term.toLowerCase()===providerQuery)for(const row of remoteRows)all.set(row.asn,row);
  const rows=matchingProviders([...all.values()],term);$('provider-results').replaceChildren();
  $('provider-status').textContent=(term.toLowerCase()===providerQuery&&providerMessage?providerMessage+' ':'')+`${rows.length} matching network${rows.length===1?'':'s'}${rows.length>25?'; showing first 25':''}. `+(rows.length?'Choose a side, then Compare networks.':'Try the public search or enter a known ASN above.');
  for(const row of rows.slice(0,25)){
    const item=node('article',undefined,'provider-result'),label=node('div');label.append(node('strong',row.name),node('small',`AS${row.asn}${row.aka?' · '+row.aka:''}${baseline?.networks?.[String(row.asn)]?' · published evidence available':' · live evidence lookup'}`));item.append(label);
    for(const side of ['a','b']){const button=node('button','Use as '+side.toUpperCase(),'secondary');button.type='button';button.setAttribute('aria-label',`Use ${row.name} AS${row.asn} as ${side.toUpperCase()}`);button.onclick=()=>{if(busy)return;remember(row);suggestions();$('asn-'+side).value=providerLabel(row);$('directory').open=false;status(`Selected ${row.name} as ${side.toUpperCase()}. Press Compare networks to load the pair.`);$('asn-'+side).focus();};item.append(button);}
    item.append(row.id ? link('Directory ↗',`https://www.peeringdb.com/net/${row.id}`) : link('ARIN registration ↗',`https://rdap.arin.net/registry/autnum/${row.asn}`));$('provider-results').append(item);
  }
}
$('provider-query').oninput=renderProviders;
$('provider-form').onsubmit=async event=>{
  event.preventDefault();if(providerBusy)return;const term=$('provider-query').value.trim();
  if(term.length<2){$('provider-status').textContent='Enter at least two characters to search PeeringDB.';return;}
  providerBusy=true;$('provider-search').disabled=true;$('provider-status').textContent='Searching public network names and aliases…';
  const key=term.toLowerCase();providerQuery=key;remoteRows=[];providerMessage='';
  try{
    const saved=providerCache.get(key);
    if(saved&&Date.now()-saved.at<300000){remoteRows=saved.rows;providerMessage=saved.message;}
    else{
      const merged=new Map();let partial=[],limited=false;
      for(const [index,field] of ['name__contains','aka__contains'].entries()){
        if(index)await new Promise(resolve=>setTimeout(resolve,3100));
        try{const query=new URLSearchParams({[field]:term,fields:'id,asn,name,aka,name_long',limit:'25'});const rows=providers(await fetchJson(`https://www.peeringdb.com/api/net?${query}`));if(rows.length===25)limited=true;for(const row of rows)merged.set(row.asn,row);}
        catch(error){partial.push(error.message);}
      }
      remoteRows=[...merged.values()];providerMessage=partial.length?'Search incomplete: '+[...new Set(partial)].join(' '):limited?'Public search reached its result limit; use a more specific name.':'Public name and alias search finished.';
      if(!partial.length)providerCache.set(key,{at:Date.now(),rows:remoteRows,message:providerMessage});
    }
    renderProviders();
  }finally{providerBusy=false;$('provider-search').disabled=false;}
};
$('compare-form').onsubmit=event=>{event.preventDefault();run();};$('refresh').onclick=()=>run(true);
for(const id of ['family','relationship','uncertain','filter','family-match'])$(id).addEventListener(id==='filter'?'input':'change',()=>{pageIndex=0;render();});
for(const button of document.querySelectorAll('[data-kind]')){button.onclick=()=>{kind=button.dataset.kind;pageIndex=0;render();};button.onkeydown=event=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();const all=[...document.querySelectorAll('[data-kind]')],i=all.indexOf(button),index=event.key==='Home'?0:event.key==='End'?all.length-1:(i+(event.key==='ArrowRight'?1:all.length-1))%all.length;all[index].click();all[index].focus();}};}
$('previous').onclick=()=>{pageIndex--;render();};$('next').onclick=()=>{pageIndex++;render();};
function saved(){try{const data=JSON.parse(localStorage.getItem(KEY)||'[]');if(!Array.isArray(data)||data.length>50)throw new Error('Invalid saved collection.');return data.map(readPair);}catch{return [];}}
function apply(value){const p=readPair(value);current=p.networks;$('notes').value=p.notes;$('pair-label').value=p.label;for(const n of current)cache.set(n.asn,n);showPair();pageIndex=0;render();$('workspace').hidden=false;status('Loaded the saved source evidence. Original source dates are preserved; refresh explicitly for current data.');}
function renderSaved(){$('saved-pairs').replaceChildren();for(const [index,p] of saved().entries()){const row=node('div',undefined,'saved-pair'),open=node('button',p.label||p.networks.map(n=>providerLabel(labelFor(n))).join(' ↔ '),'text-button');open.onclick=()=>apply(p);const remove=node('button','Delete','text-button');remove.setAttribute('aria-label',`Delete saved pair ${index+1}`);remove.onclick=()=>{try{const records=saved();records.splice(index,1);localStorage.setItem(KEY,JSON.stringify(records));renderSaved();status('Saved pair deleted.');}catch{status('Browser storage is unavailable.');}};row.append(open,node('small','Saved '+formatDate(p.saved_at)),remove);$('saved-pairs').append(row);}}
$('save').onclick=()=>{try{const records=saved();if(records.length>=savedLimit())throw new Error(`You have ${savedLimit()} saved pairs. Delete one or export this comparison.`);records.push(pair(current,$('notes').value,$('pair-label').value));localStorage.setItem(KEY,JSON.stringify(records));renderSaved();status('Pair and dated evidence saved in this browser.');}catch(error){status(error.message||'Browser storage is full. Export the evidence instead.');}};
$('export').onclick=()=>download('backbonecompare-pair.json',JSON.stringify(pair(current,$('notes').value,$('pair-label').value),null,2),'application/json');
$('csv').onclick=()=>download(`backbonecompare-${$('family').value}-evidence.csv`,evidenceCsv(current,$('family').value,$('uncertain').checked),'text/csv');
$('import').onchange=async()=>{try{const file=$('import').files[0];if(!file)return;if(file.size>8000000)throw new Error('Pair file must be smaller than 8 MB.');apply(JSON.parse(await file.text()));}catch(error){status(error.message);}finally{$('import').value='';}};
try {
  const response = await fetch('./data/networks.json');
  if (!response.ok) throw new Error('The published capture is unavailable. Reload to try again.');
  baseline = await response.json();
  if (baseline.schema !== 1 || !baseline.networks || !baseline.config) throw new Error('Published capture format is invalid.');
  config = baseline.config;
  for (const raw of Object.values(baseline.networks)) {
    const net = fromCapture(raw);
    cache.set(net.asn, net);
  }
  providerRows = baseline.providers?.length
    ? providers({data: baseline.providers})
    : [...cache.values()].filter(net => net.directory?.net_id)
      .map(net => ({asn: net.asn, id: net.directory.net_id, name: net.directory.name, aka: '', name_long: ''}));
  for (const [number, name] of Object.entries(config.registered_names || {})) {
    if (cache.has(Number(number)) && typeof name === 'string' && !providerRows.some(row=>row.asn===Number(number))) {
      providerRows.push({asn:Number(number),name});
    }
  }
  providerRows.forEach(remember);
  for(const net of cache.values())remember(labelFor(net));
  suggestions();
  $('name-source').textContent='Network labels use available provider names. '+(baseline.labels
    ? 'Additional labels come from the RIPE NCC AS names list checked '+formatDate(baseline.labels.checked_at)+'. '
    : '')+'Labels can change over time. The ASN identifies the record, including when a name is unavailable.';
  if(baseline.labels)$('name-source').append(' ',link('RIPE NCC names ↗','https://ftp.ripe.net/ripe/asnames/asn.txt'));
  renderProviders();
  const params = new URL(location.href).searchParams;
  const [a,b] = ['a','b'].map(key => {
    try { return asn(params.get(key)); } catch { return null; }
  });
  const selected = a && b && a !== b ? [a,b] : config.default_pair;
  if (['bgp','exchanges','facilities'].includes(params.get('kind'))) kind = params.get('kind');
  for (const [field,key] of [['family','family'],['relationship','side'],['family-match','match']]) {
    const value = params.get(key);
    if (value && [...$(field).options].some(option=>option.value===value)) $(field).value=value;
  }
  $('uncertain').checked = params.get('uncertain') === '1';
  selected.forEach((n,i)=>$('asn-'+(i?'b':'a')).value=providerLabel(known.get(n)||{asn:n}));
  $('baseline-date').textContent = `Published baseline checked ${formatDate(baseline.checked_at)}; ${cache.size} captured networks and ${providerRows.length} directory entries. New ASNs can be looked up without changing the baseline.`;
  updateExplorer=explorer([...cache.values()],n=>labelFor(n).name||'Unnamed network',neighbourName,async networks=>{
    if(busy)return;
    current=networks;
    for(const n of current)cache.set(n.asn,n);
    $('notes').value='';$('pair-label').value='';$('filter').value='';pageIndex=0;
    showPair();render();status('Switched providers using the published sample. Check the dates shown for each side.');
  });
  renderSaved();
  if (selected.every(number=>cache.has(number))) {
    await run();
    if (['#results-heading','#explore'].includes(location.hash)) $(location.hash.slice(1)).scrollIntoView();
  } else {
    status('This link includes a network outside the published capture. Choose Compare networks to request its public evidence.');
  }
} catch (error) {
  status(error.message);
}
