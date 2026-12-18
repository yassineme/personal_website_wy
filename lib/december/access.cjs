'use strict';
const {createHmac,randomBytes,timingSafeEqual}=require('node:crypto');
const origin='https://www.wyassine.com';
function sign(key,purpose,data){
  if(!/^[a-f0-9]{64}$/.test(key||'')) throw Error('Missing planner signing key');
  return createHmac('sha256',key).update(purpose+':'+data).digest('base64url');
}
function issue(key,purpose,expires){
  const payload=expires+'.'+randomBytes(16).toString('hex');
  return payload+'.'+sign(key,purpose,payload);
}
function verify(key,purpose,token,now){
  if(typeof token!=='string'||!/^\d{13}\.[a-f0-9]{32}\.[\w-]{43}$/.test(token))return false;
  const [expires,nonce,mac]=token.split('.');
  return Number(expires)>now && timingSafeEqual(Buffer.from(mac),Buffer.from(sign(key,purpose,expires+'.'+nonce)));
}
module.exports={origin,sign,issue,verify};
