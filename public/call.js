const $=i=>document.getElementById(i),Q=new URLSearchParams(location.search),f=(d,o)=>new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',...o}).format(new Date(d)),clock=d=>f(d,{hour:'numeric',minute:'2-digit',hour12:true}).toLowerCase();
const say=(h,p)=>{$('h').textContent=h;$('p').textContent=p||'';$('row').replaceChildren()},link=(t,u)=>{const a=document.createElement('a');a.className='btn';a.textContent=t;a.href=u;$('row').append(a)};
const NUM=[[.5,.435],[.25,.2],[.2,.25],[.435,.5],[.2,.75],[.25,.8],[.5,.565],[.75,.8],[.8,.75],[.565,.5],[.8,.25],[.75,.2]],MID=[[.5,.24],[.25,.09],[.09,.25],[.24,.5],[.09,.75],[.25,.92],[.5,.78],[.75,.92],[.91,.75],[.76,.5],[.91,.25],[.75,.09]];
const HOUSE=['150,0 225,75 150,150 75,75','0,0 150,0 75,75','0,0 75,75 0,150','0,150 75,75 150,150 75,225','0,150 75,225 0,300','0,300 75,225 150,300','150,300 75,225 150,150 225,225','150,300 225,225 300,300','300,300 225,225 300,150','300,150 225,225 150,150 225,75','300,150 225,75 300,0','300,0 225,75 150,0'];
function kundli(c,tap){if(!c||!c.As)return'';const up=c.As.s,H=[...Array(12)].map(()=>[]);for(const p in c)H[c[p].h-1].push(p);
  return`<svg viewBox="-4 -4 308 308" role="group" aria-label="Kundli">${HOUSE.map((h,i)=>`<polygon class="h" data-h="${i+1}" points="${h}"${tap?` tabindex="0" role="button" aria-pressed="false" aria-label="House ${i+1}"`:''}/>`).join('')}<path pointer-events="none" d="M0 0H300V300H0ZM0 0 300 300M300 0 0 300M150 0 300 150 150 300 0 150Z" fill="none" stroke="#1c2136" stroke-width="1.8"/>${H.map((l,i)=>`<text class="n" x="${NUM[i][0]*300}" y="${NUM[i][1]*300+4}">${(up+i-1)%12+1}</text>`+l.map((p,k)=>{const w=[0,3,6,9].includes(i)?3:[1,5,7,11].includes(i)?4:2,r=Math.floor(k/w),n=Math.min(w,l.length-r*w),rows=Math.ceil(l.length/w);return`<text class="p" x="${MID[i][0]*300+(k%w-(n-1)/2)*28}" y="${MID[i][1]*300+6+(r-(rows-1)/2)*20}">${p}</text>`}).join('')).join('')}</svg>`}
let timer,call,lit=0;$('fb').oninput=()=>$('fe').textContent='';
const light=h=>{lit=h;document.querySelectorAll('#k .h').forEach(p=>{const on=+p.dataset.h===h;p.classList.toggle('on',on);if(p.tabIndex===0)p.setAttribute('aria-pressed',on)})};
const tell=()=>{try{call.sendAppMessage({house:lit})}catch{}};
function after(host){
  $('live').hidden=true;$('wait').hidden=false;$('q').hidden=true;const back=()=>{const b=document.createElement('button');b.className='quiet';b.textContent='Go back into the call';b.onclick=()=>location.reload();$('row').append(b)};
  if(host){say('You’ve left the call.','Your notes are on your desk.');link('Open my desk','/admin');return back()}
  say('Thank you for coming.','Varad reads every one of these himself.');$('fb').hidden=false;if(after.can)back();
}
$('fb').onsubmit=async e=>{e.preventDefault();const a=document.querySelector('[name=a]:checked'),b=$('fb').querySelector('button');if(!a){$('fe').textContent='Choose yes, partly or no first.';return document.querySelector('[name=a]').focus()}
  if($('fq').checked&&!$('fw').value.trim()){$('fe').textContent='Write a line for Varad to show, or untick the box.';return $('fw').focus()}
  b.disabled=true;$('fe').textContent='';let j;try{j=await(await fetch('/api/feedback',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({t:Q.get('t'),answered:a.value,words:$('fw').value,quote:$('fq').checked})})).json()}catch{j={}}b.disabled=false;
  if(!j.ok){$('fe').textContent='That didn’t go through. Try again in a minute.';return}$('fb').hidden=true;say('Got it. Thank you.',$('fq').checked?'If Varad shows it and you change your mind, you can take it down from your details.':'Only Varad will see it.');if(j.more)link('Talk for longer, or get it in writing','/buy?t='+encodeURIComponent(Q.get('t')));link('My details','/details')};
async function go(){
  clearTimeout(timer);const t=Q.get('t');if(!t)return say('Open this page from your email.','The link in your email knows which call is yours.');
  let j;try{const r=await fetch('/api/room',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({t,h:Q.get('h')||undefined})});j=await r.json()}catch{j={error:'down'}}
  if(j.error==='unknown')return say('We can’t find that call.','Check that you opened the whole link from your email.');
  if(j.error==='held')return say('One tap to go.','Open the email we sent you and press “Yes, keep my time”.');
  if(j.error==='cancelled'){say('This call was cancelled.','You’re welcome to choose another time.');return link('Choose a time','/')}
  if(j.error){say('The room isn’t opening.','We’re trying again by itself. Keep this page open.');timer=setTimeout(go,15000);return}
  $('q').hidden=!j.question;$('q').textContent=j.question||'';
  if(j.over)return after(j.host);
  if(Q.get('say')&&!j.host&&!j.early){after.can=Date.parse(j.ends_at)+36e5>Date.now();return after(false)}
  if(j.early){const open=Date.parse(j.starts_at)-(j.host?30:10)*6e4;say(`${f(j.starts_at,{weekday:'long',day:'numeric',month:'long'})}, ${clock(j.starts_at)}`,`India time. The room opens at ${clock(open)}. You can leave this page open and it will let you in.`);if(!j.host)link('Move or cancel','/manage?t='+encodeURIComponent(t));timer=setTimeout(go,Math.min(6e4,Math.max(3000,open-Date.now()+1000)));return}
  if(!window.Daily){say('The video isn’t loading.','Check your internet, then open this page again.');return}
  call=Daily.createFrame($('frame'),{showLeaveButton:true,showFullscreenButton:true,iframeStyle:{width:'100%',height:'100%',border:'0'},theme:{colors:{accent:'#ffbe62',accentText:'#1c2136',background:'#0b0f1c',backgroundAccent:'#1c2136',baseText:'#f3ead9',border:'#2c3560',mainAreaBg:'#0b0f1c',mainAreaBgAccent:'#1c2136',mainAreaText:'#f3ead9',supportiveText:'#c4b9a4'}}});
  after.can=Date.parse(j.ends_at)+36e5>Date.now();call.on('left-meeting',()=>{call.destroy();clearInterval(timer);after(j.host)});
  call.on('app-message',e=>{const h=e.data&&e.data.house;if(!j.host&&Number.isInteger(h)&&h>=0&&h<=12){light(h);if(h)$('k').querySelector('details').open=true}});if(j.host)call.on('participant-joined',()=>setTimeout(tell,1500));
  call.join({url:j.url,token:j.key}).catch(()=>{});
  $('n').textContent=j.host?j.name:'Varad';$('q2').textContent=j.question||'';$('k').innerHTML=j.chart?`<details ${innerWidth>820?'open':''}><summary>${j.host?'Their kundli':'Your kundli'}</summary>${kundli(j.chart,j.host)}<p class="tip">${j.host?'Tap a house and it lights up on their screen too.':'When Varad points at a house, it lights up here.'}</p></details>`:'';if(j.host)$('k').querySelectorAll('.h').forEach(p=>{const f=()=>{light(lit===+p.dataset.h?0:+p.dataset.h);tell()};p.onclick=f;p.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();f()}}});$('wait').hidden=true;$('live').hidden=false;
  const s=Date.parse(j.starts_at),e=Date.parse(j.ends_at),tick=()=>{const n=Date.now(),m=Math.floor((n-s)/6e4);$('c').textContent=n<s?`Starts at ${clock(s)}`:n<e?(m<1?'Just begun':m===1?'1 minute in':`${m} minutes in`):'Finish what you were saying.'};tick();timer=setInterval(tick,5000);
}
go();
