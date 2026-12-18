'use strict';
const {createHash}=require('node:crypto');
const {isDeepStrictEqual}=require('node:util');
const {createGoogleClient}=require('../google-sheets-client.cjs');
const {rowsOf,value,updateCell}=require('../google-sheets-cells.cjs');

const title='December Priorities';
const range="'December Priorities'!A1:D196";
const todoCount=15*10;
function fail(message,status=409){throw Object.assign(Error(message),{status});}
function valid(item){
  return typeof item?.text==='string' && item.text.length<=500 &&
    !/[\r\n\0]/.test(item.text) && typeof item.done==='boolean' && (!item.done || !!item.text.trim());
}
async function read(client){
  const [sheet]=(await client.cells([range])).sheets;
  const rows=rowsOf(sheet);
  const mismatch=()=>fail('Check the December Priorities tab, dates, slots and checkboxes before reloading.');
  if(sheet?.properties?.title!==title || ![46,46+todoCount].includes(rows.length) ||
     ['Date','Slot','Priority','Done'].some((name,i)=>rows[0]?.[i]?.userEnteredValue?.stringValue!==name)) mismatch();
  const items=[];
  for(let i=0;i<45;i++){
    const [date,slot,text,done]=rows[i+1]||[];
    if(date?.userEnteredValue?.stringValue!=='2026-12-'+(17+Math.floor(i/3)) ||
       slot?.userEnteredValue?.numberValue!==1+i%3 || done?.dataValidation?.condition?.type!=='BOOLEAN' ||
       text?.dataValidation || (text?.userEnteredValue && typeof text.userEnteredValue.stringValue!=='string')) mismatch();
    const item={text:text?.userEnteredValue?.stringValue??'',done:done?.userEnteredValue?.boolValue};
    if(!valid(item)) mismatch();
    items.push(item);
  }
  const initialized=rows.length>46;
  const todos=Array.from({length:todoCount},(_,i)=>{
    if(!initialized) return {text:'',done:false};
    const [date,slot,text,done]=rows[46+i]||[];
    if(date?.userEnteredValue?.stringValue!=='2026-12-'+(17+Math.floor(i/10)) ||
       slot?.userEnteredValue?.stringValue!=='To-do '+(1+i%10) ||
       done?.dataValidation?.condition?.type!=='BOOLEAN' || text?.dataValidation ||
       (text?.userEnteredValue && typeof text.userEnteredValue.stringValue!=='string')) mismatch();
    const item={text:text?.userEnteredValue?.stringValue??'',done:done?.userEnteredValue?.boolValue};
    if(!valid(item)) mismatch();
    return item;
  });
  const sheetId=sheet.properties.sheetId;
  const version=createHash('sha256').update(JSON.stringify([sheetId,items,todos,initialized])).digest('hex');
  return {sheetId,items,todos,initialized,version};
}

function createDecember(store,factory=createGoogleClient){
  let queue=Promise.resolve();
  async function client(){
    const config=await store.secret('google');
    if(!config?.enabled) fail('Connect Google Sheets in Private Desk first.',503);
    return factory(config);
  }
  async function save(input){
    if(!Array.isArray(input?.items)||input.items.length!==45||!input.items.every(valid))
      fail('Use 45 priority slots with up to 500 characters each.',400);
    if(input.todos!==undefined && (!Array.isArray(input.todos)||input.todos.length!==todoCount||!input.todos.every(valid)))
      fail('Invalid to-do list.',400);
    const google=await client();
    const before=await read(google);
    if(before.version!==input.version) fail('The Sheet changed. Copy unsaved edits and reload.');
    const requests=[];
    const expected=input.items.map(({text,done},i)=>{
      if(text!==before.items[i].text) requests.push(updateCell(before.sheetId,i+1,2,value(text||null)));
      if(done!==before.items[i].done) requests.push(updateCell(before.sheetId,i+1,3,value(done)));
      return {text,done};
    });
    const todos=(input.todos??before.todos).map(({text,done})=>({text,done}));
    if(!before.initialized && todos.some(item=>item.text)){
      // Extend the planner tab only when its first to-do is saved.
      const rows=todos.map(({text,done},i)=>({values:[
        value('2026-12-'+(17+Math.floor(i/10))), value('To-do '+(1+i%10)), value(text||null),
        {...value(done),dataValidation:{condition:{type:'BOOLEAN'},strict:true,showCustomUi:true}}
      ]}));
      requests.push({appendCells:{sheetId:before.sheetId,rows,fields:'userEnteredValue,dataValidation'}});
    }else if(before.initialized){
      todos.forEach(({text,done},i)=>{
        if(text!==before.todos[i].text) requests.push(updateCell(before.sheetId,46+i,2,value(text||null)));
        if(done!==before.todos[i].done) requests.push(updateCell(before.sheetId,46+i,3,value(done)));
      });
    }
    if(!requests.length) return {version:before.version};
    await google.batch(requests);
    const after=await read(google);
    if(after.sheetId!==before.sheetId||!isDeepStrictEqual(expected,after.items)||!isDeepStrictEqual(todos,after.todos))
      fail('Save could not be verified. Copy unsaved edits and reload.');
    return {version:after.version};
  }
  return {
    async load(){const {items,todos,version}=await read(await client());return {items,todos,version};},
    save(input){
      const result=queue.then(()=>save(input));
      queue=result.catch(()=>{});
      return result;
    }
  };
}
module.exports={createDecember};
