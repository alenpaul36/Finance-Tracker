{
const SRV='Google Sheets', TRK='Finance Tracker', DRV='Google Drive', STORE_TITLE='Finance Tracker app data';
// Desktop bridge: the main process holds the Google sign-in and makes every Google call.
const NATIVE=window.ftNative||null;
const nat=async p=>{const r=await p;if(r&&r.ok)return r.data;const e=(r&&r.error)||{};throw {code:e.code||'tool_error',message:e.message||'',retryable:!!e.retryable}};
const MCP=NATIVE?{callTool:async(s,t,i)=>({payload:await nat(NATIVE.call(s,t,i))}),invalidate:async()=>{}}:null;
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const INR=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0});
const INR2=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0,maximumFractionDigits:2});
const money=n=>(n<0?'-':'')+INR.format(Math.abs(Math.round(n)));
const money2=n=>(n<0?'-':'')+INR2.format(Math.abs(n));
const pct=n=>isFinite(n)?(n*100).toFixed(1)+'%':'-';
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const MONL=['January','February','March','April','May','June','July','August','September','October','November','December'];
const num=s=>{if(typeof s==='number')return s;if(s==null)return 0;s=String(s).trim();if(!s||s==='-')return 0;let neg=/^-|^\(/.test(s);const n=parseFloat(s.replace(/[^0-9.]/g,''));return isNaN(n)?0:(neg?-n:n)};
const pdate=s=>{s=String(s||'').trim();if(/^\d{5}(\.\d+)?$/.test(s))return pAny(+s);let m=s.match(/^(\d{1,2})[-\s\/]([A-Za-z]{3})[A-Za-z]*[-\s\/](\d{4})$/);if(m){const mi=MON.findIndex(x=>x.toLowerCase()===m[2].toLowerCase());if(mi>=0)return new Date(+m[3],mi,+m[1])}m=s.match(/^(\d{4})-(\d{2})-(\d{2})$/);if(m)return new Date(+m[1],+m[2]-1,+m[3]);return null};
const today=()=>{const d=new Date();return new Date(d.getFullYear(),d.getMonth(),d.getDate())};
const mkey=d=>d.getFullYear()*12+d.getMonth();
const fdate=d=>d?String(d.getDate()).padStart(2,'0')+' '+MON[d.getMonth()]:'';
const fdatey=d=>d?d.getDate()+' '+MON[d.getMonth()]+' '+d.getFullYear():'';
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const serial=d=>Math.round((Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())-Date.UTC(1899,11,30))/864e5);
const cell=v=>String(v??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').replace(/^[\s=+\-@\uff1d\uff0b\uff0d\uff20]+/,'').slice(0,200); // text never starts like a spreadsheet formula
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const within=(p,ms)=>Promise.race([p,wait(ms).then(()=>{throw {code:'timeout'}})]);
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const sheetUrl=id=>'https://docs.google.com/spreadsheets/d/'+encodeURIComponent(id)+'/edit';
const okId=id=>/^[A-Za-z0-9_-]{20,80}$/.test(id||'');

let mcp=MCP, S=null, month=mkey(today()), view='dashboard', etype='spend', loading=false, afilter='', SHEET='';
let G=null, profiles=[], sess=null, gInfo=null;

/* =========== themes =========== */
const THEMES=[
 {id:'teal',name:'Teal and coral',a:'#00968c',b:'#e0553e',s:'#0b3b38'},
 {id:'ocean',name:'Ocean',a:'#2f6fdb',b:'#d9772b',s:'#12305c'},
 {id:'forest',name:'Forest',a:'#2e8540',b:'#7058d0',s:'#173d22'},
 {id:'plum',name:'Plum',a:'#8a4fc4',b:'#c8701a',s:'#34204a'},
 {id:'graphite',name:'Graphite',a:'#3d73a8',b:'#e0553e',s:'#23282e'},
 {id:'diwali',name:'Diwali',a:'#d97706',b:'#b8327a',s:'#3b1238',fest:1,greet:'Happy Diwali',motif:'m-diya'},
 {id:'christmas',name:'Christmas',a:'#1f6fb8',b:'#c43b3b',s:'#0f3d2a',fest:1,greet:'Merry Christmas',motif:'m-star'},
 {id:'newyear',name:'New Year',a:'#3b6fe0',b:'#a8820c',s:'#101a3a',fest:1,greet:'Happy New Year',motif:'m-spark'},
 {id:'pongal',name:'Pongal',a:'#b87500',b:'#7a3fa8',s:'#4a2a08',fest:1,greet:'Happy Pongal',motif:'m-pot'},
 {id:'holi',name:'Holi',a:'#1b8fd6',b:'#d6338a',s:'#2a1450',fest:1,greet:'Happy Holi',motif:'m-holi'},
 {id:'eid',name:'Eid',a:'#0f8a6b',b:'#ad7a12',s:'#0b3a33',fest:1,greet:'Eid Mubarak',motif:'m-moon'},
 {id:'onam',name:'Onam',a:'#a87a08',b:'#2f6fb8',s:'#1f3b14',fest:1,greet:'Happy Onam',motif:'m-pookalam'}
];
// [theme, from MM-DD, to MM-DD, only in year]
const SEASONS=[['newyear','12-28','01-06'],['christmas','12-15','12-27'],['pongal','01-12','01-17'],['eid','03-08','03-12',2027],['holi','03-19','03-24',2027],['onam','09-03','09-14',2027],['diwali','10-25','11-01',2027]];
function seasonFor(d){const md=String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');for(const [id,f,t,y] of SEASONS){if(y&&d.getFullYear()!==y)continue;if(f<=t?(md>=f&&md<=t):(md>=f||md<=t))return id}return null}
function nextSeason(d){for(let i=1;i<400;i++){const x=new Date(d.getFullYear(),d.getMonth(),d.getDate()+i);const s=seasonFor(x);if(s)return {id:s,date:x}}return null}
const UIK='ft.ui.v1';
let ui=(()=>{try{return {mode:'system',theme:'teal',auto:true,...JSON.parse(localStorage.getItem(UIK)||'{}')}}catch{return {mode:'system',theme:'teal',auto:true}}})();
const saveUI=()=>{try{localStorage.setItem(UIK,JSON.stringify({mode:ui.mode,theme:ui.theme,auto:ui.auto}))}catch{}};
const themeNow=()=>THEMES.find(t=>t.id===((ui.auto&&seasonFor(today()))||ui.theme))||THEMES[0];
function applyTheme(){
 const t=themeNow(),r=document.documentElement;
 r.dataset.ft=t.id;r.dataset.mode=ui.mode;
 const m=document.querySelector('meta[name=theme-color]');if(m)m.content=t.s;
 $$('.fest').forEach(el=>el.innerHTML=t.motif?`<svg aria-hidden="true"><use href="#${t.motif}"/></svg>`:'');
 $$('.fest-big').forEach(el=>el.innerHTML=t.motif?`<svg aria-hidden="true" width="46" height="46"><use href="#${t.motif}"/></svg>`:'');
 $$('.greet').forEach(el=>el.textContent=t.greet||'');
 $$('.greet-or').forEach(el=>{if(!el.dataset.d)el.dataset.d=el.textContent;el.textContent=t.greet||el.dataset.d});
 $$('.amode button,#modeseg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===ui.mode));
 if(view==='preferences'&&sess)renderThemes();
}
function setMode(m){ui.mode=m;saveUI();applyTheme();saveSettings()}
$$('.amode button,#modeseg button').forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.m)));

/* =========== crypto =========== */
const te=new TextEncoder(),td=new TextDecoder();
const toB64=u8=>{let s='';for(let i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return btoa(s)};
const fromB64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const rid=()=>toB64(crypto.getRandomValues(new Uint8Array(9))).replace(/[+/=]/g,c=>({'+':'-','/':'_','=':''}[c]));
const ITER=600000, MIN_ITER=100000, MAX_ITER=5000000; // OWASP 2023+ guidance for PBKDF2-HMAC-SHA256
const COMMON_PW=['password','password1','password123','12345678','123456789','1234567890','qwertyuiop','iloveyou','welcome123','admin123','letmein123','india123','qwerty123','abc12345','11111111','00000000','sunshine1','princess1','football1','monkey123','dragon123','passw0rd','finance123','money1234'];
function pwProblem(pw,name){
 if(pw.length<12)return 'Use at least 12 characters. A few unrelated words work well.';
 if(pw.length>256)return 'Use 256 characters or fewer.';
 const l=pw.toLowerCase();
 if(COMMON_PW.some(c=>l.includes(c)))return 'That password is too easy to guess. Try a few unrelated words.';
 if(/^(.)\1+$/.test(pw)||/^(0123456789|1234567890|abcdefghij)/.test(l))return 'That password is too easy to guess. Try a few unrelated words.';
 if(name&&name.trim().length>=3&&l.includes(name.trim().toLowerCase()))return "Don't use the account name in the password.";
 if(G&&G.email&&l.includes(G.email.split('@')[0].toLowerCase()))return "Don't use your email name in the password.";
 return '';
}
async function deriveKey(pw,salt,iter){
 const base=await crypto.subtle.importKey('raw',te.encode(pw.normalize('NFKC')),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:iter,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function seal(key,obj,id){const iv=crypto.getRandomValues(new Uint8Array(12));const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:te.encode(id)},key,te.encode(JSON.stringify(obj))));return {iv:toB64(iv),ct:toB64(ct)}}
async function unseal(key,p){const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:fromB64(p.iv),additionalData:te.encode(p.id)},key,fromB64(p.ct));return JSON.parse(td.decode(pt))}
function strength(pw){let s=0;if(pw.length>=12)s++;if(pw.length>=16)s++;if(/[a-z]/.test(pw)&&/[A-Z]/.test(pw))s++;if(/\d/.test(pw)&&/[^A-Za-z0-9]/.test(pw))s++;return pw?Math.max(1,s):0}

/* =========== connector calls =========== */
function pay(r){let p=r&&r.payload;if(typeof p==='string'){try{p=JSON.parse(p)}catch{}}
 if((!p||typeof p!=='object')&&r&&r.content){for(const c of r.content){if(c.type==='text'){try{p=JSON.parse(c.text);break}catch{}}}}
 p=p||{};if(p.content&&typeof p.content==='object'&&!Array.isArray(p.content))p=p.content;return p}
async function call(server,tool,input,opts){
 if(!mcp)throw {code:'no_mcp'};
 try{return pay(await mcp.callTool(server,tool,input,opts))}
 catch(e){throw e}
}
const fresh={cache:{refresh:true,staleTime:0,gcTime:60000}};
async function get(range,f,id){const p=await call(SRV,'get_values',{spreadsheetId:id||SHEET,range},f?fresh:undefined);return p.values||[]}
function connMsg(e){
 const c=e&&e.code,m=e&&e.message?String(e.message).slice(0,160):'';
 if(c==='no_mcp')return "Finance Tracker couldn't start its Google connection. Close the app and open it again.";
 if(c==='not_configured')return 'Add your Google client ID and secret first.';
 if(c==='needs_reauth')return 'Google needs you to sign in again. Sign out of Google, then continue with Google.';
 if(c==='cancelled')return 'Google sign-in was cancelled.';
 if(c==='scope_missing'||c==='no_secure_storage')return m;
 if(c==='bad_client'||c==='bad_client_id'||c==='bad_client_secret')return (m&&c!=='bad_client'?m+' ':'')+'Check the client ID and secret in Google Cloud, then enter them again.';
 if(c==='auth_error')return 'Google sign-in failed'+(m?': '+m:'.');
 if(c==='forbidden')return 'Google refused access'+(m?': '+m:'.')+' Check that the Google Sheets API and Google Drive API are turned on in your Google Cloud project.';
 if(c==='not_found')return "Google couldn't find that file. It may have been deleted or moved to the trash.";
 if(c==='timeout'||c==='server_unavailable'||c==='upstream_error')return "Google didn't answer in time. Check your connection and try again.";
 if(c==='tool_error'||c==='bad_input')return 'Google answered with an error'+(m?': '+m:'.');
 return 'Something went wrong'+(c?' ('+c+')':'')+'. Try again.';
}

/* =========== encrypted store in Google Drive =========== */
// One private spreadsheet in the user's Drive. Row 1 is a header, each later row one account:
// id | name | colour | salt | rounds | iv | data | created | last used | failed tries | locked until
const HEAD=['id','name','colour','salt','rounds','iv','data','created','last used','failed tries','locked until','Encrypted by Finance Tracker. Editing this file can make accounts unreadable.'];
const tx=v=>'~'+String(v??''), ux=v=>String(v??'').replace(/^~/,'');
async function gSignIn(){
 if(!NATIVE)throw {code:'no_mcp'};
 const u=await nat(NATIVE.signIn());
 const q=`title = '${STORE_TITLE}' and mimeType = 'application/vnd.google-apps.spreadsheet' and owner = 'me' and trashed = false`;
 const r=await within(call(DRV,'search_files',{query:q,pageSize:5}),45000);
 const f=(r.files||[])[0];
 G={email:u.email||'',name:u.name||'',storeId:f?f.id:null};
 profiles=await readProfiles();
}
async function readProfiles(){
 if(!G||!G.storeId)return [];
 const rows=await get('A1:K200',true,G.storeId);
 const out=[];
 rows.forEach((r,i)=>{if(i===0||!r||!ux(r[0]))return;out.push({row:i+1,id:ux(r[0]),name:ux(r[1]),color:ux(r[2]),salt:ux(r[3]),iter:+ux(r[4])||ITER,iv:ux(r[5]),ct:ux(r[6]),created:+ux(r[7])||0,used:+ux(r[8])||0,fails:+ux(r[9])||0,until:+ux(r[10])||0})});
 return out.sort((a,b)=>(b.used||0)-(a.used||0));
}
async function ensureStore(){
 if(G.storeId)return;
 const f=await call(DRV,'create_file',{title:STORE_TITLE,textContent:HEAD.map(h=>'"'+h+'"').join(',')+'\n',contentMimeType:'text/csv'});
 const id=f.id||(f.file&&f.file.id);
 if(!id)throw {code:'tool_error',message:'Google Drive did not return the new file'};
 G.storeId=id;
}
async function putProfile(p){
 await ensureStore();
 const rows=await get('A1:A200',true,G.storeId);
 let row=rows.findIndex((r,i)=>i>0&&r&&ux(r[0])===p.id)+1;
 if(row<=0){row=rows.findIndex((r,i)=>i>0&&(!r||!ux(r[0])))+1;if(row<=0)row=Math.max(rows.length,1)+1}
 p.row=row;
 await call(SRV,'update_values',{spreadsheetId:G.storeId,range:`A${row}:K${row}`,values:[rowOf(p)]});
}
const rowOf=p=>[tx(p.id),tx(p.name),tx(p.color),tx(p.salt),tx(p.iter),tx(p.iv),tx(p.ct),tx(p.created),tx(p.used),tx(p.fails||0),tx(p.until||0)];
// Deleting an account writes the other accounts to a fresh file and trashes the old one,
// so the deleted account's encrypted data doesn't live on in the old file's version history.
async function dropProfile(p){
 const rest=profiles.filter(x=>x.id!==p.id);
 if(!rest.length){await trashStore();return {trashed:true}}
 const old=G.storeId;G.storeId=null;
 try{await ensureStore();await call(SRV,'update_values',{spreadsheetId:G.storeId,range:`A2:K${rest.length+1}`,values:rest.map(rowOf)});rest.forEach((x,i)=>x.row=i+2)}
 catch(e){const nf=G.storeId;G.storeId=old;if(nf&&nf!==old)call(DRV,'trash_file',{fileId:nf}).catch(()=>{});throw e}
 profiles=rest;
 try{await call(DRV,'trash_file',{fileId:old});return {trashed:true}}catch{return {trashed:false}}
}
const dropNote=r=>r&&r.trashed?'':' The old copy of the app data file in your Google Drive could not be moved to the trash, so delete it there.';
async function trashStore(){if(!G||!G.storeId)return;await call(DRV,'trash_file',{fileId:G.storeId});G.storeId=null;profiles=[]}

/* =========== auth screens =========== */
const COLORS=['#0f8a7f','#2f6fdb','#c2410c','#8a4fc4','#b8327a','#2e8540','#a87a08'];
const avatar=p=>`<span class="av" style="background:${/^#[0-9a-f]{6}$/i.test(p.color)?p.color:'#0f8a7f'}">${esc((p.name||'?').trim().charAt(0).toUpperCase()||'?')}</span>`;
const ago=t=>{if(!t)return 'Not used yet';const d=Math.round((Date.now()-t)/864e5);return d<1?'Used today':d<2?'Used yesterday':'Used '+d+' days ago'};
const ac=$('#acard');
const pwField=(id,label,ac2)=>`<div class="f"><label for="${id}">${label}</label><div class="pwrap"><input id="${id}" type="password" autocomplete="${ac2}" spellcheck="false" autocapitalize="off"><button type="button" class="pwv" data-for="${id}" aria-label="Show password"><svg><use href="#i-eye"/></svg></button></div></div>`;
ac.addEventListener('click',e=>{const b=e.target.closest('.pwv');if(!b)return;const i=$('#'+b.dataset.for);const show=i.type==='password';i.type=show?'text':'password';b.setAttribute('aria-label',show?'Hide password':'Show password');b.innerHTML=`<svg><use href="#i-${show?'eyeoff':'eye'}"/></svg>`});
const gidHTML=()=>G?`<div class="gid"><svg><use href="#g-logo"/></svg><div>Signed in to Google${G.name?' as <b>'+esc(G.name)+'</b>':''}<small>${esc(G.email||'Your Google account')}</small></div><button class="lk" type="button" id="gout">Sign out</button></div>`:'';
function bindGout(){const b=$('#gout');if(b)b.onclick=signOutGoogle}
function showAuth(){$('#app').hidden=true;$('#veil').hidden=true;$('#auth').hidden=false;document.body.classList.remove('veiled','masked');replayLogo($('.hero .alogo'))}
function replayLogo(svg){if(!svg||RM)return;svg.querySelectorAll('*').forEach(el=>{el.style.animation='none';void el.getBoundingClientRect();el.style.animation=''})}

async function scrWelcome(msg){
 G=null;
 let st=null;try{st=NATIVE?await nat(NATIVE.status()):null}catch{}
 if(!st||!st.configured){scrSetup(msg);return}
 ac.innerHTML=`<h2>Welcome</h2><p>Sign in with Google to open your accounts, or to create your first one.</p>
 <button class="gbtn" type="button" id="gin"><svg><use href="#g-logo"/></svg><span>Continue with Google</span></button>
 <div class="err" id="aerr" style="margin-top:12px">${esc(msg||'')}</div>
 <div class="note"><svg><use href="#i-shield"/></svg><div>Google opens in your web browser. Your accounts are kept encrypted in a private file in your Google Drive, and your entries go to a Google Sheet that Finance Tracker creates for you.</div></div>
 <div class="row2"><button class="lk" type="button" id="gcancel" hidden>Cancel sign-in</button>${st.builtIn&&!st.custom?'':`<button class="lk" type="button" id="gsetup">${st.builtIn?'Use the built-in Google sign-in':'Change Google client settings'}</button>`}</div>`;
 const gs=$('#gsetup');if(gs)gs.onclick=st.builtIn?async()=>{try{await nat(NATIVE.clearClient())}catch{}scrWelcome()}:()=>scrSetup();
 $('#gcancel').onclick=()=>NATIVE.cancelSignIn().catch(()=>{});
 $('#gin').onclick=async()=>{
  const b=$('#gin');b.disabled=true;b.lastChild.textContent='Finish signing in in your browser…';$('#aerr').textContent='';$('#gcancel').hidden=false;
  try{await gSignIn();profiles.length?scrList():scrSignup()}
  catch(e){b.disabled=false;b.lastChild.textContent='Continue with Google';$('#gcancel').hidden=true;$('#aerr').textContent=connMsg(e)}
 };
}
function scrSetup(msg){
 ac.innerHTML=`<h2>Connect Finance Tracker to Google</h2><p>Finance Tracker signs in with your own Google Cloud client, so no server sits between you and your data. You only do this once.</p>
 <ol class="steps" style="margin-bottom:16px"><li>In Google Cloud, create a project and turn on the Google Sheets API and the Google Drive API.</li><li>Set up the OAuth consent screen and publish it.</li><li>Create an OAuth client ID of type Desktop app.</li><li>Paste its client ID and client secret below.</li></ol>
 <form id="cform" novalidate>
 <div class="f"><label for="cid">Client ID</label><input id="cid" class="inp" autocomplete="off" spellcheck="false" placeholder="…apps.googleusercontent.com"></div>
 <div class="f"><label for="csec">Client secret</label><input id="csec" class="inp" type="password" autocomplete="off" spellcheck="false"></div>
 <div class="err" id="aerr">${esc(msg||'')}</div>
 <div class="actions"><button class="btn" type="button" id="cconsole">Open Google Cloud</button><button class="btn pri" type="submit" id="cgo">Save</button></div></form>
 <div class="note"><svg><use href="#i-shield"/></svg><div>These are stored encrypted on this computer with Windows data protection. The README has the full steps.</div></div>`;
 $('#cconsole').onclick=()=>NATIVE&&NATIVE.openExternal('https://console.cloud.google.com/apis/credentials');
 setTimeout(()=>$('#cid').focus(),60);
 $('#cform').onsubmit=async e=>{e.preventDefault();const err=$('#aerr'),b=$('#cgo');err.textContent='';b.disabled=true;
  try{if(!NATIVE)throw {code:'no_mcp'};await nat(NATIVE.setClient($('#cid').value,$('#csec').value));$('#csec').value='';scrWelcome()}
  catch(e2){b.disabled=false;err.textContent=connMsg(e2)}};
}
function scrList(msg){
 ac.innerHTML=`${gidHTML()}<h2>Choose an account</h2><p>Each account has its own password, sheet and settings.</p>
 <div class="plist">${profiles.map(p=>`<button type="button" class="prow" data-id="${esc(p.id)}">${avatar(p)}<div><b>${esc(p.name)}</b><small>${esc(ago(p.used))}</small></div><svg><use href="#i-r"/></svg></button>`).join('')}</div>
 <div class="err">${esc(msg||'')}</div>
 <button class="btn" type="button" id="newacct"><svg><use href="#i-add"/></svg>Create another account</button>`;
 bindGout();
 $$('.prow').forEach(b=>b.onclick=()=>scrPass(profiles.find(p=>p.id===b.dataset.id)));
 $('#newacct').onclick=()=>scrSignup();
 if(profiles.length===1&&!msg)scrPass(profiles[0]);
}
function scrPass(p,msg){
 if(!p)return scrList();
 ac.innerHTML=`${gidHTML()}${profiles.length>1?'<button class="back" type="button" id="aback"><svg><use href="#i-l"/></svg>All accounts</button>':''}
 <div style="display:flex;gap:12px;align-items:center;margin-bottom:16px">${avatar(p)}<div><h2 style="margin:0">${esc(p.name)}</h2><span class="small">Enter your app password to unlock</span></div></div>
 <form id="pform" novalidate>${pwField('apw','App password','current-password')}
 <div class="err" id="aerr">${esc(msg||'')}</div>
 <div class="actions"><button class="btn pri" type="submit" id="ago">Unlock</button></div></form>
 <div class="row2"><button class="lk" type="button" id="aforgot">Forgot your password?</button>${profiles.length<2?'<button class="lk" type="button" id="anew">Create another account</button>':''}</div>`;
 bindGout();
 if($('#aback'))$('#aback').onclick=()=>scrList('');
 if($('#anew'))$('#anew').onclick=()=>scrSignup();
 $('#aforgot').onclick=()=>scrForgot(p);
 setTimeout(()=>$('#apw')&&$('#apw').focus(),60);
 $('#pform').onsubmit=async e=>{
  e.preventDefault();const pw=$('#apw').value;const err=$('#aerr');err.textContent='';
  if(!pw){err.textContent='Type your app password.';return}
  if(p.until&&Date.now()<p.until){err.textContent=`Too many wrong tries. Try again in ${Math.ceil((p.until-Date.now())/1000)} seconds.`;return}
  const b=$('#ago');b.disabled=true;b.innerHTML='<span class="spin"></span> Unlocking…';
  let key,vault;
  if(!(p.iter>=MIN_ITER&&p.iter<=MAX_ITER)){b.disabled=false;b.textContent='Unlock';err.textContent="This account's saved data looks damaged, so it can't be opened.";return}
  try{key=await deriveKey(pw,fromB64(p.salt),p.iter);vault=await unseal(key,p)}
  catch{
   p.fails=(p.fails||0)+1;if(p.fails>=5)p.until=Date.now()+Math.min(900000,30000*2**(p.fails-5));
   putProfile(p).catch(()=>{});
   b.disabled=false;b.textContent='Unlock';$('#apw').select();
   err.textContent=p.fails>=5?`That password isn't right. Wait ${Math.ceil((p.until-Date.now())/1000)} seconds before trying again.`:`That password isn't right.${p.fails>=3?' '+(5-p.fails)+' more tries before a short wait.':''}`;return}
  if(p.iter<ITER){try{const salt=crypto.getRandomValues(new Uint8Array(16)),k2=await deriveKey(pw,salt,ITER);Object.assign(p,{salt:toB64(salt),iter:ITER},await seal(k2,vault,p.id));key=k2}catch{}}
  p.fails=0;p.until=0;p.used=Date.now();putProfile(p).catch(()=>{});
  startSession(p,key,vault);
 };
}
function scrForgot(p){
 ac.innerHTML=`<button class="back" type="button" id="aback"><svg><use href="#i-l"/></svg>Back</button>
 <h2>Forgot your password?</h2><p>Your password is the only key to this account's encrypted settings, so it can't be reset or recovered, by us or by Google.</p>
 <p>You can delete this account and create a new one. Your Google Sheet and every entry in it stay exactly as they are.</p>
 <div class="f"><label for="fconf">Type <b>${esc(p.name)}</b> to confirm</label><input id="fconf" class="inp" autocomplete="off"></div>
 <div class="err" id="aerr"></div>
 <div class="actions"><button class="btn danger pri" type="button" id="fdel" disabled>Delete this account</button></div>`;
 $('#aback').onclick=()=>scrPass(p);
 $('#fconf').oninput=e=>$('#fdel').disabled=e.target.value.trim()!==p.name.trim();
 $('#fdel').onclick=async()=>{const b=$('#fdel');b.disabled=true;b.textContent='Deleting…';
  try{const r=await dropProfile(p);toast('Account deleted. Your Google Sheet was not changed.'+dropNote(r));profiles.length?scrList():scrSignup()}
  catch(e){b.disabled=false;b.textContent='Delete this account';$('#aerr').textContent=connMsg(e)}};
}
function scrSignup(){
 ac.innerHTML=`${gidHTML()}${profiles.length?'<button class="back" type="button" id="aback"><svg><use href="#i-l"/></svg>Your accounts</button>':''}
 <h2>${profiles.length?'Create another account':'Create your account'}</h2><p>Choose a name and an app password. The password encrypts everything this account saves.</p>
 <form id="sform" novalidate>
 <div class="f"><label for="sname">Account name</label><input id="sname" class="inp" autocomplete="nickname" maxlength="40" placeholder="Personal, Family, Business" value="${esc(profiles.length?'':(G&&G.name)||'')}"></div>
 ${pwField('spw','App password (at least 12 characters)','new-password')}
 <div class="meter2" id="smeter" data-s="0" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
 <div style="height:12px"></div>
 ${pwField('spw2','Type it again','new-password')}
 <div class="note"><svg><use href="#i-alert"/></svg><div>Keep this password safe. It can't be recovered, though your Google Sheet is never affected.</div></div>
 <div class="err" id="aerr"></div>
 <div class="actions"><button class="btn pri" type="submit" id="sgo">Create account</button></div></form>`;
 bindGout();
 if($('#aback'))$('#aback').onclick=()=>scrList();
 $('#spw').oninput=e=>$('#smeter').dataset.s=strength(e.target.value);
 setTimeout(()=>$('#sname').focus(),60);
 $('#sform').onsubmit=async e=>{
  e.preventDefault();const name=$('#sname').value.trim(),pw=$('#spw').value,pw2=$('#spw2').value,err=$('#aerr');err.textContent='';
  if(!name){err.textContent='Give the account a name.';$('#sname').focus();return}
  if(profiles.some(p=>p.name.toLowerCase()===name.toLowerCase())){err.textContent='You already have an account with that name.';return}
  const pp=pwProblem(pw,name);if(pp){err.textContent=pp;$('#spw').focus();return}
  if(pw!==pw2){err.textContent="The two passwords don't match.";$('#spw2').focus();return}
  const b=$('#sgo');b.disabled=true;b.innerHTML='<span class="spin"></span> Encrypting and saving…';
  try{
   const salt=crypto.getRandomValues(new Uint8Array(16)),id=rid();
   const key=await deriveKey(pw,salt,ITER);
   const vault={sheetId:'',settings:defSettings(),imports:[],created:Date.now()};
   const p={id,name,color:COLORS[profiles.length%COLORS.length],salt:toB64(salt),iter:ITER,created:Date.now(),used:Date.now(),fails:0,until:0};
   Object.assign(p,await seal(key,vault,id));
   await putProfile(p);profiles.unshift(p);
   sess={p,key,vault,start:Date.now()};setupTracker();
  }catch(e2){b.disabled=false;b.textContent='Create account';err.textContent=connMsg(e2)}
 };
}
// First sign-in on an account: make a new tracker sheet in the user's Drive.
let newSheet=null;
async function setupTracker(){
 ac.innerHTML=`${gidHTML()}<h2>Setting up your tracker</h2><p>Finance Tracker is creating a new Google Sheet in your Drive, with Spending, Income, Investments, Credit card, Accounts and Categories tabs.</p><div id="shl"><div class="empty"><span class="spin"></span> Creating your sheet…</div></div><div class="err" id="aerr"></div>`;
 bindGout();
 try{
  if(!newSheet){const f=await call(TRK,'create_tracker',{title:'Finance Tracker ('+sess.p.name+')'});if(!okId(f.id))throw {code:'tool_error',message:'Google did not return the new sheet'};newSheet=f.id}
  sess.vault.sheetId=newSheet;await saveVault();newSheet=null;
  toast('Your tracker sheet is ready in Google Drive. To bring in an existing Excel file, open Settings.');enterApp();
 }catch(e){if(!$('#shl'))return;$('#shl').innerHTML='<div class="actions"><button class="btn pri" type="button" id="sretry">Try again</button></div>';$('#aerr').textContent=connMsg(e);$('#sretry').onclick=setupTracker}
}
function signOutGoogle(){if(sess)lock('',true);G=null;profiles=[];if(NATIVE)NATIVE.signOut().catch(()=>{});scrWelcome()}

/* =========== sheets in Drive =========== */
async function checkSheet(id){
 const p=await within(call(SRV,'get_spreadsheet',{spreadsheetId:id,fields:['properties.title','sheets.properties.title']},fresh),25000);
 const title=(p.properties&&p.properties.title)||'your sheet';
 const tabs=(p.sheets||[]).map(s=>s.properties&&s.properties.title).filter(Boolean);
 const need=['Spending','Income','Categories'].filter(t=>!tabs.includes(t));
 return {ok:!need.length,title,tabs,why:need.length?`"${title}" doesn't have the ${need.join(', ')} tab${need.length>1?'s':''} Finance Tracker needs. Pick your spending tracker sheet.`:''};
}

/* =========== dialog =========== */
const dlg=$('#dlg');let dlgCancel=null;
function openDlg(html,cls,onCancel){$('#dlgb').innerHTML=html;dlg.className=cls||'';dlgCancel=onCancel||null;$$('#dlgb [data-x]').forEach(b=>b.onclick=()=>{closeDlg();onCancel&&onCancel()});if(!dlg.open)dlg.showModal()}
function closeDlg(){dlgCancel=null;if(dlg.open)dlg.close()}
dlg.addEventListener('cancel',e=>{const c=dlgCancel;dlgCancel=null;c&&c()});
function ask({title,body,input,ok='OK',cancel='Cancel',danger,confirmText}){
 return new Promise(res=>{
  openDlg(`<h2>${esc(title)}</h2>${body?`<p>${esc(body)}</p>`:''}${input?`<div class="f"><label for="dlgi">${esc(input.label)}</label>${input.type==='password'?`<input id="dlgi" type="password" class="inp" autocomplete="${esc(input.ac||'off')}">`:`<input id="dlgi" class="inp" autocomplete="off">`}</div>`:''}${confirmText?`<div class="f"><label for="dlgc">Type <b>${esc(confirmText)}</b> to confirm</label><input id="dlgc" class="inp" autocomplete="off"></div>`:''}<div class="err" id="dlge"></div><div class="actions"><button class="btn" type="button" data-x>${esc(cancel)}</button><button class="btn pri ${danger?'danger':''}" type="button" id="dlgok"${confirmText?' disabled':''}>${esc(ok)}</button></div>`,'',()=>res(null));
  const go=()=>{const v=input?$('#dlgi').value:true;if(input&&!String(v).trim()){$('#dlge').textContent='This can\'t be empty.';return}closeDlg();res(v)};
  $('#dlgok').onclick=go;
  if(confirmText)$('#dlgc').oninput=e=>$('#dlgok').disabled=e.target.value.trim()!==confirmText;
  const i=$('#dlgi')||$('#dlgc');if(i){i.addEventListener('keydown',e=>{if(e.key==='Enter'&&!$('#dlgok').disabled){e.preventDefault();go()}});setTimeout(()=>i.focus(),40)}
 });
}

/* =========== session & security =========== */
const defSettings=()=>({idle:5,bg:1,veil:true,mask:false,mode:ui.mode,theme:ui.theme,auto:ui.auto});
async function saveVault(){if(!sess)return;Object.assign(sess.p,await seal(sess.key,sess.vault,sess.p.id));await putProfile(sess.p)}
let svT=null;
function saveSettings(){if(!sess)return;Object.assign(sess.vault.settings,{mode:ui.mode,theme:ui.theme,auto:ui.auto});clearTimeout(svT);svT=setTimeout(()=>saveVault().catch(e=>toast("Settings didn't save to Google Drive. "+connMsg(e))),700)}
function startSession(p,key,vault){
 vault.settings={...defSettings(),...(vault.settings||{})};vault.imports=vault.imports||[];
 sess={p,key,vault,start:Date.now()};
 const st=vault.settings;ui.mode=st.mode||ui.mode;ui.theme=st.theme||ui.theme;ui.auto=st.auto!==false;saveUI();applyTheme();
 if(!okId(vault.sheetId)){setupTracker();return}
 enterApp();
}
function enterApp(){
 const p=sess.p,v=sess.vault;
 if(!okId(v.sheetId)){setupTracker();return}
 SHEET=v.sheetId;
 $('#opensheet').href=sheetUrl(SHEET);$('#catlink').href=sheetUrl(SHEET);
 $('#whoav').textContent=(p.name||'?').charAt(0).toUpperCase();$('#whoav').style.background=/^#[0-9a-f]{6}$/i.test(p.color)?p.color:'#0f8a7f';
 $('#whoname').textContent=p.name;$('#whomail').textContent=G&&G.email?G.email:'Google account';
 $('#auth').hidden=true;$('#app').hidden=false;
 document.body.classList.toggle('masked',!!v.settings.mask);$('#maskbtn').setAttribute('aria-pressed',!!v.settings.mask);
 lastAct=Date.now();S=null;afilter='';
 if(!location.hash||location.hash==='#')location.hash='dashboard';
 route();skeleton(true);load(false);checkGoogle(false);
}
function wipe(){
 S=null;imp=null;gInfo=null;
 ['#band','#bud','#card','#card2','#banks','#daily','#monthly','#recent','#tlist','#ttot','#budtbl','#accttbl','#moves','#addside','#shist','#sstatus','#rv-tbl','#gsum','#d-list','#notice'].forEach(s=>{const el=$(s);if(el)el.innerHTML=''});
 $('#review').hidden=true;$('#form').reset();hideTip();closeDlg();
}
function lock(msg,quiet){
 if(!sess)return;const p=sess.p;
 sess.key=null;sess.vault=null;sess=null;wipe();
 if(mcp){mcp.invalidate(SRV).catch(()=>{});mcp.invalidate(DRV).catch(()=>{})}
 showAuth();
 if(G&&!quiet){const fresh2=profiles.find(x=>x.id===p.id)||p;scrPass(fresh2,msg||'')}
}
let lastAct=Date.now(),hiddenAt=0,veilT=null;
['pointerdown','keydown','wheel','touchstart'].forEach(ev=>addEventListener(ev,()=>{lastAct=Date.now()},{passive:true,capture:true}));
let pmT=0;addEventListener('pointermove',()=>{const n=Date.now();if(n-pmT>3000){pmT=n;lastAct=n}},{passive:true});
const MAX_SESSION=12*3600e3;
setInterval(()=>{if(!sess)return;const s=sess.vault.settings,n=Date.now();
 if(n-sess.start>MAX_SESSION)lock('Locked because it has been open for 12 hours. Enter your password to keep going.');
 else if(s.idle>0&&n-lastAct>s.idle*60000)lock(`Locked after ${s.idle} minute${s.idle>1?'s':''} without use.`);
 else if(document.hidden&&s.bg>0&&hiddenAt&&n-hiddenAt>s.bg*60000)lock('Locked while the app was in the background.')},4000);
document.addEventListener('visibilitychange',()=>{if(!sess)return;const s=sess.vault.settings;
 if(document.hidden){hiddenAt=Date.now();if(s.bg===0)lock('Locked when the app went to the background.');else if(s.veil)veil(true)}
 else{if(s.bg>0&&hiddenAt&&Date.now()-hiddenAt>s.bg*60000)lock('Locked while the app was in the background.');hiddenAt=0}});
addEventListener('blur',()=>{if(sess&&sess.vault.settings.veil){clearTimeout(veilT);veilT=setTimeout(()=>veil(true),300)}});
addEventListener('focus',()=>{clearTimeout(veilT)});
function veil(on){if(on&&(!sess||dlg.open))return;document.body.classList.toggle('veiled',on);$('#veil').hidden=!on;if(on)hideTip()}
$('#veilbtn').onclick=()=>veil(false);
$('#veil').addEventListener('pointerdown',e=>{if(e.target===$('#veil'))veil(false)});
$('#lockbtn').onclick=()=>lock('Locked. Enter your password to open it again.');
$('#moblock').onclick=$('#lockbtn').onclick;
$('#maskbtn').onclick=()=>{const on=!document.body.classList.contains('masked');document.body.classList.toggle('masked',on);$('#maskbtn').setAttribute('aria-pressed',on);$('#maskbtn').setAttribute('aria-label',on?'Show amounts':'Hide amounts');$('#maskbtn').innerHTML=`<svg><use href="#i-${on?'eyeoff':'eye'}"/></svg>`};

/* =========== sheet data =========== */
function parse(raw){
 const [sp,inc,inv,cc,ac2,cat]=raw;
 const spend=sp.slice(1).filter(r=>r[0]||r[3]).map((r,i)=>({k:'spend',row:i+2,date:pdate(r[0]),desc:r[1]||'',cat:r[2]||'Other',amt:num(r[3]),pm:r[4]||'',notes:r[5]||'',acct:r[6]||''})).filter(x=>x.date&&x.amt);
 const income=inc.slice(1).filter(r=>r[0]||r[2]).map((r,i)=>({k:'income',row:i+2,date:pdate(r[0]),desc:r[1]||'Income',cat:r[1]||'',amt:num(r[2]),notes:r[3]||'',acct:r[4]||''})).filter(x=>x.date&&x.amt);
 const t=today();
 const invest=inv.slice(1).filter(r=>r[0]&&r[3]).map((r,i)=>({k:'inv',date:pdate(r[0]),desc:r[1]||'Investment',cat:r[2]||'',amt:num(r[3]),notes:r[4]||'',acct:r[5]||''})).filter(x=>x.date&&x.amt).map(x=>({...x,due:x.date>t}));
 const cats=[],pms=[],srcs=[];
 cat.slice(1).forEach(r=>{if(r[0])cats.push({name:r[0],budget:num(r[1]),hint:r[2]||''});if(r[4])pms.push(r[4]);if(r[6])srcs.push(r[6])});
 const lab={};cc.forEach(r=>{if(r[0])lab[String(r[0]).trim().toLowerCase()]=r[1]});
 const L=k=>{for(const x in lab)if(x.startsWith(k))return lab[x]};
 const bills=[];cc.slice(3).forEach(r=>{const d=pdate(r[4]);if(d&&num(r[5]))bills.push({date:d,amt:num(r[5]),from:r[6]||'',notes:r[7]||''})});
 const card={name:L('card name')||'Credit card',limit:num(L('credit limit')),owed:num(L('owed now')),avail:num(L('available credit')),used:num(L('credit used'))/100,due:pdate(L('next payment due')),stmt:L('statement date'),bills};
 let hi=ac2.findIndex(r=>String(r[0]).trim()==='Account');
 const accts=[],moves=[];
 if(hi>=0){for(let i=hi+1;i<ac2.length;i++){const r=ac2[i];if(!r||!r[0])break;if(/^total/i.test(r[0]))break;accts.push({name:r[0],open:r[1]===''||r[1]==null?null:num(r[1]),openDate:r[2]||'',inc:num(r[3]),out:num(r[4]),inv:num(r[5]),bills:num(r[6]),mi:num(r[7]),mo:num(r[8]),expected:/\d/.test(r[9]||'')?num(r[9]):null,bank:/\d/.test(r[10]||'')?num(r[10]):null,bankDate:r[11]||'',gap:/\d/.test(r[12]||'')?num(r[12]):null})}}
 let mi=ac2.findIndex(r=>r&&String(r[0]).trim()==='Date'&&String(r[1]).trim()==='From');
 if(mi>=0){for(let i=mi+1;i<ac2.length;i++){const r=ac2[i];const d=pdate(r&&r[0]);if(!d)continue;moves.push({date:d,from:r[1]||'',to:r[2]||'',amt:num(r[3]),notes:r[4]||''})}}
 return {spend,income,invest,cats,pms,srcs,card,accts,moves,at:Date.now()};
}
async function load(f){
 if(!sess||loading)return;
 if(!mcp){showNotice('Your sheet could not be loaded',connMsg({code:'no_mcp'}));setSync('off','Not connected');skeleton(false);return}
 loading=true;setSync('busy','Loading your sheet');$('#refresh').disabled=true;const me=sess;
 try{
  const first=await get('Spending!A1:G2000',f);
  const rest=await Promise.all(['Income!A1:E1000','Investments!A1:F1000',"'Credit card'!A1:I400",'Accounts!A1:M200','Categories!A1:G40'].map(r=>get(r,f).catch(e=>{if(/Investments|Credit|Accounts/.test(r))return [];throw e})));
  if(sess!==me)return;
  S=parse([first,...rest]);clearNotice();
  buildMonths();fillAcctFilter();render();fillForm();fillStatementAcct();
  setSync('ok','Synced at '+new Date(S.at).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'}));
 }catch(e){if(sess===me)fail(e)}
 finally{loading=false;$('#refresh').disabled=false}
}
function fail(e){
 const c=e&&e.code;let h='Your sheet could not be loaded',btn='';
 if(c==='approval_required'){h='Allow Finance Tracker to use your sheet';btn='<button class="btn pri" type="button" id="allow">Allow and load</button>'}
 showNotice(h,connMsg(e),btn);setSync('off',S?'Showing data from '+new Date(S.at).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'}):'Not connected');
 const a=$('#allow');if(a)a.onclick=()=>load(true);
 if(!S)skeleton(false);
}
function showNotice(h,p,extra){$('#notice').innerHTML=`<div class="notice"><svg><use href="#i-alert"/></svg><div><h3>${esc(h)}</h3><p>${esc(p)}</p>${extra||''}</div></div>`}
function clearNotice(){$('#notice').innerHTML=''}
function setSync(st,t){$('#sync').innerHTML=`<span class="dot ${st==='ok'?'':st==='busy'?'busy':'off'}"></span><span>${esc(t)}</span>`}

/* =========== months & filters =========== */
function buildMonths(){
 const keys=[...S.spend,...S.income].map(x=>mkey(x.date));
 const start=Math.min(mkey(new Date(2026,11,1)),...keys),tk=mkey(today());
 const end=Math.max(start+12,tk,...keys);
 const sel=$('#msel');
 sel.innerHTML='';for(let k=start;k<=end;k++){const o=document.createElement('option');o.value=k;o.textContent=MONL[k%12]+' '+Math.floor(k/12);sel.append(o)}
 if(month<start||month>end)month=Math.min(Math.max(tk,start),end);
 sel.value=month;
}
const acctOf=x=>x.k==='spend'&&x.pm==='Credit card'?'Credit card':(x.acct||'');
function fillAcctFilter(){
 const sel=$('#afilter');const names=[...new Set([...S.accts.map(a=>a.name),'Credit card'])];
 sel.innerHTML='<option value="">All accounts</option>'+names.map(a=>`<option>${esc(a)}</option>`).join('');
 if(!names.includes(afilter))afilter='';sel.value=afilter;
}
$('#afilter').addEventListener('change',e=>{afilter=e.target.value;render()});
const inMonth=(x,k)=>mkey(x.date)===k;
const fa=x=>!afilter||acctOf(x)===afilter;
function stats(k){
 const sp=S.spend.filter(x=>inMonth(x,k)&&fa(x)),inc=S.income.filter(x=>inMonth(x,k)&&fa(x)),iv=S.invest.filter(x=>inMonth(x,k)&&!x.due&&fa(x));
 const s=sp.reduce((a,x)=>a+x.amt,0),i=inc.reduce((a,x)=>a+x.amt,0),v=iv.reduce((a,x)=>a+x.amt,0);
 const byCat={};sp.forEach(x=>byCat[x.cat]=(byCat[x.cat]||0)+x.amt);
 return {sp,inc,iv,spend:s,income:i,inv:v,save:i-s,rate:i?(i-s)/i:NaN,left:i-s-v,byCat};
}
const mlabel=k=>MONL[k%12]+' '+Math.floor(k/12);

/* =========== render =========== */
function render(){
 if(!S)return;
 const st=stats(month),L=mlabel(month);
 const prev=S.spend.some(x=>inMonth(x,month-1))||S.income.some(x=>inMonth(x,month-1))?stats(month-1):null;
 const ch=(a,b)=>{if(!prev||!b)return '';const d=(a-b)/b;return (d>=0?'Up ':'Down ')+Math.abs(d*100).toFixed(0)+'% on '+MON[(month-1)%12]};
 $('#band').innerHTML=[
  ['Saved',money(st.save),st.income?pct(st.rate)+' of income kept':'No income logged yet','lead',st.save<0],
  ['Income',money(st.income),ch(st.income,prev&&prev.income)||st.inc.length+(st.inc.length===1?' entry':' entries')],
  ['Spending',money(st.spend),ch(st.spend,prev&&prev.spend)||st.sp.length+' payments'],
  ['Invested',money(st.inv),st.iv.length?st.iv.map(x=>x.desc).join(' and '):'Nothing due yet'],
  ['Cash left after investing',money(st.left),'Savings minus investments','',st.left<0]
 ].map(([a,b,c,cls,neg])=>`<div class="fig ${cls||''}"><span>${esc(a)}</span><b class="${neg?'neg':''}">${esc(b)}</b><small>${esc(c)}</small></div>`).join('');
 $('#bsub').textContent='Limits from your Categories tab, '+L+(afilter?', '+afilter+' only':'');
 const rows=S.cats.filter(c=>c.budget||st.byCat[c.name]).map(c=>({...c,spent:st.byCat[c.name]||0}));
 $('#bud').innerHTML=rows.filter(c=>c.budget).length?rows.filter(c=>c.budget).sort((a,b)=>(b.spent/(b.budget||1))-(a.spent/(a.budget||1))).map(budRow).join(''):'<div class="empty">Set monthly limits in the Categories tab to see them here.</div>';
 const c=S.card;
 const cardHTML=`<div class="ph"><h2>${esc(c.name)}</h2></div><p class="sub">Credit card, as of today</p>
  <div class="big"><b>${money(c.owed)}</b><span>owed now</span></div>
  <div class="meter" data-tip="${esc('Credit used '+pct(c.used)+'. Warning level 30%.')}"><i class="${c.used>.3?'over':''}" style="width:${Math.min(100,Math.max(0,c.used*100))}%"></i><u style="left:30%"></u></div>
  <div class="mlab"><span>${pct(c.used)} of limit used</span><span>30% warning level</span></div>
  <div style="margin-top:10px">
  <div class="kv"><span>Available credit</span><b>${money(c.avail)}</b></div>
  <div class="kv"><span>Credit limit</span><b>${money(c.limit)}</b></div>
  <div class="kv"><span>Next payment due</span><b>${c.due?esc(c.due.getDate()+' '+MONL[c.due.getMonth()]):'-'}</b></div></div>`;
 $('#card').innerHTML=cardHTML;$('#card2').innerHTML=cardHTML+(c.bills.length?`<h3>Bill payments</h3>`+c.bills.map(b=>`<div class="kv"><span>${esc(fdate(b.date))} from ${esc(b.from||'-')}</span><b>${money(b.amt)}</b></div>`).join(''):`<p class="sub" style="margin-top:14px">No bill payments logged yet. Log them on the sheet's Credit card tab so nothing counts twice.</p>`);
 const tot=S.accts.reduce((a,x)=>a+(x.bank||0),0);
 $('#banks').innerHTML=`<div class="ph"><h2>Bank balances</h2><a href="#accounts">Details</a></div><p class="sub">Latest balance your bank showed</p>
  <div class="big"><b>${money(tot)}</b><span>across ${S.accts.filter(a=>a.bank!=null).length} accounts</span></div>`+
  S.accts.map(a=>`<div class="acct"><b>${esc(a.name)}</b><b class="r">${a.bank!=null?money(a.bank):'-'}</b><small>${a.bankDate?'Per bank, '+esc(a.bankDate):'No balance entered'}</small><small class="r ${a.gap?'neg':''}">${a.gap>0?money(a.gap)+' not logged yet':a.gap<0?money(-a.gap)+' less than your logs':a.bank!=null?'Matches your logs':''}</small></div>`).join('');
 drawDaily(st);drawMonthly();
 const rec=[...st.sp,...st.inc].sort((a,b)=>b.date-a.date||b.row-a.row).slice(0,8);
 $('#recent').innerHTML=rec.length?txTable(rec):`<div class="empty">Nothing logged for ${esc(L)}${afilter?' in '+esc(afilter):''} yet. <a href="#add">Add an entry</a> or <a href="#statements">add a statement</a>.</div>`;
 renderTx();renderBudgets(st);renderAccounts();renderAddSide(st);
}
function budRow(c){
 const r=c.budget?c.spent/c.budget:0,over=c.budget&&c.spent>c.budget;
 const v=over?`<span class="flag"><svg><use href="#i-alert"/></svg>Over by ${money(c.spent-c.budget)}</span>`:`<b>${money(c.spent)}</b> of ${money(c.budget)}`;
 return `<div class="brow" data-tip="${esc(c.name+': spent '+money2(c.spent)+(c.budget?' of '+money(c.budget)+' ('+pct(r)+')':''))}"><span class="nm">${esc(c.name)}</span><div class="track"><div class="fill ${over?'over':r>.85?'near':''}" style="width:${Math.min(100,r*100)}%"></div></div><span class="v">${v}</span></div>`;
}
function txTable(list,full){
 return `<table class="tbl stk"><thead><tr><th>Date</th><th>Description</th><th>Category</th>${full?'<th>Paid by</th>':''}<th>Account</th><th class="num">Amount</th></tr></thead><tbody>`+
 list.map(x=>{const cls=x.k==='income'?'amt-in':x.k==='inv'?'amt-inv':'amt-out';const sign=x.k==='income'?'+':x.k==='inv'?'':'-';
  return `<tr><td data-l="Date">${esc(fdate(x.date))}</td><td class="desc" data-l="Description">${esc(x.k==='income'?(x.notes||x.desc):x.desc)}${x.k!=='income'&&x.notes?`<small>${esc(x.notes)}</small>`:''}</td><td data-l="Category"><span class="tag">${esc(x.k==='income'?'Income: '+x.cat:x.k==='inv'?'Investment':x.cat)}</span></td>${full?`<td data-l="Paid by">${esc(x.pm||'-')}</td>`:''}<td data-l="Account">${esc(acctOf(x)||'-')}</td><td class="num ${cls}" data-l="Amount">${sign}${esc(money2(x.amt))}</td></tr>`}).join('')+'</tbody></table>';
}

/* =========== charts =========== */
const tip=$('#tip');
function showTip(t,e){tip.textContent='';t.split('\n').forEach((l,i)=>{const d=document.createElement('div');d.textContent=l;if(!i)d.style.fontWeight='600';tip.append(d)});tip.classList.add('on');moveTip(e)}
function moveTip(e){const w=tip.offsetWidth,h=tip.offsetHeight;let x=e.clientX+14,y=e.clientY-h-12;if(x+w>innerWidth-8)x=e.clientX-w-14;if(y<8)y=e.clientY+16;tip.style.left=x+'px';tip.style.top=y+'px'}
function hideTip(){tip.classList.remove('on')}
document.addEventListener('pointermove',e=>{const t=e.target.closest&&e.target.closest('[data-tip]');if(t&&!document.body.classList.contains('masked'))showTip(t.dataset.tip,e);else hideTip()});
function niceMax(v){if(v<=0)return 100;const p=10**Math.floor(Math.log10(v));const m=[1,2,2.5,5,10].find(m=>m*p>=v);return m*p}
const kfmt=v=>v>=1e5?(v/1e5).toFixed(v%1e5?1:0)+'L':v>=1e3?(v/1e3).toFixed(v%1e3?1:0)+'k':String(v);
function drawDaily(st){
 const el=$('#daily');const W=el.clientWidth||600,H=220,pl=40,pb=24,pt=10;
 const y0=Math.floor(month/12),m0=month%12,days=new Date(y0,m0+1,0).getDate();
 const by=Array(days).fill(0),cnt=Array(days).fill(0);st.sp.forEach(x=>{by[x.date.getDate()-1]+=x.amt;cnt[x.date.getDate()-1]++});
 const mx=niceMax(Math.max(...by)),bw=(W-pl)/days,gap=Math.max(2,bw*.28);
 const sy=v=>pt+(H-pt-pb)*(1-v/mx);
 const t=today(),isCur=month===mkey(t);
 const avg=st.spend/(isCur?t.getDate():days);
 $('#dsub').textContent=st.sp.length?`Average ${money(avg)} a day in ${mlabel(month)}`+(isCur?' so far':''):'No spending logged this month';
 let g='';[0,.5,1].forEach(f=>{const v=mx*f,yy=sy(v);g+=`<line class="gl" x1="${pl}" x2="${W}" y1="${yy}" y2="${yy}"/><text class="ax" x="${pl-8}" y="${yy+4}" text-anchor="end">${kfmt(v)}</text>`});
 const peak=by.indexOf(Math.max(...by));
 by.forEach((v,i)=>{const x=pl+i*bw+gap/2,w=Math.max(2,bw-gap),yy=sy(v),h=Math.max(0,H-pb-yy);
  if(v>0)g+=`<path d="M${x},${H-pb}V${yy+Math.min(4,h)}q0,-4 4,-4h${Math.max(0,w-8)}q4,0 4,4V${H-pb}z" fill="var(--teal)"/>`;
  g+=`<rect x="${pl+i*bw}" y="${pt}" width="${bw}" height="${H-pt-pb}" fill="transparent" data-tip="${esc((i+1)+' '+MON[m0]+'\n'+(v?money2(v)+', '+cnt[i]+(cnt[i]>1?' payments':' payment'):'No spending'))}"/>`;
  if((i+1)%5===0||i===0)g+=`<text class="ax" x="${pl+i*bw+bw/2}" y="${H-6}" text-anchor="middle">${i+1}</text>`});
 if(by[peak]>0){const x=pl+peak*bw+bw/2;g+=`<text class="ax" x="${x}" y="${sy(by[peak])-6}" text-anchor="${peak>days-4?'end':'middle'}" style="fill:var(--ink2);font-weight:600">${money(by[peak])}</text>`}
 if(avg>0&&avg<mx){g+=`<line x1="${pl}" x2="${W}" y1="${sy(avg)}" y2="${sy(avg)}" stroke="var(--coral)" stroke-width="1.5" stroke-dasharray="4 4"/>`}
 el.innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Spending by day">${g}</svg>`;
}
function drawMonthly(){
 const el=$('#monthly');const W=el.clientWidth||500,H=220,pl=44,pb=24,pt=10;
 const keys=[...S.spend,...S.income].map(x=>mkey(x.date));
 const lo=Math.min(...keys,month),hi=Math.max(...keys,Math.min(month,mkey(today())));
 const ks=[];for(let k=Math.max(lo,hi-11);k<=hi;k++)ks.push(k);
 const data=ks.map(k=>{const s=stats(k);return {k,i:s.income,s:s.spend}});
 const mx=niceMax(Math.max(1,...data.map(d=>Math.max(d.i,d.s))));
 const sy=v=>pt+(H-pt-pb)*(1-v/mx),slot=(W-pl)/Math.max(ks.length,3),bw=Math.min(34,slot*.32);
 let g='';[0,.5,1].forEach(f=>{const v=mx*f,yy=sy(v);g+=`<line class="gl" x1="${pl}" x2="${W}" y1="${yy}" y2="${yy}"/><text class="ax" x="${pl-8}" y="${yy+4}" text-anchor="end">${kfmt(v)}</text>`});
 const bar=(x,v,c)=>{const yy=sy(v),h=H-pb-yy;return v>0?`<path d="M${x},${H-pb}V${yy+Math.min(4,h)}q0,-4 4,-4h${bw-8}q4,0 4,4V${H-pb}z" fill="${c}"/>`:''};
 data.forEach((d,j)=>{const cx=pl+slot*j+slot/2;g+=bar(cx-bw-1,d.i,'var(--teal)')+bar(cx+1,d.s,'var(--coral)');
  g+=`<rect x="${pl+slot*j}" y="${pt}" width="${slot}" height="${H-pt-pb}" fill="transparent" data-tip="${esc(mlabel(d.k)+'\nIncome '+money(d.i)+'\nSpending '+money(d.s)+'\nSaved '+money(d.i-d.s))}"/>`;
  g+=`<text class="ax" x="${cx}" y="${H-6}" text-anchor="middle" ${d.k===month?'style="fill:var(--ink);font-weight:600"':''}>${MON[d.k%12]}${d.k%12===0||j===0?' '+String(Math.floor(d.k/12)).slice(2):''}</text>`});
 el.innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Income and spending by month">${g}</svg>`;
}

/* =========== transactions, budgets, accounts =========== */
function fillFilters(){const fc=$('#fc'),cv=fc.value;fc.innerHTML='<option value="">All categories</option>'+S.cats.map(c=>`<option>${esc(c.name)}</option>`).join('');fc.value=cv}
function renderTx(){
 if(!S)return;if(!$('#fc').options.length)fillFilters();
 const q=$('#q').value.trim().toLowerCase(),ft=$('#ft').value,fc=$('#fc').value;
 let list=[...S.spend,...S.income,...S.invest.filter(x=>!x.due)].filter(x=>inMonth(x,month)&&fa(x));
 if(ft!=='all')list=list.filter(x=>x.k===ft);
 if(fc)list=list.filter(x=>x.k==='spend'&&x.cat===fc);
 if(q)list=list.filter(x=>[x.desc,x.cat,x.notes,x.acct,x.pm].join(' ').toLowerCase().includes(q));
 list.sort((a,b)=>b.date-a.date||(b.row||0)-(a.row||0));
 const sum=k=>list.filter(x=>x.k===k).reduce((a,x)=>a+x.amt,0);
 $('#ttot').innerHTML=`<span>${list.length} entries in ${esc(mlabel(month))}${afilter?' · '+esc(afilter):''}</span><span>Out <b>${money(sum('spend'))}</b></span><span>In <b>${money(sum('income'))}</b></span>`+(sum('inv')?`<span>Invested <b>${money(sum('inv'))}</b></span>`:'');
 $('#tlist').innerHTML=list.length?txTable(list,true):'<div class="empty">No entries match. Try another month or clear the search.</div>';
}
['#q','#ft','#fc'].forEach(s=>$(s).addEventListener('input',renderTx));
function renderBudgets(st){
 $('#bsub2').textContent='Spent against your monthly limits, '+mlabel(month)+(afilter?', '+afilter+' only':'');
 const tb=S.cats.reduce((a,c)=>a+c.budget,0);
 const rows=S.cats.map(c=>({...c,spent:st.byCat[c.name]||0}));
 $('#budtbl').innerHTML=`<table class="tbl stk"><thead><tr><th>Category</th><th class="num">Limit</th><th class="num">Spent</th><th class="num">Left</th><th style="width:30%">Progress</th></tr></thead><tbody>`+
 rows.map(c=>{const r=c.budget?c.spent/c.budget:0,over=c.budget&&c.spent>c.budget;return `<tr><td data-l="Category">${esc(c.name)}<small style="display:block;color:var(--ink3);font-size:12.5px">${esc(c.hint)}</small></td><td class="num" data-l="Limit">${c.budget?money(c.budget):'No limit'}</td><td class="num" data-l="Spent">${money(c.spent)}</td><td class="num ${over?'neg':''}" data-l="Left">${c.budget?money(c.budget-c.spent):'-'}</td><td data-l="Progress">${c.budget?`<div class="track" style="margin-top:6px"><div class="fill ${over?'over':r>.85?'near':''}" style="width:${Math.min(100,r*100)}%"></div></div>`:''}</td></tr>`}).join('')+
 `<tr><td><b>Total</b></td><td class="num"><b>${money(tb)}</b></td><td class="num"><b>${money(st.spend)}</b></td><td class="num ${tb-st.spend<0?'neg':''}"><b>${money(tb-st.spend)}</b></td><td></td></tr></tbody></table>`;
}
function renderAccounts(){
 $('#accttbl').innerHTML=S.accts.length?`<table class="tbl stk"><thead><tr><th>Account</th><th class="num">Opening</th><th class="num">Income in</th><th class="num">Spent</th><th class="num">Invested</th><th class="num">Expected</th><th class="num">Per bank</th><th class="num">Gap</th></tr></thead><tbody>`+
 S.accts.map(a=>`<tr><td data-l="Account"><b>${esc(a.name)}</b>${a.bankDate?`<small style="display:block;color:var(--ink3);font-size:12.5px">Bank balance on ${esc(a.bankDate)}</small>`:''}</td><td class="num" data-l="Opening">${a.open!=null?money(a.open):'-'}</td><td class="num" data-l="Income in">${money(a.inc)}</td><td class="num" data-l="Spent">${money(a.out)}</td><td class="num" data-l="Invested">${money(a.inv)}</td><td class="num" data-l="Expected">${a.expected!=null?money(a.expected):'-'}</td><td class="num" data-l="Per bank"><b>${a.bank!=null?money(a.bank):'-'}</b></td><td class="num ${a.gap?'neg':''}" data-l="Gap">${a.gap!=null?money(a.gap):'-'}</td></tr>`).join('')+'</tbody></table>':'<div class="empty">No accounts found on the Accounts tab.</div>';
 $('#moves').innerHTML=S.moves.length?`<table class="tbl stk"><thead><tr><th>Date</th><th>From</th><th>To</th><th class="num">Amount</th></tr></thead><tbody>`+S.moves.map(m=>`<tr><td data-l="Date">${esc(fdate(m.date))}</td><td data-l="From">${esc(m.from)}</td><td data-l="To">${esc(m.to)}</td><td class="num" data-l="Amount">${money2(m.amt)}</td></tr>`).join('')+'</tbody></table>':'<div class="empty">No transfers logged.</div>';
}
function renderAddSide(st){
 const rows=[['Spent',money(st.spend)],['Income',money(st.income)],['Saved',money(st.save)]];
 const lim=S.cats.find(c=>c.name===$('#cat').value);
 let extra='';
 if(etype==='spend'&&lim){const sp=st.byCat[lim.name]||0;extra=`<h3>${esc(lim.name)}</h3><p class="sub">${lim.budget?esc(money(Math.max(0,lim.budget-sp)))+' left of '+esc(money(lim.budget))+' this month':'No monthly limit set'}</p>${lim.budget?budRow({...lim,spent:sp}):''}`}
 const rec=[...st.sp,...st.inc].sort((a,b)=>b.date-a.date||b.row-a.row).slice(0,4);
 $('#addside-h').textContent=mlabel(month)+' so far';
 $('#addside').innerHTML=rows.map(([a,b])=>`<div class="kv"><span>${a}</span><b>${b}</b></div>`).join('')+extra+(rec.length?`<h3>Last entries</h3>`+rec.map(x=>`<div class="kv"><span>${esc(fdate(x.date))} · ${esc(x.k==='income'?(x.notes||x.desc):x.desc)}</span><b class="${x.k==='income'?'amt-in':''}">${x.k==='income'?'+':'-'}${esc(money2(x.amt))}</b></div>`).join(''):'');
}

/* =========== add form =========== */
const QUICK=['Eating out and delivery','Groceries','Transport and fuel','Shopping','Subscriptions'];
const opts=(arr,v)=>arr.map(a=>`<option${a===v?' selected':''}>${esc(a)}</option>`).join('');
function fillForm(){
 const cv=$('#cat').value,pv=$('#pm').value,av=$('#acct').value,sv=$('#src').value;
 $('#cat').innerHTML=opts(S.cats.map(c=>c.name),cv||'Eating out and delivery');
 $('#pm').innerHTML=opts(S.pms.length?S.pms:['UPI'],pv||'UPI');
 $('#src').innerHTML=opts(S.srcs.length?S.srcs:['Salary','Other'],sv||'Salary');
 const accs=S.accts.map(a=>a.name);
 $('#acct').innerHTML=opts(accs,av||accs[0]);
 if(!$('#date').value)$('#date').value=iso(today());
 $('#chips').innerHTML=QUICK.filter(q=>S.cats.some(c=>c.name===q)).map(q=>`<button type="button" class="chip" data-c="${esc(q)}" aria-pressed="${q===$('#cat').value}">${esc(q.replace(' and delivery','').replace(' and fuel',''))}</button>`).join('');
 fillFilters();syncForm();
}
$('#chips').addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b)return;$('#cat').value=b.dataset.c;syncForm()});
function syncForm(){
 const sp=etype==='spend';
 $$('#form .seg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===etype));
 $('#f-cat').hidden=!sp;$('#f-pm').hidden=!sp;$('#quick').hidden=!sp;$('#f-src').hidden=sp;
 $('#desc').placeholder=sp?'Swiggy dinner, petrol, movie tickets':'December salary, freelance invoice';
 $('label[for=desc]').textContent=sp?'What was it for':'Details (optional)';
 const card=sp&&$('#pm').value==='Credit card';
 $('#acct').disabled=card;$('#acct-l').textContent=card?'Bank account (not needed for card)':(sp?'Paid from':'Paid into');
 $('#savehint').textContent=sp?'Adds a row to the Spending tab':'Adds a row to the Income tab';
 $$('.chip').forEach(c=>c.setAttribute('aria-pressed',c.dataset.c===$('#cat').value));
 if(S)renderAddSide(stats(month));
}
$$('#form .seg button').forEach(b=>b.onclick=()=>{etype=b.dataset.t;syncForm()});
['#pm','#cat'].forEach(s=>$(s).addEventListener('change',syncForm));
$('#amt').addEventListener('input',()=>{$('#amt').removeAttribute('aria-invalid');$('#amt-err').textContent=''});
$('#form').addEventListener('reset',()=>setTimeout(()=>{$('#date').value=iso(today());if(S)fillForm()},0));
let saving=false;
function saveErr(err){
 const c=err&&err.code;
 if(c==='server_unavailable'||c==='upstream_error'||c==='cancelled'||c==='timeout')return "Google Sheets didn't confirm the save. It may still have gone through, so press Refresh and check before trying again.";
 if(c==='needs_reauth')return 'Google Sheets needs you to sign in again. Nothing was saved.';
 return 'Not saved: '+(err&&err.message?String(err.message).slice(0,140):'unknown error');
}
$('#form').addEventListener('submit',async e=>{
 e.preventDefault();if(saving)return;
 const amt=parseFloat($('#amt').value.replace(/[,₹\s]/g,''));
 if(!(amt>0)){$('#amt').setAttribute('aria-invalid','true');$('#amt-err').textContent='Type an amount above zero.';$('#amt').focus();return}
 const d=pdate($('#date').value)||today(),sp=etype==='spend';
 if(sp&&!$('#desc').value.trim()){$('#desc').focus();toast('Add a short description so you can find it later.');return}
 if(!mcp||!S){toast('The sheet is not connected, so nothing was saved.');return}
 const amount=Math.round(amt*100)/100,acct=$('#acct').disabled?'':$('#acct').value;
 const row=sp?[serial(d),cell($('#desc').value.trim())||'Expense',cell($('#cat').value),amount,cell($('#pm').value),cell($('#notes').value.trim()),cell(acct)]
            :[serial(d),cell($('#src').value),amount,cell([$('#desc').value.trim(),$('#notes').value.trim()].filter(Boolean).join('. ')),cell(acct)];
 saving=true;const btn=$('#save');btn.disabled=true;btn.textContent='Saving…';
 try{
  await call(SRV,'append_values',{spreadsheetId:SHEET,range:sp?'Spending!A1:G1':'Income!A1:E1',values:[row]});
  toast(`Saved ${money2(amount)} to the ${sp?'Spending':'Income'} tab.`);
  $('#amt').value='';$('#desc').value='';$('#notes').value='';
  month=mkey(d);mcp.invalidate(SRV).catch(()=>{});
  await load(true);
 }catch(err){toast(saveErr(err))}
 finally{saving=false;btn.disabled=false;btn.textContent='Save to sheet'}
});
function toast(t){const el=$('#toast');el.textContent=t;el.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>el.classList.remove('on'),4800)}

/* =========== statements =========== */
let imp=null;
function fillStatementAcct(){const sel=$('#sacct'),v=sel.value;const names=[...S.accts.map(a=>a.name),'Credit card'];sel.innerHTML=opts(names,v||names[0]);renderHist()}
function renderHist(){
 const h=(sess&&sess.vault.imports)||[];
 $('#shist').innerHTML=h.length?h.slice().reverse().slice(0,8).map(x=>`<div class="kv"><span>${esc(x.acct)} · ${esc(x.from?fdate(new Date(x.from))+' to '+fdate(new Date(x.to)):'')}<small style="display:block;color:var(--ink3)">Added ${esc(fdatey(new Date(x.at)))}</small></span><b>${x.spend} out, ${x.income} in</b></div>`).join(''):'<p class="small">No statements added yet.</p>';
}
const drop=$('#drop');
['dragenter','dragover'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.add('on')}));
['dragleave','drop'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.remove('on')}));
drop.addEventListener('drop',e=>{const f=e.dataTransfer.files&&e.dataTransfer.files[0];if(f)readFile(f)});
drop.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('#sfile').click()}});
drop.tabIndex=0;
$('#sfile').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(f)readFile(f)});
function sstat(html){$('#sstatus').innerHTML=html?`<div class="note">${html}</div>`:''}
// mask long numbers such as account, card and reference numbers
function mask(s){return String(s||'').replace(/\b(?:\d{4}[ -]){3}\d{4}\b/g,m=>'••'+m.slice(-4)).replace(/\d{9,}/g,m=>'••'+m.slice(-4))}
function cleanDesc(s){
 s=mask(s).replace(/\s+/g,' ').trim();
 if(/^(upi|imps|neft|rtgs|ach|nach|pos|ecom)\b/i.test(s)){
  const parts=s.split(/[\/\-|]+/).map(x=>x.trim()).filter(Boolean);
  const keep=parts.filter((x,i)=>i===0||(!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(x)&&!/^••\d{4}$/.test(x)&&!/^\d{1,8}$/.test(x)&&!/^(upi|payment|pay|collect|na)$/i.test(x)));
  s=keep.slice(0,4).join(' · ');
 }
 return s.slice(0,110);
}
function pAny(v){
 const ok=(d,dd,mm)=>d.getDate()===dd&&d.getMonth()===mm&&d.getFullYear()>1999&&d.getFullYear()<2101?d:null;
 if(v instanceof Date&&!isNaN(v))return new Date(v.getFullYear(),v.getMonth(),v.getDate());
 if(typeof v==='number'&&v>30000&&v<80000){const d=new Date(Date.UTC(1899,11,30)+v*864e5);return new Date(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate())}
 const s=String(v??'').trim();if(!s)return null;let m;
 if((m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)))return ok(new Date(+m[1],+m[2]-1,+m[3]),+m[3],+m[2]-1);
 if((m=s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})(?!\d)/))){let y=+m[3];if(y<100)y+=2000;return ok(new Date(y,+m[2]-1,+m[1]),+m[1],+m[2]-1)}
 if((m=s.match(/^(\d{1,2})[\s\-\/]*([A-Za-z]{3})[A-Za-z]*[\s\-\/,']*(\d{2,4})(?!\d)/))){const mi=MON.findIndex(x=>x.toLowerCase()===m[2].toLowerCase());if(mi<0)return null;let y=+m[3];if(y<100)y+=2000;return ok(new Date(y,mi,+m[1]),+m[1],mi)}
 if((m=s.match(/^([A-Za-z]{3})[A-Za-z]*\s+(\d{1,2}),?\s+(\d{4})/))){const mi=MON.findIndex(x=>x.toLowerCase()===m[1].toLowerCase());if(mi<0)return null;return ok(new Date(+m[3],mi,+m[2]),+m[2],mi)}
 return null;
}
const amtOf=v=>typeof v==='number'?v:num(String(v||'').replace(/\b(cr|dr)\b\.?/gi,''));
function csvParse(text){
 text=text.replace(/^﻿/,'');
 const first=text.split(/\r?\n/).slice(0,30).join('\n');
 const delim=[',',';','\t','|'].map(d=>[d,first.split(d).length]).sort((a,b)=>b[1]-a[1])[0][0];
 const rows=[];let row=[],cell='',q=false;
 for(let i=0;i<text.length;i++){const c=text[i];
  if(q){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else q=false}else cell+=c}
  else if(c==='"')q=true;else if(c===delim){row.push(cell);cell=''}
  else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell=''}
  else cell+=c}
 if(cell||row.length){row.push(cell);rows.push(row)}
 return rows.slice(0,50000);
}
function mapCols(row){
 const H=row.map(c=>String(c instanceof Date?'':c??'').toLowerCase().replace(/\s+/g,' ').trim());
 const find=(re,not)=>H.findIndex(h=>h&&re.test(h)&&!(not&&not.test(h)));
 let date=find(/date|^dt$|txn dt|tran dt/,/value/);if(date<0)date=find(/date/);
 const type=find(/dr ?\/ ?cr|cr ?\/ ?dr|^type$|debit ?\/ ?credit|^cr\/dr$/);
 let dr=find(/withdraw|debit|^dr\b|dr amount|paid out|money out/,/\//);
 let cr=find(/deposit|credit|^cr\b|cr amount|paid in|money in/,/\/|card/);
 const amt=find(/amount|^amt|inr|value/,/balance|value date/);
 const desc=find(/narration|description|particular|details|remark|merchant|transaction$/);
 if(date<0||(dr<0&&cr<0&&amt<0))return null;
 return {date,type,dr,cr,amt,desc};
}
function tableTx(rows,isCard){
 rows=rows.map(r=>(r||[]).map(c=>c instanceof Date?c:typeof c==='number'?c:String(c??'').trim()));
 let h=-1,cols=null;
 for(let i=0;i<Math.min(rows.length,80);i++){const c=mapCols(rows[i]);if(c){h=i;cols=c;break}}
 if(h<0)return [];
 const out=[];
 for(let i=h+1;i<rows.length;i++){const r=rows[i];if(!r||!r.length)continue;const d=pAny(r[cols.date]);if(!d)continue;
  let amt=0,dir=null;
  if(cols.dr>=0||cols.cr>=0){const a=cols.dr>=0?Math.abs(amtOf(r[cols.dr])):0,b=cols.cr>=0?Math.abs(amtOf(r[cols.cr])):0;if(a>0){amt=a;dir='out'}else if(b>0){amt=b;dir='in'}}
  if(!dir&&cols.amt>=0){const raw=r[cols.amt];const a=amtOf(raw);if(!a)continue;const t=cols.type>=0?String(r[cols.type]).toLowerCase():'';const sv=String(raw);
   if(/\bcr|credit/.test(t)||/\bcr\b/i.test(sv))dir='in';else if(/\bdr|debit/.test(t)||/\bdr\b/i.test(sv))dir='out';
   else if(a<0)dir='out';else dir=isCard?'out':'in';amt=Math.abs(a)}
  if(!dir||!(amt>0))continue;
  let desc=cols.desc>=0?String(r[cols.desc]||''):r.filter((c,j)=>j!==cols.date&&typeof c==='string'&&/[a-z]{3}/i.test(c)).join(' ');
  if(/opening balance|closing balance|^total/i.test(desc))continue;
  out.push({date:d,desc,amt:Math.round(amt*100)/100,dir});
 }
 return out;
}
const DATE_RE=/^(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}|\d{1,2}[ \-](?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[ \-,']*\d{2,4})(?!\d)/i;
const DATE_ANY=/\b(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}|\d{1,2}[ \-](?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[ \-,']*\d{2,4})(?!\d)/gi;
const AMT_RE=/(?<![\d.,])(\d{1,3}(?:,\d{2,3})+|\d+)\.\d{2}(?![\d])(\s*(?:cr|dr)\b)?/gi;
function linesTx(lines){
 const out=[];let prevBal=null,last=null;
 for(const raw of lines){
  const line=raw.replace(/\s+/g,' ').trim();if(!line)continue;
  if(/opening balance|balance b\/?f|brought forward/i.test(line)){const a=[...line.matchAll(AMT_RE)];if(a.length)prevBal=num(a[a.length-1][1]);last=null;continue}
  const m=line.match(DATE_RE);
  if(!m){if(last&&!AMT_RE.test(line)&&line.length<90&&!/page \d|statement|balance|total/i.test(line)&&last.desc.length<140)last.desc+=' '+line;AMT_RE.lastIndex=0;continue}
  const d=pAny(m[1]);if(!d){last=null;continue}
  let rest=line.slice(m[0].length).replace(DATE_ANY,' ');
  const am=[...rest.matchAll(AMT_RE)];
  if(!am.length){last=null;continue}
  const desc=rest.slice(0,am[0].index).trim();
  let amt,bal=null,mark;
  if(am.length>=2){const t=am[am.length-2];amt=num(t[1]);mark=(t[2]||'').trim().toLowerCase();bal=num(am[am.length-1][1])}
  else{amt=num(am[0][1]);mark=(am[0][2]||'').trim().toLowerCase()}
  let dir=null;
  if(bal!=null&&prevBal!=null){if(Math.abs(prevBal-amt-bal)<0.02)dir='out';else if(Math.abs(prevBal+amt-bal)<0.02)dir='in'}
  if(!dir&&mark)dir=mark==='cr'?'in':'out';
  if(!dir)dir=/\b(cr|credit|deposit|salary|refund|interest|reversal|received)\b/i.test(desc)?'in':'out';
  if(bal!=null)prevBal=bal;
  if(!(amt>0)||/opening|closing|total/i.test(desc)){last=null;continue}
  last={date:d,desc,amt,dir};out.push(last);
 }
 return out;
}
// Third-party file parsers (pdf.js, SheetJS) run in a throwaway Web Worker: no page, no vault,
// no Google connection, a time limit, and the worker is ended after each file.
function runParser(msg,ms){return new Promise((res,rej)=>{
 let w;try{w=new Worker('parser-worker.js')}catch{rej({msg:"The file reader can't start. Reinstall Finance Tracker and try again."});return}
 const done=()=>{clearTimeout(t);w.terminate()};
 const t=setTimeout(()=>{done();rej({msg:'Reading this file took too long, so it was stopped. Try the CSV version from your bank.'})},ms);
 // pdf.js announces itself with its own messages in the same worker; only ours carry ok.
 w.onmessage=e=>{const d=e.data||{};if(typeof d.ok!=='boolean')return;done();if(d.ok)res(d);else rej({worker:d})};
 w.onerror=e=>{if(e&&e.preventDefault)e.preventDefault();done();rej({worker:{name:'NetworkError',message:String(e&&e.message||'')}})};
 w.postMessage(msg,[msg.buf]);
})}
const parserMsg=e=>{const w=e&&e.worker;if(!w)return (e&&e.msg)||"This file couldn't be read. Try the CSV version from your bank.";
 if(w.name==='NetworkError'||/importScripts|failed to load|networkerror/i.test(w.message))return "The file reader couldn't start. Reinstall Finance Tracker and try again.";
 if(/password|encrypt/i.test(w.message))return 'This spreadsheet has a password. Open it, save a copy without the password, then try again.';
 return "This file couldn't be read. Try the CSV version from your bank."};
async function pdfText(file){
 const data=await file.arrayBuffer();let pw,wrong=false;
 for(;;){
  try{return (await runParser({kind:'pdf',buf:data.slice(0),password:pw},60000)).lines||[]}
  catch(e){if(e&&e.worker&&e.worker.name==='PasswordException'){
    wrong=e.worker.code===2;
    pw=await ask({title:wrong?"That password didn't open it":'This statement has a password',body:wrong?'Check the password and try again.':"Banks often protect statements with a password, such as part of your name and date of birth. It's only used to open the file here and isn't saved.",input:{label:'PDF password',type:'password'},ok:'Open'});
    if(pw==null)throw {quiet:true};continue}
   throw {msg:parserMsg(e)}}
 }
}
async function readFile(file){
 if(!S){toast('Wait for your sheet to load first.');return}
 const ext=(file.name.split('.').pop()||'').toLowerCase();
 if(ext==='xls'){sstat('Open this file in Excel and save it as .xlsx, then try again.');return}
 if(!['csv','txt','xlsx','pdf'].includes(ext)){sstat('That file type isn\'t supported. Use a CSV, Excel or PDF statement.');return}
 if(file.size>20e6){sstat('That file is larger than 20 MB. Download a shorter period from your bank.');return}
 const acct=$('#sacct').value,isCard=acct==='Credit card';
 sstat(`<span class="spin"></span><div>Reading <b>${esc(file.name)}</b>…</div>`);
 let tx=[],lines=null;
 try{
  if(ext==='csv'||ext==='txt')tx=tableTx(csvParse(await file.text()),isCard);
  else if(ext==='xlsx'){
   let r;try{r=await runParser({kind:'xlsx',buf:await file.arrayBuffer()},45000)}catch(e){throw {msg:parserMsg(e)}}
   for(const sh of r.sheets||[]){const t=tableTx(sh.rows,isCard);if(t.length>tx.length)tx=t}
  }else{lines=await pdfText(file);tx=linesTx(lines)}
 }catch(e){
  if(e&&e.quiet){sstat('');return}
  sstat(esc((e&&e.msg)||"This file couldn't be read. Try the CSV or Excel version from your bank's website."));return}
 buildReview(file.name,acct,tx,lines,'file');
}
const RULES=[[/swiggy|zomato|eatsure|domino|pizza|kfc|mcdonald|starbucks|cafe|restaurant|biryani|burger|chai|bakery|food|dine/i,'eating'],[/bigbasket|blinkit|zepto|instamart|dmart|grocer|supermarket|jiomart|fresh|milk|vegetable|kirana/i,'grocer'],[/uber|ola\b|olacabs|rapido|metro|irctc|redbus|petrol|fuel|hpcl|bpcl|iocl|indian oil|fastag|parking|namma yatri/i,'transport'],[/indigo|air india|vistara|akasa|makemytrip|goibibo|cleartrip|airbnb|oyo|yatra|ixigo/i,'travel'],[/amazon|flipkart|myntra|ajio|meesho|nykaa|decathlon|croma|reliance digital|ikea|tata cliq/i,'shopping'],[/netflix|spotify|youtube|prime video|hotstar|apple\.com|icloud|google ?one|google play|chatgpt|openai|subscription/i,'subscri'],[/airtel|jio|vodafone|\bvi\b|bsnl|recharge|postpaid|prepaid/i,'mobile'],[/electricity|bescom|kseb|tneb|msedcl|water|gas|broadband|fibernet|act fibre|utility|bill ?pay/i,'utilit'],[/\brent\b|landlord|nobroker|housing|maintenance/i,'rent'],[/apollo|pharm|medplus|1mg|hospital|clinic|doctor|diagnostic|lab\b|health|medical/i,'health'],[/movie|bookmyshow|pvr|inox|steam|playstation|netflix/i,'entertain'],[/gym|cult\.?fit|fitness|yoga/i,'fitness'],[/school|college|course|udemy|coursera|tuition|exam|education|book/i,'educat'],[/insurance|\blic\b|premium/i,'insur'],[/gift|donation|charity|temple/i,'gift']];
const INV_RE=/\bsip\b|mutual fund|zerodha|groww|\bcoin\b|bse star|ppfas|parag parikh|liquid fund|icclearing|nse clearing|kuvera|indmoney/i;
const CARD_RE=/credit card|card payment|cc payment|cred club|\bcred\b|ccpay|card bill|autopay.*card/i;
const ATM_RE=/\batm\b|cash wdl|cash withdrawal|nwd/i;
function catFor(desc){const cats=S.cats.map(c=>c.name);for(const [re,k] of RULES){if(re.test(desc)){const c=cats.find(n=>n.toLowerCase().includes(k));if(c)return c}}return cats.find(n=>/^other/i.test(n))||cats[0]||'Other'}
function srcFor(desc){const s=S.srcs.length?S.srcs:['Salary','Other'];const f=k=>s.find(n=>n.toLowerCase().includes(k));return (/salary|payroll|\bsal\b/i.test(desc)&&f('salary'))||(/interest|int\.? ?pd|dividend/i.test(desc)&&f('interest'))||(/refund|cashback|reversal|\brev\b/i.test(desc)&&f('refund'))||f('other')||s[0]}
function pmFor(desc,isCard){const p=S.pms.length?S.pms:['UPI'];const f=k=>p.find(n=>n.toLowerCase().includes(k));if(isCard)return f('credit')||p[0];return (/\bupi\b/i.test(desc)&&f('upi'))||(/\b(pos|ecom|debit card|card)\b/i.test(desc)&&f('debit'))||(/neft|imps|rtgs|net ?banking|billpay|nach|ach/i.test(desc)&&f('net'))||(/\batm\b|cash/i.test(desc)&&f('cash'))||f('upi')||p[0]}
function isDup(t,acct,isCard){
 const near=x=>Math.abs(x.date-t.date)<=864e5*1.5&&Math.abs(x.amt-t.amt)<0.5;
 if(t.dir==='out')return S.spend.some(x=>near(x)&&(isCard?x.pm==='Credit card':(x.acct===acct||!x.acct)));
 return S.income.some(x=>near(x)&&(x.acct===acct||!x.acct));
}
function buildReview(name,acct,tx,lines,how){
 const isCard=acct==='Credit card';
 const rows=tx.filter(t=>t.date&&t.amt>0&&t.amt<1e8).map((t,i)=>{
  const desc=cleanDesc(t.desc)||'Statement entry';
  let as=t.dir==='out'?'spend':'income',why='';
  if(isCard&&t.dir==='in'){as='skip';why='Card payment or refund'}
  else if(!isCard&&t.dir==='out'&&CARD_RE.test(t.desc)){as='skip';why='Card bill: log it on the Credit card tab'}
  else if(!isCard&&t.dir==='out'&&INV_RE.test(t.desc)){as='skip';why='Investment: it goes on the Investments tab'}
  else if(!isCard&&ATM_RE.test(t.desc)){as='skip';why='Cash withdrawal'}
  const dup=isDup(t,acct,isCard);
  return {i,date:t.date,desc,amt:t.amt,dir:t.dir,as,cat:catFor(t.desc),src:srcFor(t.desc),pm:pmFor(t.desc,isCard),dup,why,on:!dup&&as!=='skip'};
 }).sort((a,b)=>a.date-b.date);
 const prevText=imp&&imp.name===name?imp.text:null;
 imp={name,acct,isCard,rows,text:lines?mask(lines.join('\n')).slice(0,90000):prevText,how};
 if(!rows.length){
  sstat(`<svg><use href="#i-alert"/></svg><div>No transactions were found in <b>${esc(name)}</b>. Try the CSV or Excel download from your bank.</div>`);
  $('#review').hidden=true;return}
 sstat('');renderReview();
 $('#review').hidden=false;$('#review').scrollIntoView({behavior:RM?'auto':'smooth',block:'start'});
}
function renderReview(){
 const r=imp.rows,first=r[0].date,lastD=r[r.length-1].date;
 $('#rv-h').textContent=`${r.length} entries from ${imp.acct}`;
 $('#rv-sub').textContent=`${imp.name} · ${fdatey(first)} to ${fdatey(lastD)}. ${r.filter(x=>x.dup).length?r.filter(x=>x.dup).length+' already in your sheet and switched off.':'None of these are in your sheet yet.'}`;
 const cats=S.cats.map(c=>c.name),srcs=S.srcs.length?S.srcs:['Salary','Other'],pms=S.pms.length?S.pms:['UPI'];
 $('#rv-tbl').innerHTML=`<thead><tr><th><input type="checkbox" class="ck" id="rv-ck" aria-label="Select all"></th><th>Date</th><th>Description</th><th class="num">Amount</th><th>Add to</th><th>Category or source</th><th>Paid by</th><th></th></tr></thead><tbody>`+
 r.map(x=>`<tr data-i="${x.i}" class="${x.on?'':'off'}"><td data-l="Add"><input type="checkbox" class="ck rk" ${x.on?'checked':''} aria-label="Add this entry"></td><td data-l="Date">${esc(fdate(x.date))}</td><td data-l="Description"><input type="text" class="rd" value="${esc(x.desc)}" maxlength="120" aria-label="Description"></td><td class="num ${x.dir==='in'?'amt-in':'amt-out'}" data-l="Amount">${x.dir==='in'?'+':'-'}${esc(money2(x.amt))}</td><td data-l="Add to"><select class="ra" aria-label="Add to"><option value="spend"${x.as==='spend'?' selected':''}>Spending</option><option value="income"${x.as==='income'?' selected':''}>Income</option><option value="skip"${x.as==='skip'?' selected':''}>Skip</option></select></td><td data-l="Category">${x.as==='income'?`<select class="rc" aria-label="Income source">${opts(srcs,x.src)}</select>`:x.as==='spend'?`<select class="rc" aria-label="Category">${opts(cats,x.cat)}</select>`:''}</td><td data-l="Paid by">${x.as==='spend'?`<select class="rp" aria-label="Paid by">${opts(pms,x.pm)}</select>`:''}</td><td data-l="Note">${x.dup?'<span class="tag hot">Already in sheet</span>':x.why?`<span class="tag">${esc(x.why)}</span>`:''}</td></tr>`).join('')+'</tbody>';
 
 updGo();
}
function updGo(){
 const sel=imp.rows.filter(x=>x.on&&x.as!=='skip');
 const sp=sel.filter(x=>x.as==='spend'),inc=sel.filter(x=>x.as==='income');
 const b=$('#rv-go');b.disabled=!sel.length;b.textContent=sel.length?`Add ${sel.length} ${sel.length===1?'entry':'entries'} to the sheet`:'Add entries to the sheet';
 $('#rv-hint').textContent=sel.length?`${sp.length} to Spending (${money(sp.reduce((a,x)=>a+x.amt,0))}), ${inc.length} to Income (${money(inc.reduce((a,x)=>a+x.amt,0))})`:'Tick the entries you want to add';
 const ck=$('#rv-ck');if(ck){ck.checked=sel.length&&sel.length===imp.rows.filter(x=>x.as!=='skip').length;ck.indeterminate=sel.length>0&&!ck.checked}
}
$('#rv-tbl').addEventListener('change',e=>{
 if(!imp)return;
 if(e.target.id==='rv-ck'){imp.rows.forEach(x=>{if(x.as!=='skip')x.on=e.target.checked});renderReview();return}
 const tr=e.target.closest('tr[data-i]');if(!tr)return;const x=imp.rows.find(r=>r.i===+tr.dataset.i);
 if(e.target.classList.contains('rk')){x.on=e.target.checked;if(x.on&&x.as==='skip')x.as=x.dir==='out'?'spend':'income';renderReview();return}
 if(e.target.classList.contains('ra')){x.as=e.target.value;x.on=x.as!=='skip';renderReview();return}
 if(e.target.classList.contains('rc')){if(x.as==='income')x.src=e.target.value;else x.cat=e.target.value}
 if(e.target.classList.contains('rp'))x.pm=e.target.value;
 updGo();
});
$('#rv-tbl').addEventListener('input',e=>{if(!imp||!e.target.classList.contains('rd'))return;const tr=e.target.closest('tr[data-i]');imp.rows.find(r=>r.i===+tr.dataset.i).desc=e.target.value});
$('#rv-all').onclick=()=>{imp.rows.forEach(x=>x.on=!x.dup&&x.as!=='skip');renderReview()};
$('#rv-none').onclick=()=>{imp.rows.forEach(x=>x.on=false);renderReview()};
$('#rv-cancel').onclick=()=>{imp=null;$('#review').hidden=true;$('#rv-tbl').innerHTML='';sstat('')};
$('#rv-go').onclick=async()=>{
 const sel=imp.rows.filter(x=>x.on&&x.as!=='skip');if(!sel.length)return;
 const sp=sel.filter(x=>x.as==='spend'),inc=sel.filter(x=>x.as==='income');
 const ok=await ask({title:`Add ${sel.length} ${sel.length===1?'entry':'entries'} to your sheet?`,body:`${sp.length} go to the Spending tab and ${inc.length} to the Income tab of ${gInfo&&gInfo.title?'"'+gInfo.title+'"':'your sheet'}. You can delete rows in the sheet later if you need to.`,ok:'Add entries'});
 if(!ok)return;
 const b=$('#rv-go');b.disabled=true;b.innerHTML='<span class="spin"></span> Adding…';
 const acct=imp.isCard?'':imp.acct,note=`From ${imp.acct} statement`;
 try{
  if(sp.length)await call(SRV,'append_values',{spreadsheetId:SHEET,range:'Spending!A1:G1',values:sp.map(x=>[serial(x.date),cell(mask(x.desc).trim())||'Statement entry',cell(x.cat),x.amt,cell(x.pm),cell(note),cell(acct)])});
  if(inc.length)await call(SRV,'append_values',{spreadsheetId:SHEET,range:'Income!A1:E1',values:inc.map(x=>[serial(x.date),cell(x.src),x.amt,cell(mask(x.desc).trim()),cell(imp.isCard?'':imp.acct)])});
  const ds=sel.map(x=>+x.date);
  sess.vault.imports.push({at:Date.now(),acct:imp.acct,from:Math.min(...ds),to:Math.max(...ds),spend:sp.length,income:inc.length});
  sess.vault.imports=sess.vault.imports.slice(-60);
  saveVault().catch(()=>{});
  toast(`Added ${sp.length} spending and ${inc.length} income entries to your sheet.`);
  imp=null;$('#review').hidden=true;$('#rv-tbl').innerHTML='';
  mcp.invalidate(SRV).catch(()=>{});await load(true);renderHist();
 }catch(err){b.disabled=false;updGo();toast(saveErr(err))}
};

/* =========== settings =========== */
function swSet(id,on){$(id).setAttribute('aria-checked',!!on)}
function renderThemes(){
 const cur=ui.theme,card=t=>`<button type="button" class="th" data-t="${t.id}" aria-pressed="${t.id===cur}"><div class="sw2"><i style="background:${t.s}"></i><em><u style="height:60%;background:${t.a}"></u><u style="height:95%;background:${t.b}"></u><u style="height:75%;background:${t.a}"></u></em>${t.motif?`<svg><use href="#${t.motif}"/></svg>`:''}</div><span>${esc(t.name)}</span></button>`;
 $('#th-col').innerHTML=THEMES.filter(t=>!t.fest).map(card).join('');
 $('#th-fest').innerHTML=THEMES.filter(t=>t.fest).map(card).join('');
 swSet('#s-auto',ui.auto);
 const now=seasonFor(today()),nx=nextSeason(today());
 $('#autonote').textContent=now&&ui.auto?`The ${THEMES.find(t=>t.id===now).name} theme is on for the festival. Your own choice comes back afterwards.`:nx?`Next: the ${THEMES.find(t=>t.id===nx.id).name} theme from ${nx.date.getDate()} ${MONL[nx.date.getMonth()]}.`:'Switches to a festival theme during the festival.';
 $$('.th').forEach(b=>b.onclick=()=>{ui.theme=b.dataset.t;if(THEMES.find(t=>t.id===ui.theme).fest)ui.auto=false;saveUI();applyTheme();renderThemes();saveSettings()});
}
$('#s-auto').onclick=()=>{ui.auto=!ui.auto;if(ui.auto&&THEMES.find(t=>t.id===ui.theme).fest)ui.theme='teal';saveUI();applyTheme();renderThemes();saveSettings()};
function renderSettings(){
 if(!sess)return;const st=sess.vault.settings;
 renderThemes();
 $('#s-idle').value=String(st.idle);$('#s-bg').value=String(st.bg);swSet('#s-veil',st.veil);swSet('#s-mask',st.mask);
 renderGoogle();
 $('#d-where').textContent=`Encrypted in "${STORE_TITLE}", a private file in your Google Drive${G&&G.email?' ('+G.email+')':''}. This computer keeps only your theme and your Google sign-in, which Windows encrypts.`;
 $('#d-list').innerHTML=profiles.map(p=>`<div class="kv"><span style="display:flex;gap:10px;align-items:center">${avatar(p)}<span><b style="color:var(--ink)">${esc(p.name)}</b><small style="display:block;color:var(--ink3)">${p.id===sess.p.id?'Open now':esc(ago(p.used))}</small></span></span>${p.id===sess.p.id?'<span class="tag ok">This account</span>':''}</div>`).join('');
}
$('#s-idle').onchange=e=>{sess.vault.settings.idle=+e.target.value;saveSettings()};
$('#s-bg').onchange=e=>{sess.vault.settings.bg=+e.target.value;saveSettings()};
$('#s-veil').onclick=()=>{const s=sess.vault.settings;s.veil=!s.veil;swSet('#s-veil',s.veil);saveSettings()};
$('#s-mask').onclick=()=>{const s=sess.vault.settings;s.mask=!s.mask;swSet('#s-mask',s.mask);saveSettings()};
$('#s-lock').onclick=()=>lock('Locked. Enter your password to open it again.');
$('#s-pass').onclick=async()=>{
 openDlg(`<h2>Change app password</h2><p>Everything this account saves is encrypted again with the new password.</p><form id="cpf" novalidate><div class="f"><label for="cp0">Current password</label><input id="cp0" type="password" class="inp" autocomplete="current-password"></div><div class="f"><label for="cp1">New password (at least 12 characters)</label><input id="cp1" type="password" class="inp" autocomplete="new-password"></div><div class="f"><label for="cp2">Type the new password again</label><input id="cp2" type="password" class="inp" autocomplete="new-password"></div><div class="err" id="cpe"></div><div class="actions"><button class="btn" type="button" data-x>Cancel</button><button class="btn pri" type="submit" id="cpgo">Change password</button></div></form>`);
 $('#cpf').onsubmit=async e=>{e.preventDefault();const a=$('#cp0').value,b=$('#cp1').value,c=$('#cp2').value,er=$('#cpe');er.textContent='';
  const pp=pwProblem(b,sess.p.name);if(pp){er.textContent=pp;return}if(b===a){er.textContent='Choose a password you haven\'t used for this account.';return}if(b!==c){er.textContent="The new passwords don't match.";return}
  const g=$('#cpgo');g.disabled=true;g.textContent='Encrypting…';
  try{const k0=await deriveKey(a,fromB64(sess.p.salt),sess.p.iter);await unseal(k0,sess.p)}catch{g.disabled=false;g.textContent='Change password';er.textContent="The current password isn't right.";return}
  const old={salt:sess.p.salt,iter:sess.p.iter,key:sess.key};
  try{const salt=crypto.getRandomValues(new Uint8Array(16));sess.key=await deriveKey(b,salt,ITER);sess.p.salt=toB64(salt);sess.p.iter=ITER;await saveVault();closeDlg();toast('Password changed.')}
  catch(err){Object.assign(sess.p,{salt:old.salt,iter:old.iter});sess.key=old.key;g.disabled=false;g.textContent='Change password';er.textContent=connMsg(err)}};
};
async function checkGoogle(show){
 if(!sess)return;if(show)$('#gsum').innerHTML='<div class="empty"><span class="spin"></span></div>';
 try{gInfo=await checkSheet(SHEET);
  try{const m=await call(DRV,'get_file_metadata',{fileId:SHEET,excludeContentSnippets:true,includeRichMetadata:true});gInfo.owner=m.owner||'';gInfo.ownerName=m.ownerName||m.owner_name||'';gInfo.modified=m.modifiedTime||''}catch{}
 }catch(e){gInfo={err:connMsg(e)}}
 if(view==='preferences')renderGoogle();
}
function renderGoogle(){
 const g=gInfo;
 if(!g){$('#gsum').innerHTML='<div class="empty"><span class="spin"></span></div>';return}
 if(g.err){$('#gsum').innerHTML=`<div class="note"><svg><use href="#i-alert"/></svg><div>${esc(g.err)}</div></div>`;return}
 $('#gsum').innerHTML=`<div class="kv"><span>Google account</span><b>${esc(G&&(G.name||G.email)?(G.name?G.name+' · ':'')+(G.email||''):'Signed in')}</b></div>
 <div class="kv"><span>Connection</span><b style="color:var(--good)">Connected</b></div>
 <div class="kv"><span>Sheet</span><b><a href="${esc(sheetUrl(SHEET))}" target="_blank" rel="noopener noreferrer">${esc(g.title)}</a></b></div>
 ${g.ownerName||g.owner?`<div class="kv"><span>Owned by</span><b>${esc(g.ownerName||g.owner)}</b></div>`:''}
 ${g.modified?`<div class="kv"><span>Last changed</span><b>${esc(fdatey(new Date(g.modified)))}</b></div>`:''}
 ${g.ok?'':`<div class="note"><svg><use href="#i-alert"/></svg><div>${esc(g.why)}</div></div>`}
 <p class="small" style="margin:10px 0 0">To use a different Google account, sign out of Google below and sign in again. Each Google account gets its own tracker sheet.</p>`;
}
$('#g-check').onclick=()=>checkGoogle(true);
/* =========== bring in an Excel or CSV file =========== */
// Adds the rows of an existing spreadsheet to the tracker sheet. Each tab is matched by its headings.
const BOOK_TABS={spend:'Spending!A1:G1',income:'Income!A1:E1',inv:'Investments!A1:F1'};
const BOOK_LBL={spend:'Spending',income:'Income',inv:'Investments'};
function bookCols(row){
 const H=row.map(c=>String(c instanceof Date?'':c??'').toLowerCase().replace(/\s+/g,' ').trim());
 const f=(re,not)=>H.findIndex(h=>h&&re.test(h)&&!(not&&not.test(h)));
 const c={date:f(/date|^dt$|^when$|^day$/,/value date|opening date|balance date|due/),amt:f(/amount|^amt\b|₹|\binr\b|^value$|^debit$|^spent$|^cost$|^price$|^paid$/,/balance|limit/),
  desc:f(/descr|narration|particular|detail|^item|merchant|^name$|^expense$|^investment$|^what|^title$/),src:f(/^source|income source|^from$/),
  cat:f(/categ/),pm:f(/payment method|^method|^mode|paid (by|with|via)|^payment$/),notes:f(/note|remark|comment|memo/),
  acct:f(/bank account|^account|paid from|^bank$/),type:f(/^type$|investment type|^kind$/)};
 return c.date>=0&&c.amt>=0?c:null;
}
function bookKind(name,c){
 const n=String(name||'').toLowerCase();
 if(/invest|\bsip\b|mutual|\bfd\b/.test(n))return 'inv';
 if(/income|salary|earning|receiv/.test(n))return 'income';
 if(/spend|expense|purchase|payment|outgo/.test(n))return 'spend';
 if(c.src>=0&&c.cat<0)return 'income';
 if(c.type>=0&&c.cat<0)return 'inv';
 return 'spend';
}
function bookRows(sheet){
 const rows=(sheet.rows||[]).map(r=>(r||[]).map(v=>v instanceof Date?v:typeof v==='number'?v:String(v??'').trim()));
 let h=-1,c=null;for(let i=0;i<Math.min(rows.length,30);i++){const x=bookCols(rows[i]);if(x){h=i;c=x;break}}
 if(h<0)return null;
 const g=(r,i)=>i>=0&&r[i]!=null?r[i]:'',out=[];
 for(let i=h+1;i<rows.length;i++){
  const r=rows[i],d=pAny(g(r,c.date)),a=Math.abs(amtOf(g(r,c.amt)));
  if(!d||!(a>0)||a>=1e9)continue;
  const desc=String(g(r,c.desc)||'').trim();
  if(/^(opening|closing) balance|^total\b/i.test(desc))continue;
  out.push({date:d,amt:Math.round(a*100)/100,desc,cat:String(g(r,c.cat)).trim(),pm:String(g(r,c.pm)).trim(),notes:String(g(r,c.notes)).trim(),acct:String(g(r,c.acct)).trim(),type:String(g(r,c.type)).trim(),src:String(g(r,c.src)).trim()});
 }
 return {name:sheet.name,kind:bookKind(sheet.name,c),rows:out};
}
const same=(list,v)=>{const l=String(v||'').toLowerCase();return l?list.find(x=>String(x).toLowerCase()===l)||'':''};
function bookRow(kind,r){
 const extra=[],accts=S.accts.map(a=>a.name);
 const acct=same(accts,r.acct);if(r.acct&&!acct)extra.push('Account: '+r.acct);
 if(kind==='spend'){
  let cat=same(S.cats.map(c=>c.name),r.cat);if(r.cat&&!cat)extra.push('Category: '+r.cat);if(!cat)cat=catFor(r.desc+' '+r.cat);
  let pm=same(S.pms,r.pm);if(r.pm&&!pm)extra.push('Paid by: '+r.pm);if(!pm)pm=pmFor(r.desc,false);
  return [serial(r.date),cell(r.desc)||'Expense',cell(cat),r.amt,cell(pm),cell([r.notes,...extra].filter(Boolean).join('. ')),cell(acct)];
 }
 if(kind==='income'){
  const srcs=S.srcs.length?S.srcs:['Salary','Other'];
  let src=same(srcs,r.src);if(r.src&&!src)extra.push('Source: '+r.src);if(!src)src=srcFor(r.desc+' '+r.src);
  return [serial(r.date),cell(src),r.amt,cell([r.desc,r.notes,...extra].filter(Boolean).join('. ')),cell(acct)];
 }
 return [serial(r.date),cell(r.desc)||'Investment',cell(r.type||r.cat),r.amt,cell([r.notes,...extra].filter(Boolean).join('. ')),cell(acct)];
}
$('#g-change').onclick=()=>{if(!S){toast('Wait for your sheet to load first.');return}const x=$('#xfile');x.value='';x.click()};
$('#xfile').onchange=e=>{const f=e.target.files&&e.target.files[0];if(f)importBook(f)};
async function importBook(file){
 const ext=(file.name.split('.').pop()||'').toLowerCase();
 if(ext==='xls'){toast('Open the file in Excel and save it as .xlsx, then try again.');return}
 if(!['xlsx','csv'].includes(ext)){toast('Choose an Excel (.xlsx) or CSV file.');return}
 if(file.size>20e6){toast('That file is larger than 20 MB.');return}
 openDlg(`<h2>Reading ${esc(file.name)}</h2><div class="empty"><span class="spin"></span></div>`,'wide');
 let sheets;
 try{sheets=ext==='csv'?[{name:file.name.replace(/\.csv$/i,''),rows:csvParse(await file.text())}]:((await runParser({kind:'xlsx',buf:await file.arrayBuffer()},60000)).sheets||[])}
 catch(e){closeDlg();toast(parserMsg(e));return}
 const found=sheets.map(bookRows).filter(x=>x&&x.rows.length);
 if(!found.length){openDlg(`<h2>Nothing to bring in</h2><p>No tab in ${esc(file.name)} has a row of headings with a date column and an amount column, so there was nothing to add.</p><div class="actions"><button class="btn pri" type="button" data-x>OK</button></div>`);return}
 const keyOf=(k,d,a,desc)=>k+'|'+iso(d)+'|'+a.toFixed(2)+(k==='spend'?'|'+String(desc).toLowerCase().replace(/\s+/g,' ').trim().slice(0,40):'');
 const mark=()=>{const have=new Map(),add=k=>have.set(k,(have.get(k)||0)+1);
  S.spend.forEach(x=>add(keyOf('spend',x.date,x.amt,x.desc)));S.income.forEach(x=>add(keyOf('income',x.date,x.amt,'')));S.invest.forEach(x=>add(keyOf('inv',x.date,x.amt,'')));
  for(const t of found)for(const r of t.rows){const k=keyOf(t.kind,r.date,r.amt,r.desc),n=have.get(k)||0;r.dup=n>0;if(n)have.set(k,n-1)}};
 mark();
 const line=t=>{const n=t.rows.filter(r=>!r.dup).length,d=t.rows.length-n,ds=t.rows.map(r=>+r.date);return `${n} new row${n===1?'':'s'}${d?', '+d+' already in your sheet':''} · ${fdatey(new Date(Math.min(...ds)))} to ${fdatey(new Date(Math.max(...ds)))}`};
 openDlg(`<h2>Bring in ${esc(file.name)}</h2><p>Choose where each tab goes. Rows that are already in your sheet are left out, and nothing changes until you press Add.</p>
  <div>${found.map((t,i)=>`<div class="set"><b>${esc(t.name||'Sheet')}</b><small id="xl${i}">${esc(line(t))}</small><select class="ctl" data-i="${i}" aria-label="Where ${esc(t.name||'this tab')} goes"><option value="skip">Leave out</option>${Object.entries(BOOK_LBL).map(([k,v])=>`<option value="${k}"${k===t.kind?' selected':''}>${v}</option>`).join('')}</select></div>`).join('')}</div>
  <div class="err" id="xe"></div>
  <div class="actions"><button class="btn" type="button" data-x>Cancel</button><button class="btn pri" type="button" id="xgo">Add to my sheet</button></div>`,'wide');
 $$('#dlgb select[data-i]').forEach(s=>s.onchange=()=>{const t=found[+s.dataset.i];if(s.value!=='skip'){t.kind=s.value;mark();found.forEach((x,i)=>{const el=$('#xl'+i);if(el)el.textContent=line(x)})}});
 $('#xgo').onclick=async()=>{
  const plan={spend:[],income:[],inv:[]};
  $$('#dlgb select[data-i]').forEach(s=>{if(s.value==='skip')return;const t=found[+s.dataset.i];t.rows.filter(r=>!r.dup).sort((a,b)=>a.date-b.date).forEach(r=>plan[s.value].push(bookRow(s.value,r)))});
  const total=plan.spend.length+plan.income.length+plan.inv.length;
  if(!total){$('#xe').textContent='There are no new rows to add.';return}
  const b=$('#xgo');b.disabled=true;let done=0;
  try{
   for(const k of ['spend','income','inv'])for(let i=0;i<plan[k].length;i+=200){
    b.textContent=`Adding ${done+1} to ${Math.min(done+200,total)} of ${total}…`;
    const chunk=plan[k].slice(i,i+200);
    await call(SRV,'append_values',{spreadsheetId:SHEET,range:BOOK_TABS[k],values:chunk});done+=chunk.length;
   }
   closeDlg();toast(`Added ${done} row${done===1?'':'s'} from ${file.name}.`);await load(true);
  }catch(e){b.disabled=false;b.textContent='Add to my sheet';$('#xe').textContent=(done?`${done} row${done===1?' was':'s were'} added before this stopped. `:'')+saveErr(e);if(done)load(true)}
 };
}
$('#d-add').onclick=()=>{lock('',true);scrSignup()};
$('#d-out').onclick=()=>signOutGoogle();
$('#d-hist').onclick=async()=>{const ok=await ask({title:'Delete statement history?',body:'This clears the list of statements you\'ve added. Entries already in your sheet stay there.',ok:'Delete history',danger:true});if(!ok)return;sess.vault.imports=[];try{await saveVault();renderHist();toast('Statement history deleted.')}catch(e){toast(connMsg(e))}};
async function verifyPw(title,body,ok){
 const pw=await ask({title,body,input:{label:'Your app password',type:'password',ac:'current-password'},ok,danger:true});
 if(pw==null||!sess)return false;
 try{await unseal(await deriveKey(pw,fromB64(sess.p.salt),sess.p.iter),sess.p);return true}catch{toast("That password isn't right, so nothing was deleted.");return false}
}
$('#d-acct').onclick=async()=>{
 const p=sess.p;if(!await verifyPw(`Delete the account "${p.name}"?`,'Its settings and statement history are removed from your Google Drive. Your Google Sheet and its entries are not changed. Type your app password to confirm.','Delete account'))return;
 try{const r=await dropProfile(p);lock('',true);toast('Account deleted. Your Google Sheet was not changed.'+dropNote(r));profiles.length?scrList():scrSignup()}catch(e){toast(connMsg(e))}
};
$('#d-all').onclick=async()=>{
 if(!await verifyPw('Delete everything Finance Tracker saved?',`All ${profiles.length} account${profiles.length===1?'':'s'} and their settings go. The encrypted file is moved to your Google Drive trash, where Google deletes it for good after 30 days, or straight away if you empty the trash. Your Google Sheet is not changed. Type your app password to confirm.`,'Delete all'))return;
 try{await trashStore();lock('',true);toast('Everything Finance Tracker saved has been deleted.');scrSignup()}catch(e){toast(connMsg(e))}
};

/* =========== routing =========== */
const TITLES={dashboard:'Dashboard',add:'Add entry',statements:'Statements',transactions:'Transactions',budgets:'Budgets',accounts:'Accounts and card',preferences:'Settings'};
function route(){
 if(!sess)return;
 const h=location.hash.slice(1);view=TITLES[h]?h:'dashboard';
 $$('.view').forEach(v=>v.hidden=v.id!=='v-'+view);
 $$('.nav a').forEach(a=>{if(a.dataset.v===view)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
 $('#title').textContent=TITLES[view];$('#topadd').hidden=view==='add'||view==='preferences';
 $('#monthbox').hidden=['accounts','statements','preferences'].includes(view);
 $('#afilter').hidden=!['dashboard','transactions','budgets'].includes(view)||!S;
 if(view==='add')setTimeout(()=>$('#amt').focus(),30);
 if(view==='preferences')renderSettings();
 if(view==='statements'&&S)renderHist();
 if(S&&view==='dashboard')render();
}
addEventListener('hashchange',route);
const setMonth=k=>{const sel=$('#msel');const ks=[...sel.options].map(o=>+o.value);if(!ks.includes(k))return;month=k;sel.value=k;render()};
$('#msel').addEventListener('change',e=>setMonth(+e.target.value));
$('#mprev').onclick=()=>setMonth(month-1);$('#mnext').onclick=()=>setMonth(month+1);
$('#refresh').onclick=()=>load(true);
addEventListener('keydown',e=>{if(!sess||e.target.matches('input,select,textarea')||dlg.open)return;if(e.ctrlKey||e.metaKey||e.altKey)return;if(e.key==='n'||e.key==='N'){location.hash='add';e.preventDefault()}if(e.key==='r')load(true);if(e.key==='l'||e.key==='L')lock('Locked. Enter your password to open it again.')});
let rz;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{if(S&&view==='dashboard'){drawDaily(stats(month));drawMonthly()}},120)});
function skeleton(on){
 if(!on){$('#band').innerHTML='';['#bud','#card','#banks','#daily','#monthly','#recent'].forEach(s=>$(s).innerHTML='<div class="empty">Waiting for your sheet</div>');return}
 $('#band').innerHTML=Array(5).fill('<div class="fig"><div class="skel" style="height:12px;width:60%"></div><div class="skel" style="height:26px;width:80%;margin:8px 0 6px"></div><div class="skel" style="height:10px;width:50%"></div></div>').join('');
 ['#bud','#card','#banks','#recent'].forEach(s=>$(s).innerHTML=Array(4).fill('<div class="skel" style="height:14px;margin:12px 0"></div>').join(''));
 ['#daily','#monthly'].forEach(s=>$(s).innerHTML='<div class="skel" style="height:100%"></div>');
}

/* =========== start =========== */
applyTheme();
(async()=>{
 const t0=performance.now();
 if(!window.crypto||!crypto.subtle){ac.innerHTML='<h2>This browser can\'t encrypt</h2><p>Finance Tracker needs a browser with secure encryption. Reinstall Finance Tracker, or update Windows.</p>'}
 else scrWelcome();
 const left=(RM?250:1750)-(performance.now()-t0);if(left>0)await wait(left);
 showAuth();$('#splash').classList.add('out');setTimeout(()=>$('#splash').remove(),600);
})();
}
