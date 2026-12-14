{
const SRV='local';
// Desktop bridge: the main process keeps the tracker encrypted on this computer and answers every read and write.
const NATIVE=window.ftNative||null;
const nat=async p=>{const r=await p;if(r&&r.ok)return r.data;const e=(r&&r.error)||{};throw {code:e.code||'tool_error',message:e.message||'',retryable:!!e.retryable}};
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* Currencies. RATE is rupees for one unit; MC is the main currency that totals are shown in. */
const CUR={INR:{loc:'en-IN',name:'Indian rupee'},USD:{loc:'en-US',name:'US dollar'},EUR:{loc:'en-IE',name:'Euro'},AED:{loc:'en-AE',name:'UAE dirham'}};
const CODES=Object.keys(CUR);
const DEF_RATE={INR:1,USD:93,EUR:100,AED:25.3};
let MC='INR',RATE={...DEF_RATE};
const curOf=v=>{const c=String(v==null?'':v).trim().toUpperCase();return CUR[c]?c:'INR'};
const NF={};
const nf=(c,d)=>NF[c+d]||(NF[c+d]=new Intl.NumberFormat(CUR[c].loc,{style:'currency',currency:c,currencyDisplay:c==='AED'?'code':'narrowSymbol',minimumFractionDigits:0,maximumFractionDigits:d}));
const money=(n,c=MC)=>(n<0?'-':'')+nf(curOf(c),0).format(Math.abs(Math.round(n)));
const money2=(n,c=MC)=>(n<0?'-':'')+nf(curOf(c),2).format(Math.abs(n));
const conv=(n,from,to=MC)=>n*RATE[curOf(from)]/RATE[curOf(to)];
const curLabel=c=>c+' · '+CUR[c].name;
const curOpts=sel=>CODES.map(c=>`<option value="${c}"${c===sel?' selected':''}>${esc(curLabel(c))}</option>`).join('');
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
 {id:'graphite',name:'Graphite',a:'#3d73a8',b:'#e0553e',s:'#23282e'}
];
const themeOK=id=>THEMES.some(t=>t.id===id);
const UIK='ft.ui.v1';
let ui=(()=>{let u;try{u={mode:'system',theme:'teal',...JSON.parse(localStorage.getItem(UIK)||'{}')}}catch{u={mode:'system',theme:'teal'}}delete u.auto;if(!themeOK(u.theme))u.theme='teal';return u})();
const saveUI=()=>{try{localStorage.setItem(UIK,JSON.stringify({mode:ui.mode,theme:ui.theme}))}catch{}};
const themeNow=()=>THEMES.find(t=>t.id===ui.theme)||THEMES[0];
function applyTheme(){
 const t=themeNow(),r=document.documentElement;
 r.dataset.ft=t.id;r.dataset.mode=ui.mode;
 const m=document.querySelector('meta[name=theme-color]');if(m)m.content=t.s;
 $$('.amode button,#modeseg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===ui.mode));
 if(view==='preferences'&&sess)renderThemes();
}
function setMode(m){ui.mode=m;saveUI();applyTheme();saveSettings()}
$$('.amode button,#modeseg button').forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.m)));

/* =========== calls to the local tracker =========== */
// The main process keeps the tracker encrypted on this computer and answers the same reads and
// writes the earlier spreadsheet version used, so the screens below work the same way.
const WRITES=new Set(['append_values','update_values','delete_row','undo_import','rename_card','remove_card']);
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
const defSettings=()=>({veil:true,mask:false,mode:ui.mode,theme:ui.theme});
async function saveVault(){if(!sess)return;await nat(NATIVE.updateProfile(sess.p.id,{settings:sess.vault.settings,imports:sess.vault.imports}))}
let svT=null;
function saveSettings(){if(!sess)return;Object.assign(sess.vault.settings,{mode:ui.mode,theme:ui.theme});delete sess.vault.settings.auto;clearTimeout(svT);svT=setTimeout(()=>saveVault().catch(e=>toast("Settings didn't save. "+connMsg(e))),500)}
function startSession(p){
 const vault={settings:{...defSettings(),...(p.settings||{})},imports:Array.isArray(p.imports)?p.imports:[]};
 sess={p,vault,start:Date.now()};
 const st=vault.settings;ui.mode=st.mode||ui.mode;ui.theme=themeOK(st.theme)?st.theme:(st.theme?'teal':ui.theme);saveUI();applyTheme();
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
 route();skeleton(true);load(false);refreshStatus();upOnStart();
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
 // Exchange rates and the main currency, from the Categories tab.
 RATE={...DEF_RATE};for(let i=1;i<=4;i++){const r=cat[i]||[];const c=String(r[10]||'').trim().toUpperCase();const n=num(r[11]);if(CUR[c]&&c!=='INR'&&n>0)RATE[c]=n}
 MC=curOf((cat[6]||[])[11]);const rateRow={};for(let i=1;i<=4;i++){const c=String((cat[i]||[])[10]||'').trim().toUpperCase();if(CUR[c])rateRow[c]=i+1}
 // Each entry keeps its own amount (amt0) and currency; amt is the same in the main currency.
 const money0=(x,cur)=>({...x,cur:curOf(cur),amt0:x.amt,amt:conv(x.amt,cur)});
 const spend=sp.map((r,i)=>({r,row:i+1})).slice(1).filter(({r})=>r[0]||r[3]).map(({r,row})=>money0({k:'spend',row,raw:r,date:pdate(r[0]),desc:r[1]||'',cat:r[2]||'Other',amt:num(r[3]),pm:r[4]||'',notes:r[5]||'',acct:r[6]||''},r[7])).filter(x=>x.date&&x.amt);
 const income=inc.map((r,i)=>({r,row:i+1})).slice(1).filter(({r})=>r[0]||r[2]).map(({r,row})=>money0({k:'income',row,raw:r,date:pdate(r[0]),desc:r[1]||'Income',cat:r[1]||'',amt:num(r[2]),notes:r[3]||'',acct:r[4]||''},r[5])).filter(x=>x.date&&x.amt);
 const t=today();
 const invest=inv.map((r,i)=>({r,row:i+1})).slice(1).filter(({r})=>r[0]&&r[3]).map(({r,row})=>money0({k:'inv',row,raw:r,date:pdate(r[0]),desc:r[1]||'Investment',cat:r[2]||'',amt:num(r[3]),notes:r[4]||'',acct:r[5]||''},r[6])).filter(x=>x.date&&x.amt).map(x=>({...x,due:x.date>t}));
 const cats=[],pms=[],srcs=[],itypes=[];
 cat.slice(1).forEach((r,i)=>{if(r[0])cats.push({name:r[0],budget:num(r[1]),hint:r[2]||'',row:i+2});if(r[4])pms.push(r[4]);if(r[6])srcs.push(r[6]);if(r[8])itypes.push(r[8])});
 // Credit cards: one row each (sheet rows 5 to 12), then the bill payments from row 17.
 const cards=[];for(let i=4;i<=11;i++){const r=cc[i]||[];const nm=String(r[0]||'').trim();if(!nm)continue;
  cards.push({name:nm,row:i+1,limit:num(r[1]),stmt:r[2]||'',dueDay:r[3]||'',before:r[4]===''||r[4]==null?'':num(r[4]),start:pdate(r[5]),cur:r[6]?curOf(r[6]):MC,last4:String(r[7]||'').replace(/\D/g,'').slice(-4),spent:num(r[8]),paid:num(r[9]),owed:num(r[10]),avail:/\d/.test(r[11]||'')?num(r[11]):null,used:/\d/.test(r[12]||'')?num(r[12])/100:null,due:pdate(r[13]),bills:[]})}
 const cardFor=n=>cards.find(c=>c.name===n)||cards[0]||null;
 const bills=[];cc.forEach((r,i)=>{if(i<16||!r)return;const d=pdate(r[0]);if(!d||!num(r[1]))return;const k=cardFor(String(r[5]||'').trim());
  const b={k:'bill',date:d,amt:num(r[1]),from:r[2]||'',notes:r[3]||'',bank:r[4]||'',card:k?k.name:'',cur:k?k.cur:MC,row:i+1,raw:r.slice(0,7)};bills.push(b);if(k)k.bills.push(b)});
 const tr=cc[12]||[];
 const cardTot={owed:num(tr[10]),limit:num(tr[1]),avail:num(tr[11]),used:/\d/.test(tr[12]||'')?num(tr[12])/100:null,due:pdate(tr[13])};
 let hi=ac2.findIndex(r=>String(r[0]).trim()==='Account');
 const accts=[],moves=[];
 if(hi>=0){for(let i=hi+1;i<ac2.length;i++){const r=ac2[i];if(!r||!r[0])break;if(/^total/i.test(r[0]))break;accts.push({name:r[0],row:i+1,open:r[1]===''||r[1]==null?null:num(r[1]),openDate:r[2]||'',inc:num(r[3]),out:num(r[4]),inv:num(r[5]),bills:num(r[6]),mi:num(r[7]),mo:num(r[8]),expected:/\d/.test(r[9]||'')?num(r[9]):null,bank:/\d/.test(r[10]||'')?num(r[10]):null,bankDate:r[11]||'',gap:/\d/.test(r[12]||'')?num(r[12]):null,cur:curOf(r[13])})}}
 let mi=ac2.findIndex(r=>r&&String(r[0]).trim()==='Date'&&String(r[1]).trim()==='From');
 if(mi>=0){for(let i=mi+1;i<ac2.length;i++){const r=ac2[i];const d=pdate(r&&r[0]);if(!d)continue;const fa=accts.find(a=>a.name===r[1]);moves.push({date:d,from:r[1]||'',to:r[2]||'',amt:num(r[3]),cur:fa?fa.cur:MC,notes:r[4]||'',row:i+1,raw:r.slice(0,6)})}}
 return {spend,income,invest,cats,pms,srcs,itypes,cards,bills,cardTot,cardFor,accts,moves,acctHead:hi,rateRow,at:Date.now()};
}
async function load(){
 if(!sess||loading)return;
 loading=true;setSync('busy','Opening your tracker');$('#refresh').disabled=true;const me=sess;
 try{
  const all=await Promise.all(['Spending!A1:I20000','Income!A1:G20000','Investments!A1:H20000',"'Credit card'!A1:N20000",'Accounts!A1:N20000','Categories!A1:L40'].map(r=>get(r)));
  if(sess!==me)return;
  S=parse(all);clearNotice();
  buildMonths();fillAcctFilter();render();fillForm();fillStatementAcct();if(view==='preferences')renderCur();ratesOnOpen();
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
// A card purchase belongs to the card it names, or to the first card when it names none.
const cardOfX=x=>{const k=S.cardFor(x.acct);return k?k.name:'Credit card'};
const acctOf=x=>x.k==='spend'&&x.pm==='Credit card'?cardOfX(x):(x.acct||'');
function fillAcctFilter(){
 const sel=$('#afilter');const names=[...new Set([...S.accts.map(a=>a.name),...(S.cards.length?S.cards.map(c=>c.name):['Credit card'])])];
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
 $('#card').innerHTML=cardsTile();$('#card2').innerHTML=cardsPanel();
 const tot=S.accts.reduce((a,x)=>a+conv(x.bank||0,x.cur),0);
 $('#banks').innerHTML=`<div class="ph"><h2>Bank balances</h2><a href="#accounts">Details</a></div><p class="sub">Latest balance your bank showed</p>
  <div class="big"><b>${money(tot)}</b><span>across ${((n)=>n+(n===1?" account":" accounts"))(S.accts.filter(a=>a.bank!=null).length)}</span></div>`+
  S.accts.map(a=>`<div class="acct"><b>${esc(a.name)}</b><b class="r">${a.bank!=null?money(a.bank,a.cur):'-'}</b><small>${a.bankDate?'Per bank, '+esc(a.bankDate):'No balance entered'}</small><small class="r ${a.gap?'neg':''}">${a.gap>0?money(a.gap,a.cur)+' not logged yet':a.gap<0?money(-a.gap,a.cur)+' less than your logs':a.bank!=null?'Matches your logs':''}</small></div>`).join('');
 drawDaily(st);drawMonthly();
 const rec=[...st.sp,...st.inc].sort((a,b)=>b.date-a.date||b.row-a.row).slice(0,8);
 $('#recent').innerHTML=rec.length?txTable(rec):`<div class="empty">Nothing logged for ${esc(L)}${afilter?' in '+esc(afilter):''} yet. <a href="#add">Add an entry</a> or <a href="#statements">add a statement</a>.</div>`;
 renderTx();renderBudgets(st);renderAccounts();renderAddSide(st);
}
/* =========== credit cards =========== */
// What a card's balance means: owed, or money in credit when payments are more than the purchases logged.
const owedTxt=(n,cur)=>n<0?money(-n,cur)+' in credit':money(n,cur);
const dueTxt=d=>d?d.getDate()+' '+MONL[d.getMonth()]:'-';
function meter(used,label){
 const u=used==null?0:Math.max(0,used);
 return `<div class="meter" data-tip="${esc('Credit used '+pct(u)+'. Warning level 30%.')}"><i class="${u>.3?'over':''}" style="width:${Math.min(100,u*100)}%"></i><u style="left:30%"></u></div>
  <div class="mlab"><span>${label||pct(u)+' of limit used'}</span><span>30% warning level</span></div>`;
}
function cardsTile(){
 const C=S.cards;
 if(!C.length)return `<div class="ph"><h2>Credit cards</h2></div><div class="empty">No credit cards yet. <a href="#accounts">Add a card</a>, or add a card statement and it's set up for you.</div>`;
 if(C.length===1){const c=C[0];return `<div class="ph"><h2>${esc(c.name)}</h2><a href="#accounts">Details</a></div><p class="sub">Credit card${c.last4?' ending '+esc(c.last4):''}, as of today</p>
  <div class="big"><b class="${c.owed<0?'pos':''}">${esc(owedTxt(c.owed,c.cur))}</b><span>${c.owed<0?'paid ahead':'owed now'}</span></div>
  ${c.limit?meter(c.used):''}
  <div style="margin-top:10px">
  <div class="kv"><span>Available credit</span><b>${c.avail!=null?money(c.avail,c.cur):'-'}</b></div>
  <div class="kv"><span>Credit limit</span><b>${c.limit?money(c.limit,c.cur):'-'}</b></div>
  <div class="kv"><span>Next payment due</span><b>${esc(dueTxt(c.due))}</b></div></div>${c.owed<0?creditHint(c):''}`}
 const t=S.cardTot;
 return `<div class="ph"><h2>Credit cards</h2><a href="#accounts">Details</a></div><p class="sub">${C.length} cards, as of today</p>
  <div class="big"><b>${money(t.owed)}</b><span>owed across your cards</span></div>
  ${t.limit?meter(t.used,pct(t.used||0)+' of your total limit used'):''}
  <div style="margin-top:10px">${C.map(c=>`<div class="kv"><span>${esc(c.name)}${c.due&&c.owed>0?`<small style="display:block;color:var(--ink3)">Due ${esc(dueTxt(c.due))}</small>`:''}</span><b class="${c.owed<0?'pos':''}">${esc(owedTxt(c.owed,c.cur))}${c.used!=null?` <small style="color:var(--ink3);font-weight:500">${pct(Math.max(0,c.used))}</small>`:''}</b></div>`).join('')}</div>`;
}
function creditHint(c){
 return `<p class="small" style="margin-top:10px">Payments are more than the purchases logged${c.start?' since '+esc(fdatey(c.start)):''}. If a bill paid off what you owed before you started logging, set the card's balance date and the amount owed on it.</p>`;
}
function cardsPanel(){
 const C=S.cards;
 const head=`<div class="ph"><h2>Credit cards</h2><div class="tools" style="margin:0"><button class="btn" type="button" data-act="bill"${C.length?'':' disabled'}>Log a bill payment</button><button class="btn pri" type="button" data-act="card-add"${C.length>=8?' disabled':''}><svg><use href="#i-add"/></svg>Add card</button></div></div>`;
 if(!C.length)return head+`<div class="empty">No credit cards yet. Add a card here, or add a card statement and it's set up for you.</div>`;
 const one=c=>`<div class="cardrow" data-card="${esc(c.name)}"><div class="ph" style="margin-bottom:4px"><h3 style="margin:0">${esc(c.name)}</h3><div class="tools" style="margin:0"><button class="btn" type="button" data-card-edit="${esc(c.name)}">Edit</button><button class="btn" type="button" data-card-del="${esc(c.name)}" aria-label="Remove ${esc(c.name)}">Remove</button></div></div>
  <p class="sub">${esc(CUR[c.cur].name)}${c.last4?' · ending '+esc(c.last4):''}${c.start?' · counted from '+esc(fdatey(c.start)):''}</p>
  <div class="big"><b class="${c.owed<0?'pos':''}">${esc(owedTxt(c.owed,c.cur))}</b><span>${c.owed<0?'paid ahead':'owed now'}</span></div>
  ${c.limit?meter(c.used):''}
  <div class="kv"><span>Available credit</span><b>${c.avail!=null?money(c.avail,c.cur):'-'}</b></div>
  <div class="kv"><span>Credit limit</span><b>${c.limit?money(c.limit,c.cur):'-'}</b></div>
  <div class="kv"><span>Next payment due</span><b>${esc(dueTxt(c.due))}</b></div>${c.owed<0?creditHint(c):''}</div>`;
 const bills=S.bills.slice().sort((a,b)=>b.date-a.date);
 return head+C.map(one).join('<hr class="sep">')+(bills.length?`<h3>Bill payments</h3>`+bills.map(b=>`<div class="kv"><span>${esc(fdate(b.date))}${C.length>1?' to '+esc(b.card):''} from ${esc(b.from||'-')}</span><b>${money2(b.amt,b.cur)} <button class="del" type="button" data-del="bill:${b.row}" aria-label="Delete this bill payment"><svg><use href="#i-x"/></svg></button></b></div>`).join(''):`<p class="sub" style="margin-top:14px">No bill payments logged yet. Log them here so a card bill isn't counted as spending twice.</p>`);
}
function budRow(c){
 const r=c.budget?c.spent/c.budget:0,over=c.budget&&c.spent>c.budget;
 const v=over?`<span class="flag"><svg><use href="#i-alert"/></svg>Over by ${money(c.spent-c.budget)}</span>`:`<b>${money(c.spent)}</b> of ${money(c.budget)}`;
 return `<div class="brow" data-tip="${esc(c.name+': spent '+money2(c.spent)+(c.budget?' of '+money(c.budget)+' ('+pct(r)+')':''))}"><span class="nm">${esc(c.name)}</span><div class="track"><div class="fill ${over?'over':r>.85?'near':''}" style="width:${Math.min(100,r*100)}%"></div></div><span class="v">${v}</span></div>`;
}
function txTable(list,full){
 return `<table class="tbl stk"><thead><tr><th>Date</th><th>Description</th><th>Category</th>${full?'<th>Paid by</th>':''}<th>Account</th><th class="num">Amount</th></tr></thead><tbody>`+
 list.map(x=>{const cls=x.k==='income'?'amt-in':x.k==='inv'?'amt-inv':'amt-out';const sign=x.k==='income'?'+':x.k==='inv'?'':'-';
  return `<tr><td data-l="Date">${esc(fdate(x.date))}</td><td class="desc" data-l="Description">${esc(x.k==='income'?(x.notes||x.desc):x.desc)}${x.k!=='income'&&x.notes?`<small>${esc(x.notes)}</small>`:''}</td><td data-l="Category"><span class="tag">${esc(x.k==='income'?'Income: '+x.cat:x.k==='inv'?'Investment':x.cat)}</span></td>${full?`<td data-l="Paid by">${esc(x.pm||'-')}</td>`:''}<td data-l="Account">${esc(acctOf(x)||'-')}</td><td class="num ${cls}" data-l="Amount">${sign}${esc(money2(x.amt0,x.cur))}${full&&x.row?` <button class="del" type="button" data-edit="${x.k}:${x.row}" aria-label="Change this entry" title="Change"><svg><use href="#i-edit"/></svg></button><button class="del" type="button" data-del="${x.k}:${x.row}" aria-label="Delete this entry" title="Delete"><svg><use href="#i-x"/></svg></button>`:''}</td></tr>`}).join('')+'</tbody></table>';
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
 S.accts.map(a=>`<tr><td data-l="Account"><b>${esc(a.name)}</b><small style="display:block;color:var(--ink3);font-size:12.5px">${esc(CUR[a.cur].name)}${a.bankDate?' · bank balance on '+esc(a.bankDate):''}</small></td><td class="num" data-l="Opening">${a.open!=null?money(a.open,a.cur):'-'}</td><td class="num" data-l="Income in">${money(a.inc,a.cur)}</td><td class="num" data-l="Spent">${money(a.out,a.cur)}</td><td class="num" data-l="Invested">${money(a.inv,a.cur)}</td><td class="num" data-l="Expected">${a.expected!=null?money(a.expected,a.cur):'-'}</td><td class="num" data-l="Per bank"><b>${a.bank!=null?money(a.bank,a.cur):'-'}</b></td><td class="num ${a.gap?'neg':''}" data-l="Gap">${a.gap!=null?money(a.gap,a.cur):'-'}</td></tr>`).join('')+'</tbody></table>':'<div class="empty">No bank accounts yet. Add a statement and its account is set up for you, or use Add account.</div>';
 $('#moves').innerHTML=S.moves.length?`<table class="tbl stk"><thead><tr><th>Date</th><th>From</th><th>To</th><th class="num">Amount</th></tr></thead><tbody>`+S.moves.map(m=>`<tr><td data-l="Date">${esc(fdate(m.date))}</td><td data-l="From">${esc(m.from)}</td><td data-l="To">${esc(m.to)}</td><td class="num" data-l="Amount">${money2(m.amt,m.cur)} <button class="del" type="button" data-del="move:${m.row}" aria-label="Delete this transfer"><svg><use href="#i-x"/></svg></button></td></tr>`).join('')+'</tbody></table>':'<div class="empty">No transfers logged.</div>';
}
function renderAddSide(st){
 const rows=[['Spent',money(st.spend)],['Income',money(st.income)],['Saved',money(st.save)]];
 const lim=S.cats.find(c=>c.name===$('#cat').value);
 let extra='';
 if(etype==='spend'&&lim){const sp=st.byCat[lim.name]||0;extra=`<h3>${esc(lim.name)}</h3><p class="sub">${lim.budget?esc(money(Math.max(0,lim.budget-sp)))+' left of '+esc(money(lim.budget))+' this month':'No monthly limit set'}</p>${lim.budget?budRow({...lim,spent:sp}):''}`}
 const rec=[...st.sp,...st.inc].sort((a,b)=>b.date-a.date||b.row-a.row).slice(0,4);
 $('#addside-h').textContent=mlabel(month)+' so far';
 $('#addside').innerHTML=rows.map(([a,b])=>`<div class="kv"><span>${a}</span><b>${b}</b></div>`).join('')+extra+(rec.length?`<h3>Last entries</h3>`+rec.map(x=>`<div class="kv"><span>${esc(fdate(x.date))} · ${esc(x.k==='income'?(x.notes||x.desc):x.desc)}</span><b class="${x.k==='income'?'amt-in':''}">${x.k==='income'?'+':'-'}${esc(money2(x.amt0,x.cur))}</b></div>`).join(''):'');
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
 acctSel(av);
 $('#ecur').innerHTML=CODES.map(c=>`<option value="${c}">${c}</option>`).join('');autoCur();
 if(!$('#date').value)$('#date').value=iso(today());
 $('#chips').innerHTML=QUICK.filter(q=>S.cats.some(c=>c.name===q)).map(q=>`<button type="button" class="chip" data-c="${esc(q)}" aria-pressed="${q===$('#cat').value}">${esc(q.replace(' and delivery','').replace(' and fuel',''))}</button>`).join('');
 fillFilters();syncForm();
}
$('#chips').addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b)return;$('#cat').value=b.dataset.c;syncForm()});
// The entry's currency follows the card or the account it is paid from; it can still be changed.
function autoCur(){if(!S)return;const card=etype==='spend'&&$('#pm').value==='Credit card';const k=card&&S.cardFor($('#acct').value);const a=S.accts.find(x=>x.name===$('#acct').value);$('#ecur').value=k?k.cur:a?a.cur:MC}
// The account list follows the payment method: a card purchase picks one of your cards.
function acctSel(want){
 const card=etype==='spend'&&$('#pm').value==='Credit card',sel=$('#acct'),was=want!=null?want:sel.value;
 const list=card?S.cards.map(c=>c.name):S.accts.map(a=>a.name);
 sel.innerHTML=list.length?opts(list,list.includes(was)?was:list[0]):`<option value="">${card?'No cards yet':'No accounts yet'}</option>`;
}
function syncForm(){
 const sp=etype==='spend',inv=etype==='inv';
 $$('#form .seg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===etype));
 $('#f-cat').hidden=!sp;$('#f-pm').hidden=!sp;$('#quick').hidden=!sp;$('#f-src').hidden=sp||inv;$('#f-type').hidden=!inv;
 $('#desc').placeholder=sp?'Swiggy dinner, petrol, movie tickets':inv?'Index fund SIP, fixed deposit':'December salary, freelance invoice';
 $('label[for=desc]').textContent=sp?'What was it for':inv?'Investment':'Details (optional)';
 const card=sp&&$('#pm').value==='Credit card';
 acctSel();$('#acct').disabled=false;$('#acct-l').textContent=card?'Card':(sp||inv?'Paid from':'Paid into');
 $('#savehint').textContent=sp?'Saved as spending':inv?'Saved as an investment, so it counts as savings':'Saved as income';
 $$('.chip').forEach(c=>c.setAttribute('aria-pressed',c.dataset.c===$('#cat').value));
 if(S)renderAddSide(stats(month));
}
$$('#form .seg button').forEach(b=>b.onclick=()=>{etype=b.dataset.t;syncForm()});
['#pm','#cat'].forEach(s=>$(s).addEventListener('change',syncForm));
['#pm','#acct'].forEach(s=>$(s).addEventListener('change',autoCur));
$$('#form .seg button').forEach(b=>b.addEventListener('click',autoCur));
$('#amt').addEventListener('input',()=>{$('#amt').removeAttribute('aria-invalid');$('#amt-err').textContent=''});
$('#form').addEventListener('reset',()=>setTimeout(()=>{$('#date').value=iso(today());if(S)fillForm()},0));
let saving=false;
function saveErr(err){return 'Not saved. '+connMsg(err)}
$('#form').addEventListener('submit',async e=>{
 e.preventDefault();if(saving)return;
 const amt=parseFloat($('#amt').value.replace(/[^\d.]/g,''));
 if(!(amt>0)){$('#amt').setAttribute('aria-invalid','true');$('#amt-err').textContent='Type an amount above zero.';$('#amt').focus();return}
 const d=pdate($('#date').value)||today(),sp=etype==='spend',inv=etype==='inv';
 if((sp||inv)&&!$('#desc').value.trim()){$('#desc').focus();toast('Add a short description so you can find it later.');return}
 if(!S){toast('Your tracker is not open, so nothing was saved.');return}
 const amount=Math.round(amt*100)/100,acct=$('#acct').value,ecur=curOf($('#ecur').value);
 const row=sp?[serial(d),cell($('#desc').value.trim())||'Expense',cell($('#cat').value),amount,cell($('#pm').value),cell($('#notes').value.trim()),cell(acct),ecur]
          :inv?[serial(d),cell($('#desc').value.trim())||'Investment',cell($('#itype').value),amount,cell($('#notes').value.trim()),cell(acct),ecur]
            :[serial(d),cell($('#src').value),amount,cell([$('#desc').value.trim(),$('#notes').value.trim()].filter(Boolean).join('. ')),cell(acct),ecur];
 saving=true;const btn=$('#save');btn.disabled=true;btn.textContent='Saving…';
 try{
  await call(SRV,'append_values',{range:sp?'Spending!A1:H1':inv?'Investments!A1:G1':'Income!A1:F1',values:[row]});
  toast(`Saved ${money2(amount,ecur)} as ${sp?'spending':inv?'an investment':'income'}.`);
  $('#amt').value='';$('#desc').value='';$('#notes').value='';
  month=mkey(d);
  await load();
 }catch(err){toast(saveErr(err))}
 finally{saving=false;btn.disabled=false;btn.textContent='Save entry'}
});
function toast(t){const el=$('#toast');el.textContent=t;el.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>el.classList.remove('on'),4800)}

/* =========== editing limits, accounts, card and transfers =========== */
const amtIn=(id,v)=>`<input id="${id}" class="inp" inputmode="decimal" autocomplete="off" value="${v==null||v===''?'':esc(String(v))}">`;
const parseAmt=v=>{v=String(v||'').replace(/[,₹$€\s]|AED/gi,'');if(!v)return '';const n=parseFloat(v);return isFinite(n)?Math.round(n*100)/100:NaN};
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
 },'Limits are in your main currency, '+CUR[MC].name+'. Leave a limit empty for no limit.');
};
$('#e-acct').onclick=()=>{
 if(!S)return;
 const rows=[0,1,2,3,4].map(i=>{const a=S.accts[i]||{};const od=pdate(a.openDate),bd=pdate(a.bankDate);
  return `<fieldset class="arow"><legend>Account ${i+1}</legend><div class="f"><label for="an${i}">Name</label><input id="an${i}" class="inp" maxlength="40" autocomplete="off" value="${esc(a.name||'')}" placeholder="${i?'':'Main savings'}"></div>
  <div class="f"><label for="ac${i}">Currency</label><select id="ac${i}" class="inp">${curOpts(a.cur||MC)}</select></div>
  <div class="f"><label for="ao${i}">Opening balance</label>${amtIn('ao'+i,a.open)}</div><div class="f"><label for="ad${i}">Opening date</label><input id="ad${i}" type="date" class="inp" value="${od?iso(od):''}"></div>
  <div class="f"><label for="ab${i}">Balance your bank shows</label>${amtIn('ab'+i,a.bank)}</div><div class="f"><label for="abd${i}">On date</label><input id="abd${i}" type="date" class="inp" value="${bd?iso(bd):''}"></div></fieldset>`}).join('');
 formDlg('Your bank accounts',rows,'Save accounts',async()=>{
  const left=[],right=[],curs=[],seen=new Set();
  for(let i=0;i<5;i++){
   const n=cell($('#an'+i).value.trim());const o=parseAmt($('#ao'+i).value),b=parseAmt($('#ab'+i).value);
   if(!n){if(o!==''||b!=='')bad('Give account '+(i+1)+' a name, or clear its amounts.');continue}
   if(seen.has(n.toLowerCase()))bad('Two accounts are called '+n+'.');seen.add(n.toLowerCase());
   if(Number.isNaN(o)||Number.isNaN(b))bad('Check the amounts for '+n+'.');
   left.push([n,o,$('#ad'+i).value||'']);right.push([b,$('#abd'+i).value||'']);curs.push([curOf($('#ac'+i).value)]);
  }
  while(left.length<5){left.push(['','','']);right.push(['','']);curs.push([''])}
  const before=S.accts.map(a=>a.name),gone=before.filter(n=>!left.some(r=>r[0]===n));
  if(gone.length){const ok=await ask({title:'Rename or remove accounts?',body:`Entries already logged against ${gone.join(', ')} keep that name, so they won't count toward any account until you change them.`,ok:'Save anyway'});if(!ok)return false}
  await call(SRV,'update_values',{range:'Accounts!A5:C9',values:left});
  await call(SRV,'update_values',{range:'Accounts!K5:L9',values:right});
  await call(SRV,'update_values',{range:'Accounts!N5:N9',values:curs});
  return 'Accounts saved.';
 },'Up to five accounts. The bank balance is optional and shows any money you haven\'t logged.');
};
$('#a-add').onclick=()=>{
 if(!S)return;
 if(S.accts.length>=5){toast('You have 5 accounts, the most the tracker holds. Use Edit accounts to rename or remove one.');return}
 const body=`<div class="f"><label for="qn">Name</label><input id="qn" class="inp" maxlength="40" autocomplete="off" placeholder="For example, Main savings"></div>
 <div class="f"><label for="qc">Currency</label><select id="qc" class="inp">${curOpts(MC)}</select></div>
 <div class="f"><label for="qb">Balance today (optional)</label>${amtIn('qb','')}</div>`;
 formDlg('Add a bank account',body,'Add account',async()=>{
  const n=cell($('#qn').value.trim()).slice(0,40),b=parseAmt($('#qb').value);
  if(!n)bad('Give the account a name.');
  if(acctTaken(n))bad('You already have an account called '+n+'.');
  if(Number.isNaN(b))bad('Check the balance.');
  const row=(S.acctHead>=0?S.acctHead:3)+2+S.accts.length,d=iso(today());
  await call(SRV,'update_values',{range:`Accounts!A${row}:C${row}`,values:[[n,b===''?'':b,b===''?'':d]]});
  if(b!=='')await call(SRV,'update_values',{range:`Accounts!K${row}:L${row}`,values:[[b,d]]});
  await call(SRV,'update_values',{range:`Accounts!N${row}:N${row}`,values:[[curOf($('#qc').value)]]});
  return n+' added.';
 },'Or add a statement on the Statements page, and its account is set up for you.');
 setTimeout(()=>{const i=$('#qn');if(i)i.focus()},60);
};
const cardTaken=(n,except)=>S.cards.some(c=>c.name!==except&&c.name.toLowerCase()===n.toLowerCase());
const dayOk=v=>{v=String(v).trim();if(!v)return '';const n=+v;if(!Number.isInteger(n)||n<1||n>31)bad('Days are numbers from 1 to 31.');return n};
// Add a card, or change one. The balance date says from when purchases and bill payments count:
// what you owed on that date, plus purchases after it, minus payments after it.
function cardDlg(name){
 if(!S)return;const c=name?S.cards.find(x=>x.name===name):null;
 if(name&&!c)return;
 if(!c&&S.cards.length>=8){toast('You have 8 cards, the most the tracker holds. Remove one first.');return}
 const body=`<div class="f"><label for="cn">Card name</label><input id="cn" class="inp" maxlength="40" autocomplete="off" value="${esc(c?c.name:'')}" placeholder="For example, HDFC Millennia"></div>
 <div class="f"><label for="ccur">Card currency</label><select id="ccur" class="inp">${curOpts(c?c.cur:MC)}</select></div>
 <div class="f"><label for="cl">Credit limit</label>${amtIn('cl',c&&c.limit||'')}</div>
 <div class="f"><label for="c4">Last 4 digits (optional)</label><input id="c4" class="inp" inputmode="numeric" maxlength="4" autocomplete="off" value="${esc(c?c.last4:'')}"></div>
 <div class="f"><label for="cs">Statement day (1 to 31)</label><input id="cs" class="inp" inputmode="numeric" value="${esc(c?c.stmt:'')}"></div>
 <div class="f"><label for="cd">Payment due day (1 to 31)</label><input id="cd" class="inp" inputmode="numeric" value="${esc(c?c.dueDay:'')}"></div>
 <div class="f"><label for="cbd">Balance date (optional)</label><input id="cbd" type="date" class="inp" value="${c&&c.start?iso(c.start):''}"></div>
 <div class="f"><label for="cb">Owed on that date</label>${amtIn('cb',c&&c.before!==''?c.before:'')}</div>`;
 formDlg(c?'Change '+c.name:'Add a credit card',body,c?'Save card':'Add card',async()=>{
  const nm=cell($('#cn').value.trim()).slice(0,40);
  if(!nm)bad('Give the card a name.');
  if(cardTaken(nm,c&&c.name))bad('You already have a card called '+nm+'.');
  if(S.accts.some(a=>a.name.toLowerCase()===nm.toLowerCase()))bad(nm+' is the name of one of your bank accounts. Pick another name.');
  const l=parseAmt($('#cl').value),b=parseAmt($('#cb').value);if(Number.isNaN(l)||Number.isNaN(b))bad('Check the amounts.');
  if(l!==''&&l<0)bad('The credit limit can\'t be below zero.');
  const l4=$('#c4').value.trim();if(l4&&!/^\d{4}$/.test(l4))bad('The last 4 digits are 4 numbers, or leave them empty.');
  const sd=dayOk($('#cs').value),dd=dayOk($('#cd').value),bd=$('#cbd').value;
  if(bd&&b==='')bad('Type what you owed on the balance date, or clear the date.');
  if(c&&nm!==c.name)await call(SRV,'rename_card',{from:c.name,to:nm});
  const row=c?c.row:5+S.cards.length;
  await call(SRV,'update_values',{range:`'Credit card'!A${row}:H${row}`,values:[[nm,l,sd,dd,b,bd||'',curOf($('#ccur').value),l4]]});
  return c?'Card saved.':nm+' added.';
 },'Set a balance date if you paid a bill for spending from before you started logging. Only purchases and payments after that date then count.');
 if(!c)setTimeout(()=>{const i=$('#cn');if(i)i.focus()},60);
}
async function removeCard(name){
 const c=S.cards.find(x=>x.name===name);if(!c)return;
 const n=S.spend.filter(x=>x.pm==='Credit card'&&cardOfX(x)===name).length,nb=c.bills.length;
 const other=S.cards.find(x=>x!==c);
 const what=[n?n+' purchase'+(n===1?'':'s'):'',nb?nb+' bill payment'+(nb===1?'':'s'):''].filter(Boolean).join(' and ');
 const ok=await ask({title:'Remove '+name+'?',body:what?`Its ${what} stay in your tracker${other?` and count toward ${other.name} until you change them`:', and still count as spending'}.`:'It has no purchases or bill payments logged.',ok:'Remove card',danger:true});
 if(!ok)return;
 try{await call(SRV,'remove_card',{name});toast(name+' removed.');await load()}catch(e){toast(connMsg(e))}
}
function billDlg(){
 if(!S)return;if(!S.cards.length){toast('Add a card first.');return}
 const accs=S.accts.map(a=>a.name),k0=S.cards[0];
 const body=`${S.cards.length>1?`<div class="f"><label for="bc">Card</label><select id="bc" class="inp">${opts(S.cards.map(c=>c.name),k0.name)}</select></div>`:''}
 <div class="f"><label for="bd">Date paid</label><input id="bd" type="date" class="inp" value="${iso(today())}"></div>
 <div class="f"><label for="ba" id="ba-l">Amount paid, in ${esc(CUR[k0.cur].name)}s</label>${amtIn('ba','')}</div>
 <div class="f"><label for="bf">Paid from</label><select id="bf" class="inp">${accs.length?opts(accs,accs[0]):'<option value="">No accounts yet</option>'}</select></div>
 <div class="f"><label for="bn">Notes (optional)</label><input id="bn" class="inp" maxlength="120" autocomplete="off"></div>`;
 formDlg('Log a card bill payment',body,'Save payment',async()=>{
  const a=parseAmt($('#ba').value),d=pdate($('#bd').value);if(!(a>0))bad('Type an amount above zero.');if(!d)bad('Pick the date.');
  const f=cell($('#bf').value),k=$('#bc')?$('#bc').value:k0.name;
  await call(SRV,'append_values',{range:"'Credit card'!A16:F16",values:[[serial(d),a,f,cell($('#bn').value.trim()),f,cell(k)]]});
  return 'Bill payment saved.';
 },'Card purchases go in as spending with Credit card as the payment method, so a bill payment isn\'t counted twice.');
 const bc=$('#bc');if(bc)bc.onchange=()=>{const k=S.cards.find(c=>c.name===bc.value);if(k)$('#ba-l').textContent=`Amount paid, in ${CUR[k.cur].name}s`};
}
$('#e-move').onclick=()=>{
 if(!S)return;const accs=S.accts.map(a=>a.name);
 if(accs.length<2){toast('Add at least two bank accounts first, under Edit accounts.');return}
 const body=`<div class="f"><label for="md">Date</label><input id="md" type="date" class="inp" value="${iso(today())}"></div>
 <div class="f"><label for="mf">From</label><select id="mf" class="inp">${opts(accs,accs[0])}</select></div>
 <div class="f"><label for="mt">To</label><select id="mt" class="inp">${opts(accs,accs[1])}</select></div>
 <div class="f"><label for="ma">Amount, in the From account's currency</label>${amtIn('ma','')}</div>
 <div class="f"><label for="mn">Notes (optional)</label><input id="mn" class="inp" maxlength="120" autocomplete="off"></div>`;
 formDlg('Log a transfer',body,'Save transfer',async()=>{
  const a=parseAmt($('#ma').value),d=pdate($('#md').value);if(!(a>0))bad('Type an amount above zero.');if(!d)bad('Pick the date.');
  if($('#mf').value===$('#mt').value)bad('Pick two different accounts.');
  await call(SRV,'append_values',{range:'Accounts!A13:E13',values:[[serial(d),cell($('#mf').value),cell($('#mt').value),a,cell($('#mn').value.trim())]]});
  return 'Transfer saved.';
 });
};
document.addEventListener('click',e=>{
 const t=e.target.closest&&e.target.closest('[data-act],[data-card-edit],[data-card-del]');if(!t||!S)return;
 if(t.dataset.cardEdit!=null)return cardDlg(t.dataset.cardEdit);
 if(t.dataset.cardDel!=null)return removeCard(t.dataset.cardDel);
 if(t.dataset.act==='card-add')cardDlg();if(t.dataset.act==='bill')billDlg()});
// Change an entry in place: the same row is rewritten, so its place in the log stays.
document.addEventListener('click',e=>{
 const b=e.target.closest&&e.target.closest('[data-edit]');if(!b||!S)return;
 const [kind,row]=b.dataset.edit.split(':');const n=+row;
 const pick={spend:['Spending',S.spend],income:['Income',S.income],inv:['Investments',S.invest]}[kind];
 if(!pick)return;const x=pick[1].find(y=>y.row===n);if(!x)return;
 const accs=S.accts.map(a=>a.name),cn=kind==='spend'?S.cards.map(c=>c.name):[],sel0=kind==='spend'&&x.pm==='Credit card'?cardOfX(x):x.acct;
 const acctSel=`<select id="xa" class="inp"><option value="">No account</option>${accs.length?`<optgroup label="Bank accounts">${accs.map(a=>`<option${a===sel0?' selected':''}>${esc(a)}</option>`).join('')}</optgroup>`:''}${cn.length?`<optgroup label="Credit cards">${cn.map(a=>`<option${a===sel0?' selected':''}>${esc(a)}</option>`).join('')}</optgroup>`:''}</select>`;
 const list=kind==='spend'?S.cats.map(c=>c.name):kind==='income'?(S.srcs.length?S.srcs:['Salary','Other']):(S.itypes.length?S.itypes:['SIP','Mutual fund','Other']);
 const lab=kind==='spend'?'Category':kind==='income'?'Source':'Type';
 const curv=kind==='income'?x.cat:x.cat;
 const body=`<div class="f"><label for="xd">Date</label><input id="xd" type="date" class="inp" value="${x.date?iso(x.date):''}"></div>
 <div class="f"><label for="xs">${kind==='income'?'Description':'What for'}</label><input id="xs" class="inp" maxlength="120" autocomplete="off" value="${esc(kind==='income'?x.notes:x.desc)}"></div>
 <div class="f"><label for="xc">${lab}</label><select id="xc" class="inp">${opts(list.includes(curv)?list:[curv,...list].filter(Boolean),curv)}</select></div>
 <div class="f"><label for="xm">Amount</label><div class="amount"><select id="xu" aria-label="Currency">${CODES.map(c=>`<option value="${c}"${c===x.cur?' selected':''}>${c}</option>`).join('')}</select>${amtIn('xm',x.amt0)}</div></div>
 ${kind==='spend'?`<div class="f"><label for="xp">Paid by</label><select id="xp" class="inp">${opts(S.pms.length?S.pms:['UPI'],x.pm)}</select></div>`:''}
 <div class="f"><label for="xa">${kind==='spend'?'Account or card':'Account'}</label>${acctSel}</div>
 ${kind!=='income'?`<div class="f"><label for="xn">Notes</label><input id="xn" class="inp" maxlength="120" autocomplete="off" value="${esc(x.notes)}"></div>`:''}`;
 formDlg('Change this entry',body,'Save changes',async()=>{
  const d=pdate($('#xd').value),amt=parseAmt($('#xm').value),t=cell($('#xs').value.trim()),c=cell($('#xc').value),a=cell($('#xa').value),u=curOf($('#xu').value);
  if(!d)bad('Pick the date.');if(!(amt>0))bad('Type an amount above zero.');
  if(kind!=='income'&&!t)bad('Say what it was for.');
  const r=n;let range,vals;
  if(kind==='spend'){const pm=cell($('#xp').value);if(S.cards.some(k=>k.name===a)&&pm!=='Credit card')bad(a+' is a credit card, so pick Credit card under Paid by.');if(pm==='Credit card'&&S.accts.some(k=>k.name===a))bad('Pick the card this was paid with, not a bank account.');range=`Spending!A${r}:H${r}`;vals=[serial(d),t,c,amt,pm,cell($('#xn').value.trim()),a,u]}
  else if(kind==='income'){range=`Income!A${r}:F${r}`;vals=[serial(d),c,amt,t,a,u]}
  else {range=`Investments!A${r}:G${r}`;vals=[serial(d),t,c,amt,cell($('#xn').value.trim()),a,u]}
  await call(SRV,'update_values',{range,values:[vals]});
  return 'Entry changed.';
 });
});
// Delete buttons on entries, bill payments and transfers.
document.addEventListener('click',async e=>{
 const b=e.target.closest&&e.target.closest('[data-del]');if(!b||!S)return;
 const [kind,row]=b.dataset.del.split(':');const n=+row;
 const pick={spend:['Spending',S.spend],income:['Income',S.income],inv:['Investments',S.invest],bill:['Credit card',S.bills],move:['Accounts',S.moves]}[kind];
 if(!pick)return;const x=pick[1].find(y=>y.row===n);if(!x)return;
 const what=kind==='bill'?'this bill payment':kind==='move'?'this transfer':'this entry';
 const ok=await ask({title:'Delete '+what+'?',body:`${fdatey(x.date)}, ${money2(x.amt0!=null?x.amt0:x.amt,x.cur||MC)}${x.desc&&kind!=='income'?', '+x.desc:''}. This can't be undone.`,ok:'Delete',danger:true});
 if(!ok)return;
 try{await call(SRV,'delete_row',{tab:pick[0],row:n,values:x.raw});toast('Deleted.');await load()}catch(err){toast(connMsg(err))}
});
/* =========== statements =========== */
let imp=null,stmt=null;
function fillStatementAcct(){renderHist()}
function renderHist(){
 const h=(sess&&sess.vault.imports)||[];
 $('#shist').innerHTML=h.length?h.map((x,i)=>({x,i})).reverse().slice(0,8).map(({x,i})=>`<div class="kv"><span>${esc(x.acct)} · ${esc(x.from?fdate(new Date(x.from))+' to '+fdate(new Date(x.to)):'')}<small style="display:block;color:var(--ink3)">Added ${esc(fdatey(new Date(x.at)))} · ${x.spend} out, ${x.income} in</small></span><button type="button" class="btn" style="min-height:34px;padding:0 12px" data-undo="${i}">Undo</button></div>`).join(''):'<p class="small">No statements added yet.</p>';
}
// Takes a statement's entries back out. Statements added from 1.5.1 on are found by their id;
// older ones by the note they left and their dates.
const impSpec=x=>x.id?{id:x.id}:{acct:x.acct,from:x.from,to:x.to,card:!!x.card||x.acct==='Credit card'};
$('#shist').addEventListener('click',async e=>{
 const b=e.target.closest('[data-undo]');if(!b||!sess)return;
 const list=sess.vault.imports,x=list[+b.dataset.undo];if(!x)return;
 const spec=impSpec(x);let pv;
 try{pv=await call(SRV,'preview_import',spec)}catch(err){toast(connMsg(err));return}
 const drop=()=>{const i=list.indexOf(x);if(i>=0)list.splice(i,1);saveVault().catch(()=>{});renderHist()};
 if(!pv.total){
  if(await ask({title:'Nothing left to take out',body:`The entries from this ${x.acct} statement aren't in your tracker any more. Remove it from this list?`,ok:'Remove from list'}))drop();
  return}
 const c=pv.count||{},bits=[['Spending','spending'],['Income','income'],['Investments','investment'],['Credit card','card bill'],['Accounts','move']].filter(([t])=>c[t]).map(([t,w])=>`${c[t]} ${w}${c[t]===1||w==='spending'||w==='income'?'':'s'}`);
 const legacy=!x.id&&!spec.card?` This statement was added before Finance Tracker marked each entry, so any income on ${x.acct} between ${fdate(new Date(x.from))} and ${fdate(new Date(x.to))} goes too, including income you typed in yourself. You can add that back after.`:'';
 const ok=await ask({title:`Take out ${pv.total} ${pv.total===1?'entry':'entries'} from this statement?`,body:`${bits.join(', ')}.${legacy} You can add the statement again afterwards.`,ok:'Take them out',danger:true});
 if(!ok)return;
 try{const r=await call(SRV,'undo_import',spec);drop();toast(`Took out ${r.removed} ${r.removed===1?'entry':'entries'}.`);await load()}catch(err){toast(connMsg(err))}
});
const drop=$('#drop');
['dragenter','dragover'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.add('on')}));
['dragleave','drop'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.remove('on')}));
drop.addEventListener('drop',e=>{const f=e.dataTransfer.files&&e.dataTransfer.files[0];if(f)readFile(f)});
drop.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('#sfile').click()}});
drop.tabIndex=0;
$('#sfile').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(f)readFile(f)});
function sstat(html){$('#sstatus').innerHTML=html?`<div class="note">${html}</div>`:''}
// A problem with a statement is shown beside the file picker and as a pop-up, so it can't be missed.
function sfail(msg){sstat(`<svg><use href="#i-alert"/></svg><div>${esc(msg)}</div>`);$('#sstatus').scrollIntoView({behavior:RM?'auto':'smooth',block:'nearest'});toast(msg)}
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
 const bal=find(/balance/,/opening|closing|available/);
 if(date<0||(dr<0&&cr<0&&amt<0))return null;
 return {date,type,dr,cr,amt,desc,bal};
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
  const bv=cols.bal>=0?r[cols.bal]:'',bal=bv===''||bv==null||Number.isNaN(amtOf(bv))?null:amtOf(bv);
  out.push({date:d,desc,amt:Math.round(amt*100)/100,dir,bal});
 }
 return out;
}
const DATE_RE=/^(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}|\d{1,2}[ \-](?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[ \-,']*\d{2,4})(?!\d)/i;
const DATE_ANY=/\b(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}|\d{1,2}[ \-](?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[ \-,']*\d{2,4})(?!\d)/gi;
const AMT_RE=/(?<![\d.,])((?:\d{1,3}(?:,\d{2,3})+|\d+)\.\d{2})(?![\d])(\s*(?:cr|dr)\b)?/gi;
// A short line that some banks print before each entry, such as "WDL TFR" (money out) or "DEP TFR" (money in).
const PREFIX_RE=/^(?:[A-Z]{2,6}\s+)?(WDL|DEP)((?:\s+[A-Z][A-Za-z0-9:.\/-]{0,14}){0,4})$/;
const PAGE_RE=/\bpage\s*(?:no\.?\s*)?(?:\d|of\b)|^page no/i;
// The summary some banks print: a line of headings (opening balance, number of debits and credits,
// total debits and credits, closing balance) with the figures on the next line.
const SUM_KEYS=[['open',/brought forward|opening bal/i],['drCount',/dr\.? count|debit count|no\.? of debits/i],['crCount',/cr\.? count|credit count|no\.? of credits/i],['debits',/(?:total )?debits(?! count)|withdrawals/i],['credits',/(?:total )?credits(?! count)|deposits/i],['close',/closing bal/i]];
function sumHead(line){
 if(!/(dr\.?|debit) count|debits.*credits/i.test(line)||DATE_RE.test(line))return null;
 const found=SUM_KEYS.map(([k,re])=>{const m=line.match(re);return m?{k,i:m.index}:null}).filter(Boolean);
 return found.length>=4?found.sort((a,b)=>a.i-b.i).map(x=>x.k):null;
}
function sumVals(keys,line){
 const t=line.trim().split(/\s+/).filter(x=>/^[\d,]+(?:\.\d+)?(?:cr|dr)?$/i.test(x));
 if(t.length!==keys.length)return null;
 const out={};keys.forEach((k,i)=>{out[k]=num(t[i].replace(/(cr|dr)$/i,''))});return out;
}
function linesTx(lines){
 const out=[];let prevBal=null,last=null,pre=null,sumKeys=null;
 for(const raw of lines){
  const line=raw.replace(/\s+/g,' ').trim();if(!line)continue;
  if(sumKeys){const v=sumVals(sumKeys,line);sumKeys=null;if(v){out.summary=v;if(prevBal==null&&v.open!=null&&!out.length)prevBal=v.open;last=null;continue}}
  const sk=sumHead(line);if(sk){sumKeys=sk;last=null;continue}
  if(/opening balance|balance b\/?f|brought forward/i.test(line)){const a=[...line.matchAll(AMT_RE)];if(a.length)prevBal=num(a[a.length-1][1]);last=null;continue}
  const m=line.match(DATE_RE);
  if(!m){
   const pm=line.match(PREFIX_RE);if(pm){pre={dir:pm[1]==='WDL'?'out':'in',text:pm[2].replace(/^\s*(TFR|CLG)\b/,'').trim()};continue}
   if(last&&!AMT_RE.test(line)&&line.length<90&&!PAGE_RE.test(line)&&!/statement|balance|total/i.test(line)&&last.desc.length<140)last.desc+=' '+line;AMT_RE.lastIndex=0;continue}
  const d=pAny(m[1]);if(!d){last=null;pre=null;continue}
  let rest=line.slice(m[0].length).replace(DATE_ANY,' ');
  const am=[...rest.matchAll(AMT_RE)];
  if(!am.length){last=null;pre=null;continue}
  const head=rest.slice(0,am[0].index),desc=head.replace(/(\s*-)+\s*$/,'').trim();
  let amt,bal=null,mark,gap='';
  if(am.length>=2){const t=am[am.length-2],b=am[am.length-1];amt=num(t[1]);mark=(t[2]||'').trim().toLowerCase();bal=num(b[1]);gap=rest.slice(t.index+t[0].length,b.index)}
  else{amt=num(am[0][1]);mark=(am[0][2]||'').trim().toLowerCase()}
  let dir=null;
  if(bal!=null&&prevBal!=null){if(Math.abs(prevBal-amt-bal)<0.02)dir='out';else if(Math.abs(prevBal+amt-bal)<0.02)dir='in'}
  if(!dir&&mark)dir=mark==='cr'?'in':'out';
  if(!dir&&pre)dir=pre.dir;
  // Columns left empty are printed as "-": "details - amount - balance" is money out,
  // "details - - amount balance" is money in.
  if(!dir&&bal!=null&&am.length===2){if(/-/.test(gap))dir='out';else if(/-\s*-\s*$/.test(head))dir='in'}
  if(!dir&&/^upi\/(dr|cr)\//i.test(desc))dir=/^upi\/cr/i.test(desc)?'in':'out';
  if(!dir)dir=/\b(cr|credit|deposit|salary|refund|interest|reversal|received)\b/i.test(desc)?'in':'out';
  if(bal!=null)prevBal=bal;
  const pre0=pre;pre=null;
  if(!(amt>0)||/opening|closing|total/i.test(desc)){last=null;continue}
  last={date:d,desc:desc+(pre0&&pre0.text?' '+pre0.text:''),amt,dir,bal};out.push(last);
 }
 return out;
}
// Checks what was read against the statement's own summary, where it prints one.
function recon(tx){
 const s=tx&&tx.summary;if(!s)return null;
 const o=tx.filter(t=>t.dir==='out'),i=tx.filter(t=>t.dir==='in');
 const so=o.reduce((a,t)=>a+t.amt,0),si=i.reduce((a,t)=>a+t.amt,0);
 const ok=(s.drCount==null||s.drCount===o.length)&&(s.crCount==null||s.crCount===i.length)&&(s.debits==null||Math.abs(s.debits-so)<1)&&(s.credits==null||Math.abs(s.credits-si)<1);
 return {ok,n:tx.length,want:(s.drCount||0)+(s.crCount||0),so,si,debits:s.debits,credits:s.credits};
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
 if(!S){sfail('Wait for your tracker to open, then choose the file again.');return}
 const ext=(file.name.split('.').pop()||'').toLowerCase();
 if(!['csv','txt','xls','xlsx','pdf'].includes(ext)){sfail("That file type isn't supported. Use a CSV, Excel or PDF statement.");return}
 if(file.size>20e6){sfail('That file is larger than 20 MB. Download a shorter period from your bank.');return}
 if(!file.size){sfail('That file is empty. Download the statement again from your bank.');return}
 sstat(`<span class="spin"></span><div>Reading <b>${esc(file.name)}</b>…</div>`);
 try{
  const s={name:file.name,tables:null,lines:null,head:''};
  if(ext==='csv'||ext==='txt')s.tables=[csvParse(await file.text())];
  else if(ext==='xls'){const x=oldXls(new Uint8Array(await file.arrayBuffer()));s.tables=[x.rows];s.head=x.head}
  else if(ext==='xlsx'){let r;try{r=await runParser({kind:'xlsx',buf:await file.arrayBuffer()},45000)}catch(e){throw {msg:parserMsg(e)}}s.tables=(r.sheets||[]).map(x=>x.rows)}
  else s.lines=await pdfText(file);
  s.det=detectStmt(s);
  s.kind=s.det.kind;
  s.to=s.kind==='card'?'':(matchAcct(s.det)||(S.accts.length>=5?S.accts[0].name:'__new'));
  s.newName=suggestName(s.det,'bank');s.newCur=s.det.curFound?s.det.cur:MC;
  s.cardName=suggestName(s.det,'card');s.cardCur=s.det.curFound?s.det.cur:MC;s.cardTo=null;
  stmt=s;applyStmt();
 }catch(e){
  if(e&&e.quiet){sstat('');return}
  if(!(e&&e.msg))console.error('statement read failed',e);
  sfail((e&&e.msg)||"This file couldn't be read. Try the CSV or Excel version from your bank's website.")}
}
// Some banks' ".xls" downloads are really a web page or plain text. Those are read here;
// a true old-style Excel file is not, and the person is asked to save it as .xlsx or CSV.
function oldXls(b){
 if(b[0]===0xD0&&b[1]===0xCF&&b[2]===0x11&&b[3]===0xE0)throw {msg:"This is an older Excel file (.xls) that Finance Tracker can't read. Open it in Excel, save it as .xlsx or CSV, then add that file."};
 if(b[0]===0x50&&b[1]===0x4B)throw {msg:'This file is really an .xlsx file. Rename it to end in .xlsx, then add it again.'};
 const z=b.subarray(0,400).filter(x=>x===0).length;
 const text=new TextDecoder(z>40?'utf-16le':'utf-8').decode(b);
 if(/<t(able|r)\b/i.test(text)){const rows=htmlRows(text);return {rows,head:rows.slice(0,25).map(r=>r.join(' ')).join('\n')}}
 const rows=csvParse(text);return {rows,head:''};
}
function htmlRows(h){
 const dec=s=>s.replace(/<br\s*\/?>/gi,' ').replace(/<[^>]*>/g,'').replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&quot;/gi,'"').replace(/&#(\d{1,6});/g,(m,n)=>String.fromCharCode(+n%65536)).replace(/\s+/g,' ').trim();
 h=h.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi,'');
 const rows=[];
 for(const tr of h.split(/<tr\b/i).slice(1)){const body=tr.split(/<\/tr\s*>/i)[0];rows.push([...body.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)(?=<t[dh]\b|<\/t[dh]\s*>|$)/gi)].map(m=>dec(m[1])));if(rows.length>=50000)break}
 return rows;
}
/* Working out the account from the statement. Only the bank's name, the kind of account, its
   currency, balances and at most the last 4 digits are taken; full numbers are never kept. */
const BANKS=[[/state bank of india|\bsbi\b/i,'SBI'],[/south indian bank/i,'South Indian Bank'],[/\bhdfc\b/i,'HDFC'],[/\bicici\b/i,'ICICI'],[/\baxis\b/i,'Axis'],[/\bkotak\b/i,'Kotak'],[/indusind/i,'IndusInd'],[/\byes bank\b/i,'Yes Bank'],[/\bidfc\b/i,'IDFC First'],[/bank of baroda/i,'Bank of Baroda'],[/punjab national|\bpnb\b/i,'PNB'],[/canara bank/i,'Canara'],[/union bank/i,'Union Bank'],[/federal bank/i,'Federal Bank'],[/\bau small finance|\bau bank\b/i,'AU Bank'],[/\brbl\b/i,'RBL'],[/bank of india/i,'Bank of India'],[/\bindian bank\b/i,'Indian Bank'],[/\bidbi\b/i,'IDBI'],[/standard chartered/i,'Standard Chartered'],[/\bhsbc\b/i,'HSBC'],[/\bcitibank\b|\bciti\b/i,'Citi'],[/american express|\bamex\b/i,'Amex'],[/\bdbs\b/i,'DBS'],[/emirates nbd|\benbd\b/i,'Emirates NBD'],[/\badcb\b|abu dhabi commercial/i,'ADCB'],[/first abu dhabi|\bfab\b/i,'FAB'],[/mashreq/i,'Mashreq'],[/dubai islamic/i,'Dubai Islamic'],[/rakbank/i,'RAKBANK'],[/bank of america/i,'Bank of America'],[/\bjpmorgan chase|\bchase bank\b/i,'Chase'],[/wells fargo/i,'Wells Fargo'],[/barclays/i,'Barclays'],[/revolut/i,'Revolut'],[/\bonecard\b/i,'OneCard'],[/airtel payments bank/i,'Airtel Payments Bank'],[/paytm payments bank/i,'Paytm Payments Bank']];
const UAE_BANKS=/^(Emirates NBD|ADCB|FAB|Mashreq|Dubai Islamic|RAKBANK)$/;
const BANK_FULL={SBI:'State Bank of India',HDFC:'HDFC Bank',ICICI:'ICICI Bank',Axis:'Axis Bank',Kotak:'Kotak Mahindra Bank',IndusInd:'IndusInd Bank','IDFC First':'IDFC First Bank',PNB:'Punjab National Bank',Canara:'Canara Bank','AU Bank':'AU Small Finance Bank',RBL:'RBL Bank',IDBI:'IDBI Bank',Citi:'Citibank',Amex:'American Express',DBS:'DBS Bank',FAB:'First Abu Dhabi Bank','Dubai Islamic':'Dubai Islamic Bank',Mashreq:'Mashreq Bank'};
const CARD_HEAD=/credit card|credit limit|minimum (amount )?due|total (amount )?due|payment due date/i;
function stmtHead(s){
 let lines;
 if(s.lines){
  const L=s.lines.map(l=>l.replace(/\s+/g,' ').trim());
  const amt=new RegExp(AMT_RE.source,'i');
  let i=L.findIndex(l=>DATE_RE.test(l)&&amt.test(l));if(i<0)i=40;
  lines=L.slice(0,Math.max(i,3)).concat(L.slice(0,300).filter(l=>/credit limit|minimum (amount )?due|total (amount )?due|payment due date|statement date|account type|currency/i.test(l)));
 }else{
  lines=[];
  for(const t of s.tables||[]){const rows=(t||[]).map(r=>(r||[]).map(c=>c instanceof Date?'':String(c??'').trim()));let h=rows.findIndex(r=>mapCols(r));if(h<0)h=Math.min(rows.length,15);lines.push(...rows.slice(0,h+1).map(r=>r.filter(Boolean).join(' ')))}
  if(s.head)lines.push(...s.head.split('\n'));
 }
 return lines.filter(Boolean).join('\n').slice(0,8000);
}
function detectStmt(s){
 const head=stmtHead(s),file=String(s.name||'').replace(/[_\-.]+/g,' ');
 const both=head+'\n'+file;
 let bank=null;for(const [re,n] of BANKS){if(re.test(head)){bank=n;break}}
 if(!bank)for(const [re,n] of BANKS){if(re.test(file)){bank=n;break}}
 if(!bank){const m=head.match(/\b([A-Z][A-Za-z&'.-]+(?: [A-Z][A-Za-z&'.-]+){0,3} Bank)\b/);if(m&&m[1].length<=32)bank=m[1]}
 const kind=CARD_HEAD.test(head)||/credit ?card|\bcc\b/i.test(file)?'card':'bank';
 const type=kind==='card'?'credit card':/current (account|a\/?c)|\bcurrent\b/i.test(head)?'current':/saving/i.test(head)?'savings':/salary (account|a\/?c)/i.test(head)?'salary':'';
 const lm=head.match(/(?:a\/?c|account|card)(?:\s*(?:no|number|num))?\.?\s*[:#.,]?\s*[Xx*•\d][Xx*•\d -]{2,24}?(\d{4})\b/i);
 const last4=lm?lm[1]:'';
 let cur=null;
 if(/\bAED\b|dirham/i.test(head))cur='AED';else if(/\bUSD\b|US\$/i.test(head))cur='USD';else if(/\bEUR\b|€/.test(head))cur='EUR';else if(/\bINR\b|₹|rupee/i.test(head))cur='INR';
 else if(bank&&UAE_BANKS.test(bank))cur='AED';
 let limit=0;
 for(const l of head.split('\n')){const m=l.match(/(^|[^a-z])credit limit\s*[:\-]?\s*(?:rs\.?|inr|₹|aed|usd|\$|€)?\s*([\d,]+(?:\.\d+)?)/i);if(m&&!/available\s*$/i.test(l.slice(0,m.index+m[1].length))){limit=num(m[2]);break}}
 // For a card: what it owed on the statement date ("Cr" means the card is in credit), and the dates.
 let totalDue=null,stmtDate=null,dueDate=null;
 if(kind==='card'){
  const tm=head.match(/total (?:amount )?due\s*[:\-]?\s*(?:rs\.?|inr|₹|aed|usd|\$|€)?\s*([\d,]+\.\d{2})(\s*cr\b)?/i);
  if(tm)totalDue=num(tm[1])*(tm[2]?-1:1);
  const dAfter=re=>{const m=head.match(re);return m?pAny(m[1]):null};
  stmtDate=dAfter(/statement date\s*[:\-]?\s*([0-9]{1,2}[\s\/\-.][A-Za-z0-9]{2,9}[\s\/\-.,']*[0-9]{2,4})/i);
  dueDate=dAfter(/(?:payment )?due date\s*[:\-]?\s*([0-9]{1,2}[\s\/\-.][A-Za-z0-9]{2,9}[\s\/\-.,']*[0-9]{2,4})/i);
 }
 return {kind,bank,type,last4,cur:cur||MC,curFound:!!cur,limit,totalDue,stmtDate,dueDate,holder:holderOf(head)};
}
const acctTaken=n=>{const l=n.toLowerCase();return S.accts.some(a=>a.name.toLowerCase()===l)||S.cards.some(c=>c.name.toLowerCase()===l)||l==='credit card'||l===NOT_IN.toLowerCase()};
function suggestName(d,kind){
 if(kind==='card'){
  const base=d.bank?d.bank.replace(/\s+bank$/i,'').slice(0,26).trim()+' credit card':'Card';
  if(!acctTaken(base))return base;
  for(let i=2;i<10;i++)if(!acctTaken(base+' '+i))return base+' '+i;
  return base;
 }
 const ty=d.type&&d.type!=='credit card'?d.type:'';
 const bk=d.bank?d.bank.replace(/\s+bank$/i,'').slice(0,40-(ty||'account').length-8).trim():'';
 let base=bk?bk+' '+(ty||'account'):(ty?ty+' account':'Bank account');
 base=base.charAt(0).toUpperCase()+base.slice(1);
 if(!acctTaken(base))return base;
 if(d.last4&&!acctTaken(base+' ••'+d.last4))return base+' ••'+d.last4;
 for(let i=2;i<10;i++)if(!acctTaken(base+' '+i))return base+' '+i;
 return base;
}
function matchAcct(d){
 const hints=(sess&&sess.vault.settings.acctHints)||{};let best=null,bs=0;
 for(const a of S.accts){
  const n=a.name.toLowerCase(),h=hints[a.name]||{};let sc=0;
  if(d.bank&&(n.includes(d.bank.toLowerCase())||h.bank===d.bank))sc+=2;
  if(d.type&&d.type!=='credit card'&&(n.includes(d.type)||h.type===d.type))sc+=1;
  if(d.last4&&h.last4)sc+=h.last4===d.last4?4:-6;
  if(d.curFound&&a.cur!==d.cur)sc-=3;
  if(sc>bs){bs=sc;best=a}
 }
 return bs>=2?best.name:null;
}
// The card a card statement belongs to: by the last 4 digits printed on it, then by the bank's name.
function matchCard(d){
 let best=null,bs=0;
 for(const k of S.cards){
  let sc=0;const n=k.name.toLowerCase();
  if(d.last4&&k.last4)sc+=k.last4===d.last4?4:-6;
  if(d.bank&&n.includes(d.bank.toLowerCase()))sc+=2;
  if(sc>bs){bs=sc;best=k}
 }
 if(best)return best.name;
 if(S.cards.length===1&&!S.cards[0].last4&&!d.bank&&!d.last4)return S.cards[0].name;
 return S.cards.length>=8?S.cards[0].name:'__new';
}
function txFor(s,isCard){
 if(s.lines)return linesTx(s.lines);
 let best=[];for(const t of s.tables||[]){const x=tableTx(t,isCard);if(x.length>best.length)best=x}return best;
}
// Opening and closing balance, from the balance column next to each line, where there is one.
function balOf(tx){
 let seq=tx.slice();if(seq.length>1&&seq[0].date>seq[seq.length-1].date)seq.reverse();
 const f=seq.find(t=>t.bal!=null),l=[...seq].reverse().find(t=>t.bal!=null);
 if(!f)return null;
 return {open:Math.round((f.dir==='out'?f.bal+f.amt:f.bal-f.amt)*100)/100,openDate:f.date,close:l.bal,closeDate:l.date};
}
function applyStmt(){
 const s=stmt,isCard=s.kind==='card';
 const tx=txFor(s,isCard);
 s.bal=isCard?null:balOf(tx);s.recon=recon(tx);
 let acct,newAcct=null,card=null;
 if(isCard){
  if(s.cardTo==null)s.cardTo=matchCard(s.det);
  if(s.cardTo==='__new'){acct=s.cardName.trim()||'New card';card={name:acct,isNew:true,cur:s.cardCur}}
  else{const k=S.cards.find(c=>c.name===s.cardTo);acct=k.name;card={name:k.name,isNew:false,cur:k.cur}}
 }
 else if(s.to==='__new'){acct=s.newName.trim()||'New account';newAcct={name:acct,cur:s.newCur}}
 else acct=s.to;
 buildReview(s.name,acct,tx,s.lines,'file',newAcct,card);
 if(!$('#review').hidden)renderAcctPanel();
}
function detLine(){
 const d=stmt.det,b=stmt.bal,bits=[];
 if(d.bank)bits.push(BANK_FULL[d.bank]||d.bank);
 if(d.type)bits.push((d.type==='credit card'?'credit card':d.type+' account')+(d.last4?' ending '+d.last4:''));else if(d.last4)bits.push('number ending '+d.last4);
 if(d.curFound)bits.push('amounts in '+CUR[d.cur].name+'s');
 let t=bits.length?'Found in the file: '+bits.join(', ')+'.':"The file doesn't say which bank it's from, so check the account above.";
 if(b&&stmt.kind!=='card')t+=` Balance ${money2(b.close,imp.cur)} on ${fdatey(b.closeDate)}.`;
 if(stmt.kind==='card'&&d.limit)t+=` Credit limit ${money(d.limit,imp.cur)}.`;
 if(stmt.kind==='card'&&d.totalDue!=null&&d.stmtDate)t+=` ${d.totalDue<0?'In credit by '+money2(-d.totalDue,imp.cur):'Total due '+money2(d.totalDue,imp.cur)} on ${fdatey(d.stmtDate)}.`;
 const r=stmt.recon;
 if(r)t+=r.ok?` Checked against the statement's own totals: all ${r.n} entries were read.`:` The statement's own totals don't match what was read (${money(r.debits||0,imp.cur)} out and ${money(r.credits||0,imp.cur)} in, against ${money(r.so,imp.cur)} and ${money(r.si,imp.cur)}), so check the entries before you add them.`;
 return t;
}
function renderAcctPanel(){
 const s=stmt,isCard=s.kind==='card',names=S.accts.map(a=>a.name),full=names.length>=5;
 let h=`<div class="f"><label for="rv-kind">This statement is for</label><select id="rv-kind" class="inp"><option value="bank"${isCard?'':' selected'}>A bank account or its debit card</option><option value="card"${isCard?' selected':''}>A credit card</option></select></div>`;
 if(isCard){
  const cn=S.cards.map(c=>c.name),cfull=cn.length>=8;
  h+=`<div class="f"><label for="rv-card">Add to</label><select id="rv-card" class="inp">${cn.map(n=>`<option value="${esc(n)}"${n===s.cardTo?' selected':''}>${esc(n)}</option>`).join('')}<option value="__new"${s.cardTo==='__new'?' selected':''}${cfull?' disabled':''}>${cfull?'A new card (you have 8, the most allowed)':'A new card'}</option></select></div>`;
  if(s.cardTo==='__new')h+=`<div class="f"><label for="rv-cname">Name of the new card</label><input id="rv-cname" class="inp" maxlength="40" autocomplete="off" value="${esc(s.cardName)}"></div><div class="f"><label for="rv-ccur">Its currency</label><select id="rv-ccur" class="inp">${curOpts(s.cardCur)}</select></div>`;
 }else{
  h+=`<div class="f"><label for="rv-to">Add to</label><select id="rv-to" class="inp">${names.map(n=>`<option value="${esc(n)}"${n===s.to?' selected':''}>${esc(n)}</option>`).join('')}<option value="__new"${s.to==='__new'?' selected':''}${full?' disabled':''}>${full?'A new account (you have 5, the most allowed)':'A new account'}</option></select></div>`;
  if(s.to==='__new')h+=`<div class="f"><label for="rv-name">Name of the new account</label><input id="rv-name" class="inp" maxlength="40" autocomplete="off" value="${esc(s.newName)}"></div><div class="f"><label for="rv-cur">Its currency</label><select id="rv-cur" class="inp">${curOpts(s.newCur)}</select></div>`;
 }
 h+=`<p class="small rv-det">${esc(detLine())}</p><div class="err" id="rv-err" role="alert"></div>`;
 $('#rv-acct').innerHTML=h;
}
$('#rv-acct').addEventListener('change',e=>{
 if(!stmt)return;const id=e.target.id;
 if(id==='rv-kind'){stmt.kind=e.target.value;if(stmt.kind==='bank'&&!stmt.to)stmt.to=matchAcct(stmt.det)||(S.accts.length>=5?S.accts[0].name:'__new')}
 else if(id==='rv-to')stmt.to=e.target.value;
 else if(id==='rv-card')stmt.cardTo=e.target.value;
 else if(id==='rv-ccur')stmt.cardCur=curOf(e.target.value);
 else if(id==='rv-cur')stmt.newCur=curOf(e.target.value);
 else return;
 applyStmt();
});
$('#rv-acct').addEventListener('input',e=>{
 if(!stmt||!imp)return;
 if(e.target.id==='rv-name'){stmt.newName=e.target.value;if(imp.newAcct){imp.newAcct.name=imp.acct=e.target.value.trim()||'New account';$('#rv-h').textContent=`${imp.rows.length} entries for ${imp.acct} (new account)`}}
 if(e.target.id==='rv-cname'){stmt.cardName=e.target.value;if(imp.card&&imp.card.isNew){imp.card.name=imp.acct=e.target.value.trim()||'New card';$('#rv-h').textContent=`${imp.rows.length} entries for ${imp.acct} (new card)`}}
});
const RULES=[[/swiggy|zomato|eatsure|domino|pizza|kfc|mcdonald|starbucks|cafe|restaurant|biryani|burger|chai|bakery|food|dine/i,'eating'],[/bigbasket|blinkit|zepto|instamart|dmart|grocer|supermarket|jiomart|fresh|milk|vegetable|kirana/i,'grocer'],[/uber|ola\b|olacabs|rapido|metro|irctc|redbus|petrol|fuel|hpcl|bpcl|iocl|indian oil|fastag|parking|namma yatri/i,'transport'],[/indigo|air india|vistara|akasa|makemytrip|goibibo|cleartrip|airbnb|oyo|yatra|ixigo/i,'travel'],[/amazon|flipkart|myntra|ajio|meesho|nykaa|decathlon|croma|reliance digital|ikea|tata cliq/i,'shopping'],[/netflix|spotify|youtube|prime video|hotstar|apple\.com|icloud|google ?one|google play|chatgpt|openai|subscription/i,'subscri'],[/airtel|jio|vodafone|\bvi\b|bsnl|recharge|postpaid|prepaid/i,'mobile'],[/electricity|bescom|kseb|tneb|msedcl|water|gas|broadband|fibernet|act fibre|utility|bill ?pay/i,'utilit'],[/\brent\b|landlord|nobroker|housing|maintenance/i,'rent'],[/apollo|pharm|medplus|1mg|hospital|clinic|doctor|diagnostic|lab\b|health|medical/i,'health'],[/movie|bookmyshow|pvr|inox|steam|playstation|netflix/i,'entertain'],[/gym|cult\.?fit|fitness|yoga/i,'fitness'],[/school|college|course|udemy|coursera|tuition|exam|education|book/i,'educat'],[/insurance|\blic\b|premium/i,'insur'],[/gift|donation|charity|temple/i,'gift']];
const INV_RE=/\bsip\b|mutual fund|zerodha|groww|\bcoin\b|bse star|ppfas|parag parikh|liquid fund|icclearing|nse clearing|kuvera|indmoney/i;
const CARD_RE=/credit card|card payment|cc payment|cred club|\bcred\b|ccpay|card bill|autopay.*card/i;
const ATM_RE=/\batm\b|cash wdl|cash withdrawal|nwd/i;
function catFor(desc){const cats=S.cats.map(c=>c.name);for(const [re,k] of RULES){if(re.test(desc)){const c=cats.find(n=>n.toLowerCase().includes(k));if(c)return c}}return cats.find(n=>/^other/i.test(n))||cats[0]||'Other'}
function srcFor(desc){const s=S.srcs.length?S.srcs:['Salary','Other'];const f=k=>s.find(n=>n.toLowerCase().includes(k));return (/salary|payroll|\bsal\b/i.test(desc)&&f('salary'))||(/interest|int\.? ?pd|dividend/i.test(desc)&&f('interest'))||(/refund|cashback|reversal|\brev\b/i.test(desc)&&f('refund'))||f('other')||s[0]}
function pmFor(desc,isCard){const p=S.pms.length?S.pms:['UPI'];const f=k=>p.find(n=>n.toLowerCase().includes(k));if(isCard)return f('credit')||p[0];return (/\bupi\b/i.test(desc)&&f('upi'))||(/\b(pos|ecom|debit card|card)\b/i.test(desc)&&f('debit'))||(/neft|imps|rtgs|net ?banking|billpay|nach|ach/i.test(desc)&&f('net'))||(/\batm\b|cash/i.test(desc)&&f('cash'))||f('upi')||p[0]}
// Statements: bank or debit-card accounts and credit cards. Each line can go to spending, income,
// investments, the card's bill log or a move between the person's own accounts.
const AS_LBL={spend:'Spending',income:'Income',inv:'Investment',bill:'Card bill',move:'Move between my accounts',skip:'Skip'};
const SELF_RE=/\bself\b|own a\/?c|own account|to own|from own|\bsweep/i;
const GENERIC_WORD=/^(savings?|current|account|acct|main|salary|bank|my|the|joint|personal|business|card|debit|credit)$/i;
// Strips anything that could identify an account from text that will be saved:
// UPI ids and emails, IFSC codes, card and account numbers, and reference numbers.
function scrub(s){
 return String(s||'')
  .replace(/[\w.\-]{2,}@[\w.\-]{2,}/g,'')
  .replace(/\b[A-Z]{4}0[A-Z0-9]{6}\b/g,'')
  .replace(/\d{0,6}(?:[x*X]{3,}|•{2,})\d{2,4}/g,'')
  .replace(/\b(?=[A-Za-z0-9]*\d{5,})[A-Za-z0-9]{6,}\b/g,'')
  .replace(/\d[\d\s-]{4,}\d/g,'')
  .replace(/\b(ref|rrn|utr|txn|chq|cheque|a\/?c|acct|no)\.?\s*(no\.?|number|#)?\s*[:\-]?\s*(?=\W|$)/gi,'')
  .replace(/\s*[·|\/\-]\s*(?=[·|\/\-]|$)/g,'')
  .replace(/^[\s·|\/\-:]+|[\s·|\/\-:]+$/g,'')
  .replace(/\s{2,}/g,' ').trim();
}
function stmtSays(desc){return scrub(cleanDesc(desc))}
// A move to or from one of the person's own accounts. A word of an account's name alone isn't
// enough (a shop can share a word with a bank's name), so the line must also read as a transfer,
// or carry the last 4 digits remembered for that account.
const XFER_RE=/\b(neft|imps|rtgs|ift|trf|tfr|transfer|fund|by\s+clg|to\s+a\/?c|from\s+a\/?c)\b/i;
// The account holder's name, from the statement's heading. It's used only while the statement is open,
// to spot transfers to and from the holder's own accounts, and is never saved.
function holderOf(head){
 const m=String(head||'').match(/\b(?:M[Rr][Ss]?|M[Ss]|Miss|MISS|D[Rr]|Shri|SHRI|Smt|SMT)\.?[ \t]+([A-Z][A-Za-z]+(?:[ \t]+[A-Z][A-Za-z]*\.?){1,3})/);
 if(!m)return null;
 const t=m[1].split(/[ \t]+/).map(w=>w.replace(/[^A-Za-z]/g,'').toUpperCase()).filter(Boolean);
 if(t.length<2||t[0].length<3)return null;
 return {first:t[0],last:t[t.length-1].slice(0,3)};
}
// A transfer whose other side is the holder: the holder's name sits where the payee or payer is named.
function selfXfer(desc,h){
 if(/\b(to|from|by)[ \t]+self\b/i.test(desc))return true;
 if(!h)return false;
 const segs=[/\bUPI[-\/](?:(?:DR|CR)\/\d+\/)?([^\/\-@]{3,})/i,/\bIMPS[-\/](?:\d+[-\/])?([A-Za-z][^\/\-@]{2,})/i,/\bOF[ \t]+(?:MR|MRS|MS|MISS)\.?[ \t]+([A-Za-z][A-Za-z .]{2,})/i];
 for(const re of segs){const m=desc.match(re);if(!m)continue;const l=m[1].replace(/[^A-Za-z]/g,'').toUpperCase().slice(0,40);
  const r=l.slice(h.first.length);
  // The full name, or the first name and the last name's initial, as UPI often shortens it.
  if(l.startsWith(h.first)&&(r.includes(h.last)||(r.length>=1&&r.length<=2&&r[0]===h.last[0])))return true}
 return false;
}
// Which of the person's accounts a transfer went to, from the bank code in the line.
const IFSC_BANK={HDFC:'HDFC',SBIN:'SBI',UTIB:'Axis',ICIC:'ICICI',KKBK:'Kotak',YESB:'Yes Bank',IDFB:'IDFC First',PUNB:'PNB',BARB:'Bank of Baroda',CNRB:'Canara',UBIN:'Union Bank',FDRL:'Federal Bank',INDB:'IndusInd'};
const NOT_IN='Not in tracker';
function otherByBank(desc,acct){
 const hints=(sess&&sess.vault.settings.acctHints)||{},others=S.accts.filter(a=>a.name!==acct);
 const codes=[...desc.toUpperCase().matchAll(/\b([A-Z]{4})0[A-Z0-9]{6}\b|@OK([A-Z]{3,5})\b|-([A-Z]{4})\d/g)].map(m=>m[1]||m[3]||(m[2]==='SBI'?'SBIN':m[2]==='HDFCBANK'?'HDFC':m[2]==='AXIS'?'UTIB':m[2]==='ICICI'?'ICIC':''));
 for(const c of codes){const bank=IFSC_BANK[c];if(!bank)continue;const a=others.find(a=>(hints[a.name]||{}).bank===bank||a.name.toLowerCase().includes(bank.toLowerCase()));if(a)return a.name}
 return others.length===1?others[0].name:NOT_IN;
}
function ownMatch(desc,acct){
 const others=S.accts.filter(a=>a.name!==acct),hints=(sess&&sess.vault.settings.acctHints)||{};
 for(const a of others){const h=hints[a.name];if(h&&h.last4&&new RegExp('(?:[x*X•]|\\b)'+h.last4+'\\b').test(desc))return a.name}
 if(XFER_RE.test(desc))for(const a of others){const words=a.name.split(/\s+/).filter(w=>w.length>=3&&!GENERIC_WORD.test(w));if(words.some(w=>new RegExp('\\b'+w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\b','i').test(desc)))return a.name}
 if(SELF_RE.test(desc))return otherByBank(desc,acct);
 return null;
}
// The card a bank statement's card payment went to: the card named in the line, else the only card.
function cardForBill(desc){
 const d=desc.toLowerCase();
 for(const k of S.cards){if(k.last4&&new RegExp('(?:[x*X•]|\\b)'+k.last4+'\\b').test(desc))return k.name}
 for(const k of S.cards){const w=k.name.toLowerCase().split(/\s+/).filter(x=>x.length>=3&&!GENERIC_WORD.test(x));if(w.some(x=>d.includes(x)))return k.name}
 return S.cards[0]?S.cards[0].name:'';
}
function itypeFor(desc){const t=S.itypes.length?S.itypes:['SIP','Mutual fund','Other'];const f=k=>t.find(n=>n.toLowerCase().includes(k));return (/\bsip\b|systematic/i.test(desc)&&f('sip'))||(/\bfd\b|fixed deposit/i.test(desc)&&f('fixed'))||(/\brd\b|recurring/i.test(desc)&&f('recurring'))||(/\bppf\b|\bepf\b/i.test(desc)&&f('ppf'))||(/\bnps\b/i.test(desc)&&f('nps'))||(/gold/i.test(desc)&&f('gold'))||(/zerodha|groww|stock|equity|share/i.test(desc)&&f('stock'))||f('mutual')||t[0]}
const nearBy=(t,x)=>Math.abs(x.date-t.date)<=864e5*1.5&&Math.abs((x.amt0!=null?x.amt0:x.amt)-t.amt)<0.5;
// Whether a statement line is already in the tracker. A match that was typed in with no account
// is remembered in t.fix, so adding the statement can fill in the account it came from.
function isDup(t,acct,isCard){
 const near=x=>nearBy(t,x);t.fix=null;
 const hit=(list,ok,col)=>{const m=list.find(x=>near(x)&&ok(x));if(m&&!isCard&&!m.acct&&col)t.fix={tab:col[0],row:m.row,col:col[1]};return !!m};
 switch(t.as){
  case 'spend':return hit(S.spend,x=>isCard?x.pm==='Credit card'&&cardOfX(x)===acct:(x.acct===acct||(!x.acct&&x.pm!=='Credit card')),['Spending','G']);
  case 'income':return hit(S.income,x=>isCard||x.acct===acct||!x.acct,['Income','E']);
  case 'inv':return hit(S.invest,x=>x.acct===acct||!x.acct,['Investments','F']);
  case 'bill':{const card=isCard?acct:t.card,k=S.cards.find(c=>c.name===card),a=isCard||!k?t.amt:r2(conv(t.amt,imp?imp.cur:MC,k.cur));return S.bills.some(x=>Math.abs(x.date-t.date)<=864e5*1.5&&Math.abs(x.amt-a)<0.5&&(!card||x.card===card))}
  case 'move':return S.moves.some(x=>Math.abs(x.date-t.date)<=864e5*1.5&&(x.from===acct||x.to===acct)&&(Math.abs(x.amt-t.amt)<0.5||Math.abs(conv(x.amt,x.cur,t.cur||MC)-t.amt)<1));
 }
 return false;
}
function guessAs(t,isCard,acct,holder){
 if(isCard){
  if(t.dir==='out')return {as:'spend'};
  if(/refund|reversal|\brev\b|cashback|cash back/i.test(t.desc))return {as:'income'};
  return {as:'bill',other:S.accts[0]?S.accts[0].name:'',why:'Payment to your card'};
 }
 if(t.dir==='out'&&CARD_RE.test(t.desc))return {as:'bill',card:cardForBill(t.desc),why:'Card bill payment'};
 if(t.dir==='out'&&INV_RE.test(t.desc))return {as:'inv',why:'Looks like an investment'};
 if(t.dir==='out'&&ATM_RE.test(t.desc)){const cash=S.accts.find(a=>a.name!==acct&&/cash/i.test(a.name));return cash?{as:'move',other:cash.name,why:'Cash withdrawal'}:{as:'spend',why:'Cash withdrawal'}}
 const own=ownMatch(t.desc,acct);
 // A transfer between the holder's own accounts isn't income or spending. One to an account
 // that isn't in the tracker goes to "Not in tracker", so it still leaves this account's balance.
 if(own!==null||selfXfer(t.desc,holder))return {as:'move',other:own||otherByBank(t.desc,acct),why:t.dir==='out'?'To your own account':'From your own account'};
 return {as:t.dir==='out'?'spend':'income'};
}
function buildReview(name,acct,tx,lines,how,newAcct,card){
 const isCard=!!card;
 const cur=isCard?card.cur:newAcct?newAcct.cur:((S.accts.find(a=>a.name===acct)||{}).cur||MC);
 const prevText=imp&&imp.name===name?imp.text:null,holder=stmt&&stmt.det?stmt.det.holder:null,fresh=!!(newAcct||(card&&card.isNew));
 imp={name,acct,isCard,card,cur,newAcct,rows:[],text:null,how};
 const rows=tx.filter(t=>t.date&&t.amt>0&&t.amt<1e8).map((t,i)=>{
  const g=guessAs(t,isCard,acct,holder);
  const x={i,date:t.date,desc:stmtSays(t.desc)||'Statement entry',amt:t.amt,dir:t.dir,cur,as:g.as,other:g.other||'',card:g.card||'',why:g.why||'',cat:catFor(t.desc),src:srcFor(t.desc),pm:pmFor(t.desc,isCard),itype:itypeFor(t.desc)};
  x.dup=fresh?false:isDup(x,acct,isCard);x.on=!x.dup&&x.as!=='skip';
  return x;
 }).sort((a,b)=>a.date-b.date);
 imp.rows=rows;imp.text=lines?mask(lines.join('\n')).slice(0,90000):prevText;
 if(!rows.length){
  $('#review').hidden=true;sfail(`No transactions were found in ${name}. Try the CSV or Excel download from your bank.`);return}
 sstat('');renderReview();
 $('#review').hidden=false;$('#review').scrollIntoView({behavior:RM?'auto':'smooth',block:'start'});
}
function asChoices(x){
 if(imp.isCard)return x.dir==='out'?['spend','skip']:['bill','income','skip'];
 return x.dir==='out'?['spend','inv','bill','move','skip']:['income','move','skip'];
}
function detailCell(x){
 const cats=S.cats.map(c=>c.name),srcs=S.srcs.length?S.srcs:['Salary','Other'],types=S.itypes.length?S.itypes:['SIP','Mutual fund','Other'];
 const others=S.accts.map(a=>a.name).filter(n=>n!==imp.acct);
 if(x.as==='spend')return `<select class="rc" aria-label="Category">${opts(cats,x.cat)}</select>`;
 if(x.as==='income')return `<select class="rc" aria-label="Income source">${opts(srcs,x.src)}</select>`;
 if(x.as==='inv')return `<select class="rc" aria-label="Investment type">${opts(types,x.itype)}</select>`;
 if(x.as==='move')return `<select class="ro" aria-label="${x.dir==='out'?'Moved to':'Moved from'}">${opts([...others,NOT_IN],x.other||NOT_IN)}</select>`;
 if(x.as==='bill'&&imp.isCard)return `<select class="ro" aria-label="Paid from">${['<option value="">Not sure</option>',...S.accts.map(a=>`<option value="${esc(a.name)}"${a.name===x.other?' selected':''}>${esc(a.name)}</option>`)].join('')}</select>`;
 if(x.as==='bill')return S.cards.length>1?`<select class="rb" aria-label="Card paid">${opts(S.cards.map(c=>c.name),x.card||S.cards[0].name)}</select>`:`<span class="small">${S.cards.length?esc(S.cards[0].name):'Your card, once you add it on the Accounts page'}</span>`;
 return '';
}
const detailHead=()=>imp.isCard?'Category, source or paid from':'Category, type or account';
function renderReview(){
 const r=imp.rows,first=r[0].date,lastD=r[r.length-1].date;
 $('#rv-h').textContent=`${r.length} entries for ${imp.acct}${imp.newAcct?' (new account)':''}`;
 const nd=r.filter(x=>x.dup).length;
 $('#rv-sub').textContent=`${imp.name} · ${fdatey(first)} to ${fdatey(lastD)} · amounts in ${CUR[imp.cur].name}s. ${nd?nd+' already in your tracker and switched off.':'None of these are in your tracker yet.'}`;
 const pms=S.pms.length?S.pms:['UPI'];
 $('#rv-tbl').innerHTML=`<thead><tr><th><input type="checkbox" class="ck" id="rv-ck" aria-label="Select all"></th><th>Date</th><th>Description</th><th class="num">Amount</th><th>Add to</th><th>${detailHead()}</th><th>Paid by</th><th></th></tr></thead><tbody>`+
 r.map(x=>`<tr data-i="${x.i}" class="${x.on?'':'off'}"><td data-l="Add"><input type="checkbox" class="ck rk" ${x.on?'checked':''} aria-label="Add this entry"></td><td data-l="Date">${esc(fdate(x.date))}</td><td data-l="Description"><input type="text" class="rd" value="${esc(x.desc)}" maxlength="120" aria-label="Description"></td><td class="num ${x.dir==='in'?'amt-in':'amt-out'}" data-l="Amount">${x.dir==='in'?'+':'-'}${esc(money2(x.amt,imp.cur))}</td><td data-l="Add to"><select class="ra" aria-label="Add to">${asChoices(x).map(k=>`<option value="${k}"${x.as===k?' selected':''}>${AS_LBL[k]}</option>`).join('')}</select></td><td data-l="Detail">${detailCell(x)}</td><td data-l="Paid by">${x.as==='spend'?`<select class="rp" aria-label="Paid by">${opts(pms,x.pm)}</select>`:''}</td><td data-l="Note">${x.dup?'<span class="tag hot">Already in tracker</span>':x.why?`<span class="tag">${esc(x.why)}</span>`:''}</td></tr>`).join('')+'</tbody>';
 updGo();
}
const KIND_ORDER=['spend','income','inv','bill','move'];
const KIND_WORD={spend:'spending',income:'income',inv:'investment',bill:'card bill',move:'move'};
function picked(){const sel=imp.rows.filter(x=>x.on&&x.as!=='skip');const by={};KIND_ORDER.forEach(k=>by[k]=sel.filter(x=>x.as===k));return {sel,by}}
function pickedLine({by}){return KIND_ORDER.filter(k=>by[k].length).map(k=>`${by[k].length} ${KIND_WORD[k]}${by[k].length===1||k==='income'||k==='spend'?'':'s'} (${money(by[k].reduce((a,x)=>a+x.amt,0),imp.cur)})`).join(', ')}
function updGo(){
 const p=picked(),sel=p.sel;
 const b=$('#rv-go');b.disabled=!sel.length;b.textContent=sel.length?`Add ${sel.length} ${sel.length===1?'entry':'entries'}`:'Add entries';
 $('#rv-hint').textContent=sel.length?pickedLine(p):'Tick the entries you want to add';
 const ck=$('#rv-ck');if(ck){ck.checked=sel.length&&sel.length===imp.rows.filter(x=>x.as!=='skip').length;ck.indeterminate=sel.length>0&&!ck.checked}
}
$('#rv-tbl').addEventListener('change',e=>{
 if(!imp)return;
 if(e.target.id==='rv-ck'){imp.rows.forEach(x=>{if(x.as!=='skip')x.on=e.target.checked});renderReview();return}
 const tr=e.target.closest('tr[data-i]');if(!tr)return;const x=imp.rows.find(r=>r.i===+tr.dataset.i);
 if(e.target.classList.contains('rk')){x.on=e.target.checked;if(x.on&&x.as==='skip')x.as=x.dir==='out'?'spend':(imp.isCard?'bill':'income');renderReview();return}
 if(e.target.classList.contains('ra')){x.as=e.target.value;if(x.as==='move'&&!x.other)x.other=otherByBank(x.desc,imp.acct);if(x.as==='bill'&&!imp.isCard&&!x.card)x.card=cardForBill(x.desc);x.dup=imp.newAcct||(imp.card&&imp.card.isNew)?false:isDup(x,imp.acct,imp.isCard);x.on=x.as!=='skip'&&!x.dup;renderReview();return}
 if(e.target.classList.contains('rc')){if(x.as==='income')x.src=e.target.value;else if(x.as==='inv')x.itype=e.target.value;else x.cat=e.target.value}
 if(e.target.classList.contains('ro'))x.other=e.target.value;
 if(e.target.classList.contains('rb')){x.card=e.target.value;x.dup=isDup(x,imp.acct,false);x.on=!x.dup;renderReview();return}
 if(e.target.classList.contains('rp'))x.pm=e.target.value;
 updGo();
});
$('#rv-tbl').addEventListener('input',e=>{if(!imp||!e.target.classList.contains('rd'))return;const tr=e.target.closest('tr[data-i]');imp.rows.find(r=>r.i===+tr.dataset.i).desc=e.target.value});
$('#rv-all').onclick=()=>{imp.rows.forEach(x=>x.on=!x.dup&&x.as!=='skip');renderReview()};
$('#rv-none').onclick=()=>{imp.rows.forEach(x=>x.on=false);renderReview()};
$('#rv-cancel').onclick=()=>{imp=null;stmt=null;$('#review').hidden=true;$('#rv-tbl').innerHTML='';sstat('')};
const r2=n=>Math.round(n*100)/100;
$('#rv-go').onclick=async()=>{
 const p=picked(),sel=p.sel;if(!sel.length)return;const by=p.by,s=stmt,err=$('#rv-err');if(err)err.textContent='';
 const fail=m=>{if(err){err.textContent=m;err.scrollIntoView({behavior:RM?'auto':'smooth',block:'nearest'})}toast(m)};
 if(imp.newAcct){
  const nm=cell(String(s?s.newName:imp.newAcct.name).trim()).slice(0,40);
  if(!nm)return fail('Give the new account a name.');
  if(acctTaken(nm))return fail(`You already have an account or card called ${nm}. Pick another name.`);
  if(S.accts.length>=5)return fail('You already have 5 accounts. Pick one under Add to, or remove one on the Accounts page.');
  imp.newAcct.name=imp.acct=nm;
 }
 const card=imp.card,det=s?s.det:{};
 if(card&&card.isNew){
  const nm=cell(String(s?s.cardName:card.name).trim()).slice(0,40);
  if(!nm)return fail('Give the new card a name.');
  if(acctTaken(nm))return fail(`You already have an account or card called ${nm}. Pick it under Add to, or use another name.`);
  if(S.cards.length>=8)return fail('You already have 8 cards. Pick one under Add to, or remove one on the Accounts page.');
  card.name=imp.acct=nm;
 }
 const b=s&&!imp.isCard?s.bal:null,ex=imp.newAcct?null:S.accts.find(a=>a.name===imp.acct);
 const setBal=b&&(imp.newAcct||(ex&&(!pdate(ex.bankDate)||pdate(ex.bankDate)<b.closeDate)));
 // A card statement says what the card owed on its statement date. That becomes the card's
 // balance from then on, when it's newer than the one the card has.
 const kc=card&&!card.isNew?S.cards.find(c=>c.name===card.name):null;
 const setCardBal=card&&det.totalDue!=null&&det.stmtDate&&(!kc||!kc.start||kc.start<det.stmtDate);
 const extra=[imp.newAcct?`This also adds ${imp.newAcct.name} to your accounts.`:'',
  setBal?`${imp.newAcct?'Its':`${imp.acct}'s`} bank balance is set to ${money2(b.close,imp.cur)} on ${fdatey(b.closeDate)}, from the statement.`:'',
  card&&card.isNew?`This also adds the card ${card.name}${det.limit?`, with a limit of ${money(det.limit,imp.cur)}`:''}.`:'',
  setCardBal?`${card.name} is set to owe ${det.totalDue<0?'nothing, '+money2(-det.totalDue,imp.cur)+' in credit,':money2(det.totalDue,imp.cur)} on ${fdatey(det.stmtDate)}, as the statement says, so only purchases and payments after that date change what it owes.`:''].filter(Boolean).join(' ');
 const fixes=sel.length?imp.rows.filter(x=>x.dup&&x.fix):[];
 const fixLine=fixes.length?` ${fixes.length} ${fixes.length===1?'entry':'entries'} already in your tracker with no account ${fixes.length===1?'is':'are'} marked as ${imp.acct}.`:'';
 const ok=await ask({title:`Add ${sel.length} ${sel.length===1?'entry':'entries'} to your tracker?`,body:`${pickedLine(p)}.${extra?' '+extra:''}${fixLine} Your dashboard and monthly figures update straight away. To take this statement out again, use Undo under Statements you've added.`,ok:'Add entries'});
 if(!ok)return;
 const btn=$('#rv-go');btn.disabled=true;btn.innerHTML='<span class="spin"></span> Adding…';
 const acct=imp.acct,note=`From ${imp.acct} statement`,cur=imp.cur;
 const id='st-'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
 const txt=s=>cell(scrub(s));
 try{
  if(imp.newAcct){
   if(S.accts.length>=5)throw {form:'You already have 5 accounts. Remove one on the Accounts page first.'};
   const row=(S.acctHead>=0?S.acctHead:3)+2+S.accts.length;
   await call(SRV,'update_values',{range:`Accounts!A${row}:C${row}`,values:[[cell(imp.newAcct.name),b?b.open:'',b?iso(b.openDate):'']]});
   if(b)await call(SRV,'update_values',{range:`Accounts!K${row}:L${row}`,values:[[b.close,iso(b.closeDate)]]});
   await call(SRV,'update_values',{range:`Accounts!N${row}:N${row}`,values:[[imp.newAcct.cur]]});
   imp.newAcct=null;
  }else if(ex&&b){
   if(ex.open==null)await call(SRV,'update_values',{range:`Accounts!B${ex.row}:C${ex.row}`,values:[[b.open,iso(b.openDate)]]});
   if(setBal)await call(SRV,'update_values',{range:`Accounts!K${ex.row}:L${ex.row}`,values:[[b.close,iso(b.closeDate)]]});
  }
  if(card&&card.isNew){
   if(S.cards.length>=8)throw {form:'You already have 8 cards. Remove one on the Accounts page first.'};
   const row=5+S.cards.length;
   await call(SRV,'update_values',{range:`'Credit card'!A${row}:H${row}`,values:[[cell(card.name),det.limit||'',det.stmtDate?det.stmtDate.getDate():'',det.dueDate?det.dueDate.getDate():'',setCardBal?det.totalDue:'',setCardBal?iso(det.stmtDate):'',card.cur,det.last4||'']]});
  }else if(kc){
   if(setCardBal)await call(SRV,'update_values',{range:`'Credit card'!E${kc.row}:F${kc.row}`,values:[[det.totalDue,iso(det.stmtDate)]]});
   if(!kc.last4&&det.last4)await call(SRV,'update_values',{range:`'Credit card'!H${kc.row}:H${kc.row}`,values:[[det.last4]]});
   if(!kc.limit&&det.limit)await call(SRV,'update_values',{range:`'Credit card'!B${kc.row}:B${kc.row}`,values:[[det.limit]]});
  }
  if(s&&!imp.isCard){const st=sess.vault.settings;st.acctHints=st.acctHints||{};st.acctHints[imp.acct]={bank:s.det.bank||'',type:s.det.type||'',last4:s.det.last4||''}}
  for(const x of fixes)await call(SRV,'update_values',{range:`${x.fix.tab}!${x.fix.col}${x.fix.row}:${x.fix.col}${x.fix.row}`,values:[[cell(acct)]]});
  if(by.spend.length)await call(SRV,'append_values',{range:'Spending!A1:I1',values:by.spend.map(x=>[serial(x.date),txt(x.desc)||'Statement entry',cell(x.cat),x.amt,cell(imp.isCard?'Credit card':x.pm),cell(note),cell(acct),cur,id])});
  if(by.income.length)await call(SRV,'append_values',{range:'Income!A1:G1',values:by.income.map(x=>[serial(x.date),cell(x.src),x.amt,txt(x.desc),cell(imp.isCard?'':acct),cur,id])});
  if(by.inv.length)await call(SRV,'append_values',{range:'Investments!A1:H1',values:by.inv.map(x=>[serial(x.date),txt(x.desc)||'Investment',cell(x.itype),x.amt,cell(note),cell(acct),cur,id])});
  if(by.bill.length)await call(SRV,'append_values',{range:"'Credit card'!A16:G16",values:by.bill.map(x=>{
   if(imp.isCard)return [serial(x.date),x.amt,cell(x.other),cell(note),cell(x.other),cell(acct),id];
   const k=S.cards.find(c=>c.name===x.card)||S.cards[0];
   return [serial(x.date),k?r2(conv(x.amt,cur,k.cur)):x.amt,cell(acct),cell(note),cell(acct),cell(k?k.name:''),id]})});
  if(by.move.length)await call(SRV,'append_values',{range:'Accounts!A13:F13',values:by.move.map(x=>{const o=x.other||NOT_IN,oc=(S.accts.find(a=>a.name===o)||{}).cur||cur;return x.dir==='out'?[serial(x.date),cell(acct),cell(o),x.amt,cell(note),id]:[serial(x.date),cell(o),cell(acct),r2(conv(x.amt,cur,oc)),cell(note),id]})});
  const ds=sel.map(x=>+x.date);
  sess.vault.imports.push({id,card:imp.isCard,at:Date.now(),acct:imp.acct,from:Math.min(...ds),to:Math.max(...ds),spend:by.spend.length+by.inv.length+(imp.isCard?0:by.bill.length)+by.move.filter(x=>x.dir==='out').length,income:by.income.length+(imp.isCard?by.bill.length:0)+by.move.filter(x=>x.dir==='in').length});
  sess.vault.imports=sess.vault.imports.slice(-60);
  saveVault().catch(()=>{});
  toast(`Added ${sel.length} ${sel.length===1?'entry':'entries'} from the statement.`);
  imp=null;stmt=null;$('#review').hidden=true;$('#rv-tbl').innerHTML='';
  await load();renderHist();
 }catch(e){btn.disabled=false;updGo();fail(e&&e.form?e.form:saveErr(e))}
};

/* =========== settings =========== */
function swSet(id,on){$(id).setAttribute('aria-checked',!!on)}
function renderThemes(){
 const cur=ui.theme,card=t=>`<button type="button" class="th" data-t="${t.id}" aria-pressed="${t.id===cur}"><div class="sw2"><i style="background:${t.s}"></i><em><u style="height:60%;background:${t.a}"></u><u style="height:95%;background:${t.b}"></u><u style="height:75%;background:${t.a}"></u></em></div><span>${esc(t.name)}</span></button>`;
 $('#th-col').innerHTML=THEMES.map(card).join('');
 $$('.th').forEach(b=>b.onclick=()=>{ui.theme=b.dataset.t;saveUI();applyTheme();renderThemes();saveSettings()});
}
function renderSettings(){
 if(!sess)return;const st=sess.vault.settings;
 renderThemes();
 swSet('#s-veil',st.veil);swSet('#s-mask',st.mask);
 renderData();renderCur();upRefresh();
 $('#s-rkwhen').textContent=ST&&ST.recoveryCreated?'Made '+fdatey(new Date(ST.recoveryCreated))+'. Making a new one stops the old one working.':'Made when you set up Finance Tracker';
 $('#d-where').textContent='Encrypted on this computer, in your Windows user folder. Windows opens it only when you are signed in to this Windows account.';
 $('#d-list').innerHTML=profiles.map(p=>`<div class="kv"><span style="display:flex;gap:10px;align-items:center">${avatar(p)}<span><b style="color:var(--ink)">${esc(p.name)}</b><small style="display:block;color:var(--ink3)">${p.id===sess.p.id?'Open now':esc(ago(p.used))}</small></span></span>${p.id===sess.p.id?'<span class="tag ok">This account</span>':''}</div>`).join('');
}
const rateTxt=n=>String(Math.round(n*10000)/10000);
// Where each rate came from, kept with the account: {auto, last, src:{USD:{by:'ecb'|'you', date}}}.
const dayKey=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const keyDate=k=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(k||'');return m?new Date(+m[1],m[2]-1,+m[3]):null};
function rateSet(){const st=sess.vault.settings;const r=st.rates&&typeof st.rates==='object'?st.rates:{};r.src=r.src&&typeof r.src==='object'?r.src:{};st.rates=r;return r}
function rateFrom(c){
 const s=sess&&rateSet().src[c];if(!s)return 'Starting rate. Refresh or change it';
 const d=fdatey(keyDate(s.date));return s.by==='ecb'?'European Central Bank, '+d:'Typed by you, '+d;
}
function renderCur(){
 const el=$('#cursum');if(!el)return;
 if(!S||!sess){el.innerHTML='';return}
 swSet('#r-auto',!!rateSet().auto);
 el.innerHTML=`<div class="kv"><span>Main currency</span><b>${esc(curLabel(MC))}</b></div>`+CODES.filter(c=>c!=='INR').map(c=>`<div class="kv"><span>1 ${esc(CUR[c].name)}<small style="display:block;color:var(--ink3)" data-src="${c}">${esc(rateFrom(c))}</small></span><b>₹${esc(rateTxt(RATE[c]))}</b></div>`).join('')+`<p class="sub" style="margin-top:8px">Refresh rates asks for the day's public rates from the European Central Bank, through Frankfurter. Nothing about you or your entries is sent. The dirham is worked out from the dollar at its fixed 3.6725.</p>`;
}
let ratesBusy=false;
// quiet: the daily refresh, which leaves rates the user typed alone.
async function ratesRefresh(quiet){
 if(!S||!sess||ratesBusy||!NATIVE.fetchRates)return;
 ratesBusy=true;const b=$('#r-now');b.disabled=true;const me=sess;
 try{
  const r=await nat(NATIVE.fetchRates());if(sess!==me)return;
  const rs=rateSet(),next={...RATE};let n=0;
  for(const c of CODES){if(c==='INR'||!(r.rates[c]>0))continue;if(quiet&&rs.src[c]&&rs.src[c].by==='you')continue;next[c]=r.rates[c];rs.src[c]={by:'ecb',date:r.date};n++}
  if(n)await call(SRV,'update_values',{range:'Categories!L2:L5',values:CODES.map(c=>[c==='INR'?1:next[c]])});
  rs.last=dayKey(new Date());await saveVault();
  if(n){await load();toast(`Exchange rates updated to the European Central Bank's rates of ${fdatey(keyDate(r.date))}.`)}
  renderCur();
 }catch(e){toast(connMsg(e))}
 finally{ratesBusy=false;b.disabled=false}
}
function ratesOnOpen(){
 if(!sess||sess.ratesTried)return;sess.ratesTried=true;
 const rs=rateSet();if(rs.auto&&rs.last!==dayKey(new Date()))setTimeout(()=>ratesRefresh(true),1500);
}
$('#r-now').onclick=()=>{if(!S){toast('Wait for your tracker to open first.');return}ratesRefresh(false)};
$('#r-auto').onclick=()=>{if(!sess)return;const rs=rateSet();rs.auto=!rs.auto;swSet('#r-auto',rs.auto);saveVault().catch(e=>toast("Settings didn't save. "+connMsg(e)))};
$('#c-edit').onclick=()=>{
 if(!S){toast('Wait for your tracker to open first.');return}
 const body=`<div class="f"><label for="cmain">Main currency, for totals, limits and charts</label><select id="cmain" class="inp">${curOpts(MC)}</select></div>`+
  CODES.filter(c=>c!=='INR').map(c=>`<div class="f row"><label for="cr${c}">Rupees for 1 ${esc(CUR[c].name)}</label><input id="cr${c}" class="inp" inputmode="decimal" autocomplete="off" value="${esc(rateTxt(RATE[c]))}"></div>`).join('');
 formDlg('Currency and exchange rates',body,'Save',async()=>{
  const r={INR:1};
  for(const c of CODES){if(c==='INR')continue;const v=parseFloat(String($('#cr'+c).value).replace(/[,₹\s]/g,''));if(!(v>0&&v<=1e7))bad('Enter how many rupees 1 '+CUR[c].name+' is worth.');r[c]=Math.round(v*10000)/10000}
  const main=curOf($('#cmain').value);
  await call(SRV,'update_values',{range:'Categories!L2:L5',values:CODES.map(c=>[r[c]])});
  const rs=rateSet(),td=dayKey(new Date());let typed=false;
  for(const c of CODES)if(c!=='INR'&&r[c]!==RATE[c]){rs.src[c]={by:'you',date:td};typed=true}
  if(typed)await saveVault();
  if(main!==MC){
   const max=Math.max(1,...S.cats.map(c=>c.row));
   if(max>=2){const vals=[];for(let i=2;i<=max;i++)vals.push(['']);let any=false;
    S.cats.forEach(c=>{if(c.budget){vals[c.row-2]=[Math.round(c.budget*r[MC]/r[main]*100)/100];any=true}});
    if(any)await call(SRV,'update_values',{range:'Categories!B2:B'+max,values:vals});}
   await call(SRV,'update_values',{range:'Categories!L7',values:[[main]]});
   return 'Totals are now in '+CUR[main].name+'s. Your monthly limits were converted too.';
  }
  return 'Exchange rates saved.';
 },'Amounts you have already entered keep their own currency. Rates are only used to add them up.');
};
$('#s-veil').onclick=()=>{const s=sess.vault.settings;s.veil=!s.veil;swSet('#s-veil',s.veil);saveSettings()};
$('#s-mask').onclick=()=>{const s=sess.vault.settings;s.mask=!s.mask;swSet('#s-mask',s.mask);saveSettings()};
$('#s-rk').onclick=async()=>{
 const ok=await ask({title:'Make a new recovery key?',body:"Your old key stops working, for this computer and for your backup file. Keep the new one somewhere safe.",ok:'Make a new key'});
 if(!ok)return;
 let r;try{r=await nat(NATIVE.newRecovery())}catch(e){toast(connMsg(e));return}
 openDlg(`<h2>Your new recovery key</h2>${keyHTML(r.recoveryKey,false)}<div class="actions"><button class="btn pri" type="button" id="kgo" disabled>Done</button></div>`,'',()=>NATIVE.forgetKey().catch(()=>{}));
 bindKey(()=>{closeDlg();refreshStatus().then(renderSettings);toast('New recovery key in use. The old one no longer works.')},$('#kgo'));
};
/* =========== updates =========== */
// The app asks GitHub for a newer published release, and installs it only when the user
// presses Install now. src/updater.js checks the download before it runs.
const UP=NATIVE&&NATIVE.updates;let upInfo=null,upStarted=false,upBusy=false;
// Escape doesn't close the window while an update downloads.
dlg.addEventListener('cancel',e=>{if(upBusy)e.preventDefault()});
const upSize=n=>{const mb=n/1048576;return (mb<10?mb.toFixed(1):Math.round(mb))+' MB'};
async function upRefresh(){if(!UP)return;try{upInfo=await nat(UP.info())}catch{upInfo=null}renderUpdates()}
function renderUpdates(msg){
 const p=$('#up-panel');if(!p)return;
 if(!upInfo||!upInfo.supported){p.hidden=true;return}
 p.hidden=false;$('#up-ver').textContent=upInfo.version;swSet('#up-auto',upInfo.checkOnStart);
 const f=upInfo.found;$('#up-go').hidden=!f;
 if(msg!==undefined)$('#up-state').textContent=msg;
 else if(f)$('#up-state').textContent=`Version ${f.version} is ready to install (${upSize(f.size)}).`;
}
async function upCheck(quiet){
 if(!UP)return;const b=$('#up-check');
 if(!quiet){b.disabled=true;$('#up-state').textContent='Checking GitHub…'}
 try{
  const r=await nat(UP.check());upInfo=r;
  if(r.state==='available'){renderUpdates();if(!quiet||!dlg.open)upPrompt(r.found);else toast(`Version ${r.found.version} is out. Install it from Settings.`)}
  else renderUpdates(r.state==='none'?'No updates have been published yet.':`You have the latest version.`);
 }catch(e){if(!quiet)renderUpdates(connMsg(e))}
 finally{b.disabled=false}
}
function upPrompt(f){
 openDlg(`<h2>Version ${esc(f.version)} is ready to install</h2><p>You have version ${esc(upInfo.version)}. The update is ${esc(upSize(f.size))} from this app's releases on GitHub, and it's checked before it runs. Finance Tracker closes, updates and opens again by itself. Your accounts and entries stay as they are.</p><div class="uprog" id="upp" hidden><i></i></div><p class="sub" id="upt" role="status"></p><div class="err" id="upe"></div><div class="actions"><button class="lk" type="button" id="up-notes">What's new</button><button class="btn" type="button" data-x id="up-later">Later</button><button class="btn pri" type="button" id="up-now">Install now</button></div>`);
 $('#up-notes').onclick=()=>NATIVE.openExternal(`https://github.com/alenpaul36/Finance-Tracker/releases/tag/v${f.version}`);
 $('#up-now').onclick=()=>upInstall(f);
}
async function upInstall(f){
 if(upBusy)return;upBusy=true;
 const now=$('#up-now'),later=$('#up-later');now.disabled=true;later.disabled=true;$('#upe').textContent='';
 $('#upp').hidden=false;$('#upt').textContent='Downloading the update…';
 UP.onProgress(p=>{const bar=$('#upp i');if(!bar||!p.total)return;bar.style.width=Math.min(100,Math.round(p.got/p.total*100))+'%';$('#upt').textContent=`Downloading the update… ${upSize(p.got)} of ${upSize(p.total)}`});
 try{
  const r=await nat(UP.install(f.version));
  $('#upp i').style.width='100%';
  $('#upt').textContent=r.test?'The update was downloaded and checked.':'Installing. Finance Tracker will open again in a moment.';
  if(r.test){later.disabled=false;later.textContent='Close'}
 }catch(e){$('#upp').hidden=true;$('#upt').textContent='';$('#upe').textContent=connMsg(e);now.disabled=false;later.disabled=false}
 finally{upBusy=false}
}
$('#up-check').onclick=()=>upCheck(false);
$('#up-go').onclick=()=>{if(upInfo&&upInfo.found)upPrompt(upInfo.found)};
$('#up-auto').onclick=async()=>{if(!upInfo)return;try{const r=await nat(UP.setCheckOnStart(!upInfo.checkOnStart));upInfo={...upInfo,...r};renderUpdates()}catch(e){toast(connMsg(e))}};
// Once per start, a few seconds after an account opens, if the user hasn't switched it off.
function upOnStart(){
 if(upStarted||!UP)return;upStarted=true;
 setTimeout(async()=>{await upRefresh();if(upInfo&&upInfo.supported&&upInfo.checkOnStart&&sess)upCheck(true)},4000);
}
/* =========== bring in an Excel or CSV file =========== */
// Adds the rows of an existing spreadsheet to the tracker. Each tab is matched by its headings.
const BOOK_TABS={spend:'Spending!A1:H1',income:'Income!A1:F1',inv:'Investments!A1:G1'};
const BOOK_LBL={spend:'Spending',income:'Income',inv:'Investments'};
function bookCols(row){
 const H=row.map(c=>String(c instanceof Date?'':c??'').toLowerCase().replace(/\s+/g,' ').trim());
 const f=(re,not)=>H.findIndex(h=>h&&re.test(h)&&!(not&&not.test(h)));
 const c={date:f(/date|^dt$|^when$|^day$/,/value date|opening date|balance date|due/),amt:f(/amount|^amt\b|₹|\binr\b|^value$|^debit$|^spent$|^cost$|^price$|^paid$/,/balance|limit|amount in |in main/),cur:f(/^currency$|^cur$|^ccy$/),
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
  out.push({date:d,amt:Math.round(a*100)/100,desc,cat:String(g(r,c.cat)).trim(),pm:String(g(r,c.pm)).trim(),notes:String(g(r,c.notes)).trim(),acct:String(g(r,c.acct)).trim(),type:String(g(r,c.type)).trim(),src:String(g(r,c.src)).trim(),cur:curIn(g(r,c.cur))});
 }
 return {name:sheet.name,kind:bookKind(sheet.name,c),rows:out};
}
// The tracker's own layout keeps settings on three tabs. These are read by their headings and labels,
// so a file in that layout brings its card, accounts, transfers, limits and rates in too.
const nrm=v=>String(v instanceof Date||v==null?'':v).toLowerCase().replace(/\s+/g,' ').trim();
const curIn=v=>{const c=String(v??'').trim().toUpperCase();return CUR[c]?c:''};
const numIn=v=>{if(typeof v==='number')return isFinite(v)?v:null;const n=parseAmt(v);return typeof n==='number'&&isFinite(n)?n:null};
const dayIn=v=>{const n=numIn(v);return n!=null&&Number.isInteger(n)&&n>=1&&n<=31?n:''};
const txt=v=>v instanceof Date?'':String(v??'').trim();
const VIEW_TABS=/^(dashboard|monthly summary|how to use)$/i;
function bookSetup(sheets){
 const by=re=>sheets.find(x=>re.test(String(x.name||'').trim())),out={tabs:new Set()};
 const cc=by(/^credit cards?$/i);
 if(cc){
  const rows=cc.rows||[];
  // From 1.5.1 the tab lists several cards under a heading row ("Card", "Credit limit", ...), with the
  // bill payments further down in columns A to F. Before that it held one card as labels in A and B,
  // with the bill payments in columns E to I.
  const hc=rows.findIndex(r=>r&&nrm(r[0])==='card'&&/credit limit/.test(nrm(r[1])));
  if(hc>=0){
   out.cards=[];
   for(let i=hc+1;i<rows.length&&out.cards.length<8;i++){const r=rows[i]||[],n=txt(r[0]).slice(0,40);if(!n)continue;if(/^all cards/i.test(n))break;
    const sd=pAny(r[5]);out.cards.push({name:n,limit:numIn(r[1])||'',stmt:dayIn(r[2]),due:dayIn(r[3]),before:numIn(r[4])??'',start:sd?iso(sd):'',cur:curIn(r[6]),last4:String(txt(r[7])).replace(/\D/g,'').slice(-4)})}
   if(!out.cards.length)delete out.cards;
  }else{
   const lab=k=>{const r=rows.find(r=>r&&nrm(r[0]).startsWith(k));return r?r[1]:undefined};
   const name=txt(lab('card name')).slice(0,40),limit=numIn(lab('credit limit'));
   if(name||limit)out.cards=[{name:name||'Credit card',limit:limit||'',stmt:dayIn(lab('statement')),due:dayIn(lab('payment due')),before:numIn(lab('owed before'))??'',start:'',cur:curIn(lab('card currency')),last4:''}];
  }
  let h=-1,c0=-1;
  for(let i=0;i<Math.min(rows.length,40)&&h<0;i++){const r=rows[i]||[];for(let j=0;j<r.length-1;j++)if(nrm(r[j])==='date'&&/amount/.test(nrm(r[j+1]))){h=i;c0=j;break}}
  if(h>=0){
   const H=(rows[h]||[]).map(nrm),ci=re=>H.findIndex((x,j)=>j>c0+1&&re.test(x)),fi=ci(/paid from/),ni=ci(/note/),bi=ci(/bank account|^account/),ki=ci(/^card$/);
   const one=out.cards&&out.cards.length===1&&ki<0?out.cards[0].name:'';
   out.bills=[];
   for(let i=h+1;i<rows.length;i++){const r=rows[i]||[],d=pAny(r[c0]),a=Math.abs(amtOf(r[c0+1]));if(!d||!(a>0)||a>=1e9)continue;out.bills.push({date:d,amt:Math.round(a*100)/100,from:txt(r[fi]),notes:txt(r[ni]),bank:txt(r[bi]),card:ki>=0?txt(r[ki]).slice(0,40):one})}
  }
  if(out.cards||out.bills)out.tabs.add(cc.name);
 }
 const ac=by(/^(bank )?accounts$/i);
 if(ac){
  const rows=ac.rows||[],h=rows.findIndex(r=>r&&nrm(r[0])==='account'&&/opening/.test(nrm(r[1])));
  if(h>=0){
   const H=rows[h].map(nrm),ci=re=>H.findIndex(re.test.bind(re)),bk=ci(/balance per bank|bank shows/),bd=ci(/^balance date/),cu=ci(/^currency$/);
   out.accts=[];
   for(let i=h+1;i<rows.length;i++){const r=rows[i]||[],n=txt(r[0]).slice(0,40);if(!n||/^total/i.test(n)||pAny(r[0]))break;
    const od=pAny(r[2]),bdt=bd>=0?pAny(r[bd]):null;
    out.accts.push({name:n,open:numIn(r[1]),openDate:od?iso(od):'',bank:bk>=0?numIn(r[bk]):null,bankDate:bdt?iso(bdt):'',cur:cu>=0?curIn(r[cu]):''})}
  }
  const m=rows.findIndex(r=>r&&nrm(r[0])==='date'&&nrm(r[1])==='from'&&nrm(r[2])==='to');
  if(m>=0){out.moves=[];for(let i=m+1;i<rows.length;i++){const r=rows[i]||[],d=pAny(r[0]),a=Math.abs(amtOf(r[3]));if(!d||!(a>0)||a>=1e9||!txt(r[1])||!txt(r[2]))continue;out.moves.push({date:d,from:txt(r[1]).slice(0,40),to:txt(r[2]).slice(0,40),amt:Math.round(a*100)/100,notes:txt(r[4])})}}
  if(out.accts||out.moves)out.tabs.add(ac.name);
 }
 const ca=by(/^categories$/i);
 if(ca){
  const rows=ca.rows||[],lim=[],rates={};let main='';
  if(rows[0]&&/categ/.test(nrm(rows[0][0]))&&/budget|limit/.test(nrm(rows[0][1])))for(let i=1;i<rows.length;i++){const r=rows[i]||[],n=txt(r[0]),v=numIn(r[1]);if(n&&v!=null&&v>=0)lim.push({name:n,v})}
  rows.forEach(r=>{if(!r)return;const c=curIn(r[10]),n=numIn(r[11]);if(c&&c!=='INR'&&n>0&&n<=1e7)rates[c]=n;if(/^main currency$/.test(nrm(r[10]))&&curIn(r[11]))main=curIn(r[11])});
  if(lim.length||Object.keys(rates).length||main){out.cats={lim,rates,main};out.tabs.add(ca.name)}
 }
 return out;
}
// What each part of the file's settings would change, and whether to bring it in by default.
function setupParts(st){
 const parts=[],k=(d,a)=>iso(d)+'|'+(+a).toFixed(2);
 if(st.cards&&st.cards.length){
  const have=new Set(S.cards.map(c=>c.name.toLowerCase())),fresh=st.cards.filter(c=>!have.has(c.name.toLowerCase())&&!S.accts.some(a=>a.name.toLowerCase()===c.name.toLowerCase())),room=Math.max(0,8-S.cards.length);
  st.newCards=fresh.slice(0,room);
  if(st.newCards.length)parts.push({id:'cards',label:'Credit cards',line:st.newCards.map(c=>c.name).join(', ')+(fresh.length>room?`. ${fresh.length-room} more left out, because the app keeps eight at most.`:''),on:true});
 }
 if(st.bills&&st.bills.length){const have=new Set(S.bills.map(b=>k(b.date,b.amt)));st.bills.forEach(b=>{b.dup=have.has(k(b.date,b.amt))});const n=st.bills.filter(b=>!b.dup).length;if(n)parts.push({id:'bills',label:'Card bill payments',line:`${n} new${n<st.bills.length?', '+(st.bills.length-n)+' already in your tracker':''}`,on:true})}
 if(st.accts&&st.accts.length){
  const have=new Set(S.accts.map(a=>a.name.toLowerCase())),fresh=st.accts.filter(a=>!have.has(a.name.toLowerCase())),room=Math.max(0,5-S.accts.length);
  st.newAccts=fresh.slice(0,room);
  if(st.newAccts.length)parts.push({id:'accts',label:'Bank accounts',line:st.newAccts.map(a=>a.name).join(', ')+(fresh.length>room?`. ${fresh.length-room} more left out, because the app keeps five at most.`:''),on:true});
 }
 if(st.moves&&st.moves.length){const have=new Set(S.moves.map(m=>k(m.date,m.amt)+'|'+m.from.toLowerCase()));st.moves.forEach(m=>{m.dup=have.has(k(m.date,m.amt)+'|'+m.from.toLowerCase())});const n=st.moves.filter(m=>!m.dup).length;if(n)parts.push({id:'moves',label:'Transfers between your accounts',line:`${n} new${n<st.moves.length?', '+(st.moves.length-n)+' already in your tracker':''}`,on:true})}
 if(st.cats){const c=st.cats,bits=[],match=c.lim.filter(l=>S.cats.some(x=>x.name.toLowerCase()===l.name.toLowerCase()));c.match=match;
  if(match.length)bits.push(match.length+' monthly limit'+(match.length===1?'':'s'));const rc=Object.keys(c.rates);if(rc.length)bits.push('exchange rates for '+rc.join(', '));if(c.main)bits.push('main currency '+c.main);
  if(bits.length){const mine=S.cats.some(x=>x.budget>0);parts.push({id:'cats',label:'Limits and currencies',line:bits.join(', ').replace(/^./,x=>x.toUpperCase())+'.'+(mine?' Replaces what you have now.':''),on:!mine})}}
 return parts;
}
async function applySetup(st,on){
 const done=[];
 if(on.accts&&st.newAccts&&st.newAccts.length){
  let row=(S.acctHead>=0?S.acctHead:3)+2+S.accts.length;
  for(const a of st.newAccts){
   await call(SRV,'update_values',{range:`Accounts!A${row}:C${row}`,values:[[cell(a.name),a.open??'',a.openDate]]});
   if(a.bank!=null)await call(SRV,'update_values',{range:`Accounts!K${row}:L${row}`,values:[[a.bank,a.bankDate]]});
   await call(SRV,'update_values',{range:`Accounts!N${row}:N${row}`,values:[[a.cur||MC]]});row++;
  }
  done.push(st.newAccts.length+' account'+(st.newAccts.length===1?'':'s'));
 }
 if(on.cats&&st.cats){
  const c=st.cats;
  for(const [code,n] of Object.entries(c.rates))if(S.rateRow[code])await call(SRV,'update_values',{range:`Categories!L${S.rateRow[code]}:L${S.rateRow[code]}`,values:[[n]]});
  if(c.main)await call(SRV,'update_values',{range:'Categories!L7:L7',values:[[c.main]]});
  const max=Math.max(...S.cats.map(x=>x.row));
  if(max>=2){
   const r={...RATE,...c.rates},to=c.main||MC,vals=[];for(let i=2;i<=max;i++)vals.push(['']);
   // Limits from the file are already in its main currency; any others move to the new one.
   S.cats.forEach(x=>{const f=c.match.find(l=>l.name.toLowerCase()===x.name.toLowerCase());vals[x.row-2]=[f?f.v:x.budget?Math.round(x.budget*r[MC]/r[to]*100)/100:'']});
   await call(SRV,'update_values',{range:'Categories!B2:B'+max,values:vals});
  }
  done.push('limits and currencies');
 }
 if(on.cards&&st.newCards&&st.newCards.length){
  let row=5+S.cards.length;
  for(const d of st.newCards){await call(SRV,'update_values',{range:`'Credit card'!A${row}:H${row}`,values:[[cell(d.name),d.limit,d.stmt,d.due,d.before,d.start,d.cur||'',d.last4]]});row++}
  done.push(st.newCards.length+' card'+(st.newCards.length===1?'':'s'));
 }
 if(on.bills&&st.bills){const v=st.bills.filter(b=>!b.dup).sort((a,b)=>a.date-b.date).map(b=>[serial(b.date),b.amt,cell(b.from),cell(b.notes),cell(b.bank),cell(b.card)]);for(let i=0;i<v.length;i+=200)await call(SRV,'append_values',{range:"'Credit card'!A16:F16",values:v.slice(i,i+200)});if(v.length)done.push(v.length+' card bill payment'+(v.length===1?'':'s'))}
 if(on.moves&&st.moves){const v=st.moves.filter(m=>!m.dup).sort((a,b)=>a.date-b.date).map(m=>[serial(m.date),cell(m.from),cell(m.to),m.amt,cell(m.notes)]);for(let i=0;i<v.length;i+=200)await call(SRV,'append_values',{range:'Accounts!A13:E13',values:v.slice(i,i+200)});if(v.length)done.push(v.length+' transfer'+(v.length===1?'':'s'))}
 return done;
}
const same=(list,v)=>{const l=String(v||'').toLowerCase();return l?list.find(x=>String(x).toLowerCase()===l)||'':''};
function bookRow(kind,r){
 const extra=[],accts=[...S.accts.map(a=>a.name),...(kind==='spend'?S.cards.map(c=>c.name):[])];
 const acct=same(accts,r.acct);if(r.acct&&!acct)extra.push('Account: '+r.acct);
 const cur=r.cur||(S.accts.find(x=>x.name===acct)||{}).cur||MC;
 if(kind==='spend'){
  let cat=same(S.cats.map(c=>c.name),r.cat);if(r.cat&&!cat)extra.push('Category: '+r.cat);if(!cat)cat=catFor(r.desc+' '+r.cat);
  let pm=same(S.pms,r.pm);if(r.pm&&!pm)extra.push('Paid by: '+r.pm);if(!pm)pm=pmFor(r.desc,false);
  return [serial(r.date),cell(r.desc)||'Expense',cell(cat),r.amt,cell(pm),cell([r.notes,...extra].filter(Boolean).join('. ')),cell(acct),cur];
 }
 if(kind==='income'){
  const srcs=S.srcs.length?S.srcs:['Salary','Other'];
  let src=same(srcs,r.src);if(r.src&&!src)extra.push('Source: '+r.src);if(!src)src=srcFor(r.desc+' '+r.src);
  return [serial(r.date),cell(src),r.amt,cell([r.desc,r.notes,...extra].filter(Boolean).join('. ')),cell(acct),cur];
 }
 return [serial(r.date),cell(r.desc)||'Investment',cell(r.type||r.cat),r.amt,cell([r.notes,...extra].filter(Boolean).join('. ')),cell(acct),cur];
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
 const st=bookSetup(sheets),parts=setupParts(st);
 const found=sheets.filter(x=>!VIEW_TABS.test(String(x.name||'').trim())&&!st.tabs.has(x.name)).map(bookRows).filter(x=>x&&x.rows.length);
 if(!found.length&&!parts.length){openDlg(`<h2>Nothing to bring in</h2><p>No tab in ${esc(file.name)} has a row of headings with a date column and an amount column, so there was nothing to add.</p><div class="actions"><button class="btn pri" type="button" data-x>OK</button></div>`);return}
 const keyOf=(k,d,a,desc)=>k+'|'+iso(d)+'|'+a.toFixed(2)+(k==='spend'?'|'+String(desc).toLowerCase().replace(/\s+/g,' ').trim().slice(0,40):'');
 const mark=()=>{const have=new Map(),add=k=>have.set(k,(have.get(k)||0)+1);
  const A=x=>x.amt0!=null?x.amt0:x.amt;S.spend.forEach(x=>add(keyOf('spend',x.date,A(x),x.desc)));S.income.forEach(x=>add(keyOf('income',x.date,A(x),'')));S.invest.forEach(x=>add(keyOf('inv',x.date,A(x),'')));
  for(const t of found)for(const r of t.rows){const k=keyOf(t.kind,r.date,r.amt,r.desc),n=have.get(k)||0;r.dup=n>0;if(n)have.set(k,n-1)}};
 mark();
 const line=t=>{const n=t.rows.filter(r=>!r.dup).length,d=t.rows.length-n,ds=t.rows.map(r=>+r.date);return `${n} new row${n===1?'':'s'}${d?', '+d+' already in your tracker':''} · ${fdatey(new Date(Math.min(...ds)))} to ${fdatey(new Date(Math.max(...ds)))}`};
 openDlg(`<h2>Bring in ${esc(file.name)}</h2><p>Choose where each tab goes. Rows that are already in your tracker are left out, and nothing changes until you press Add.</p>
  <div>${found.map((t,i)=>`<div class="set"><b>${esc(t.name||'Sheet')}</b><small id="xl${i}">${esc(line(t))}</small><select class="ctl" data-i="${i}" aria-label="Where ${esc(t.name||'this tab')} goes"><option value="skip">Leave out</option>${Object.entries(BOOK_LBL).map(([k,v])=>`<option value="${k}"${k===t.kind?' selected':''}>${v}</option>`).join('')}</select></div>`).join('')}</div>
  ${parts.length?`<h3 class="sub">Settings in this file</h3><div>${parts.map(p=>`<div class="set"><b>${esc(p.label)}</b><small>${esc(p.line)}</small><select class="ctl" data-p="${p.id}" aria-label="${esc(p.label)}"><option value="in"${p.on?' selected':''}>Bring in</option><option value="skip"${p.on?'':' selected'}>Leave out</option></select></div>`).join('')}</div>`:''}
  <div class="err" id="xe"></div>
  <div class="actions"><button class="btn" type="button" data-x>Cancel</button><button class="btn pri" type="button" id="xgo">Add to my tracker</button></div>`,'wide');
 $$('#dlgb select[data-i]').forEach(s=>s.onchange=()=>{const t=found[+s.dataset.i];if(s.value!=='skip'){t.kind=s.value;mark();found.forEach((x,i)=>{const el=$('#xl'+i);if(el)el.textContent=line(x)})}});
 $('#xgo').onclick=async()=>{
  const on={};$$('#dlgb select[data-p]').forEach(s=>{if(s.value==='in')on[s.dataset.p]=true});
  const picked=$$('#dlgb select[data-i]').filter(s=>s.value!=='skip');
  const rowsIn=picked.reduce((a,s)=>a+found[+s.dataset.i].rows.filter(r=>!r.dup).length,0);
  if(!rowsIn&&!Object.keys(on).length){$('#xe').textContent='There is nothing new to add.';return}
  const b=$('#xgo');b.disabled=true;let done=0,setDone=[];
  try{
   // Settings first, so rows that name a new account get that account's currency.
   if(Object.keys(on).length){b.textContent='Adding settings…';setDone=await applySetup(st,on);await load()}
   const plan={spend:[],income:[],inv:[]};
   picked.forEach(s=>{const t=found[+s.dataset.i];t.rows.filter(r=>!r.dup).sort((a,b)=>a.date-b.date).forEach(r=>plan[s.value].push(bookRow(s.value,r)))});
   const total=plan.spend.length+plan.income.length+plan.inv.length;
   for(const k of ['spend','income','inv'])for(let i=0;i<plan[k].length;i+=200){
    b.textContent=`Adding ${done+1} to ${Math.min(done+200,total)} of ${total}…`;
    const chunk=plan[k].slice(i,i+200);
    await call(SRV,'append_values',{range:BOOK_TABS[k],values:chunk});done+=chunk.length;
   }
   closeDlg();toast(`Added ${[done?done+' row'+(done===1?'':'s'):'',...setDone].filter(Boolean).join(', ')} from ${file.name}.`);await load();
  }catch(e){b.disabled=false;b.textContent='Add to my tracker';$('#xe').textContent=(done||setDone.length?`${[done?done+' row'+(done===1?'':'s'):'',...setDone].filter(Boolean).join(', ')} added before this stopped. `:'')+saveErr(e);load()}
 };
}
$('#d-add').onclick=()=>{lock('',true);scrSignup()};
$('#d-ren').onclick=async()=>{
 const p=sess.p;const n=await ask({title:'Rename this account',input:{label:'New name'},ok:'Rename'});
 if(n==null)return;const name=n.trim().slice(0,40);if(!name)return;
 try{const q=await nat(NATIVE.updateProfile(p.id,{name}));p.name=q.name;const i=profiles.findIndex(x=>x.id===p.id);if(i>=0)profiles[i]=q;$('#whoname').textContent=q.name;$('#whoav').textContent=q.name.charAt(0).toUpperCase();renderSettings();toast('Renamed to '+q.name+'.')}catch(e){toast(connMsg(e))}
};
$('#d-out').onclick=()=>lock();
$('#d-hist').onclick=async()=>{const ok=await ask({title:'Delete statement history?',body:'This clears the list of statements you\'ve added. Entries already added stay in your tracker.',ok:'Delete history',danger:true});if(!ok)return;sess.vault.imports=[];delete sess.vault.settings.acctHints;try{await saveVault();renderHist();toast('Statement history deleted.')}catch(e){toast(connMsg(e))}};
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
 if(!sess)showAuth();$('#splash').classList.add('out');setTimeout(()=>$('#splash').remove(),600);
})();
}
