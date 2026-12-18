'use strict';
// Run locally. Never print the authority key or the service account.
const fs=require('node:fs/promises');
const path=require('node:path');
const {randomBytes}=require('node:crypto');
const {origin,issue}=require('../lib/december/access.cjs');
const {createStore}=require('../lib/household/store.cjs');
async function main(){
  const root=path.resolve(__dirname,'..');
  const dir=path.join(root,'.secrets');
  const keyFile=path.join(dir,'december-signing-key');
  if(process.argv[2]==='setup'){
    const config=await createStore(path.join(root,'.household')).secret('google');
    if(!config?.enabled)throw Error('Missing Google connection.');
    await fs.mkdir(dir,{recursive:true,mode:0o700});
    try{await fs.writeFile(keyFile,randomBytes(32).toString('hex'),{flag:'wx',mode:0o600});}
    catch(e){if(e.code!=='EEXIST')throw e;}
    const env={
      DECEMBER_SIGNING_KEY:await fs.readFile(keyFile,'utf8'),
      DECEMBER_SPREADSHEET_ID:config.spreadsheetId,
      DECEMBER_GOOGLE_CREDENTIALS_JSON:JSON.stringify(config.credentials)
    };
    for(const [name,value] of Object.entries(env)){
      await fs.writeFile(path.join(dir,name),value,{flag:'wx',mode:0o600});
      console.log('Prepared .secrets/'+name);
    }
    return;
  }
  if(process.argv[2]!=='link')throw Error('Use setup or link.');
  const key=await fs.readFile(keyFile,'utf8');
  console.log(origin+'/december-2026#setup='+issue(key,'invite',Date.now()+15*60*1000));
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
