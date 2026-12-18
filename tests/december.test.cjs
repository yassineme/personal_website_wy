'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createDecember}=require('../lib/december/sheets.cjs');
const {value}=require('../lib/google-sheets-cells.cjs');

function fixture(){
 const rows=[{values:['Date','Slot','Priority','Done'].map(value)}];
 for(let i=0;i<45;i++) rows.push({values:[
  value('2026-12-'+(17+Math.floor(i/3))),value(1+i%3),{},
  {...value(false),dataValidation:{condition:{type:'BOOLEAN'}}}
 ]});
 const writes=[];
 const client={
  async cells(ranges){
   assert.deepEqual(ranges,["'December Priorities'!A1:D196"]);
   return {sheets:[{properties:{title:'December Priorities',sheetId:10},data:[{rowData:rows}]}]};
  },
  async batch(requests){
   writes.push(requests);
   for(const request of requests){
    if(request.appendCells){
      assert.equal(request.appendCells.sheetId,10);
      rows.push(...request.appendCells.rows);
      continue;
    }
    const {range,rows:patch}=request.updateCells;
    assert.equal(range.sheetId,10);
    assert.ok([2,3].includes(range.startColumnIndex));
    const cell=rows[range.startRowIndex].values[range.startColumnIndex];
    cell.userEnteredValue=patch[0].values[0].userEnteredValue;
   }
  }
 };
 return {rows,writes,client,api:createDecember({secret:async()=>({enabled:true})},()=>client)};
}
test('only changed cells are written, formula-like text stays literal, simultaneous stale save rejected',async()=>{
 const {api,writes}=fixture();
 const initial=await api.load();
 initial.items[44]={text:'=1+1',done:true};
 const [first,second]=await Promise.allSettled([api.save(initial),api.save(initial)]);
 assert.equal(first.status,'fulfilled');
 assert.equal(second.reason.status,409);
 assert.equal(writes.length,1);
 assert.equal(writes[0].length,2);
 const current=await api.load();
 assert.deepEqual(current.items,initial.items);
 current.items[44]={text:'',done:false};
 await api.save(current);
 assert.deepEqual((await api.load()).items,current.items);
});
test('refuses changed schema, invalid priorities and unverified saves',async()=>{
 const {api,rows,writes,client}=fixture();
 const state=await api.load();
 state.items[1].done=true;
 await assert.rejects(api.save(state),{status:400});
 state.items[1].text='Task';
 client.batch=async()=>{};
 await assert.rejects(api.save(state),/verified/);
 rows[1].values[0]=value('other');
 await assert.rejects(api.save(state),/December Priorities/);
 assert.equal(writes.length,0);
});

test('to-dos initialize once, stay independent of priorities, and round-trip edits',async()=>{
 const {api,rows,writes}=fixture();
 const state=await api.load();
 state.items[0].text='Priority';
 state.todos[10].text='Errand';
 state.todos[149].text='Last day';
 await api.save(state);
 assert.equal(rows.length,196);
 assert.equal(rows[56].values[0].userEnteredValue.stringValue,'2026-12-18');
 const next=await api.load();
 assert.deepEqual(next.todos,state.todos);
 next.todos[10].done=true;
 next.todos[149].text='';
 await api.save(next);
 assert.equal(writes[1].length,2);
 const result=await api.load();
 assert.deepEqual(result.todos,next.todos);
 assert.deepEqual(result.items,state.items);
 await assert.rejects(api.save(next),{status:409});
 await assert.rejects(api.save({...result,todos:[]}),{status:400});
 rows[46].values[1]=value('unrelated');
 await assert.rejects(api.load(),/December Priorities/);
});

const {Readable}=require('node:stream');
const {createHandler}=require('../scripts/preview-december.cjs');
test('standalone planner needs no Desk cookie or PIN and serves no Desk resources',async()=>{
 const host='127.0.0.1:8792';
 const origin='http://'+host;
 let saves=0;
 const handler=createHandler({port:8792,planner:{
  load:async()=>({items:[],version:'one'}),
  save:async()=>{saves++;return {version:'two'};}
 }});
 async function request(url,method='GET',headers={}){
  const req=Object.assign(Readable.from([Buffer.from('{}')]),{url,method,headers:{host,...headers}});
  const res={writeHead(status,headers){this.status=status;this.headers=headers;},end(body){this.body=String(body);}};
  await handler(req,res);
  return res;
 }
 const page=await request('/december-2026');
 assert.equal(page.status,200);
 assert.match(page.body,/id="overall-bar"/);
 assert.doesNotMatch(page.body,/unlock|private-desk|household/i);
 assert.doesNotMatch((await request('/december-2026.js')).body,/household|private-desk|idleTimer/);
 for(const route of ['/private-desk','/api/household?resource=state','/.household/google.enc','/lib/household/ui/app.js']){
  assert.equal((await request(route)).status,404);
 }
 const api='/api/december',headers={'x-december-planner':'1'};
 assert.equal((await request(api)).status,403);
 assert.equal((await request(api,'GET',{...headers,host:'example.org'})).status,421);
 assert.equal((await request(api,'GET',{...headers,'sec-fetch-site':'same-site'})).status,403);
 const result=await request(api,'GET',headers);
 assert.equal(result.status,200);
 assert.equal(result.headers['Set-Cookie'],undefined);
 const csrf=JSON.parse(result.body).csrf;
 const post={...headers,origin,'content-type':'application/json'};
 assert.equal((await request(api,'POST',post)).status,403);
 post['x-csrf-token']=csrf;
 assert.equal((await request(api,'POST',{...post,origin:'http://127.0.0.1:8790'})).status,403);
 assert.equal((await request(api,'POST',post)).status,200);
 assert.equal(saves,1);
});

test('hosted planner requires a valid device cookie and binds writes to that browser',async()=>{
 const {issue,origin}=require('../lib/december/access.cjs');
 const key='a'.repeat(64);
 let reads=0,writes=0;
 const handle=require('../api/december.js').createHandler({DECEMBER_SIGNING_KEY:key},{
  async load(){reads++;return {items:[]};},async save(){writes++;return {version:'ok'};}
 });
 async function request(body,headers={}){
  const res={headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(data){this.data=data;}};
  await handle({method:body?'POST':'GET',body,headers:{host:new URL(origin).host,origin,'x-december-planner':'1','content-type':'application/json',...headers}},res);
  return res;
 }
 assert.equal((await request()).code,401);
 assert.equal((await request({invite:issue(key,'invite',Date.now()-1)})).code,401);
 const invite=issue(key,'invite',Date.now()+60000);
 assert.equal((await request(null,{cookie:'__Host-december='+invite})).code,401);
 assert.equal(reads,0);
 const setup=await request({invite});
 assert.equal(setup.code,200);
 const cookie=setup.headers['Set-Cookie'].split(';')[0];
 const result=await request(null,{cookie});
 assert.equal(result.code,200);
 assert.equal((await request({},{cookie})).code,403);
 const headers={cookie,'x-csrf-token':result.data.csrf};
 assert.equal((await request({},{...headers,origin:'https://other.example'})).code,403);
 assert.equal((await request({},headers)).code,200);
 assert.equal(writes,1);
});
