'use strict';
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const {createDecember} = require('../lib/december/sheets.cjs');
const {createStore} = require('../lib/household/store.cjs');
const root = path.resolve(__dirname, '..');
const assets = new Map([
  ['/december-2026','lib/december/ui/december-2026.html'],
  ['/december-2026.js','lib/december/ui/december-2026.js'],
  ['/december-2026.css','lib/december/ui/december-2026.css'],
  ...['profile.css','typography-fonts.css','typography-proposals.css','favicon.ico',
    'assets/brand/icon-180.png','assets/brand/logo-ivory.png',
    'assets/fonts/instrument-sans-normal.woff2','assets/fonts/newsreader-italic.woff2',
    'assets/fonts/newsreader-normal.woff2'].map(file=>['/'+file,file])
]);
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.png':'image/png','.ico':'image/x-icon'};
function createHandler({planner,port}) {
  const host='127.0.0.1:'+port;
  const csrf=crypto.randomBytes(32).toString('base64url');
  return async (req,res)=>{
    const send=(status,data,type='application/json')=>{
      res.writeHead(status,{
        'Content-Type':type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
        'X-Robots-Tag':'noindex, nofollow, noarchive','Referrer-Policy':'no-referrer',
        'Cross-Origin-Resource-Policy':'same-origin','X-Frame-Options':'DENY',
        'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
      });
      res.end(type==='application/json'?JSON.stringify(data):data);
    };
    if(process.env.VERCEL || req.headers.host!==host) return send(421,{error:'Local planner only.'});
    const origin='http://'+host;
    try {
      const route=new URL(req.url,origin).pathname;
      if(req.method==='GET' && route==='/'){
        res.writeHead(302,{Location:'/december-2026'});return res.end();
      }
      if(req.method==='GET' && assets.has(route)){
        const file=assets.get(route);
        return send(200,await fs.readFile(path.join(root,file)),types[path.extname(file)]);
      }
      if(route!=='/api/december') return send(404,{error:'Unknown route.'});
      const site=req.headers['sec-fetch-site'];
      if((site && site!=='same-origin') || (req.headers.origin && req.headers.origin!==origin) ||
         req.headers['x-december-planner']!=='1') return send(403,{error:'Open the local planner.'});
      if(req.method==='GET') return send(200,{...await planner.load(),csrf});
      if(req.method!=='POST') return send(405,{error:'Unsupported method.'});
      if(req.headers.origin!==origin || req.headers['x-csrf-token']!==csrf) return send(403,{error:'Reload the planner.'});
      if(req.headers['content-type']!=='application/json') return send(415,{error:'Expected JSON.'});
      const chunks=[];
      let bytes=0;
      for await(const chunk of req){
        bytes+=chunk.length;
        if(bytes>600000) return send(413,{error:'Plan too large.'});
        chunks.push(chunk);
      }
      let input;
      try {input=JSON.parse(Buffer.concat(chunks).toString());}
      catch {return send(400,{error:'Invalid JSON.'});}
      return send(200,await planner.save(input));
    } catch(error) {
      return send(error.status||503,{error:error.status?error.message:'Planner unavailable.'});
    }
  };
}
if(require.main===module){
  const port=Number(process.argv[2]||8792);
  if(!Number.isInteger(port)||port<1024||port>65535||process.env.VERCEL) throw Error('Invalid local preview configuration.');
  const store=createStore(path.join(root,'.household'));
  const planner=createDecember({secret:()=>store.secret('google')});
  http.createServer(createHandler({planner,port})).listen(port,'127.0.0.1',()=>{
    console.log('December planner: http://127.0.0.1:'+port+'/december-2026');
  });
}
module.exports={createHandler};
