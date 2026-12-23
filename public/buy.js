const $=i=>document.getElementById(i),IN={timeZone:'Asia/Kolkata'},fmt=(d,o)=>new Intl.DateTimeFormat('en-IN',{...IN,...o}).format(new Date(d)),day=d=>fmt(d,{weekday:'long',day:'numeric',month:'long'}),clock=d=>fmt(d,{hour:'numeric',minute:'2-digit',hour12:true}).toLowerCase();
// the private link leaves the address bar before Razorpay's script is let in
const t=new URLSearchParams(location.search).get('t')||(history.state&&history.state.t);history.replaceState({t},'','/buy');
const api=async b=>{try{const r=await fetch('/api/pay',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({t,...b})});return await r.json()}catch{return{error:'down'}}};
const WRONG={taken:'Someone has just taken that time. Pick another one.',have:'You’ve already bought this reading. It’s on its way.',soon:'Paying isn’t open yet.',later:'This opens after your first call.',slow:'That’s a lot of tries for one day. Try again tomorrow, or write to hello@varadbidwai.com.',price:'The price has changed since you opened this page. Have a look, then try again.'},oops=j=>$('e').textContent=WRONG[j.error]||'That didn’t go through, and nothing was taken. Try again in a minute.';
const say=(h,p)=>{$('h').textContent=h;$('p').textContent=p||'';$('p').hidden=!p;for(const i of['choose','pick','fine'])$(i).hidden=true;$('row').replaceChildren();$('e').textContent=''};
const btn=(x,f,c)=>{const b=document.createElement('button');b.type='button';b.textContent=x;if(c)b.className=c;b.onclick=async()=>{b.disabled=true;$('e').textContent='';try{await f(b)}finally{b.disabled=false}};$('row').append(b);return b};
let v=null,chosen=null;
const early=(now,later,until)=>until&&now<later?`₹${now} until ${day(until)}, then ₹${later}.`:`₹${now}.`;
async function home(note){
  v=await api({do:'view'});if(v.error==='unknown')return say('We can’t find that call.','Open this page from the link in your email.');if(v.error)return say('This page isn’t opening.','It’s a problem on our side. Try again in a few minutes.');
  if(!v.over)return say('This opens after your call.','First we talk, free. Then you decide if you want more.');
  if(!v.open)return say('This opens soon.','If you’d like to talk for longer before then, write to hello@varadbidwai.com.');
  say('Still thinking about it?',v.test?'Test mode. Only you can see this, and no real money moves.':'');$('choose').hidden=false;$('pdf').hidden=!v.pdf_ok;$('fine').hidden=false;
  $('cp').textContent=`Enough time for more than one question. ${early(v.call,v.call_later,v.call_until)}`;
  $('rp').textContent=v.has_pdf?'You’ve bought this one. It reaches your email within seven days of paying.':`Varad writes it himself from your chart: a letter to you, then a page for each of the next three months. It’s his interpretation, not a promise about what will happen. It comes to your email as a PDF within seven days. ${early(v.pdf,v.pdf_later,v.pdf_until)}`;
  $('rb').textContent=`Pay ₹${v.pdf}`;$('rb').hidden=v.has_pdf;if(note)$('e').textContent=note;
}
$('rb').onclick=async()=>{const b=$('rb');b.disabled=true;$('e').textContent='';try{await buy({what:'reading',rupees:v.pdf})}finally{b.disabled=false}};
$('cb').onclick=()=>times();
function times(note){
  chosen=null;say('Pick your thirty minutes.','Times are in India time.');$('pick').hidden=false;$('fine').hidden=false;const by={};v.slots.forEach(s=>(by[day(s)]??=[]).push(s));
  if(!v.slots.length)$('e').textContent='Every time is taken this week. A new evening opens each day, so try tomorrow.';
  $('days').replaceChildren(...Object.entries(by).map(([d,l])=>{const x=document.createElement('div'),s=document.createElement('span'),p=document.createElement('p');s.textContent=d.replace(',','');for(const a of l){const b=document.createElement('button');b.type='button';b.textContent=clock(a);b.setAttribute('aria-pressed','false');b.onclick=()=>{chosen=a;$('e').textContent='';document.querySelectorAll('.days button').forEach(o=>o.setAttribute('aria-pressed',o===b))};p.append(b)}x.append(s,p);return x}));
  btn(`Pay ₹${v.call}`,async()=>{if(!chosen)return $('e').textContent='Pick one of the times first.';await buy({what:'call',starts_at:chosen,question:$('qu').value,rupees:v.call})});btn('Go back',()=>home(),'quiet');if(note)$('e').textContent=note;
}
let script;const razorpay=()=>script??=new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://checkout.razorpay.com/v1/checkout.js';s.onload=ok;s.onerror=()=>{script=null;s.remove();no()};document.head.append(s)});
async function buy(b){
  try{await razorpay()}catch{return $('e').textContent='The payment window didn’t load. Check your connection, or turn off your ad blocker for this page.'}
  const o=await api({do:'start',...b});
  if(o.error==='taken'||o.error==='price'){const x=await api({do:'view'});if(!x.error)v=x;return b.what==='call'?times(WRONG[o.error]):home(WRONG[o.error])}if(!o.ok)return oops(o);
  await new Promise(done=>{const r=new Razorpay({key:o.key,order_id:o.order,amount:o.paise,currency:'INR',name:'Varad Bidwai',description:b.what==='call'?`30-minute call, ${day(b.starts_at)}, ${clock(b.starts_at)}`:'Three-month written reading',prefill:{name:o.name,email:o.email},theme:{color:'#1c2136'},timeout:900,retry:{enabled:true},
    handler:()=>{done();settle(o.id,b)},modal:{confirm_close:true,ondismiss:()=>{done();closed(o.id,b)}}});r.open()});
}
// they shut the window: most didn't pay, but a UPI payment may still be on its way
async function closed(id,b){const j=await api({do:'check',id});if(j.ok)return finished(j,b);$('e').textContent='You haven’t paid. '+(b.what==='call'?'We’re holding that time for 20 minutes, in case your bank is still working on it.':'If your bank says you did, wait a minute. We’ll email you as soon as it reaches us.')}
async function settle(id,b){say('Checking with Razorpay.','This takes a few seconds. Please keep this page open.');for(let n=0;n<8;n++){const j=await api({do:'check',id});if(j.ok)return finished(j,b);await new Promise(r=>setTimeout(r,2000+n*700))}
  say('Your bank is still working on it.','You can close this page. We’ll email you the moment it goes through. If it doesn’t, the money goes back to you by itself.');btn('Check again',()=>settle(id,b))}
function finished(j,b){
  if(j.outcome==='call'){say('You’re booked.',`${day(b.starts_at)}, ${clock(b.starts_at)}, India time. `+(j.mailed?'Your link and receipt are in your email.':'The email didn’t go just now, so open your call below and save that page.'));return btn('See my call',()=>{location.href='/manage?t='+encodeURIComponent(j.token)})}
  if(j.outcome==='reading')return say('Thank you. It’s being written.','Your reading reaches your email within seven days. The receipt is there now.');
  if(j.outcome==='double')return say('You’d already paid for this.','The second payment is going back to you. We’ve emailed you about it.');
  say('That time had just gone.','Your payment came through too late to keep it, so all of it is going back to you. I’m sorry.');btn('Pick another time',async()=>{await home();if(v.open)times()});
}
t?home():say('Open this page from your email.','The link there knows which call was yours.');
