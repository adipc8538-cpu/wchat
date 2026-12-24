const $=id=>document.getElementById(id);let cfg,socket,me,reply=null,captchaId;
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e};
const load=src=>new Promise(ok=>{const s=el('script');s.src=src;s.onload=ok;document.head.append(s)});
const show=id=>['login','nameBox','terms','chat'].forEach(x=>$(x).hidden=x!==id);
const act=(ev,data,done)=>socket.emit(ev,data,r=>r.error?alert(r.error):done&&done());
fetch('/config').then(r=>r.json()).then(c=>{cfg=c;$('text').maxLength=c.max;count();
 if(localStorage.token)connect()});
$('start').onclick=async()=>{$('start').hidden=true;
 window.capReady=()=>captchaId=grecaptcha.render('cap',{sitekey:cfg.RECAPTCHA_SITE_KEY,theme:'dark'});
 load('https://www.google.com/recaptcha/api.js?onload=capReady&render=explicit');
 await load('https://accounts.google.com/gsi/client');
 google.accounts.id.initialize({client_id:cfg.GOOGLE_CLIENT_ID,callback:async g=>{
  const r=await(await fetch('/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({credential:g.credential,captcha:grecaptcha.getResponse(captchaId)})})).json();
  if(r.error){grecaptcha.reset(captchaId);return alert(r.error)}localStorage.token=r.token;connect()}});
 google.accounts.id.renderButton($('gbtn'),{theme:'filled_blue',size:'large'})};
function connect(){socket=io({auth:{token:localStorage.token}});
 socket.on('connect_error',e=>{if(e.message==='auth'){localStorage.removeItem('token');show('login')}});
 socket.on('me',u=>{me=u;show(!u.name?'nameBox':!u.agreed?'terms':'chat');
  $('adForm').hidden=!u.admin;$('rename').hidden=!u.canRename;
  $('cname').replaceChildren(badge(u.admin?'logo':u.vip.badge),u.name+' · '+(u.admin?'Obsidian':u.vip.name));
  $('bar').value=u.vip.pct;$('next').textContent=u.admin?'':u.vip.next?u.vip.pct+'% पूरा, Next level: '+u.vip.next:'सबसे ऊँचा लेवल'});
 socket.on('state',render)}
function badge(b){if(!b)return'';const i=el('img');i.src='assets/'+(b==='logo'?'logo':'badge-'+b)+'.png';i.alt=b;i.width=i.height=22;return i}
function row(m){const d=el('div','','msg'+(m.hot?' hot':''));
 if(m.reply)d.append(el('small','↩ '+m.reply.name+': '+m.reply.text));
 d.append(badge(m.badge),el('b',m.name+': '));
 m.text.split(/(@\w+)/).forEach(p=>d.append(p[0]==='@'?el('mark',p):p));
 const bar=el('div'),btn=(t,f)=>{const b=el('button',t);b.onclick=f;bar.append(b)};
 btn('♥ '+m.likes,()=>act('like',{id:m.id}));
 btn('रिप्लाई',()=>{reply=m.id;$('replying').hidden=false;$('replying').textContent='↩ '+m.name+' को जवाब (हटाने के लिए दबाएँ)';$('text').value='@'+m.name+' ';$('text').focus();count()});
 btn('रिपोर्ट',()=>act('report',{id:m.id},()=>alert('शिकायत भेज दी')));
 if(me.admin){btn(m.pinned?'अनपिन':'पिन',()=>act('pin',{id:m.id}));btn('डिलीट',()=>act('delete',{id:m.id}));
  btn('म्यूट/अनम्यूट',()=>act('punish',{uid:m.uid,type:'mute'}));btn('बैन',()=>confirm('बैन करें?')&&act('punish',{uid:m.uid,type:'ban'}))}
 d.append(bar);return d}
function render(s){const l=$('list'),down=l.scrollHeight-l.scrollTop-l.clientHeight<80;
 l.replaceChildren(...s.msgs.map(row));if(down)l.scrollTop=l.scrollHeight;
 $('pin').replaceChildren(...s.msgs.filter(m=>m.pinned).map(row));
 $('ad').replaceChildren();if(s.ad.image){const i=el('img');i.src=s.ad.image;i.alt='विज्ञापन';const a=el('a');
  if(s.ad.link){a.href=s.ad.link;a.target='_blank';a.rel='noopener noreferrer'}a.append(i);$('ad').append(a)}
 if(me.admin&&document.activeElement!==$('link'))$('link').value=s.ad.link||''}
function count(){$('count').textContent=$('text').value.length+'/'+cfg.max}
$('text').oninput=count;$('text').onkeydown=e=>e.key==='Enter'&&$('send').click();
const clearReply=()=>{reply=null;$('replying').hidden=true};$('replying').onclick=clearReply;
$('send').onclick=()=>act('send',{text:$('text').value,reply},()=>{$('text').value='';clearReply();count()});
$('emo').onclick=()=>$('emojis').hidden=!$('emojis').hidden;
for(const x of '😀😂🤣😍😎😢😡👍👏🙏🔥🎉❤️'.match(/\p{Emoji_Presentation}|❤️/gu)){const b=el('button',x);b.onclick=()=>{if($('text').value.length+x.length<=cfg.max)$('text').value+=x;count()};$('emojis').append(b)}
$('saveName').onclick=()=>act('name',{name:$('uname').value});
$('rename').onclick=()=>{const n=prompt('नया नाम (सिर्फ़ एक बार बदल सकते हैं)');if(n)act('name',{name:n})};
$('tick').onchange=()=>$('agree').disabled=!$('tick').checked;$('agree').onclick=()=>act('agree',{});
$('saveAd').onclick=()=>{const f=$('file').files[0],go=image=>act('ad',{image,link:$('link').value.trim()});
 if(!f)return go();if(f.size>1e6)return alert('फोटो 1 MB से छोटी रखें');const r=new FileReader();r.onload=()=>go(r.result);r.readAsDataURL(f)};
$('reports').onclick=()=>socket.emit('reports',l=>alert(l.map(r=>r.name+': '+r.text+' ('+r.by+')').join('\n')||'कोई रिपोर्ट नहीं'));
