'use strict';
const {createDecember}=require('../lib/december/sheets.cjs');
const {origin,sign,issue,verify}=require('../lib/december/access.cjs');
const cookie='__Host-december';
const lifetime=30*24*60*60;

function createHandler(env,planner){
  return async(req,res)=>{
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    const send=(status,body={})=>res.status(status).json(body);
    const h=req.headers;
    if(h.host!==new URL(origin).host || (h.origin && h.origin!==origin) ||
       (h['sec-fetch-site'] && h['sec-fetch-site']!=='same-origin') ||
       h['x-december-planner']!=='1') return send(403);
    if(!['GET','POST'].includes(req.method)) return send(405);
    const key=env.DECEMBER_SIGNING_KEY;
    if(!/^[a-f0-9]{64}$/.test(key||'')) return send(503);
    try {
      const now=Date.now();
      if(req.method==='POST'){
        if(h.origin!==origin || h['content-type']!=='application/json') return send(403);
        if(req.body?.invite){
          if(!verify(key,'invite',req.body.invite,now)) return send(401);
          const session=issue(key,'browser',now+lifetime*1000);
          res.setHeader('Set-Cookie',cookie+'='+session+'; Path=/; Max-Age='+lifetime+'; Secure; HttpOnly; SameSite=Strict');
          return send(200,{ok:true});
        }
      }
      const session=(h.cookie||'').split(/;\s*/).find(part=>part.startsWith(cookie+'='))?.slice(cookie.length+1);
      if(!verify(key,'browser',session,now)) return send(401);
      const csrf=sign(key,'save',session);
      if(req.method==='GET') return send(200,{...await planner.load(),csrf});
      if(h['x-csrf-token']!==csrf) return send(403);
      return send(200,await planner.save(req.body));
    } catch(error) {
      return send([400,409].includes(error.status)?error.status:503);
    }
  };
}
const planner=createDecember({secret:async()=>({
  enabled:true,spreadsheetId:process.env.DECEMBER_SPREADSHEET_ID,
  credentials:JSON.parse(process.env.DECEMBER_GOOGLE_CREDENTIALS_JSON)
})});
module.exports=createHandler(process.env,planner);
module.exports.createHandler=createHandler;
