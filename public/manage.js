const $=i=>document.getElementById(i),Q=new URLSearchParams(location.search),IN={timeZone:'Asia/Kolkata'},fmt=(d,o)=>new Intl.DateTimeFormat('en-IN',{...IN,...o}).format(new Date(d));
const day=d=>fmt(d,{weekday:'long',day:'numeric',month:'long'}),clock=d=>fmt(d,{hour:'numeric',minute:'2-digit',hour12:true}).toLowerCase(),nice=n=>n===n.toLowerCase()?n.replace(/(^|\s)\S/g,c=>c.toUpperCase()):n;
const here=d=>new Date(d).getTimezoneOffset()===-330?'':` That’s ${new Date(d).toLocaleString('en-IN',{weekday:'long',hour:'numeric',minute:'2-digit',hour12:true})} where you are.`;
const say=(h,p)=>{$('h').textContent=h;$('p').textContent=p||'';$('row').replaceChildren();$('e').textContent='';$('pickbox').hidden=true;$('q').hidden=true};
const btn=(t,f,c)=>{const b=document.createElement('button');b.textContent=t;if(c)b.className=c;b.onclick=async()=>{b.disabled=true;try{await f()}finally{b.disabled=false}};$('row').append(b);return b};
const api=async(u,b)=>{const r=await fetch(u,b?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)}:{}),j=await r.json().catch(()=>({error:'down'}));return j};
const down=()=>say('This page isn’t opening.','It’s a problem on our side. Try again in a few minutes. Your booking hasn’t changed.');
let chosen=null;
async function times(){
  const paid=times.t&&await api('/api/pay',{t:times.t,do:'view'}),j=paid||await api('/api/slots');if(!j.slots)return down();chosen=null;$('pickbox').hidden=false;const by={};j.slots.forEach(s=>(by[day(s)]??=[]).push(s));
  if(!j.slots.length)$('e').textContent='Every time is taken this week. A new evening opens each day, so try tomorrow.';
  $('days').replaceChildren(...Object.entries(by).map(([d,l])=>{const v=document.createElement('div'),s=document.createElement('span'),p=document.createElement('p');s.textContent=d.replace(',','');l.forEach(x=>{const b=document.createElement('button');b.type='button';b.textContent=clock(x);b.setAttribute('aria-pressed','false');b.onclick=()=>{chosen=x;$('e').textContent='';document.querySelectorAll('.days button').forEach(o=>o.setAttribute('aria-pressed',o===b))};p.append(b)});v.append(s,p);return v}));
}
const wrong={taken:'Someone has just taken that time. Pick another one.',closed:'This call has started or was cancelled, so it can’t be changed.',used:'This gift has already been used.',late:'This gift was for your birthday only, and the day has passed.',slow:'That’s a lot of changes for one day. Try again tomorrow, or write to hello@varadbidwai.com.'};
async function booking(){
  const t=Q.get('t'),j=await api('/api/manage?t='+encodeURIComponent(t));if(j.error==='down')return down();
  if(!j.booking)return say('We can’t find that call.','Check that you opened the whole link from your email.');
  const b=j.booking;move.long=b.kind==='paid';if(b.status==='held')return say('One tap to go.','Open the email we sent you and press “Yes, keep my time”.');if(b.status==='cancelled'&&b.kind==='paid')return say('This call was cancelled.',b.refund?'Everything you paid is going back the way you paid it. Banks can take a few days to show it.':'Nothing was taken for it.');if(b.status==='cancelled')return say('This call was cancelled.','You’re welcome back any time. Your free call is still yours.'),btn('Choose a new time',()=>{location.href='/'});
  if(b.again&&b.status==='no_show')return say('Let’s find another time.','Your thirty minutes are still paid for.'),btn('Pick another time',()=>move(t));
  if(Date.parse(b.ends_at)<Date.now())return say(`Thank you, ${nice(b.name)}.`,`We talked on ${day(b.starts_at)}.`),b.status!=='no_show'&&btn('Tell Varad how it went',()=>{location.href='/call?t='+encodeURIComponent(t)}),b.buy&&b.status!=='no_show'&&btn('Talk for longer, or get it in writing',()=>{location.href='/buy?t='+encodeURIComponent(t)},'quiet');
  say(`${day(b.starts_at)}, ${clock(b.starts_at)}`,`Your call with Varad, India time.${here(b.starts_at)}`);$('q').hidden=!b.question;$('q').textContent=b.question||'';
  if(b.status==='confirmed'&&Date.parse(b.starts_at)>Date.now()){btn('Open my call',()=>{location.href='/call?t='+encodeURIComponent(t)});btn('Move it',()=>move(t),'quiet');btn('Cancel it',()=>cancel(t),'quiet')}else btn('Open my call',()=>{location.href='/call?t='+encodeURIComponent(t)});
}
async function move(t){
  say('When suits you better?','Times are in India time.');times.t=move.long?t:null;await times();
  btn('Keep this time',async()=>{if(!chosen)return $('e').textContent='Pick one of the times first.';const j=await api('/api/manage',{t,do:'move',starts_at:chosen});if(j.ok)return done(j);$('e').textContent=wrong[j.error]||'That didn’t go through. Try again.';if(j.error==='taken')await times()});btn('Leave it as it was',booking,'quiet');
}
async function cancel(t){say('Cancel this call?',move.long?'Everything you paid goes back the way you paid it. Banks can take a few days to show it.':'Someone else will be able to take the time. You can book again whenever you like.');btn('Yes, cancel it',async()=>{const j=await api('/api/manage',{t,do:'cancel'});if(j.ok)return booking();$('e').textContent=wrong[j.error]||'That didn’t go through. Try again.'});btn('No, keep it',booking,'quiet')}
function done(j){const first=!!Q.get('ok')&&!done.did;done.did=1;history.replaceState(null,'','?t='+j.token);say(first?'You’re booked.':'That’s settled.',`${day(j.starts_at)}, ${clock(j.starts_at)}, India time.${here(j.starts_at)} ${j.mailed?'A fresh email with your link is on its way.':'We couldn’t send the email just now, so please save this page. It has everything you need.'}`);btn('See my call',booking)}
async function gift(g){
  const j=await api('/api/manage?gift='+encodeURIComponent(g));if(j.error==='down')return down();if(!j.gift)return say('We can’t find that gift.','Check that you opened the whole link from your email.');
  if(j.gift.used)return say('You’ve already chosen a time.','The details are in your email.');if(!j.gift.today)return say('This one has passed.','The birthday call can only be claimed on the day itself.');
  say(`Happy birthday, ${nice(j.gift.name)}.`,'Fifteen minutes with Varad, free. Choose a time, India time.');await times();$('ask').hidden=false;
  btn('Keep this time',async()=>{if(!chosen)return $('e').textContent='Pick one of the times first.';const r=await api('/api/manage',{gift:g,starts_at:chosen,question:$('qu').value});if(r.ok)return done(r);$('e').textContent=wrong[r.error]||'That didn’t go through. Try again.';if(r.error==='taken')await times()});
}
function stop(u){say('Stop the letters?','You won’t get newsletters, offers or birthday emails. Emails about a call you’ve booked will still come.');btn('Yes, stop them',async()=>{const j=await api('/api/unsubscribe',{t:u});j.ok?say('Done.','No more letters.'):$('e').textContent='That didn’t go through. Try again.'})}
async function keep(o){say('Keep this time?','Press the button and it’s yours.');btn('Yes, keep my time',async()=>{const j=await api('/api/manage',{ok:o});if(j.ok)return done(j);if(j.error==='late'){say('That time has gone back.','It’s held for 30 minutes. Pick again, it only takes a minute.');return btn('Pick a time',()=>{location.href='/'})}$('e').textContent='That didn’t go through. Try again.'})}
(Q.get('ok')?keep(Q.get('ok')):Q.get('gift')?gift(Q.get('gift')):Q.get('stop')?Promise.resolve(stop(Q.get('stop'))):Q.get('t')?booking():Promise.resolve(say('Open this page from your email.','The link in your email knows which call is yours.'))).catch(down);
