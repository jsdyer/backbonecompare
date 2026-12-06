import test from 'node:test';
import assert from 'node:assert/strict';
import {diagram,findRows} from '../web/diagram-model.mjs';

const ix=(id,name,ipv4=true,ipv6=false)=>({id,name,ipv4,ipv6});
const net=(asn,exchanges=[],neighbours=[])=>({asn,directory:{ok:true,listed:true,exchanges,facilities:[]},bgp:{ok:true,neighbours}});
const a=net(1,[ix(24,'TorIX'),ix(13,'Seattle'),ix(44,'Québec')]);
const b=net(2,[ix(24,'Toronto IX',false,true),ix(44,'Quebec IX'),ix(45,'Remote')]);
const c=net(90001,[ix(24,'Toronto'),ix(24,'Toronto again')]);
const run=(family='any')=>diagram([a,b],[a,b,c],'exchanges',family,false,()=>'');

test('one line per distinct ID, shared first, other providers counted once',()=>{
  const {rows}=run();
  assert.deepEqual(rows.map(r=>r.id),[24,44,13,45]);
  assert.deepEqual(rows[0].matches.map(n=>n.asn),[90001]);
  assert.deepEqual(findRows(rows,'shared','toronto 24').map(r=>r.id),[24]);
  assert.deepEqual(findRows(rows,'all','quebec').map(r=>r.id),[44]);
  assert.equal(findRows(rows,'right','Seattle').length,0);
  assert.equal(findRows(rows,'left','Seattle').length,1);
});
test('family filtering changes sides and other provider matches',()=>{
  assert.equal(run('v4').rows.find(r=>r.id===24).side,'left');
  const row=run('v6').rows[0];
  assert.equal(row.side,'right');assert.deepEqual(row.matches,[]);
});
test('missing directory is unavailable and distinct from an empty list',()=>{
  const absent={asn:7,directory:{ok:true,listed:false}};
  assert.deepEqual(diagram([a,absent],[],'facilities','any',false),{missing:[7],rows:[]});
  assert.deepEqual(diagram([a,b],[],'facilities','v6',false),{missing:[],rows:[]});
  assert.deepEqual(diagram([a,absent],[],'bgp','any',false).missing,[7]);
});
test('only opted-in uncertain BGP observations appear, including other provider matches',()=>{
  const n=net(7,[],[{asn:100,type:'uncertain',v4:3,v6:0}]);
  const other=net(8,[],n.bgp.neighbours);
  const get=include=>diagram([a,n],[other],'bgp','any',include,()=> 'Example');
  assert.deepEqual(get(false).rows,[]);
  const row=findRows(get(true).rows,'right','Example AS100')[0];
  assert.equal(row.matches[0].asn,8);
});
