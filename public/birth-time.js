const $=i=>document.getElementById(i),NS='http://www.w3.org/2000/svg',MON=['January','February','March','April','May','June','July','August','September','October','November','December'];
const SIGN=['','Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'],WORD={Su:'Sun',Mo:'Moon',Ma:'Mars',Me:'Mercury',Ju:'Jupiter',Ve:'Venus',Sa:'Saturn',Ra:'Rahu',Ke:'Ketu'};
$('m').append(new Option('Choose',''),...MON.map((x,i)=>new Option(x,i+1)));
const full=p=>`${p[0]}, ${p[1]}`,low=s=>s.toLowerCase().trim();
const towns=v=>{v=low(v);if(v.length<2)return[];const a=PLACES.filter(p=>low(full(p)).startsWith(v)),b=PLACES.filter(p=>!a.includes(p)&&low(p[0]).includes(v));return[...a,...b]};
$('c').addEventListener('input',()=>$('towns').replaceChildren(...towns($('c').value).slice(0,8).map(p=>new Option(full(p)))));
const say=(id,m)=>{$('e').textContent=m;if(id){$(id).setAttribute('aria-invalid','true');$(id).focus()}},whole=id=>/^\d+$/.test($(id).value.trim())?+$(id).value:NaN,mins=n=>`${n} ${n===1?'minute':'minutes'}`;
const clock=t=>{t=((t%1440)+1440)%1440;return`${(t/60|0)%12||12}:${String(t%60).padStart(2,'0')} ${t<720?'am':'pm'}`};
$('f').onsubmit=e=>{e.preventDefault();$('e').textContent='';document.querySelectorAll('[aria-invalid]').forEach(x=>x.removeAttribute('aria-invalid'));
  const d=whole('d'),m=+$('m').value,y=whole('y'),h=whole('h'),n=whole('n'),ap=$('ap').value,now=new Date(Date.now()+198e5);
  if(!(d>=1&&d<=31))return say('d','What day were you born? A number from 1 to 31.');if(!m)return say('m','Choose the month.');if(!(y>=1906&&y<=now.getUTCFullYear()))return say('y','Add the full year, like 1998.');
  if(d>new Date(Date.UTC(y,m,0)).getUTCDate())return say('d',`${MON[m-1]} ${y} has only ${new Date(Date.UTC(y,m,0)).getUTCDate()} days.`);
  if(!(h>=1&&h<=12))return say('h','Add the hour, from 1 to 12.');if(!(n>=0&&n<=59))return say('n','Add the minutes, from 0 to 59.');if(!ap)return say('ap','Was that am or pm?');
  const v=low($('c').value),hit=PLACES.filter(p=>low(full(p))===v),named=PLACES.filter(p=>low(p[0])===v||low(p[0]).startsWith(v+' (')||low(p[0]).includes('('+v+')')),L=hit.length?hit:named;
  if(!L.length)return say('c','Choose your birthplace from the list. If it’s missing, pick the nearest town.');if(L.length>1)return say('c',`There’s more than one ${L[0][0]}. Add the state, like ${full(L[0])}.`);
  const T=(h%12+(ap==='pm'?12:0))*60+n;if(Date.UTC(y,m-1,d,0,T)>now)return say('y','That time hasn’t happened yet.');
  $('c').value=full(L[0]);work({y,m,d,T,p:L[0],u:+$('u').value});
};
function work({y,m,d,T,p,u}){
  const at=k=>Kundli.cast(y,m,d,0,T+k,p[2],p[3]),up=k=>at(k).houses[0].sign,K=at(0),s=K.houses[0].sign;
  // step out until the sign changes, then narrow it to the minute
  const edge=way=>{let k=0;do k+=way*10;while(up(k)===s&&Math.abs(k)<400);let a=k-way*10,b=k;while(Math.abs(b-a)>1){const c=(a+b)/2|0;up(c)===s?a=c:b=c}return b};
  const b0=edge(-1),b1=edge(1),near=-b0<=b1?b0:b1,gap=Math.abs(near)-1,before=s===1?12:s-1,later=s%12+1,safe=gap>=u,other=near<0?before:later;
  $('oh').textContent=safe?`Yes. ${SIGN[s]} was rising.`:`Check it first. It’s ${SIGN[s]} or ${SIGN[other]}.`;
  $('op').textContent=safe?`Your time could be wrong by ${mins(gap)} and your lagna would still be ${SIGN[s]}. That’s more room than you need.`
    :gap?`At ${clock(T)} it’s ${SIGN[s]}. But ${mins(gap+1)} ${near<0?'earlier':'later'} it becomes ${SIGN[other]}, ${u===2?'and even a certificate can be rounded by that much. Mention it to whoever reads your chart.':`and you said the time could be off by ${u===60?'an hour':u===30?'half an hour':mins(u)}. Look for a written record before you trust the houses.`}`
    :`At ${clock(T)} it’s ${SIGN[s]}, but the sign changes right at that minute. Even a written record may not settle it, so mention this to whoever reads your chart.`;
  bar({T,b0,b1,s,before,later,u});draw(K);
  const moon=K.houses.find(x=>x.in.includes('Mo')).sign,m2=k=>at(k).houses.find(x=>x.in.includes('Mo')).sign,ms=m2(-u)!==moon?m2(-u):m2(u)!==moon?m2(u):0;
  $('moon').textContent=ms?`Your Moon was in ${SIGN[moon]}, but it was changing signs around then. It could be ${SIGN[ms]}.`:`Your Moon was in ${SIGN[moon]}, and that holds even if the time is off as much as you said.`;
  $('ifoff').textContent=safe?'The houses in this chart hold too, so you can use it as it is.':`If ${SIGN[other]} was rising, every planet here moves one house ${near<0?'later':'earlier'}.`;
  $('out').hidden=false;$('out').focus({preventScroll:true});$('out').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth',block:'start'});
}
function bar({T,b0,b1,s,before,later,u}){
  const g=$('bar'),pad=22,a=Math.min(b0,-u)-pad,z=Math.max(b1,u)+pad,X=k=>(k-a)/(z-a)*600,add=(t,o,x)=>{const e=document.createElementNS(NS,t);for(const k in o)e.setAttribute(k,o[k]);if(x)e.textContent=x;g.append(e)};g.replaceChildren();
  add('rect',{x:0,y:40,width:X(b0),height:34,fill:'#d9c69c'});add('rect',{x:X(b0),y:40,width:X(b1)-X(b0),height:34,fill:'#1c2136'});add('rect',{x:X(b1),y:40,width:600-X(b1),height:34,fill:'#d9c69c'});
  add('rect',{x:X(-u),y:74,width:X(u)-X(-u),height:7,fill:'#96190f'});add('path',{d:`M${X(0)} 34V81`,stroke:'#e8a33d','stroke-width':4});
  const side=k=>X(k)<90?'start':X(k)>510?'end':'middle',fix=k=>X(k)<90?0:X(k)>510?600:X(k);
  add('text',{x:fix(0),y:24,'text-anchor':side(0)},`You, ${clock(T)}`);add('text',{x:0,y:110,class:'s'},`${SIGN[before]} until ${clock(T+b0)}`.replace(/(\d+:\d+ [ap]m)/,'$1'));add('text',{x:600,y:110,class:'s','text-anchor':'end'},`${SIGN[later]} from ${clock(T+b1)}`);
  g.setAttribute('aria-label',`${SIGN[s]} was rising from ${clock(T+b0+1)} to ${clock(T+b1-1)}. You were born at ${clock(T)}, give or take ${mins(u)}.`);
}
/* the same North Indian layout as the rest of the site */
const NUM=[[.5,.435],[.25,.2],[.2,.25],[.435,.5],[.2,.75],[.25,.8],[.5,.565],[.75,.8],[.8,.75],[.565,.5],[.8,.25],[.75,.2]];
function spots(i,n){const o=[],f=n>5?(i%3?.66:.8):1,g=.078*f,split=n<4?[n]:n<6?[3,n-3]:[5,n-5];
  if(i%3===0){const c=[[.5,.225],[.225,.5],[.5,.775],[.775,.5]][i/3],per=n<3?n:n<5?2:3,rows=Math.ceil(n/per);for(let k=0;k<n;k++){const r=k/per|0,m=Math.min(per,n-r*per);o.push([c[0]+(k%per-(m-1)/2)*.1*f,c[1]+(r-(rows-1)/2)*g])}}
  else if([1,11,5,7].includes(i)){const x=i===1||i===5?.25:.75,up=i===1||i===11;split.forEach((m,r)=>{for(let k=0;k<m;k++)o.push([x+(k-(m-1)/2)*.1*f,up?.062+r*g:.938-r*g])})}
  else{const y=i===2||i===10?.25:.75,l=i===2||i===4;split.forEach((m,r)=>{for(let k=0;k<m;k++)o.push([l?.065+r*.092*f:.935-r*.092*f,y+(k-(m-1)/2)*g])})}return o}
function draw(K){const s=document.createElementNS(NS,'svg'),add=(t,a,x)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);if(x)e.textContent=x;s.append(e)};s.setAttribute('viewBox','-1 -1 102 102');s.setAttribute('class','kundli');s.setAttribute('role','img');
  add('path',{d:'M0 0H100V100H0ZM0 0L100 100M100 0L0 100M50 0L100 50L50 100L0 50Z'});K.houses.forEach((h,i)=>{add('text',{x:NUM[i][0]*100,y:NUM[i][1]*100,class:'n'},String(h.sign));const q=spots(i,h.in.length);h.in.forEach((p,k)=>add('text',{x:q[k][0]*100,y:q[k][1]*100},p))});
  s.setAttribute('aria-label',`${SIGN[K.houses[0].sign]} rising. `+K.houses.flatMap((h,i)=>h.in.filter(p=>WORD[p]).map(p=>`${WORD[p]} in ${SIGN[h.sign]}, house ${i+1}`)).join('. '));$('k').replaceChildren(s)}
