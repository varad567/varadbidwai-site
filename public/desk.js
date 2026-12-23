// Scene two: inside, at the desk. Birth details, the kundli, a time.
{
const $=i=>document.getElementById(i),desk=$('desk'),dk=$('dk'),still=matchMedia('(prefers-reduced-motion:reduce)').matches,cl=x=>Math.min(1,Math.max(0,x)),mix=(a,b,t)=>a+(b-a)*t;
const MON='January February March April May June July August September October November December'.split(' '),DAYS='Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ');
const SIGNS='Aries Taurus Gemini Cancer Leo Virgo Libra Scorpio Sagittarius Capricorn Aquarius Pisces'.split(' ');
/* towns: suggestions as they type; a bare name means the biggest town of that name */
const flat=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim(),TOWNS=PLACES.map(p=>({p,full:`${p[0]}, ${p[1]}`,k:flat(`${p[0]}, ${p[1]}`),names:[p[0],...p[0].split(/[()]/)].map(flat).filter(Boolean)}));
const town=t=>{const q=flat(t);if(!q)return[];const one=TOWNS.find(x=>x.k===q);return one?[one]:TOWNS.filter(x=>x.names.includes(q))};
const hint=()=>{const q=flat($('bc').value);$('cities').replaceChildren(...(q.length<2?TOWNS.slice(0,8):[...TOWNS.filter(x=>x.names.some(n=>n.startsWith(q))),...TOWNS.filter(x=>x.names.every(n=>!n.startsWith(q))&&x.k.includes(q))].slice(0,8)).map(x=>new Option(x.full)))};$('bc').addEventListener('input',hint);hint();
MON.forEach((m,i)=>$('bm').append(new Option(m,i+1)));
const ist=()=>new Date(Date.now()+5.5*36e5); // read with UTC getters

/* ---- the room ---- */
const HORIZON=572;let W,H,view,gl,u,up=0,on=false,ready=null,prog,raf=0,live=false;
function lay(){
  W=innerWidth;H=innerHeight;const a=W/H,ww=mix(1180,2600,cl((a-.6)/.9)),hh=ww/a,s=W/ww,two=W>=900;
  // the paper starts just below the far edge of the desk
  const edge=H<520?70:two?Math.min(H*.285,HORIZON*s):Math.min(H*.25,HORIZON*s);
  view={x:1300-ww/2,y:HORIZON-edge/s,w:ww,h:hh};if(!two)view.x=Math.max(0,1255-ww/2);
  desk.style.setProperty('--top',edge+(H<520?14:two?34:26)+'px');
  if(live){const d=Math.min(devicePixelRatio||1,2);dk.width=W*d;dk.height=H*d;gl.viewport(0,0,dk.width,dk.height);if(still&&on)paint(0)}
}
const img=s=>new Promise((r,j)=>{const i=new Image;i.onload=()=>r(i);i.onerror=j;i.src=s});
function room(){return ready||(ready=(async()=>{
  gl=dk.getContext('webgl',{antialias:false,alpha:false});if(!gl)throw Error('no webgl');
  const big=innerWidth>=900&&gl.getParameter(gl.MAX_TEXTURE_SIZE)>=4096,[a,b]=await Promise.all([img(big?'desk-ink.webp':'desk-small.webp'),img('desk-light.png')]);
  const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o};prog=gl.createProgram();
  gl.attachShader(prog,sh(gl.VERTEX_SHADER,'attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x,1.-a.y);gl_Position=vec4(a*2.-1.,0.,1.);}'));
  gl.attachShader(prog,sh(gl.FRAGMENT_SHADER,`precision highp float;varying vec2 v;uniform sampler2D ink,lit;uniform vec4 view;uniform float pen,t,beat,glow;
float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){vec2 S=vec2(2600.,2200.),w=view.xy+v*view.zw,q=w+(vec2(n(w/46.+beat*17.3),n(w/46.+40.+beat*9.1))-.5)*1.7;
vec3 m=texture2D(lit,q/S).rgb;
// flames lean and stretch, steam curls
float f=step(.4,m.b)*step(m.b,.7),st=step(.7,m.b),k=clamp((372.-q.y)/62.,0.,1.);
q.x+=f*k*k*(sin(t*5.1+floor(q.x/50.))*3.2+sin(t*8.7+floor(q.x/50.)*2.)*1.7);q.y+=f*k*sin(t*6.3+floor(q.x/50.)*1.7)*2.4;
q.x+=st*sin(t*1.6+q.y/17.)*4.;
vec2 uv=q/S;float i=(uv.y<0.||uv.x<0.||uv.x>1.||uv.y>1.)?0.:texture2D(ink,uv).r;m=texture2D(lit,uv).rgb;
i*=smoothstep(m.r-.012,m.r+.012,pen);
float l=pow(clamp(m.g*1.2-.04,0.,1.),.75),d=distance(w*vec2(.86,1.),vec2(778.,330.));
vec3 warm=mix(vec3(1.,.67,.30),vec3(1.,.80,.50),glow)*(.86+.14*glow),cool=vec3(.56,.65,.80)*.72;
vec3 c=mix(cool,warm*mix(1.,.74,smoothstep(200.,1100.,d)),l);if(m.b>.4&&m.b<.7)c=vec3(1.,.89,.64);
vec3 bg=vec3(.045,.058,.110)+vec3(.115,.056,.008)*exp(-d*d/230000.)*glow*smoothstep(0.,.1,pen);
gl_FragColor=vec4(mix(bg,c,i),1.);}`));
  gl.bindAttribLocation(prog,0,'a');gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error('link');gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  u={};for(const k of['ink','lit','view','pen','t','beat','glow'])u[k]=gl.getUniformLocation(prog,k);
  [[a,1],[b,0]].forEach(([im,fine],k)=>{let s=im;if(fine){const c=document.createElement('canvas');c.width=c.height=big?4096:2048;const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(im,0,0,c.width,c.height);s=c}
    const f=fine?gl.LUMINANCE:gl.RGB;gl.activeTexture(gl.TEXTURE0+k);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);gl.texImage2D(gl.TEXTURE_2D,0,f,f,gl.UNSIGNED_BYTE,s);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);if(fine)gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,fine?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR)});
  gl.uniform1i(u.ink,0);gl.uniform1i(u.lit,1);live=true;if(on){lay();up=performance.now();begin()}
})().catch(e=>{gl=null;live=false;desk.classList.add('bare');console.info('Desk without the drawing.',e.message)}))}
let last=0;
const begin=()=>{if(!live)return;if(still)paint(0);else{cancelAnimationFrame(raf);raf=requestAnimationFrame(loop)}};
function paint(now){const t=still?9:(now-up)/1000,k=cl(t/3.4);gl.uniform4f(u.view,view.x,view.y,view.w,view.h);gl.uniform1f(u.pen,still?1.1:.05+k*k*(3-2*k)*.5+k*.6);gl.uniform1f(u.t,still?0:t);gl.uniform1f(u.beat,still?0:Math.floor(t*6)%7);
  gl.uniform1f(u.glow,still?.85:.76+.14*Math.sin(t*1.7)*Math.sin(t*.9+1)+.10*Math.sin(t*9.1)*Math.sin(t*3.7));gl.drawArrays(gl.TRIANGLE_STRIP,0,4)}
function loop(n){if(!on||!live)return;if(n-last>30){last=n;paint(n)}raf=requestAnimationFrame(loop)}
addEventListener('resize',()=>{if(on){const f=document.activeElement;if(f&&/INPUT|SELECT/.test(f.tagName)&&innerWidth===W)return;lay();if(desk.dataset.step==='2')finish();else if(drawn)chart(true)}});

/* ---- coming in, going back ---- */
const tuck=()=>{const low=desk.dataset.step==='3'&&innerWidth<900&&innerHeight>=520;($(low?'under':'leaf')).append($('plain'),$('letters'),$('edge'))};
addEventListener('resize',()=>tuck());
window.Desk={warm:room,again(){fetchTimes().then(()=>{pick=null;days()});for(const e of document.querySelectorAll('.once'))e.hidden=!!moving;days();on=true;desk.hidden=false;lay();step('3');up=performance.now()-9000;begin();requestAnimationFrame(()=>requestAnimationFrame(()=>desk.classList.add('in')));$('th3').focus({preventScroll:true})},async open(question,back){
  await Promise.race([room(),new Promise(r=>setTimeout(r,2500))]);on=true;desk.hidden=false;lay();$('mine').textContent=question||'';$('mine').hidden=!question;$('mine2').textContent=question||'';$('mine2').hidden=!question;$('home').onclick=()=>{on=false;run++;if(moving&&kept){desk.classList.remove('in');setTimeout(()=>desk.hidden=true,still?0:700);return Morning.come(kept)}desk.classList.remove('in');desk.hidden=true;back()};
  if(desk.dataset.step==='2')finish();up=performance.now();begin()
  requestAnimationFrame(()=>requestAnimationFrame(()=>desk.classList.add('in')));setTimeout(()=>on&&$(desk.dataset.step==='3'?'th3':'dh').focus({preventScroll:true}),still?0:900);said=question;days();fetchTimes().then(ok=>{days();if(!ok)$('we').textContent='The call times aren’t loading. Check your connection and open this page again.'});
}};
const step=n=>{desk.dataset.step=n;if(n==='3')botUp();tuck();for(const e of desk.querySelectorAll('[data-on]'))e.hidden=!e.dataset.on.includes(n)};step('1');

/* ---- birth details ---- */
const int=id=>{const v=$(id).value.trim();return/^\d+$/.test(v)?+v:NaN};
function birth(){
  const bad=(id,m)=>({id,m}),d=int('bd'),m=+$('bm').value,y=int('by'),h=int('bh'),n=int('bn'),yr=ist().getUTCFullYear(),cs=town($('bc').value),c=cs[0];
  if(!(d>=1&&d<=31))return bad('bd','What day were you born? A number from 1 to 31.');if(!m)return bad('bm','Choose the month.');if(!(y>=1946&&y<=yr))return bad('by',`Add the full year, from 1946 to ${yr}.`);
  if(d>new Date(Date.UTC(y,m,0)).getUTCDate())return bad('bd',`${MON[m-1]} ${y} doesn’t have a ${d}th.`.replace(/(3)1th/,'$11st'));
  if(!(h>=1&&h<=12))return bad('bh','Add the hour, from 1 to 12.');if(!(n>=0&&n<=59))return bad('bn','Add the minutes, from 0 to 59.');if(!$('bp').value)return bad('bp','Was that am or pm?');if(!c)return bad('bc','Choose your birthplace from the list. If it’s missing, pick the nearest town. Your chart will say if that could change anything.');if(cs.length>1)return{id:'bc',m:`There’s more than one ${c.p[0]}. Which state?`,pick:cs};
  if(Date.UTC(y,m-1,d)>Date.now()+5.5*36e5)return bad('by','That day hasn’t come yet.');
  const H=h%12+($('bp').value==='pm'?12:0);if(Date.UTC(y,m-1,d,H,n)-5.5*36e5>Date.now())return bad('by','That moment hasn’t come yet.');
  {const a=ist();if(Date.UTC(y+18,m-1,d)>Date.UTC(a.getUTCFullYear(),a.getUTCMonth(),a.getUTCDate()))return bad('by','Calls are for people aged 18 and over.')}
  return{ok:1,send:{birth_date:`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`,birth_time:`${String(H).padStart(2,'0')}:${String(n).padStart(2,'0')}`,birth_place:c.full},seed:[d,m,y,h,n,c.k].join(),k:Kundli.cast(y,m,d,H,n,c.p[2],c.p[3]),near2:Kundli.shaky(y,m,d,H,n,c.p[2],c.p[3],2),near5:Kundli.shaky(y,m,d,H,n,c.p[2],c.p[3],5),date:`${d} ${MON[m-1]} ${y}`,time:`${h}.${String(n).padStart(2,'0')} ${$('bp').value}`,c:c.full};
}
const tell=(box,r)=>{$(box).textContent=r.m;if(box==='be')$('which').replaceChildren(...(r.pick||[]).map(x=>{const b=document.createElement('button');b.type='button';b.textContent=x.p[1];b.onclick=()=>{$('bc').value=x.full;$('bc').removeAttribute('aria-invalid');$('which').replaceChildren();$('bf').requestSubmit()};return b}));const e=$(r.id);if(!e)return;e.setAttribute('aria-invalid','true');e.focus();e.addEventListener('input',()=>{e.removeAttribute('aria-invalid');$(box).textContent='';if(box==='be')$('which').replaceChildren()},{once:true})};
let born=null,drawn=false;
$('bf').onsubmit=async e=>{e.preventDefault();const b=birth();if(!b.ok)return tell('be',b);$('be').textContent='';$('which').replaceChildren();born=b;document.activeElement.blur();
  $('sig').textContent=`${b.date}, ${b.time}`;$('sig2').textContent=b.c;step('2');desk.scrollTo({top:0,behavior:still?'auto':'smooth'});if(await chart(still))finish(true)};
const finish=focus=>{if(!drawn||!$('leaf').classList.contains('signed'))chart(true);step('3');if(focus)$('th3').focus({preventScroll:true})};
$('redo').onclick=()=>{drawn=false;run++;ctx.clearRect(0,0,kc.width,kc.height);$('nib').style.opacity=0;$('leaf').classList.remove('signed');step('1');$('bd').focus()};

/* ---- the kundli, drawn with a dip pen ---- */
const kc=$('kc'),ctx=kc.getContext('2d');let run=0,skip=false;
const rng=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return()=>{h=Math.imul(h^h>>>15,2246822507);h=Math.imul(h^h>>>13,3266489909);return((h^=h>>>16)>>>0)/4294967296}};
function strokes(S,seed){
  const r=rng(seed),a=S*.075,b=S-a,m=S/2,g=S*.018,o=()=>(r()-.5)*S*.009,L=(x1,y1,x2,y2,w=1,over=.012)=>{const dx=x2-x1,dy=y2-y1,l=Math.hypot(dx,dy),k=over*S/l,A=[x1-dx*k+o(),y1-dy*k+o()],B=[x2+dx*k*.8+o(),y2+dy*k*.8+o()],nx=-dy/l,ny=dx/l,b1=(r()-.5)*S*.011,b2=(r()-.5)*S*.011,ph=r()*6,P=[];
    const n=Math.max(12,l/3|0);for(let i=0;i<=n;i++){const t=i/n,q=Math.sin(Math.PI*t)*b1+Math.sin(2*Math.PI*t)*b2+Math.sin(t*l/13+ph)*S*.0009;P.push([mix(A[0],B[0],t)+nx*q,mix(A[1],B[1],t)+ny*q,w*S*.0052*(.62+.55*Math.exp(-t*16)+.28*Math.sin(t*5+ph)*.35+.5*Math.exp(-(1-t)*22))])}return P};
  return[L(a,a,b,a),L(b,a,b,b),L(b,b,a,b),L(a,b,a,a),L(a,a,b,b,.82),L(b,a,a,b,.82),L(m,a,b,m,.95),L(b,m,m,b,.95),L(m,b,a,m,.95),L(a,m,m,a,.95),L(a-g,a-g,b+g,a-g,.42,0),L(b+g,a-g,b+g,b+g,.42,0),L(b+g,b+g,a-g,b+g,.42,0),L(a-g,b+g,a-g,a-g,.42,0)];
}
const dab=(P,i,j)=>{for(let k=Math.max(1,i);k<=j;k++){const p=P[k-1],q=P[k];ctx.lineWidth=(p[2]+q[2])/2*2;ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);ctx.stroke()}};
function blot(p,s){ctx.beginPath();ctx.arc(p[0],p[1],p[2]*s,0,7);ctx.fill()}
/* what goes in each house: the sign's number, then whoever is there */
const NUM=[[.5,.435],[.25,.2],[.2,.25],[.435,.5],[.2,.75],[.25,.8],[.5,.565],[.75,.8],[.8,.75],[.565,.5],[.8,.25],[.75,.2]];
function spots(i,n){const o=[],tight=n>5?(i%3?.66:.8):1,g=.078*tight;
  if(i%3===0){const c=[[.5,.225],[.225,.5],[.5,.775],[.775,.5]][i/3],per=n<3?n:n<5?2:3,rows=Math.ceil(n/per);for(let k=0;k<n;k++){const r=k/per|0,m=Math.min(per,n-r*per);o.push([c[0]+(k%per-(m-1)/2)*.1*tight,c[1]+(r-(rows-1)/2)*g])}}
  else if([1,11,5,7].includes(i)){const x=i===1||i===5?.25:.75,up=i===1||i===11,rows=n<4?[n]:n<6?[3,n-3]:[5,n-5];rows.forEach((m,r)=>{for(let k=0;k<m;k++)o.push([x+(k-(m-1)/2)*.1*tight,up?.062+r*g:.938-r*g])})}
  else{const y=i===2||i===10?.25:.75,l=i===2||i===4,cols=n<4?[n]:n<6?[3,n-3]:[5,n-5];cols.forEach((m,r)=>{for(let k=0;k<m;k++)o.push([l?.065+r*.092*tight:.935-r*.092*tight,y+(k-(m-1)/2)*g])})}
  return{o,f:tight}}
function words(S){const a=S*.075,w=S*.85,P=(x,y)=>[a+x*w,a+y*w],W=[];
  born.k.houses.forEach((h,i)=>{const[x,y]=P(...NUM[i]);W.push({t:String(h.sign),x,y,z:S*.038,num:1})});
  born.k.houses.forEach((h,i)=>{const q=spots(i,h.in.length);h.in.forEach((t,k)=>{const[x,y]=P(...q.o[k]);W.push({t,x,y,z:S*.057*q.f})})});return W}
function put(w,part){ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=w.num?`600 ${w.z}px Mukta,sans-serif`:`${w.z}px 'Nothing You Could Do',cursive`;ctx.fillStyle=w.num?'#a5281c':'#1c2136';
  if(part<1){ctx.beginPath();ctx.rect(w.x-w.z,w.y-w.z,w.z*2*part,w.z*2);ctx.clip()}
  ctx.fillText(w.t,w.x,w.y);if(!w.num){ctx.lineWidth=w.z*.035;ctx.strokeStyle='#1c2136';ctx.strokeText(w.t,w.x,w.y)}ctx.restore()}
function tellChart(){const k=born.k;kc.setAttribute('aria-label',`Your kundli. Rising sign ${SIGNS[k.houses[0].sign-1]}. `+k.houses.map((h,i)=>{const w=h.in.filter(x=>x!=='As');return w.length?`House ${i+1}, ${SIGNS[h.sign-1]}: ${w.map(x=>Kundli.NAMES[x]).join(', ')}.`:''}).filter(Boolean).join(' '));
  const at=p=>SIGNS[k.houses.find(h=>h.in.includes(p)).sign-1];$('plain').textContent=`${at('As')} was rising in the east at that minute, and the Moon was in ${at('Mo')}. The rest of the letters show where everything else stood.`;
  $('edge').textContent=born.near2?'Your rising sign changes within two minutes of this time, so check it against your birth record before the call.':born.near5?'Your rising sign changes within five minutes of this time. If you picked a nearby town instead of your own, tell Varad on the call.':''}
function chart(now){
  const id=++run,S=kc.clientWidth,d=Math.min(devicePixelRatio||1,2.5),nib=$('nib');kc.width=kc.height=S*d;ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,S,S);ctx.lineCap='round';ctx.strokeStyle=ctx.fillStyle='#1c2136';skip=false;drawn=true;
  const K=strokes(S,born.seed),T=words(S);tellChart();const end=()=>{for(const P of K){dab(P,1,P.length-1);blot(P[0],1.35);blot(P.at(-1),1.25)}T.forEach(w=>put(w,1));$('leaf').classList.add('signed');nib.style.transition='transform .7s ease,opacity .4s';nib.style.opacity=1;nib.style.transform=`translate(${S*1.04}px,${S*.42}px) rotate(38deg)`};
  if(now){end();return Promise.resolve(true)}
  const at=(x,y,lift)=>nib.style.transform=`translate(${x}px,${y-lift}px) rotate(${(x/S-.5)*7}deg)`;
  nib.style.transition='opacity .3s';nib.style.opacity=1;$('leaf').classList.remove('signed');
  return new Promise(res=>{let i=0,done=0,t0=performance.now()+200,from=[S*1.05,S*.2];
    const go=t=>{if(id!==run)return res(false);if(skip){ctx.clearRect(0,0,S,S);end();return res(true)}
      const P=K[i],L=Math.hypot(P[0][0]-P.at(-1)[0],P[0][1]-P.at(-1)[1])/S,hop=i%4===0||i===5?90:35,dur=(i>9?60:85)+L*(i>9?70:150),e=t-t0;
      if(e<hop){const k=cl(e/hop),s=k*k*(3-2*k);at(mix(from[0],P[0][0],s),mix(from[1],P[0][1],s),Math.sin(Math.PI*k)*S*.03)}
      else{const k=cl((e-hop)/dur),s=k<.5?2*k*k:1-Math.pow(2-2*k,2)/2,n=Math.round(s*(P.length-1));if(!done)blot(P[0],1.35);dab(P,done,n);done=n;at(P[n][0],P[n][1],0);
        if(k===1){blot(P.at(-1),1.25);from=P.at(-1);done=0;i++;t0=t;if(i===K.length)return requestAnimationFrame(write)}}
      requestAnimationFrame(go)};requestAnimationFrame(go);
    // then the names go in, house by house
    let j=0,s0=0,full=null;const write=t=>{if(id!==run)return res(false);if(skip){ctx.clearRect(0,0,S,S);end();return res(true)}
      if(!s0){s0=t;full=document.createElement('canvas');full.width=kc.width;full.height=kc.height;full.getContext('2d').drawImage(kc,0,0)}
      const w=T[j],hop=w.num?12:55,dur=w.num?22:95,e=t-s0;
      if(e<hop){const k=e/hop;at(mix(from[0],w.x-w.z*.5,k),mix(from[1],w.y+w.z*.2,k),w.num?0:Math.sin(Math.PI*k)*S*.022)}
      else{const k=cl((e-hop)/dur);if(!w.num){const x=(w.x-w.z)*1,y=w.y-w.z;ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(x*d|0,y*d|0,w.z*2*d+1|0,w.z*2*d+1|0);ctx.drawImage(full,x*d|0,y*d|0,w.z*2*d+1|0,w.z*2*d+1|0,x*d|0,y*d|0,w.z*2*d+1|0,w.z*2*d+1|0);ctx.restore()}
        if(!w.num||k===1)put(w,k);at(w.x+(k-.5)*w.z*1.1,w.y+w.z*(.22+.14*Math.sin(k*19)),0);
        if(k===1){const g=full.getContext('2d');g.clearRect(0,0,full.width,full.height);g.drawImage(kc,0,0);from=[w.x+w.z*.55,w.y+w.z*.2];s0=t;j++;if(j===T.length){$('leaf').classList.add('signed');nib.style.transition='transform .9s ease';nib.style.transform=`translate(${S*1.04}px,${S*.42}px) rotate(38deg)`;return setTimeout(()=>res(id===run),350)}}}
      requestAnimationFrame(write)}});
}
$('skip').onclick=()=>{skip=true};
$('leaf').addEventListener('click',()=>{if(desk.dataset.step==='2')skip=true});

/* ---- a time: three a day, a week ahead ---- */
const LIVE=document.documentElement.dataset.live==='1';
let TIMES=[[18,0],[18,30],[19,0]],CLOSED=['2026-12-25'],OPEN=null,moving=null,kept=null,said=null;let D=[],sel=0,pick=null;const tl=t=>`${t[0]%12||12}:${String(t[1]).padStart(2,'0')} ${t[0]<12?'am':'pm'}`;
/* on the real site the times come from the booking database and nowhere else */
async function fetchTimes(){if(!LIVE)return true;try{const r=await fetch('/api/slots'),j=await r.json();if(!j.slots)throw 0;OPEN={};for(const s of j.slots){const d=new Date(Date.parse(s)+198e5);(OPEN[d.toISOString().slice(0,10)]??=[]).push([d.getUTCHours(),d.getUTCMinutes()])}return true}catch{OPEN={};return false}}
function days(){const n=ist(),min=n.getUTCHours()*60+n.getUTCMinutes();D=[...Array(8)].map((_,i)=>{const d=new Date(Date.UTC(n.getUTCFullYear(),n.getUTCMonth(),n.getUTCDate()+i)),key=d.toISOString().slice(0,10),times=(LIVE?OPEN?.[key]||[]:TIMES).filter(t=>i||t[0]*60+t[1]>min+30);return{key,day:DAYS[d.getUTCDay()],n:d.getUTCDate(),m:MON[d.getUTCMonth()],near:['Today','Tomorrow'][i],off:LIVE?!times.length:CLOSED.includes(key),times}}).filter((d,i)=>d.off?i:d.times.length).slice(0,7);sel=Math.max(0,D.findIndex(d=>!d.off));if(pick){const i=D.findIndex(d=>d.key===pick.key&&d.times.some(t=>tl(t)===pick.t));if(i<0)pick=null;else sel=pick.i=i}show()}
/* the slot as a real moment, so it can be shown on the visitor's own clock too */
const moment=()=>{const[h,m]=pick.t.match(/\d+/g).map(Number);return new Date(Date.parse(pick.key+'T00:00:00Z')+((h%12+(pick.t.endsWith('pm')?12:0))*60+m-330)*6e4)};
const local=()=>{const at=moment();if(at.getTimezoneOffset()===-330)return'';return at.toLocaleString('en-IN',{weekday:'long',hour:'numeric',minute:'2-digit',hour12:true})+' where you are'};
function show(focus){
  $('ds').innerHTML=D.map((d,i)=>`<button type="button" data-i="${i}" aria-pressed="${i===sel}" ${d.off?'disabled':''} aria-label="${d.near||d.day}, ${d.n} ${d.m}${d.off?', no calls':''}"><span>${d.near==='Today'?'Today':d.day.slice(0,3)}</span><b>${d.n}</b></button>`).join('');
  $('ts').innerHTML=D[sel].times.map(t=>`<button type="button" data-t="${tl(t)}" aria-pressed="${!!pick&&pick.i===sel&&pick.t===tl(t)}">${tl(t)}</button>`).join('');
  $('when').textContent=pick?`${D[pick.i].near||D[pick.i].day}, ${D[pick.i].n} ${D[pick.i].m}, ${pick.t} India time${local()?`, ${local()}`:''}.`:`${D[sel].near||D[sel].day}, ${D[sel].n} ${D[sel].m}. India time.`;
  if(LIVE&&OPEN&&D.every(d=>d.off))$('when').textContent='Every time is taken this week. A new evening opens each day, so try again tomorrow.';
  if(focus)desk.querySelector(focus)?.focus({preventScroll:true});
}
$('ds').onclick=e=>{const b=e.target.closest('button');if(!b)return;sel=+b.dataset.i;if(pick&&pick.i!==sel)pick=null;show(`#ds [data-i="${sel}"]`)};
$('ts').onclick=e=>{const b=e.target.closest('button');if(!b)return;pick={i:sel,key:D[sel].key,t:b.dataset.t};$('we').textContent='';show(`#ts [data-t="${pick.t}"]`)};
let busy=false;
/* Cloudflare's person check: usually silent, sometimes a box to tick */
let bot=null,botId=null;const botKey=$('robot').dataset.key,botUp=()=>{if(!botKey||bot)return;const s=document.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';s.onload=()=>{botId=turnstile.render('#robot',{sitekey:botKey,action:'book',theme:'light',appearance:'interaction-only',size:'flexible'})};bot=s;document.head.append(s)};
const WRONG={robot:'We couldn’t check that you’re a person. Wait a moment, then press the button again.',taken:'Someone has just taken that time. Pick another one.',used:'You’ve already booked your free call. The link in your email lets you move it.',slow:'That’s a lot of bookings from one place today. Try again tomorrow.',closed:'That call can’t be changed any more.',terms:'Please read the terms and tick the first box.',privacy:'Please read the notice and tick the second box.',young:'Calls are for people aged 18 and over.',birth:'That birth time hasn’t come yet. Check your birth details.'};
$('tf').onsubmit=async e=>{e.preventDefault();if(busy)return;const had=pick;days();if(had&&!pick){$('we').textContent='That time has just gone. Pick another one.';$('ts').querySelector('button')?.focus();return}if(!pick){$('we').textContent='Pick one of the times first.';$('ts').querySelector('button')?.focus();return}
  if(!$('nm').value.trim())return tell('we',{id:'nm',m:'What should Varad call you?'});if(!/^\S+@\S+\.\S{2,}$/.test($('em').value.trim()))return tell('we',{id:'em',m:'Add an email the call link can reach.'});
  if(LIVE&&!moving&&!$('ok0').checked)return tell('we',{id:'ok0',m:'Please read the terms and tick the first box.'});
  if(LIVE&&!moving&&!$('okp').checked)return tell('we',{id:'okp',m:'Varad needs your yes to use these details. Please tick the second box.'});
  $('we').textContent='';const x=D[pick.i];let done=null;
  if(LIVE){busy=true;const go=$('tf').querySelector('.btn'),was=go.textContent;go.textContent='Keeping it…';go.setAttribute('aria-disabled','true');
    try{const r=await fetch(moving?'/api/manage':'/api/book',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(moving?{t:moving,do:'move',starts_at:moment().toISOString()}:{name:$('nm').value.trim(),email:$('em').value.trim(),question:said||'',starts_at:moment().toISOString(),...born.send,offers:$('ok1').checked,letters:$('ok2').checked,terms:'2026-12-23',privacy:'2026-12-23',robot:botId!=null?turnstile.getResponse(botId)||'':''})});done=await r.json()}catch{done={error:'down'}}
    busy=false;if(botId!=null)turnstile.reset(botId);go.textContent=was;go.removeAttribute('aria-disabled');
    if(!done.ok){$('we').textContent=WRONG[done.error]||(done.error==='check'?'Something in the form doesn’t look right. Check your name and email.':'We couldn’t save that. Your details are still here, so try again in a minute.');if(done.error==='taken'){pick=null;await fetchTimes();days()}return}
    if(!done.mailed){$('we').textContent='We couldn’t send the email just now. Check the address, then press the button again. If it still won’t go, write to hello@varadbidwai.com and Varad will book you in.';return}moving=done.token||null}
  document.activeElement.blur();
  on=false;desk.classList.remove('in');setTimeout(()=>desk.hidden=true,still?0:700);
  Morning.come(kept={name:$('nm').value.trim(),day:`${x.day}, ${x.n} ${x.m}`,time:pick.t,zone:'India time'+(local()?`\n${local()}`:''),near:x.near,kundli:kc,live:done,email:$('em').value.trim(),at:moment(),question:said})};
/* keep what was typed if the page updates */
const ids=['bd','bm','by','bh','bn','bp','bc','nm','em'];window.DeskState={save:()=>Object.fromEntries(ids.map(i=>[i,$(i).value])),load:s=>{if(s)ids.forEach(i=>{if(s[i]!=null)$(i).value=s[i]})}};
}
