{
const SRV='local';
// Desktop bridge: the main process keeps the tracker encrypted on this computer and answers every read and write.
const NATIVE=window.ftNative||null;
const nat=async p=>{const r=await p;if(r&&r.ok)return r.data;const e=(r&&r.error)||{};throw {code:e.code||'tool_error',message:e.message||'',retryable:!!e.retryable}};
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

let S=null, month=mkey(today()), view='dashboard', etype='spend', loading=false, afilter='', SHEET='';
let profiles=[], sess=null, ST=null;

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

/* =========== calls to the local tracker =========== */
// The main process keeps the tracker encrypted on this computer and answers the same reads and
// writes the earlier spreadsheet version used, so the screens below work the same way.
const WRITES=new Set(['append_values','update_values','delete_row']);
async function call(server,tool,input){
 if(!NATIVE)throw {code:'no_native'};
 if(!SHEET)throw {code:'locked',message:'Open an account first.'};
 const r=await nat(NATIVE.call(SHEET,tool,input||{}));
 if(WRITES.has(tool))excelSoon();
 return r;
}
async function get(range){const p=await call(SRV,'get_values',{range});return p.values||[]}
function connMsg(e){
 const c=e&&e.code,m=e&&e.message?String(e.message).slice(0,220):'';
 if(c==='no_native')return "Finance Tracker didn't start properly. Close it and open it again.";
 if(c==='forbidden')return "That isn't allowed.";
 if(m)return m;
 return 'Something went wrong'+(c?' ('+c+')':'')+'. Try again.';
}

/* =========== start-up screens =========== */
const avatar=p=>`<span class="av" style="background:${/^#[0-9a-f]{6}$/i.test(p.color)?p.color:'#0f8a7f'}">${esc((p.name||'?').trim().charAt(0).toUpperCase()||'?')}</span>`;
const ago=t=>{if(!t)return 'Not used yet';const d=Math.round((Date.now()-t)/864e5);return d<1?'Used today':d<2?'Used yesterday':'Used '+d+' days ago'};
const when=t=>{if(!t)return '';const d=new Date(t);return fdatey(d)+', '+d.toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'})};
const ac=$('#acard');
function showAuth(){$('#app').hidden=true;$('#veil').hidden=true;$('#auth').hidden=false;document.body.classList.remove('veiled','masked');replayLogo($('.hero .alogo'))}
function replayLogo(svg){if(!svg||RM)return;svg.querySelectorAll('*').forEach(el=>{el.style.animation='none';void el.getBoundingClientRect();el.style.animation=''})}
const busy=(b,t)=>{b.disabled=true;b.dataset.t=b.dataset.t||b.textContent;b.innerHTML='<span class="spin"></span> '+esc(t)};
const idle=b=>{b.disabled=false;b.textContent=b.dataset.t||b.textContent};

async function scrWelcome(msg){
 if(!NATIVE){ac.innerHTML=`<h2>Finance Tracker didn't start properly</h2><p>${esc(connMsg({code:'no_native'}))}</p>`;return}
 let st;try{st=ST=await nat(NATIVE.status())}catch(e){ac.innerHTML=`<h2>Finance Tracker can't open your data</h2><p>${esc(connMsg(e))}</p>`;return}
 if(st.state==='new')return scrFirst(msg);
 if(st.state==='locked')return scrRecover(msg);
 profiles=st.profiles||[];
 if(!profiles.length)return scrSignup(msg);
 scrList(msg);
}
function scrFirst(msg){
 const ok=ST&&ST.protectAvailable!==false;
 ac.innerHTML=`<h2>Set up Finance Tracker</h2><p>Your entries stay on this computer, encrypted. Windows opens them when you're signed in, so there's no app password to remember.</p>
 <form id="sform" novalidate>
 <div class="f"><label for="sname">Name this account</label><input id="sname" class="inp" autocomplete="off" maxlength="40" placeholder="Personal, Family, Business" value="Personal"></div>
 <div class="err" id="aerr">${esc(msg||'')}</div>
 ${ok?'':`<div class="note"><svg><use href="#i-alert"/></svg><div>Windows data protection isn't available for this Windows account, so Finance Tracker can't keep your data safe here.</div></div>`}
 <div class="actions"><button class="btn pri" type="submit" id="sgo"${ok?'':' disabled'}>Create my tracker</button></div></form>
 <div class="row2"><button class="lk" type="button" id="arestore">Restore from a backup</button></div>`;
 $('#arestore').onclick=()=>scrRestore();
 setTimeout(()=>{const i=$('#sname');if(i){i.focus();i.select()}},60);
 $('#sform').onsubmit=async e=>{
  e.preventDefault();const name=$('#sname').value.trim(),err=$('#aerr'),b=$('#sgo');err.textContent='';
  if(!name){err.textContent='Give the account a name.';return}
  busy(b,'Encrypting and saving…');
  try{const r=await nat(NATIVE.setup());const p=await nat(NATIVE.createProfile(name));scrKey(r.recoveryKey,()=>scrFolder(p),true)}
  catch(e2){idle(b);err.textContent=connMsg(e2)}
 };
}
function keyHTML(key,first){
 return `<div class="rkey" id="rkey" translate="no">${esc(key)}</div>
 <div class="actions" style="margin-top:10px"><button class="btn" type="button" id="kcopy">Copy</button><button class="btn" type="button" id="ksave">Save as a text file</button></div>
 <div class="note"><svg><use href="#i-shield"/></svg><div>Keep it away from this computer, for example printed or in a password manager. ${first?"You'll need it if you move to a new computer or reinstall Windows. ":''}It's shown only now, and anyone who has it and your backup file can read your data.</div></div>
 <label class="check"><input type="checkbox" id="kok"> I've saved my recovery key somewhere safe</label>`;
}
function bindKey(onDone,btn){
 $('#kcopy').onclick=async()=>{try{await nat(NATIVE.copyKey());toast('Recovery key copied. Paste it somewhere safe, then clear your clipboard.')}catch(e){toast(connMsg(e))}};
 $('#ksave').onclick=async()=>{try{const f=await nat(NATIVE.saveRecoveryFile());if(f)toast('Saved as '+f+'. Move it off this computer, for example to a USB drive or your password manager.')}catch(e){toast(connMsg(e))}};
 $('#kok').onchange=e=>btn.disabled=!e.target.checked;
 btn.onclick=async()=>{NATIVE.forgetKey().catch(()=>{});onDone()};
}
function scrKey(key,next){
 ac.innerHTML=`<h2>Your recovery key</h2><p>This key is the only way to open your data on another computer, or if Windows is reinstalled.</p>${keyHTML(key,true)}
 <div class="actions"><button class="btn pri" type="button" id="kgo" disabled>Continue</button></div>`;
 bindKey(next,$('#kgo'));
}
function scrFolder(p){
 ac.innerHTML=`<h2>Keep a backup and an Excel copy?</h2><p>Choose a folder and Finance Tracker keeps an encrypted backup there, plus an Excel copy of your entries, updated as you go.</p>
 <div class="note"><svg><use href="#i-cloud"/></svg><div>Pick a folder inside Google Drive or OneDrive on this computer and both are copied to the cloud too. The backup opens only with your recovery key. The Excel copy isn't encrypted, so it's as private as that folder.</div></div>
 <div class="err" id="aerr"></div>
 <div class="actions"><button class="btn" type="button" id="fskip">Not now</button><button class="btn pri" type="button" id="fgo">Choose a folder</button></div>`;
 $('#fskip').onclick=()=>openAcct(p.id,'You can choose a backup folder later in Settings.');
 $('#fgo').onclick=async()=>{try{const r=await nat(NATIVE.chooseFolder());if(!r)return;ST=r;openAcct(p.id,'Backup folder set. Your Excel copy is saved there as you add entries.')}catch(e){$('#aerr').textContent=connMsg(e)}};
}
function scrList(msg){
 ac.innerHTML=`<h2>Choose an account</h2><p>Each account has its own entries and settings.</p>
 <div class="plist">${profiles.map(p=>`<button type="button" class="prow" data-id="${esc(p.id)}">${avatar(p)}<div><b>${esc(p.name)}</b><small>${esc(ago(p.used))}</small></div><svg><use href="#i-r"/></svg></button>`).join('')}</div>
 <div class="err">${esc(msg||'')}</div>
 <button class="btn" type="button" id="newacct"><svg><use href="#i-add"/></svg>Create another account</button>`;
 $$('.prow').forEach(b=>b.onclick=()=>openAcct(b.dataset.id));
 $('#newacct').onclick=()=>scrSignup();
 if(profiles.length===1&&!msg)openAcct(profiles[0].id);
}
async function openAcct(id,note){
 try{const p=await nat(NATIVE.openProfile(id));startSession(p);if(note)toast(note)}
 catch(e){scrList(connMsg(e))}
}
function scrSignup(msg){
 ac.innerHTML=`${profiles.length?'<button class="back" type="button" id="aback"><svg><use href="#i-l"/></svg>Your accounts</button>':''}
 <h2>${profiles.length?'Create another account':'Create an account'}</h2><p>An account has its own entries, budgets and settings, for example one for the family or a business.</p>
 <form id="sform" novalidate>
 <div class="f"><label for="sname">Account name</label><input id="sname" class="inp" autocomplete="off" maxlength="40" placeholder="Personal, Family, Business"></div>
 <div class="err" id="aerr">${esc(msg||'')}</div>
 <div class="actions"><button class="btn pri" type="submit" id="sgo">Create account</button></div></form>`;
 if($('#aback'))$('#aback').onclick=()=>scrList('');
 setTimeout(()=>$('#sname').focus(),60);
 $('#sform').onsubmit=async e=>{
  e.preventDefault();const name=$('#sname').value.trim(),err=$('#aerr'),b=$('#sgo');err.textContent='';
  if(!name){err.textContent='Give the account a name.';return}
  busy(b,'Creating…');
  try{const p=await nat(NATIVE.createProfile(name));profiles.unshift(p);openAcct(p.id)}catch(e2){idle(b);err.textContent=connMsg(e2)}
 };
}
function scrRecover(msg){
 ac.innerHTML=`<h2>Enter your recovery key</h2><p>Finance Tracker's data is here, but this Windows sign-in can't open it. That happens on a new computer, after Windows is reinstalled, or for another Windows user.</p>
 <form id="rform" novalidate>
 <div class="f"><label for="rk">Recovery key</label><input id="rk" class="inp mono" autocomplete="off" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"></div>
 <div class="err" id="aerr">${esc(msg||'')}</div>
 <div class="actions"><button class="btn pri" type="submit" id="rgo">Open my data</button></div></form>
 <div class="row2"><button class="lk" type="button" id="arestore">Restore from a backup file instead</button><button class="lk" type="button" id="astart">Lost the key? Start over</button></div>`;
 setTimeout(()=>$('#rk').focus(),60);
 $('#arestore').onclick=()=>scrRestore();
 $('#astart').onclick=async()=>{
  const ok=await ask({title:'Delete the data on this computer and start over?',body:"Without the recovery key this data can't be opened by anyone, including us. Starting over deletes it from this computer. A backup file in your folder is deleted too, so only do this if you've lost the key.",confirmText:'DELETE',ok:'Delete and start over',danger:true});
  if(!ok)return;try{await nat(NATIVE.deleteAll());scrWelcome()}catch(e){$('#aerr').textContent=connMsg(e)}};
 $('#rform').onsubmit=async e=>{e.preventDefault();const b=$('#rgo'),err=$('#aerr');err.textContent='';
  busy(b,'Checking…');
  try{await nat(NATIVE.unlock($('#rk').value));$('#rk').value='';toast('Opened. Windows will open it for you from now on.');scrWelcome()}
  catch(e2){idle(b);err.textContent=connMsg(e2)}};
}
async function scrRestore(){
 let r;try{r=await nat(NATIVE.pickBackup())}catch(e){toast(connMsg(e));return}
 if(!r)return;
 ac.innerHTML=`<button class="back" type="button" id="aback"><svg><use href="#i-l"/></svg>Back</button>
 <h2>Restore your backup</h2><p>Backup saved ${r.created?esc(fdatey(new Date(r.created))):'earlier'}. Enter the recovery key you saved when you set up Finance Tracker.</p>
 <form id="rform" novalidate>
 <div class="f"><label for="rk">Recovery key</label><input id="rk" class="inp mono" autocomplete="off" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"></div>
 <div class="err" id="aerr"></div>
 <div class="actions"><button class="btn pri" type="submit" id="rgo">Restore</button></div></form>`;
 $('#aback').onclick=()=>scrWelcome();
 setTimeout(()=>$('#rk').focus(),60);
 $('#rform').onsubmit=async e=>{e.preventDefault();const b=$('#rgo'),err=$('#aerr');err.textContent='';busy(b,'Restoring…');
  try{const x=await nat(NATIVE.restore($('#rk').value));$('#rk').value='';toast(`Restored ${x.profiles} account${x.profiles===1?'':'s'}. The backup keeps being saved in the same folder.`);scrWelcome()}
  catch(e2){idle(b);err.textContent=connMsg(e2)}};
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

/* =========== session =========== */
const defSettings=()=>({veil:true,mask:false,mode:ui.mode,theme:ui.theme,auto:ui.auto});
async function saveVault(){if(!sess)return;await nat(NATIVE.updateProfile(sess.p.id,{settings:sess.vault.settings,imports:sess.vault.imports}))}
let svT=null;
function saveSettings(){if(!sess)return;Object.assign(sess.vault.settings,{mode:ui.mode,theme:ui.theme,auto:ui.auto});clearTimeout(svT);svT=setTimeout(()=>saveVault().catch(e=>toast("Settings didn't save. "+connMsg(e))),500)}
function startSession(p){
 const vault={settings:{...defSettings(),...(p.settings||{})},imports:Array.isArray(p.imports)?p.imports:[]};
 sess={p,vault,start:Date.now()};
 const st=vault.settings;ui.mode=st.mode||ui.mode;ui.theme=st.theme||ui.theme;ui.auto=st.auto!==false;saveUI();applyTheme();
 enterApp();
}
function enterApp(){
 const p=sess.p,v=sess.vault;
 SHEET=p.id;
 $('#whoav').textContent=(p.name||'?').charAt(0).toUpperCase();$('#whoav').style.background=/^#[0-9a-f]{6}$/i.test(p.color)?p.color:'#0f8a7f';
 $('#whoname').textContent=p.name;$('#whomail').textContent='On this computer';
 $('#auth').hidden=true;$('#app').hidden=false;
 document.body.classList.toggle('masked',!!v.settings.mask);$('#maskbtn').setAttribute('aria-pressed',!!v.settings.mask);
 S=null;afilter='';
 if(!location.hash||location.hash==='#')location.hash='dashboard';
 route();skeleton(true);load(false);refreshStatus();
}
function wipe(){
 S=null;imp=null;clearTimeout(xlT);
 ['#band','#bud','#card','#card2','#banks','#daily','#monthly','#recent','#tlist','#ttot','#budtbl','#accttbl','#moves','#addside','#shist','#sstatus','#rv-tbl','#bsum','#d-list','#notice'].forEach(s=>{const el=$(s);if(el)el.innerHTML=''});
 $('#review').hidden=true;$('#form').reset();hideTip();closeDlg();
}
// Closes the account and goes back to the account list. Without an app password this is for
// privacy and for switching accounts: the data stays protected by the Windows sign-in.
function lock(msg,quiet){
 if(!sess)return;
 if(xlT){clearTimeout(xlT);xlT=null;saveExcel(false,SHEET).catch(()=>{})}
 sess=null;SHEET='';wipe();
 showAuth();
 if(!quiet)scrWelcome(msg||'Closed. Choose an account to open it again.');
}
let veilT=null;
document.addEventListener('visibilitychange',()=>{if(sess&&document.hidden&&sess.vault.settings.veil)veil(true)});
addEventListener('blur',()=>{if(sess&&sess.vault.settings.veil){clearTimeout(veilT);veilT=setTimeout(()=>veil(true),300)}});
addEventListener('focus',()=>{clearTimeout(veilT)});
function veil(on){if(on&&(!sess||dlg.open))return;document.body.classList.toggle('veiled',on);$('#veil').hidden=!on;if(on)hideTip()}
$('#veilbtn').onclick=()=>veil(false);
$('#veil').addEventListener('pointerdown',e=>{if(e.target===$('#veil'))veil(false)});
$('#lockbtn').onclick=()=>lock();
$('#moblock').onclick=$('#lockbtn').onclick;
$('#maskbtn').onclick=()=>{const on=!document.body.classList.contains('masked');document.body.classList.toggle('masked',on);$('#maskbtn').setAttribute('aria-pressed',on);$('#maskbtn').setAttribute('aria-label',on?'Show amounts':'Hide amounts');$('#maskbtn').innerHTML=`<svg><use href="#i-${on?'eyeoff':'eye'}"/></svg>`};

/* =========== backup folder and Excel copy =========== */
let xlT=null,xlBusy=false;
function excelSoon(){if(!ST||!ST.folder||!sess)return;clearTimeout(xlT);xlT=setTimeout(()=>{xlT=null;saveExcel(false).catch(()=>{})},2500)}
async function saveExcel(show,id){
 id=id||SHEET;if(!id||!ST||!ST.folder)return;
 if(xlBusy){excelSoon();return}xlBusy=true;
 try{
  const rows=await nat(NATIVE.call(id,'export',{}));
  const r=await runParser({kind:'export',rows},90000);
  const x=await nat(NATIVE.saveExcel(id,new Uint8Array(r.buf)));
  if(show)toast('Excel copy saved as '+x.file+'.');
 }catch(e){if(show)toast(e&&(e.worker||e.msg)?"The Excel copy couldn't be made. "+(e.msg||String(e.worker.message||'').slice(0,120)):connMsg(e));else setSync('off','Excel copy not updated')}
 finally{xlBusy=false;if(view==='preferences')renderData()}
}
async function refreshStatus(){try{ST=await nat(NATIVE.status())}catch{}$('#opensheet').hidden=!(ST&&ST.folder);if(view==='preferences')renderData()}
async function renderData(){
 const el=$('#bsum');if(!el||!sess)return;
 const f=ST&&ST.folder;
 let xi=null;try{if(f)xi=await nat(NATIVE.excelInfo(sess.p.id))}catch{}
 $('#b-folder').innerHTML=`<svg><use href="#i-up"/></svg>${f?'Change folder':'Choose a folder'}`;
 ['#b-excel','#b-open','#b-stop'].forEach(s=>$(s).hidden=!f);
 el.innerHTML=f?`<div class="kv"><span>Folder</span><b style="word-break:break-all">${esc(f)}</b></div>
 <div class="kv"><span>Encrypted backup</span><b${ST.backupError?' class="neg"':''}>${esc(ST.backupError||(ST.backupAt?'Saved '+when(ST.backupAt):'Not saved yet'))}</b></div>
 <div class="kv"><span>Excel copy</span><b>${esc(xi&&xi.file?xi.file+', '+when(xi.at):'Not saved yet')}</b></div>
 <p class="small" style="margin:10px 0 0">The backup opens only with your recovery key. The Excel copy isn't encrypted, and changes you make in it aren't read back.</p>`
 :`<div class="note"><svg><use href="#i-alert"/></svg><div>No folder chosen, so there's no backup. If this computer is lost or breaks, your entries go with it. A folder inside Google Drive or OneDrive on this computer keeps a copy in the cloud.</div></div>`;
}
$('#b-folder').onclick=async()=>{try{const r=await nat(NATIVE.chooseFolder());if(!r)return;ST=r;$('#opensheet').hidden=false;renderData();await saveExcel(true)}catch(e){toast(connMsg(e))}};
$('#b-excel').onclick=()=>saveExcel(true);
$('#b-open').onclick=()=>NATIVE.openFolder().catch(()=>{});
$('#b-stop').onclick=async()=>{
 const ok=await ask({title:'Stop saving to this folder?',body:'The encrypted backup there is deleted and nothing more is saved to the folder. Your Excel copies stay where they are.',ok:'Stop saving'});
 if(!ok)return;try{ST=await nat(NATIVE.clearFolder());$('#opensheet').hidden=true;renderData();toast('Finance Tracker no longer saves to that folder.')}catch(e){toast(connMsg(e))}};
$('#opensheet').onclick=async()=>{try{if(!await nat(NATIVE.openExcel(SHEET))){toast('Saving the Excel copy…');await saveExcel(false);if(!await nat(NATIVE.openExcel(SHEET)))toast("The Excel copy isn't there. Check the folder in Settings.")}}catch(e){toast(connMsg(e))}};
/* =========== tracker data =========== */
function parse(raw){
 const [sp,inc,inv,cc,ac2,cat]=raw;
 const spend=sp.map((r,i)=>({r,row:i+1})).slice(1).filter(({r})=>r[0]||r[3]).map(({r,row})=>({k:'spend',row,raw:r,date:pdate(r[0]),desc:r[1]||'',cat:r[2]||'Other',amt:num(r[3]),pm:r[4]||'',notes:r[5]||'',acct:r[6]||''})).filter(x=>x.date&&x.amt);
 const income=inc.map((r,i)=>({r,row:i+1})).slice(1).filter(({r})=>r[0]||r[2]).map(({r,row})=>({k:'income',row,raw:r,date:pdate(r[0]),desc:r[1]||'Income',cat:r[1]||'',amt:num(r[2]),notes:r[3]||'',acct:r[4]||''})).filter(x=>x.date&&x.amt);
 const t=today();
 const invest=inv.map((r,i)=>({r,row:i+1})).slice(1).filter(({r})=>r[0]&&r[3]).map(({r,row})=>({k:'inv',row,raw:r,date:pdate(r[0]),desc:r[1]||'Investment',cat:r[2]||'',amt:num(r[3]),notes:r[4]||'',acct:r[5]||''})).filter(x=>x.date&&x.amt).map(x=>({...x,due:x.date>t}));
 const cats=[],pms=[],srcs=[],itypes=[];
 cat.slice(1).forEach((r,i)=>{if(r[0])cats.push({name:r[0],budget:num(r[1]),hint:r[2]||'',row:i+2});if(r[4])pms.push(r[4]);if(r[6])srcs.push(r[6]);if(r[8])itypes.push(r[8])});
 const lab={};cc.forEach(r=>{if(r[0])lab[String(r[0]).trim().toLowerCase()]=r[1]});
 const L=k=>{for(const x in lab)if(x.startsWith(k))return lab[x]};
 const bills=[];cc.forEach((r,i)=>{if(i<3)return;const d=pdate(r[4]);if(d&&num(r[5]))bills.push({date:d,amt:num(r[5]),from:r[6]||'',notes:r[7]||'',row:i+1,raw:(r||[]).slice(4,9)})});
 const card={name:L('card name')||'Credit card',nameRaw:L('card name')||'',limit:num(L('credit limit')),owed:num(L('owed now')),avail:num(L('available credit')),used:num(L('credit used'))/100,due:pdate(L('next payment due')),stmt:L('statement date')||'',dueDay:L('payment due date')||'',before:L('owed before')||'',bills};
 let hi=ac2.findIndex(r=>String(r[0]).trim()==='Account');
 const accts=[],moves=[];
 if(hi>=0){for(let i=hi+1;i<ac2.length;i++){const r=ac2[i];if(!r||!r[0])break;if(/^total/i.test(r[0]))break;accts.push({name:r[0],row:i+1,open:r[1]===''||r[1]==null?null:num(r[1]),openDate:r[2]||'',inc:num(r[3]),out:num(r[4]),inv:num(r[5]),bills:num(r[6]),mi:num(r[7]),mo:num(r[8]),expected:/\d/.test(r[9]||'')?num(r[9]):null,bank:/\d/.test(r[10]||'')?num(r[10]):null,bankDate:r[11]||'',gap:/\d/.test(r[12]||'')?num(r[12]):null})}}
 let mi=ac2.findIndex(r=>r&&String(r[0]).trim()==='Date'&&String(r[1]).trim()==='From');
 if(mi>=0){for(let i=mi+1;i<ac2.length;i++){const r=ac2[i];const d=pdate(r&&r[0]);if(!d)continue;moves.push({date:d,from:r[1]||'',to:r[2]||'',amt:num(r[3]),notes:r[4]||'',row:i+1,raw:r.slice(0,5)})}}
 return {spend,income,invest,cats,pms,srcs,itypes,card,accts,moves,acctHead:hi,at:Date.now()};
}
async function load(){
 if(!sess||loading)return;
 loading=true;setSync('busy','Opening your tracker');$('#refresh').disabled=true;const me=sess;
 try{
  const all=await Promise.all(['Spending!A1:G20000','Income!A1:E20000','Investments!A1:F20000',"'Credit card'!A1:I20000",'Accounts!A1:M20000','Categories!A1:I40'].map(r=>get(r)));
  if(sess!==me)return;
  S=parse(all);clearNotice();
  buildMonths();fillAcctFilter();render();fillForm();fillStatementAcct();
  setSync('ok','Saved on this computer');
 }catch(e){if(sess===me)fail(e)}
 finally{loading=false;$('#refresh').disabled=false}
}
function fail(e){
 showNotice('Your tracker could not be opened',connMsg(e));setSync('off','Not opened');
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
 $('#bsub').textContent='Your monthly limits, '+L+(afilter?', '+afilter+' only':'');
 const rows=S.cats.filter(c=>c.budget||st.byCat[c.name]).map(c=>({...c,spent:st.byCat[c.name]||0}));
 $('#bud').innerHTML=rows.filter(c=>c.budget).length?rows.filter(c=>c.budget).sort((a,b)=>(b.spent/(b.budget||1))-(a.spent/(a.budget||1))).map(budRow).join(''):'<div class="empty">No monthly limits yet. <a href="#budgets">Set your limits</a> to see them here.</div>';
 const c=S.card;
 const cardHTML=`<div class="ph"><h2>${esc(c.name)}</h2></div><p class="sub">Credit card, as of today</p>
  <div class="big"><b>${money(c.owed)}</b><span>owed now</span></div>
  <div class="meter" data-tip="${esc('Credit used '+pct(c.used)+'. Warning level 30%.')}"><i class="${c.used>.3?'over':''}" style="width:${Math.min(100,Math.max(0,c.used*100))}%"></i><u style="left:30%"></u></div>
  <div class="mlab"><span>${pct(c.used)} of limit used</span><span>30% warning level</span></div>
  <div style="margin-top:10px">
  <div class="kv"><span>Available credit</span><b>${money(c.avail)}</b></div>
  <div class="kv"><span>Credit limit</span><b>${money(c.limit)}</b></div>
  <div class="kv"><span>Next payment due</span><b>${c.due?esc(c.due.getDate()+' '+MONL[c.due.getMonth()]):'-'}</b></div></div>`;
 $('#card').innerHTML=cardHTML;$('#card2').innerHTML=cardHTML+`<div class="actions" style="margin-top:12px"><button class="btn" type="button" data-act="card">Edit card</button><button class="btn" type="button" data-act="bill">Log a bill payment</button></div>`+(c.bills.length?`<h3>Bill payments</h3>`+c.bills.map(b=>`<div class="kv"><span>${esc(fdate(b.date))} from ${esc(b.from||'-')}</span><b>${money(b.amt)} <button class="del" type="button" data-del="bill:${b.row}" aria-label="Delete this bill payment"><svg><use href="#i-x"/></svg></button></b></div>`).join(''):`<p class="sub" style="margin-top:14px">No bill payments logged yet. Log them here so a card bill isn't counted as spending twice.</p>`);
 const tot=S.accts.reduce((a,x)=>a+(x.bank||0),0);
 $('#banks').innerHTML=`<div class="ph"><h2>Bank balances</h2><a href="#accounts">Details</a></div><p class="sub">Latest balance your bank showed</p>
  <div class="big"><b>${money(tot)}</b><span>across ${((n)=>n+(n===1?" account":" accounts"))(S.accts.filter(a=>a.bank!=null).length)}</span></div>`+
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
  return `<tr><td data-l="Date">${esc(fdate(x.date))}</td><td class="desc" data-l="Description">${esc(x.k==='income'?(x.notes||x.desc):x.desc)}${x.k!=='income'&&x.notes?`<small>${esc(x.notes)}</small>`:''}</td><td data-l="Category"><span class="tag">${esc(x.k==='income'?'Income: '+x.cat:x.k==='inv'?'Investment':x.cat)}</span></td>${full?`<td data-l="Paid by">${esc(x.pm||'-')}</td>`:''}<td data-l="Account">${esc(acctOf(x)||'-')}</td><td class="num ${cls}" data-l="Amount">${sign}${esc(money2(x.amt))}${full&&x.row?` <button class="del" type="button" data-del="${x.k}:${x.row}" aria-label="Delete this entry"><svg><use href="#i-x"/></svg></button>`:''}</td></tr>`}).join('')+'</tbody></table>';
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
 S.accts.map(a=>`<tr><td data-l="Account"><b>${esc(a.name)}</b>${a.bankDate?`<small style="display:block;color:var(--ink3);font-size:12.5px">Bank balance on ${esc(a.bankDate)}</small>`:''}</td><td class="num" data-l="Opening">${a.open!=null?money(a.open):'-'}</td><td class="num" data-l="Income in">${money(a.inc)}</td><td class="num" data-l="Spent">${money(a.out)}</td><td class="num" data-l="Invested">${money(a.inv)}</td><td class="num" data-l="Expected">${a.expected!=null?money(a.expected):'-'}</td><td class="num" data-l="Per bank"><b>${a.bank!=null?money(a.bank):'-'}</b></td><td class="num ${a.gap?'neg':''}" data-l="Gap">${a.gap!=null?money(a.gap):'-'}</td></tr>`).join('')+'</tbody></table>':'<div class="empty">No bank accounts yet. Use Edit accounts to add them.</div>';
 $('#moves').innerHTML=S.moves.length?`<table class="tbl stk"><thead><tr><th>Date</th><th>From</th><th>To</th><th class="num">Amount</th></tr></thead><tbody>`+S.moves.map(m=>`<tr><td data-l="Date">${esc(fdate(m.date))}</td><td data-l="From">${esc(m.from)}</td><td data-l="To">${esc(m.to)}</td><td class="num" data-l="Amount">${money2(m.amt)} <button class="del" type="button" data-del="move:${m.row}" aria-label="Delete this transfer"><svg><use href="#i-x"/></svg></button></td></tr>`).join('')+'</tbody></table>':'<div class="empty">No transfers logged.</div>';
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
 const cv=$('#cat').value,pv=$('#pm').value,av=$('#acct').value,sv=$('#src').value,tv=$('#itype').value;
 $('#cat').innerHTML=opts(S.cats.map(c=>c.name),cv||'Eating out and delivery');
 $('#pm').innerHTML=opts(S.pms.length?S.pms:['UPI'],pv||'UPI');
 $('#src').innerHTML=opts(S.srcs.length?S.srcs:['Salary','Other'],sv||'Salary');
 $('#itype').innerHTML=opts(S.itypes.length?S.itypes:['SIP','Other'],tv||'SIP');
 const accs=S.accts.map(a=>a.name);
 $('#acct').innerHTML=accs.length?opts(accs,av||accs[0]):'<option value="">No accounts yet</option>';
 if(!$('#date').value)$('#date').value=iso(today());
 $('#chips').innerHTML=QUICK.filter(q=>S.cats.some(c=>c.name===q)).map(q=>`<button type="button" class="chip" data-c="${esc(q)}" aria-pressed="${q===$('#cat').value}">${esc(q.replace(' and delivery','').replace(' and fuel',''))}</button>`).join('');
 fillFilters();syncForm();
}
$('#chips').addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b)return;$('#cat').value=b.dataset.c;syncForm()});
function syncForm(){
 const sp=etype==='spend',inv=etype==='inv';
 $$('#form .seg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===etype));
 $('#f-cat').hidden=!sp;$('#f-pm').hidden=!sp;$('#quick').hidden=!sp;$('#f-src').hidden=sp||inv;$('#f-type').hidden=!inv;
 $('#desc').placeholder=sp?'Swiggy dinner, petrol, movie tickets':inv?'Index fund SIP, fixed deposit':'December salary, freelance invoice';
 $('label[for=desc]').textContent=sp?'What was it for':inv?'Investment':'Details (optional)';
 const card=sp&&$('#pm').value==='Credit card';
 $('#acct').disabled=card;$('#acct-l').textContent=card?'Bank account (not needed for card)':(sp||inv?'Paid from':'Paid into');
 $('#savehint').textContent=sp?'Saved as spending':inv?'Saved as an investment, so it counts as savings':'Saved as income';
 $$('.chip').forEach(c=>c.setAttribute('aria-pressed',c.dataset.c===$('#cat').value));
 if(S)renderAddSide(stats(month));
}
$$('#form .seg button').forEach(b=>b.onclick=()=>{etype=b.dataset.t;syncForm()});
['#pm','#cat'].forEach(s=>$(s).addEventListener('change',syncForm));
$('#amt').addEventListener('input',()=>{$('#amt').removeAttribute('aria-invalid');$('#amt-err').textContent=''});
$('#form').addEventListener('reset',()=>setTimeout(()=>{$('#date').value=iso(today());if(S)fillForm()},0));
let saving=false;
function saveErr(err){return 'Not saved. '+connMsg(err)}
$('#form').addEventListener('submit',async e=>{
 e.preventDefault();if(saving)return;
 const amt=parseFloat($('#amt').value.replace(/[,₹\s]/g,''));
 if(!(amt>0)){$('#amt').setAttribute('aria-invalid','true');$('#amt-err').textContent='Type an amount above zero.';$('#amt').focus();return}
 const d=pdate($('#date').value)||today(),sp=etype==='spend',inv=etype==='inv';
 if((sp||inv)&&!$('#desc').value.trim()){$('#desc').focus();toast('Add a short description so you can find it later.');return}
 if(!S){toast('Your tracker is not open, so nothing was saved.');return}
 const amount=Math.round(amt*100)/100,acct=$('#acct').disabled?'':$('#acct').value;
 const row=sp?[serial(d),cell($('#desc').value.trim())||'Expense',cell($('#cat').value),amount,cell($('#pm').value),cell($('#notes').value.trim()),cell(acct)]
          :inv?[serial(d),cell($('#desc').value.trim())||'Investment',cell($('#itype').value),amount,cell($('#notes').value.trim()),cell(acct)]
            :[serial(d),cell($('#src').value),amount,cell([$('#desc').value.trim(),$('#notes').value.trim()].filter(Boolean).join('. ')),cell(acct)];
 saving=true;const btn=$('#save');btn.disabled=true;btn.textContent='Saving…';
 try{
  await call(SRV,'append_values',{range:sp?'Spending!A1:G1':inv?'Investments!A1:F1':'Income!A1:E1',values:[row]});
  toast(`Saved ${money2(amount)} as ${sp?'spending':inv?'an investment':'income'}.`);
  $('#amt').value='';$('#desc').value='';$('#notes').value='';
  month=mkey(d);
  await load();
 }catch(err){toast(saveErr(err))}
 finally{saving=false;btn.disabled=false;btn.textContent='Save entry'}
});
function toast(t){const el=$('#toast');el.textContent=t;el.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>el.classList.remove('on'),4800)}

/* =========== editing limits, accounts, card and transfers =========== */
const amtIn=(id,v)=>`<input id="${id}" class="inp" inputmode="decimal" autocomplete="off" value="${v==null||v===''?'':esc(String(v))}">`;
const parseAmt=v=>{v=String(v||'').replace(/[,₹\s]/g,'');if(!v)return '';const n=parseFloat(v);return isFinite(n)?Math.round(n*100)/100:NaN};
function formDlg(title,body,okText,onOk,note){
 openDlg(`<h2>${esc(title)}</h2>${note?`<p>${esc(note)}</p>`:''}<div class="dform">${body}</div><div class="err" id="dlge"></div><div class="actions"><button class="btn" type="button" data-x>Cancel</button><button class="btn pri" type="button" id="dlgok">${esc(okText)}</button></div>`,'wide');
 const b=$('#dlgok');
 b.onclick=async()=>{$('#dlge').textContent='';b.disabled=true;try{const msg=await onOk();if(msg===false){b.disabled=false;return}closeDlg();if(msg)toast(msg);await load()}catch(e){$('#dlge').textContent=e&&e.form?e.form:connMsg(e);b.disabled=false}};
}
const bad=m=>{throw {form:m}};
$('#catlink').onclick=()=>{
 if(!S)return;
 const body=S.cats.map((c,i)=>`<div class="f row"><label for="lim${i}">${esc(c.name)}</label>${amtIn('lim'+i,c.budget||'')}</div>`).join('');
 formDlg('Monthly limits',body,'Save limits',async()=>{
  const max=Math.max(...S.cats.map(c=>c.row)),vals=[];for(let r=2;r<=max;r++)vals.push(['']);
  S.cats.forEach((c,i)=>{const v=parseAmt($('#lim'+i).value);if(Number.isNaN(v)||v<0)bad('Check the limit for '+c.name+'.');vals[c.row-2]=[v]});
  await call(SRV,'update_values',{range:'Categories!B2:B'+max,values:vals});return 'Limits saved.';
 },'Leave a limit empty for no limit.');
};
$('#e-acct').onclick=()=>{
 if(!S)return;
 const rows=[0,1,2,3,4].map(i=>{const a=S.accts[i]||{};const od=pdate(a.openDate),bd=pdate(a.bankDate);
  return `<fieldset class="arow"><legend>Account ${i+1}</legend><div class="f"><label for="an${i}">Name</label><input id="an${i}" class="inp" maxlength="40" autocomplete="off" value="${esc(a.name||'')}" placeholder="${i?'':'Main savings'}"></div>
  <div class="f"><label for="ao${i}">Opening balance</label>${amtIn('ao'+i,a.open)}</div><div class="f"><label for="ad${i}">Opening date</label><input id="ad${i}" type="date" class="inp" value="${od?iso(od):''}"></div>
  <div class="f"><label for="ab${i}">Balance your bank shows</label>${amtIn('ab'+i,a.bank)}</div><div class="f"><label for="abd${i}">On date</label><input id="abd${i}" type="date" class="inp" value="${bd?iso(bd):''}"></div></fieldset>`}).join('');
 formDlg('Your bank accounts',rows,'Save accounts',async()=>{
  const left=[],right=[],seen=new Set();
  for(let i=0;i<5;i++){
   const n=cell($('#an'+i).value.trim());const o=parseAmt($('#ao'+i).value),b=parseAmt($('#ab'+i).value);
   if(!n){if(o!==''||b!=='')bad('Give account '+(i+1)+' a name, or clear its amounts.');continue}
   if(seen.has(n.toLowerCase()))bad('Two accounts are called '+n+'.');seen.add(n.toLowerCase());
   if(Number.isNaN(o)||Number.isNaN(b))bad('Check the amounts for '+n+'.');
   left.push([n,o,$('#ad'+i).value||'']);right.push([b,$('#abd'+i).value||'']);
  }
  while(left.length<5){left.push(['','','']);right.push(['',''])}
  const before=S.accts.map(a=>a.name),gone=before.filter(n=>!left.some(r=>r[0]===n));
  if(gone.length){const ok=await ask({title:'Rename or remove accounts?',body:`Entries already logged against ${gone.join(', ')} keep that name, so they won't count toward any account until you change them.`,ok:'Save anyway'});if(!ok)return false}
  await call(SRV,'update_values',{range:'Accounts!A5:C9',values:left});
  await call(SRV,'update_values',{range:'Accounts!K5:L9',values:right});
  return 'Accounts saved.';
 },'Up to five accounts. The bank balance is optional and shows any money you haven\'t logged.');
};
function cardDlg(){
 if(!S)return;const c=S.card;
 const body=`<div class="f"><label for="cn">Card name</label><input id="cn" class="inp" maxlength="40" autocomplete="off" value="${esc(c.nameRaw)}" placeholder="My credit card"></div>
 <div class="f"><label for="cl">Credit limit</label>${amtIn('cl',c.limit||'')}</div>
 <div class="f"><label for="cs">Statement day (1 to 31)</label><input id="cs" class="inp" inputmode="numeric" value="${esc(c.stmt)}"></div>
 <div class="f"><label for="cd">Payment due day (1 to 31)</label><input id="cd" class="inp" inputmode="numeric" value="${esc(c.dueDay)}"></div>
 <div class="f"><label for="cb">Owed before you started logging</label>${amtIn('cb',num(c.before)||'')}</div>`;
 formDlg('Credit card details',body,'Save card',async()=>{
  const day=v=>{v=String(v).trim();if(!v)return '';const n=+v;if(!Number.isInteger(n)||n<1||n>31)bad('Days are numbers from 1 to 31.');return n};
  const l=parseAmt($('#cl').value),b=parseAmt($('#cb').value);if(Number.isNaN(l)||Number.isNaN(b))bad('Check the amounts.');
  await call(SRV,'update_values',{range:"'Credit card'!B4:B8",values:[[cell($('#cn').value.trim())],[l],[day($('#cs').value)],[day($('#cd').value)],[b]]});
  return 'Card details saved.';
 });
}
function billDlg(){
 if(!S)return;const accs=S.accts.map(a=>a.name);
 const body=`<div class="f"><label for="bd">Date paid</label><input id="bd" type="date" class="inp" value="${iso(today())}"></div>
 <div class="f"><label for="ba">Amount paid</label>${amtIn('ba','')}</div>
 <div class="f"><label for="bf">Paid from</label><select id="bf" class="inp">${accs.length?opts(accs,accs[0]):'<option value="">No accounts yet</option>'}</select></div>
 <div class="f"><label for="bn">Notes (optional)</label><input id="bn" class="inp" maxlength="120" autocomplete="off"></div>`;
 formDlg('Log a card bill payment',body,'Save payment',async()=>{
  const a=parseAmt($('#ba').value),d=pdate($('#bd').value);if(!(a>0))bad('Type an amount above zero.');if(!d)bad('Pick the date.');
  const f=cell($('#bf').value);
  await call(SRV,'append_values',{range:"'Credit card'!E3:I3",values:[[serial(d),a,f,cell($('#bn').value.trim()),f]]});
  return 'Bill payment saved.';
 },'Card purchases go in as spending with Credit card as the payment method, so a bill payment isn\'t counted twice.');
}
$('#e-move').onclick=()=>{
 if(!S)return;const accs=S.accts.map(a=>a.name);
 if(accs.length<2){toast('Add at least two bank accounts first, under Edit accounts.');return}
 const body=`<div class="f"><label for="md">Date</label><input id="md" type="date" class="inp" value="${iso(today())}"></div>
 <div class="f"><label for="mf">From</label><select id="mf" class="inp">${opts(accs,accs[0])}</select></div>
 <div class="f"><label for="mt">To</label><select id="mt" class="inp">${opts(accs,accs[1])}</select></div>
 <div class="f"><label for="ma">Amount</label>${amtIn('ma','')}</div>
 <div class="f"><label for="mn">Notes (optional)</label><input id="mn" class="inp" maxlength="120" autocomplete="off"></div>`;
 formDlg('Log a transfer',body,'Save transfer',async()=>{
  const a=parseAmt($('#ma').value),d=pdate($('#md').value);if(!(a>0))bad('Type an amount above zero.');if(!d)bad('Pick the date.');
  if($('#mf').value===$('#mt').value)bad('Pick two different accounts.');
  await call(SRV,'append_values',{range:'Accounts!A13:E13',values:[[serial(d),cell($('#mf').value),cell($('#mt').value),a,cell($('#mn').value.trim())]]});
  return 'Transfer saved.';
 });
};
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-act]');if(!b)return;if(b.dataset.act==='card')cardDlg();if(b.dataset.act==='bill')billDlg()});
// Delete buttons on entries, bill payments and transfers.
document.addEventListener('click',async e=>{
 const b=e.target.closest&&e.target.closest('[data-del]');if(!b||!S)return;
 const [kind,row]=b.dataset.del.split(':');const n=+row;
 const pick={spend:['Spending',S.spend],income:['Income',S.income],inv:['Investments',S.invest],bill:['Credit card',S.card.bills],move:['Accounts',S.moves]}[kind];
 if(!pick)return;const x=pick[1].find(y=>y.row===n);if(!x)return;
 const what=kind==='bill'?'this bill payment':kind==='move'?'this transfer':'this entry';
 const ok=await ask({title:'Delete '+what+'?',body:`${fdatey(x.date)}, ${money2(x.amt)}${x.desc&&kind!=='income'?', '+x.desc:''}. This can't be undone.`,ok:'Delete',danger:true});
 if(!ok)return;
 try{await call(SRV,'delete_row',{tab:pick[0],row:n,values:x.raw});toast('Deleted.');await load()}catch(err){toast(connMsg(err))}
});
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
// no access to your tracker, a time limit, and the worker is ended after each file.
function runParser(msg,ms){return new Promise((res,rej)=>{
 let w;try{w=new Worker('parser-worker.js')}catch{rej({msg:"The file reader can't start. Reinstall Finance Tracker and try again."});return}
 const done=()=>{clearTimeout(t);w.terminate()};
 const t=setTimeout(()=>{done();rej({msg:'Reading this file took too long, so it was stopped. Try the CSV version from your bank.'})},ms);
 // pdf.js announces itself with its own messages in the same worker; only ours carry ok.
 w.onmessage=e=>{const d=e.data||{};if(typeof d.ok!=='boolean')return;done();if(d.ok)res(d);else rej({worker:d})};
 w.onerror=e=>{if(e&&e.preventDefault)e.preventDefault();done();rej({worker:{name:'NetworkError',message:String(e&&e.message||'')}})};
 w.postMessage(msg,msg.buf?[msg.buf]:[]);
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
 if(!S){toast('Wait for your tracker to open first.');return}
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
 $('#rv-sub').textContent=`${imp.name} · ${fdatey(first)} to ${fdatey(lastD)}. ${r.filter(x=>x.dup).length?r.filter(x=>x.dup).length+' already in your tracker and switched off.':'None of these are in your tracker yet.'}`;
 const cats=S.cats.map(c=>c.name),srcs=S.srcs.length?S.srcs:['Salary','Other'],pms=S.pms.length?S.pms:['UPI'];
 $('#rv-tbl').innerHTML=`<thead><tr><th><input type="checkbox" class="ck" id="rv-ck" aria-label="Select all"></th><th>Date</th><th>Description</th><th class="num">Amount</th><th>Add to</th><th>Category or source</th><th>Paid by</th><th></th></tr></thead><tbody>`+
 r.map(x=>`<tr data-i="${x.i}" class="${x.on?'':'off'}"><td data-l="Add"><input type="checkbox" class="ck rk" ${x.on?'checked':''} aria-label="Add this entry"></td><td data-l="Date">${esc(fdate(x.date))}</td><td data-l="Description"><input type="text" class="rd" value="${esc(x.desc)}" maxlength="120" aria-label="Description"></td><td class="num ${x.dir==='in'?'amt-in':'amt-out'}" data-l="Amount">${x.dir==='in'?'+':'-'}${esc(money2(x.amt))}</td><td data-l="Add to"><select class="ra" aria-label="Add to"><option value="spend"${x.as==='spend'?' selected':''}>Spending</option><option value="income"${x.as==='income'?' selected':''}>Income</option><option value="skip"${x.as==='skip'?' selected':''}>Skip</option></select></td><td data-l="Category">${x.as==='income'?`<select class="rc" aria-label="Income source">${opts(srcs,x.src)}</select>`:x.as==='spend'?`<select class="rc" aria-label="Category">${opts(cats,x.cat)}</select>`:''}</td><td data-l="Paid by">${x.as==='spend'?`<select class="rp" aria-label="Paid by">${opts(pms,x.pm)}</select>`:''}</td><td data-l="Note">${x.dup?'<span class="tag hot">Already in sheet</span>':x.why?`<span class="tag">${esc(x.why)}</span>`:''}</td></tr>`).join('')+'</tbody>';
 
 updGo();
}
function updGo(){
 const sel=imp.rows.filter(x=>x.on&&x.as!=='skip');
 const sp=sel.filter(x=>x.as==='spend'),inc=sel.filter(x=>x.as==='income');
 const b=$('#rv-go');b.disabled=!sel.length;b.textContent=sel.length?`Add ${sel.length} ${sel.length===1?'entry':'entries'}`:'Add entries';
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
 const ok=await ask({title:`Add ${sel.length} ${sel.length===1?'entry':'entries'} to your tracker?`,body:`${sp.length} as spending and ${inc.length} as income. You can delete any of them later on the Transactions page.`,ok:'Add entries'});
 if(!ok)return;
 const b=$('#rv-go');b.disabled=true;b.innerHTML='<span class="spin"></span> Adding…';
 const acct=imp.isCard?'':imp.acct,note=`From ${imp.acct} statement`;
 try{
  if(sp.length)await call(SRV,'append_values',{range:'Spending!A1:G1',values:sp.map(x=>[serial(x.date),cell(mask(x.desc).trim())||'Statement entry',cell(x.cat),x.amt,cell(x.pm),cell(note),cell(acct)])});
  if(inc.length)await call(SRV,'append_values',{range:'Income!A1:E1',values:inc.map(x=>[serial(x.date),cell(x.src),x.amt,cell(mask(x.desc).trim()),cell(imp.isCard?'':imp.acct)])});
  const ds=sel.map(x=>+x.date);
  sess.vault.imports.push({at:Date.now(),acct:imp.acct,from:Math.min(...ds),to:Math.max(...ds),spend:sp.length,income:inc.length});
  sess.vault.imports=sess.vault.imports.slice(-60);
  saveVault().catch(()=>{});
  toast(`Added ${sp.length} spending and ${inc.length} income entries.`);
  imp=null;$('#review').hidden=true;$('#rv-tbl').innerHTML='';
  await load();renderHist();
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
 swSet('#s-veil',st.veil);swSet('#s-mask',st.mask);
 renderData();
 $('#s-rkwhen').textContent=ST&&ST.recoveryCreated?'Made '+fdatey(new Date(ST.recoveryCreated))+'. Making a new one stops the old one working.':'Made when you set up Finance Tracker';
 $('#d-where').textContent='Encrypted on this computer, in your Windows user folder. Windows opens it only when you are signed in to this Windows account.';
 $('#d-list').innerHTML=profiles.map(p=>`<div class="kv"><span style="display:flex;gap:10px;align-items:center">${avatar(p)}<span><b style="color:var(--ink)">${esc(p.name)}</b><small style="display:block;color:var(--ink3)">${p.id===sess.p.id?'Open now':esc(ago(p.used))}</small></span></span>${p.id===sess.p.id?'<span class="tag ok">This account</span>':''}</div>`).join('');
}
$('#s-veil').onclick=()=>{const s=sess.vault.settings;s.veil=!s.veil;swSet('#s-veil',s.veil);saveSettings()};
$('#s-mask').onclick=()=>{const s=sess.vault.settings;s.mask=!s.mask;swSet('#s-mask',s.mask);saveSettings()};
$('#s-rk').onclick=async()=>{
 const ok=await ask({title:'Make a new recovery key?',body:"Your old key stops working, for this computer and for your backup file. Keep the new one somewhere safe.",ok:'Make a new key'});
 if(!ok)return;
 let r;try{r=await nat(NATIVE.newRecovery())}catch(e){toast(connMsg(e));return}
 openDlg(`<h2>Your new recovery key</h2>${keyHTML(r.recoveryKey,false)}<div class="actions"><button class="btn pri" type="button" id="kgo" disabled>Done</button></div>`,'',()=>NATIVE.forgetKey().catch(()=>{}));
 bindKey(()=>{closeDlg();refreshStatus().then(renderSettings);toast('New recovery key in use. The old one no longer works.')},$('#kgo'));
};
/* =========== bring in an Excel or CSV file =========== */
// Adds the rows of an existing spreadsheet to the tracker. Each tab is matched by its headings.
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
$('#g-change').onclick=()=>{if(!S){toast('Wait for your tracker to open first.');return}const x=$('#xfile');x.value='';x.click()};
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
 const line=t=>{const n=t.rows.filter(r=>!r.dup).length,d=t.rows.length-n,ds=t.rows.map(r=>+r.date);return `${n} new row${n===1?'':'s'}${d?', '+d+' already in your tracker':''} · ${fdatey(new Date(Math.min(...ds)))} to ${fdatey(new Date(Math.max(...ds)))}`};
 openDlg(`<h2>Bring in ${esc(file.name)}</h2><p>Choose where each tab goes. Rows that are already in your tracker are left out, and nothing changes until you press Add.</p>
  <div>${found.map((t,i)=>`<div class="set"><b>${esc(t.name||'Sheet')}</b><small id="xl${i}">${esc(line(t))}</small><select class="ctl" data-i="${i}" aria-label="Where ${esc(t.name||'this tab')} goes"><option value="skip">Leave out</option>${Object.entries(BOOK_LBL).map(([k,v])=>`<option value="${k}"${k===t.kind?' selected':''}>${v}</option>`).join('')}</select></div>`).join('')}</div>
  <div class="err" id="xe"></div>
  <div class="actions"><button class="btn" type="button" data-x>Cancel</button><button class="btn pri" type="button" id="xgo">Add to my tracker</button></div>`,'wide');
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
    await call(SRV,'append_values',{range:BOOK_TABS[k],values:chunk});done+=chunk.length;
   }
   closeDlg();toast(`Added ${done} row${done===1?'':'s'} from ${file.name}.`);await load();
  }catch(e){b.disabled=false;b.textContent='Add to my tracker';$('#xe').textContent=(done?`${done} row${done===1?' was':'s were'} added before this stopped. `:'')+saveErr(e);if(done)load()}
 };
}
$('#d-add').onclick=()=>{lock('',true);scrSignup()};
$('#d-ren').onclick=async()=>{
 const p=sess.p;const n=await ask({title:'Rename this account',input:{label:'New name'},ok:'Rename'});
 if(n==null)return;const name=n.trim().slice(0,40);if(!name)return;
 try{const q=await nat(NATIVE.updateProfile(p.id,{name}));p.name=q.name;const i=profiles.findIndex(x=>x.id===p.id);if(i>=0)profiles[i]=q;$('#whoname').textContent=q.name;$('#whoav').textContent=q.name.charAt(0).toUpperCase();renderSettings();toast('Renamed to '+q.name+'.')}catch(e){toast(connMsg(e))}
};
$('#d-out').onclick=()=>lock();
$('#d-hist').onclick=async()=>{const ok=await ask({title:'Delete statement history?',body:'This clears the list of statements you\'ve added. Entries already added stay in your tracker.',ok:'Delete history',danger:true});if(!ok)return;sess.vault.imports=[];try{await saveVault();renderHist();toast('Statement history deleted.')}catch(e){toast(connMsg(e))}};
$('#d-acct').onclick=async()=>{
 const p=sess.p;
 const ok=await ask({title:`Delete the account "${p.name}"?`,body:'All its entries, limits, accounts and settings are deleted from this computer and from your backup. Its Excel copy in your folder is deleted too.',confirmText:p.name,ok:'Delete account',danger:true});
 if(!ok)return;
 try{await nat(NATIVE.deleteProfile(p.id));profiles=profiles.filter(x=>x.id!==p.id);lock('',true);toast('Account deleted.');profiles.length?scrList('Account deleted.'):scrSignup()}catch(e){toast(connMsg(e))}
};
$('#d-all').onclick=async()=>{
 const ok=await ask({title:'Delete everything Finance Tracker saved?',body:`All ${profiles.length} account${profiles.length===1?'':'s'}, their entries and settings are deleted from this computer, along with the encrypted backup and the Excel copies in your folder. This can't be undone.`,confirmText:'DELETE',ok:'Delete everything',danger:true});
 if(!ok)return;
 try{await nat(NATIVE.deleteAll());lock('',true);profiles=[];toast('Everything Finance Tracker saved has been deleted.');scrWelcome()}catch(e){toast(connMsg(e))}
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
$('#refresh').onclick=()=>load();
addEventListener('keydown',e=>{if(!sess||e.target.matches('input,select,textarea')||dlg.open)return;if(e.ctrlKey||e.metaKey||e.altKey)return;if(e.key==='n'||e.key==='N'){location.hash='add';e.preventDefault()}if(e.key==='r')load();if(e.key==='l'||e.key==='L')lock()});
let rz;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{if(S&&view==='dashboard'){drawDaily(stats(month));drawMonthly()}},120)});
function skeleton(on){
 if(!on){$('#band').innerHTML='';['#bud','#card','#banks','#daily','#monthly','#recent'].forEach(s=>$(s).innerHTML='<div class="empty">Opening your tracker</div>');return}
 $('#band').innerHTML=Array(5).fill('<div class="fig"><div class="skel" style="height:12px;width:60%"></div><div class="skel" style="height:26px;width:80%;margin:8px 0 6px"></div><div class="skel" style="height:10px;width:50%"></div></div>').join('');
 ['#bud','#card','#banks','#recent'].forEach(s=>$(s).innerHTML=Array(4).fill('<div class="skel" style="height:14px;margin:12px 0"></div>').join(''));
 ['#daily','#monthly'].forEach(s=>$(s).innerHTML='<div class="skel" style="height:100%"></div>');
}

/* =========== start =========== */
applyTheme();
(async()=>{
 const t0=performance.now();
 scrWelcome();
 const left=(RM?250:1750)-(performance.now()-t0);if(left>0)await wait(left);
 showAuth();$('#splash').classList.add('out');setTimeout(()=>$('#splash').remove(),600);
})();
}
