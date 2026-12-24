const express=require('express'),http=require('http'),fs=require('fs'),crypto=require('crypto');
const {Server}=require('socket.io'),{OAuth2Client}=require('google-auth-library'),C=require('./config');
const {GOOGLE_CLIENT_ID,RECAPTCHA_SITE_KEY,RECAPTCHA_SECRET,ADMIN_EMAIL,PORT=3000}=process.env;
if(!GOOGLE_CLIENT_ID||!RECAPTCHA_SITE_KEY||!RECAPTCHA_SECRET||!ADMIN_EMAIL)throw Error('.env की चारों values भरें');
let db={users:{},msgs:[],ad:{},pin:null,reports:[]};
if(fs.existsSync('db.json'))db=JSON.parse(fs.readFileSync('db.json'));
let timer;const save=()=>{timer=timer||setTimeout(()=>{timer=null;fs.writeFileSync('db.json',JSON.stringify(db))},500)};
const app=express(),srv=http.createServer(app),io=new Server(srv,{maxHttpBufferSize:2e6}),google=new OAuth2Client(GOOGLE_CLIENT_ID);
app.use(express.static('public'),express.json());
app.get('/config',(q,r)=>r.json({GOOGLE_CLIENT_ID,RECAPTCHA_SITE_KEY,max:C.maxLength}));
app.post('/login',async(q,r)=>{try{
 const cap=await(await fetch('https://www.google.com/recaptcha/api/siteverify',{method:'POST',body:new URLSearchParams({secret:RECAPTCHA_SECRET,response:q.body.captcha})})).json();
 if(!cap.success)return r.status(400).json({error:'पहले कैप्चा पूरा करें'});
 const p=(await google.verifyIdToken({idToken:q.body.credential,audience:GOOGLE_CLIENT_ID})).getPayload();
 const u=db.users[p.sub]=db.users[p.sub]||{id:p.sub,email:p.email,likes:0,changes:0,vip:calc(0)};
 u.admin=p.email_verified&&p.email===ADMIN_EMAIL;u.token=crypto.randomBytes(32).toString('hex');save();r.json({token:u.token});
}catch(e){r.status(400).json({error:'लॉगिन नहीं हो पाया'})}});
function calc(likes){const d=likes/C.likesPerDollar;let i=0;while(i<C.levels.length&&d>=C.levels[i][2])i++;
 const from=i?C.levels[i-1][2]:0,n=C.levels[i];
 return{level:i,name:i?C.levels[i-1][0]:'No level',badge:i?C.levels[i-1][1]:null,next:n?n[0]:null,pct:n?+((d-from)/(n[2]-from)*100).toFixed(2):100}}
const me=u=>({id:u.id,name:u.name,admin:u.admin,agreed:u.agreed,canRename:u.changes<1,vip:u.vip});
const view=m=>{const u=db.users[m.uid];return{id:m.id,uid:m.uid,name:u.name,admin:u.admin,badge:u.admin?'logo':u.vip.badge,
 text:m.text,reply:m.reply,likes:m.likes.length,hot:m.likes.length>=C.hotLikes,pinned:db.pin===m.id}};
const state=()=>({msgs:db.msgs.map(view),ad:db.ad});
const sync=()=>{save();io.to('chat').emit('state',state())};
const bad=t=>{const x=t.toLowerCase().replace(/[^a-z\s]/g,'').replace(/(.)\1+/g,'$1');return C.badWords.some(w=>x.includes(w.replace(/(.)\1+/g,'$1')))};
io.use((s,next)=>{const u=Object.values(db.users).find(u=>u.token&&u.token===s.handshake.auth.token);
 if(!u||u.banned)return next(Error('auth'));s.uid=u.id;next()});
io.on('connection',s=>{
 const u=db.users[s.uid];s.join(u.id);
 const enter=()=>{if(u.name&&u.agreed){s.join('chat');s.emit('state',state())}s.emit('me',me(u))};enter();
 const on=(ev,fn)=>s.on(ev,(d,cb)=>{if(typeof cb!=='function')return;try{if(u.banned)throw Error('आप बैन हैं');fn(d||{});cb({})}catch(e){cb({error:e.message})}});
 const need=()=>{if(!u.name||!u.agreed)throw Error('पहले शर्तें मानें')};
 const admin=()=>{if(!u.admin)throw Error('सिर्फ़ एडमिन')};
 const find=id=>{const m=db.msgs.find(m=>m.id===id);if(!m)throw Error('मैसेज नहीं मिला');return m};
 on('name',d=>{const n=String(d.name).trim();
  if(!/^\w{3,20}$/.test(n))throw Error('3 से 20 अक्षर: A-Z, 0-9, _');
  if(Object.values(db.users).some(x=>x!==u&&x.name?.toLowerCase()===n.toLowerCase()))throw Error('यह नाम लिया जा चुका है');
  if(u.name){if(u.changes>=1)throw Error('नाम दोबारा नहीं बदल सकते');u.changes++}
  u.name=n;enter();sync()});
 on('agree',()=>{u.agreed=true;enter();save()});
 on('send',d=>{need();const t=String(d.text).trim(),now=Date.now(),wait=u.admin?0:u.vip.level?C.waitVip:C.waitNormal;
  if(!t||t.length>C.maxLength)throw Error('मैसेज 1 से '+C.maxLength+' अक्षर का हो');
  if(u.muted)throw Error('आप म्यूट हैं');
  const left=Math.ceil(((u.last||0)+wait*1000-now)/1000);if(left>0)throw Error(left+' सेकंड रुकें');
  if(!u.admin){if(bad(t))throw Error('गाली वाला मैसेज ब्लॉक हुआ');
   const L=t.replace(/[^a-z]/gi,'');if(L.length>10&&L.replace(/[^A-Z]/g,'').length/L.length>.7)throw Error('इतने बड़े अक्षर न लिखें');
   if(t===u.lastText)throw Error('वही मैसेज दोबारा न भेजें')}
  const r=db.msgs.find(m=>m.id===d.reply);u.last=now;u.lastText=t;
  db.msgs.push({id:crypto.randomUUID(),uid:u.id,text:t,at:now,likes:[],reply:r?{name:db.users[r.uid].name,text:r.text.slice(0,60)}:null});sync()});
 on('like',d=>{need();const m=find(d.id);if(m.uid===u.id)throw Error('अपना मैसेज लाइक नहीं कर सकते');
  if(m.likes.includes(u.id))throw Error('आप लाइक कर चुके हैं');m.likes.push(u.id);db.users[m.uid].likes++;sync()});
 on('report',d=>{need();const m=find(d.id);if(!db.reports.some(r=>r.id===m.id&&r.by===u.name))db.reports.push({id:m.id,by:u.name,name:db.users[m.uid].name,text:m.text});save()});
 on('pin',d=>{admin();db.pin=db.pin===d.id?null:find(d.id).id;sync()});
 on('delete',d=>{admin();db.msgs=db.msgs.filter(m=>m.id!==d.id);sync()});
 on('punish',d=>{admin();const x=db.users[d.uid];if(!x||x.admin)throw Error('यह नहीं हो सकता');
  if(d.type==='ban'){x.banned=true;io.in(x.id).disconnectSockets()}else x.muted=!x.muted;save()});
 on('ad',d=>{admin();if(d.image&&!/^data:image\/(png|jpeg|webp|gif);base64,/.test(d.image))throw Error('सिर्फ़ फोटो');
  if(d.link&&!/^https?:\/\//.test(d.link))throw Error('लिंक https:// से शुरू हो');db.ad={image:d.image||db.ad.image,link:d.link};sync()});
 s.on('reports',cb=>{if(u.admin&&typeof cb==='function')cb(db.reports.slice(-30))});
});
setInterval(()=>{const n=db.msgs.length;db.msgs=db.msgs.filter(m=>m.id===db.pin||Date.now()-m.at<(db.users[m.uid].vip.level+1)*36e5);if(n!==db.msgs.length)sync()},60000);
setInterval(()=>{for(const u of Object.values(db.users)){u.vip=calc(u.likes);io.to(u.id).emit('me',me(u))}sync()},36e5);
srv.listen(PORT,()=>console.log('W Chat: http://localhost:'+PORT));
