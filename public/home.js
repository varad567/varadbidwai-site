{
const $=i=>document.getElementById(i),scene=$('scene'),cv=$('cv'),th=$('th'),words=$('words'),q=$('q'),still=matchMedia('(prefers-reduced-motion:reduce)').matches;
const mix=(a,b,t)=>a+(b-a)*t,cl=x=>Math.min(1,Math.max(0,x)),ease=t=>t<.5?4*t*t*t:1-Math.pow(2-2*t,3)/2;

/* framing: the drawing is 2600 by 2200. "wide" is where the picture rests. */
let W,H,wide,near,far,view,soft,tw=0,thh=0;
const HER=[1748,1290],HIM=[870,2010];
const box=e=>{const r=e.getBoundingClientRect(),s=scene.getBoundingClientRect();return[(r.left+r.width/2-s.left)/W,(r.top+r.height/2-s.top)/H,r.width/2/W,r.height/2/H]};
function frame(){
  W=scene.clientWidth;H=scene.clientHeight;const a=W/H,t=cl((a-.6)/.85),w=mix(1010,2600,t),h=w/a;
  const x=Math.min(2600-w,Math.max(0,1772-w/2)),low=$('ask').hidden?0:$('ask').getBoundingClientRect().bottom-scene.getBoundingClientRect().top+(W<700?40:58);
  if(low||!wide){const b=a<1?Math.max(1560,Math.min(2200,905+h-low*h/H)):Math.min(2200,700+h);wide={x,y:b-h,w,h}}
  const z=a<1?.62:.5;near={x:HER[0]-(HER[0]-wide.x)*z,y:HER[1]-(HER[1]-wide.y)*z,w:wide.w*z,h:wide.h*z};
  // both windows in one picture if they fit; otherwise travel across the roofs to the second
  if(a>1.25){const k=.95;far={x:wide.x,y:2200-wide.h*k,w:wide.w*k,h:wide.h*k};if(wide.y+wide.h>2150)far=wide}
  else{const k=.86,fw=wide.w*k,fh=wide.h*k;far={x:Math.max(0,HIM[0]-fw/2),y:Math.min(2200-fh,HIM[1]-fh*.74),w:fw,h:fh}}
  settle();wb=words.getBoundingClientRect().bottom-scene.getBoundingClientRect().top;
}
const block=()=>['ask','yes','morn'].map($).find(e=>!e.hidden);
const tight=el=>{const r=document.createRange();r.selectNodeContents(el);const b=r.getBoundingClientRect(),s=scene.getBoundingClientRect();return[(b.left+b.width/2-s.left)/W,(b.top+b.height/2-s.top)/H,b.width/2/W,b.height/2/H]};
const rest=()=>{const f=block(),s=scene.getBoundingClientRect(),h=f.querySelector('h1').getBoundingClientRect();let r=0,b=0;for(const e of f.children)if(e.tagName!=='H1'&&!e.hidden&&getComputedStyle(e).position!=='fixed')for(const c of e.children.length?e.children:[e]){const q=c.getBoundingClientRect();if(q.width){r=Math.max(r,q.right);b=Math.max(b,q.bottom)}}return[((words.getBoundingClientRect().left+r)/2-s.left)/W,((h.bottom+b)/2-s.top)/H,(r-words.getBoundingClientRect().left)/2/W,(b-h.bottom)/2/H]};
let soft3;const settle=()=>{soft=tight(block().querySelector('h1'));soft3=rest()};
const blend=(a,b,t)=>({x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),w:mix(a.w,b.w,t),h:mix(a.h,b.h,t)});

/* the question above the roof: theirs as soon as they type, borrowed ones until then */
const Q=['should I take the offer?','is it the right match?','why is it taking so long?','do we move, or wait?'];
let mine='',asked=false,turn=0,lift=0;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const run=(ms,f,id)=>new Promise(r=>{const s=performance.now(),k=n=>{if(id!==turn)return r();const t=cl((n-s)/ms);f(t);t<1?requestAnimationFrame(k):r()};requestAnimationFrame(k)});
const ink=p=>th.style.setProperty('--p',p);
function say(t){th.textContent=t||'\u00a0';th.style.fontSize='';const max=Math.min(W-28,640);tw=th.offsetWidth;if(tw>max){th.style.fontSize=parseFloat(getComputedStyle(th).fontSize)*max/tw+'px';tw=th.offsetWidth}thh=th.offsetHeight;place()}
// it sits on her roof; when the view crosses town it is carried along, to hang under the words
let carry=0,wb=0;
function spot(){const x=(1772-view.x)/view.w*W,y=(912-view.y)/view.h*H,low=W/H>1.25?Math.max(y,thh+12):wb+thh+(W<700?16:30);
  return[Math.max(10,Math.min(W-tw-10,mix(x,W/H>1.25?x:W/2,carry)-tw/2)),mix(y,low,carry)-thh]}
function place(){if(!view)return;const[x,y]=spot();th.style.transform=`translate(${x}px,${y}px) rotate(-2deg)`}
async function think(first){
  const id=++turn;if(still){say(Q[0]);ink(115);place();return}
  await wait(first?3600:500);
  for(let i=0;id===turn;i=(i+1)%Q.length){
    say(Q[i]);th.style.opacity=1;ink(0);await run(1900,t=>ink(t*110),id);if(id!==turn)return;await wait(3000);if(id!==turn)return;
    await run(900,t=>th.style.opacity=1-t,id);await wait(600);
  }
}
q.addEventListener('blur',()=>q.scrollLeft=0);
q.addEventListener('input',()=>{const v=q.value.trimStart();if(v){turn++;mine=v;th.style.opacity=1;ink(115);say(v);place();kick()}else if(mine){mine='';th.style.opacity=0;think()}});

/* asking it: across town, a second light comes on */
const quiet=()=>{$('ys').textContent='Varad has read charts for three years. '+(mine?'He’ll read your question before the call and start there.':'Bring whatever is on your mind.')+' Fifteen minutes, free, in Hindi, Marathi or English. The call is never recorded.'};
function go(on,fast){
  asked=on;turn++;quiet();$('ask').hidden=on;$('yes').hidden=!on;if(on)setTimeout(()=>Desk.warm(),2200);moveAt=fast?-1e9:performance.now();if(on){settle();wb=words.getBoundingClientRect().bottom-scene.getBoundingClientRect().top}
  if(on){if(!fast)$('yes').focus({preventScroll:true});if(!mine)th.style.opacity=0}
  else{frame();q.focus({preventScroll:true});if(mine){th.style.opacity=1}else think()}
  kick();
}
$('ask').onsubmit=e=>{e.preventDefault();q.blur();mine=q.value.trim();go(true)};
$('undo').onclick=()=>go(false);
/* the real thing: what happens next, a calendar entry, and a ticket to keep */
function settled(b){if(!b.live)return;const step=!b.live.token;$('mf').classList.toggle('step',step);if(step){$('mg').hidden=$('ms').hidden=true;$('mf').textContent=`One more step: tap the link we’ve sent to ${b.email} within 30 minutes. Until then this time isn’t yours.`;return}const z=d=>d.toISOString().replace(/[-:]|\.\d+/g,''),end=new Date(+b.at+9e5),link=location.origin+'/call?t='+b.live.token;
  $('mf').textContent=(b.live.mailed?`You’re booked. The link is on its way to ${b.email}.`:'You’re booked, but the email didn’t go out. Add it to your calendar now, because that carries your link.')+' After this call, 30 minutes is ₹999, or ₹799 within 7 days.';
  $('mg').hidden=$('ms').hidden=false;$('mg').href='https://calendar.google.com/calendar/render?action=TEMPLATE&text='+encodeURIComponent('Call with Varad Bidwai')+`&dates=${z(b.at)}/${z(end)}&details=`+encodeURIComponent('Open your call here: '+link);
  $('ms').onclick=()=>ticket(b)}
async function ticket(b){const c=document.createElement('canvas'),W=1080,H=1350,g=c.getContext('2d');c.width=W;c.height=H;const im=s=>new Promise((r,j)=>{const i=new Image;i.onload=()=>r(i);i.onerror=j;i.src=s});
  try{const a=await im('still-dawn.webp'),k=Math.max(W/a.width,H/a.height);g.drawImage(a,-(a.width*k-W)*.42,H-a.height*k,a.width*k,a.height*k);const p=await im('paper-tall.webp');g.drawImage(p,70,70,W-140,600)}catch{g.fillStyle='#f4e8cf';g.fillRect(0,0,W,H)}
  g.fillStyle='#221a18';g.textBaseline='top';g.font="64px 'IM Fell Double Pica',serif";g.fillText($('mh').textContent.replace('Good morning, ','').replace(/\.$/,'')+',',130,128,820);g.font='600 34px Mukta,sans-serif';g.fillText($('md').textContent,130,222);g.font="104px 'IM Fell Double Pica',serif";g.fillText(b.time,130,268);g.font='30px Mukta,sans-serif';g.fillText('India time. Fifteen minutes with Varad.',130,392);g.drawImage(b.kundli,676,150,290,290);
  if(b.question){g.fillStyle='#96190f';let z=40;do{g.font=`${z}px 'Nothing You Could Do',cursive`;z-=2}while(g.measureText(b.question).width>820&&z>18);g.fillText(b.question,130,500)}
  g.fillStyle='#221a18';g.font='26px Mukta,sans-serif';g.fillText('varadbidwai.com',130,590);
  c.toBlob(o=>{const l=document.createElement('a');l.href=URL.createObjectURL(o);l.download='My call with Varad.png';l.click();setTimeout(()=>URL.revokeObjectURL(l.href),5000)},'image/png')}
/* and then it is morning */
window.Morning={async come(b){
  $('mh').textContent=`Good morning, ${b.name===b.name.toLowerCase()?b.name.replace(/(^|\s)\S/g,c=>c.toUpperCase()):b.name}.`;$('md').textContent=(b.near?b.near+', '+b.day.split(', ')[1]:b.day);$('mt').textContent=b.time;$('mz').textContent=b.zone||'';settled(b);
  $('yes').hidden=true;$('morn').hidden=false;diveAt=0;words.style.transition='';words.style.opacity='';document.querySelector('header').style.opacity='';th.style.opacity=0;scene.inert=false;
  const c=$('mk'),d=Math.min(devicePixelRatio||1,2.5),s=c.clientWidth*d;c.width=c.height=s;const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(b.kundli,0,0,s,s);
  frame();await Promise.race([loadDawn().catch(()=>{}),wait(3000)]);dawnAt=performance.now()+(still?-1e5:1500);{const q=v=>[(1106-far.x)/far.w*W,(v-far.y)/far.h*H],[x,y]=q(1420);$('birds').style.cssText=`left:${x}px;top:${y}px`}scene.classList.add('day-lit');$('morn').classList.add('stamp');$('birds').toggleAttribute('hidden',still);$('birds').classList.add('fly');$('morn').focus({preventScroll:true});kick();
}};

$('mc').onclick=()=>{Desk.again();setTimeout(()=>{dawnAt=0;scene.inert=true;scene.classList.remove('day-lit');$('morn').hidden=true;$('yes').hidden=false;$('morn').classList.remove('stamp');$('birds').setAttribute('hidden','');$('birds').classList.remove('fly')},still?0:700)};
// in through his window
let diveAt=0,diving=0;
$('next').onclick=()=>{if(diveAt)return;Desk.warm();setTimeout(()=>loadDawn().catch(()=>{}),6000);const back=()=>{diveAt=0;diving=0;words.style.opacity=th.style.opacity=document.querySelector('header').style.opacity='';if(!mine)th.style.opacity=0;scene.inert=false;$('next').focus({preventScroll:true});kick()};
  if(still||scene.classList.contains('plain')){scene.inert=true;return Desk.open(mine,back)}
  diveAt=performance.now();words.style.transition='opacity .5s';words.style.opacity=0;th.style.opacity=0;document.querySelector('header').style.opacity=0;setTimeout(()=>{scene.inert=true;Desk.open(mine,back)},1500)};

const load=s=>new Promise((r,j)=>{const i=new Image;i.onload=()=>r(i);i.onerror=j;i.src=s});
let moveAt=-1e9,kick=()=>place(),loadDawn=()=>Promise.resolve(),dawnAt=0,dawn=0;
async function draw(){
  const gl=cv.getContext('webgl',{antialias:false,alpha:false});if(!gl)throw Error('no webgl');
  const big=Math.max(W,H)*Math.min(devicePixelRatio||1,2)>1300&&W>=700&&gl.getParameter(gl.MAX_TEXTURE_SIZE)>=4096;
  const[pic,light]=await Promise.all([load(big?'ink.webp':'ink-small.webp'),load('light.png')]);
  const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o},p=gl.createProgram();
  gl.attachShader(p,sh(gl.VERTEX_SHADER,'attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x,1.-a.y);gl_Position=vec4(a*2.-1.,0.,1.);}'));
  gl.attachShader(p,sh(gl.FRAGMENT_SHADER,`precision highp float;varying vec2 v;uniform sampler2D ink,lit,dink,dmask;uniform float dawn;uniform vec4 view,calm,calm2,calm3;uniform float pen,t,beat,glow,asp,two,nod,open;uniform vec3 home[11];
const vec2 S=vec2(2600.,2200.);
float hush(vec4 r,float s){vec2 d=max(abs(v-r.xy)-r.zw,0.)*vec2(asp,1.);return smoothstep(0.,s,length(d));}
float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float inbox(vec2 p,vec2 c,vec2 r){vec2 d=abs(p-c)-r;return 1.-smoothstep(-1.,1.,max(d.x,d.y));}
void main(){vec2 w=view.xy+v*view.zw;
vec2 q=w+(vec2(n(w/46.+beat*17.3),n(w/46.+40.+beat*9.1))-.5)*2.;
// she breathes, and her head moves: bend the paper around her neck
vec2 k=vec2(1804.,1246.);float hd=1.-smoothstep(38.,74.,distance(q,vec2(1808.,1208.)));float a=nod*hd;q=k+mat2(cos(a),-sin(a),sin(a),cos(a))*(q-k);
q.y+=sin(t*1.25)*1.9*(1.-smoothstep(40.,120.,distance(q,vec2(1826.,1290.))));
float s=texture2D(lit,q/S).b;q+=s*vec2(sin(t*1.1+w.y/130.+w.x/210.)*4.5+sin(t*2.3+w.x/60.)*1.4,sin(t*1.4+w.x/120.)*1.6);
vec2 u=q/S;float i=(u.y<0.||u.x<0.||u.x>1.||u.y>1.)?0.:texture2D(ink,u).r;vec3 m=texture2D(lit,u).rgb;
float desk=inbox(q,vec2(825.,2021.),vec2(127.,79.));
float on=max(smoothstep(m.r-.012,m.r+.012,pen)*step(m.r,.97),0.);on=mix(on,two,max(desk,step(.97,m.r)));i*=on;
i*=mix(.06,1.,max(open,hush(calm,.09)*hush(calm3,.055)));i*=mix(.12,1.,max(open,hush(calm2,.03)));
float d=distance(w,vec2(1748.,1290.)),d2=distance(w,vec2(800.,2030.));
float l=pow(clamp(m.g*1.25-.04,0.,1.),.8)*(1.-desk);
float l2=two*max(desk,.85*pow(clamp(1.-d2/520.,0.,1.),1.5));
// everything the lamp does not reach sinks back
float moon=1.-smoothstep(120.,520.,distance(w,vec2(2352.,835.)));
float dn=mix(d,min(d,d2*1.3),two),dim=mix(mix(.84,.52,smoothstep(330.,1250.,dn)),.95,moon);
vec3 cool=mix(vec3(.80,.86,.91),vec3(.62,.73,.90),smoothstep(300.,1300.,dn))*dim;
vec3 warm=mix(vec3(1.,.69,.32),vec3(1.,.80,.49),glow)*(.93+.09*glow);
vec3 c=mix(mix(cool,warm,l),vec3(1.,.74,.38)*(.94+.08*sin(t*5.3)*sin(t*3.1)),clamp(l2,0.,1.));
vec3 bg=vec3(.039,.068,.132)+vec3(.075,.036,.002)*exp(-d*d/95000.)*smoothstep(0.,.15,pen)*glow+vec3(.075,.036,.002)*exp(-d2*d2/42000.)*two;
vec3 o=mix(bg,c,i);
// the other homes, before they go to sleep
for(int z=0;z<11;z++){vec3 g=home[z];if(g.z>.003){vec2 r=z<7?vec2(13.,17.):vec2(50.,84.);float b=inbox(q,g.xy,r);float bars=z<7?step(1.6,abs(q.x-g.x)):smoothstep(.25,.6,i)*1.;
o=mix(o,vec3(.93,.60,.27)*(z<7?.9:1.),b*g.z*bars*smoothstep(.0,.05,pen-m.r*.6));o+=vec3(.05,.025,.004)*g.z*exp(-pow(distance(w,g.xy)/90.,2.));}}
// first light: the same ink, with the sun coming up behind it
if(dawn>0.){float rise=smoothstep(.06,.92,dawn);vec2 sun=vec2(1106.,mix(1800.,1262.,rise)),sd=w-sun;float ds=length(sd),g=clamp(dawn*2.3-ds/1900.,0.,1.);g=g*g*(3.-2.*g);
float a2=(u.y<0.||u.x<0.||u.x>1.||u.y>1.)?0.:texture2D(dink,u).r,dp=texture2D(dmask,u).r;
float still_=max(open,hush(calm,.09)*hush(calm3,.055)),near=exp(-ds*ds/360000.),day=smoothstep(.3,1.,dawn);
float y=w.y+(1.-rise)*330.;
vec3 sky=mix(vec3(.085,.105,.235),vec3(.085,.20,.29),smoothstep(560.,1010.,y));sky=mix(sky,vec3(.36,.42,.36),smoothstep(1000.,1360.,y));sky=mix(sky,vec3(.95,.72,.36),smoothstep(1250.,1640.,y));
vec3 morn=mix(vec3(.10,.26,.35),vec3(.20,.42,.45),smoothstep(600.,1000.,y));morn=mix(morn,vec3(.80,.72,.48),smoothstep(960.,1300.,y));morn=mix(morn,vec3(.95,.80,.48),smoothstep(1240.,1560.,y));sky=mix(sky,morn,smoothstep(.45,1.,dawn)*.9);
sky*=mix(.74,1.,max(open,hush(calm,.42)));
sky+=vec3(.26,.19,.05)*exp(-ds/250.)*rise+vec3(.05,.04,.01)*near;
vec3 b,s;
if(dp<.05){
  // cut rays, each one a tapering stroke that runs outward as the sun lifts
  float th=atan(sd.y,sd.x)*23.873,id=floor(th),f=abs(fract(th)-.5),r0=h(vec2(id,3.)),reach=mix(420.,1500.,r0)*smoothstep(.22,.95,dawn-r0*.12);
  float wd=mix(.03,.20,h(vec2(id,9.)))*smoothstep(262.,420.,ds)*(1.-smoothstep(reach*.55,reach,ds))*smoothstep(.22,.42,n(vec2(ds/95.+beat*.6,id*7.3)));
  float px=.012+3./ds;float ray=smoothstep(f-px,f+px,wd)*step(.02,wd);
  b=sky;s=mix(sky,vec3(1.,.84,.56),.62);a2=max(a2*.8,ray*(1.-.55*smoothstep(420.,1200.,ds)))*mix(.0,1.,still_);
  // the sun itself, cut with lines that thicken toward the bottom
  float e=1.-smoothstep(226.,229.,ds+n(w/15.)*3.),cut=smoothstep(-40.,235.,sd.y),ln=abs(fract((sd.y+n(vec2(w.x/70.,sd.y/40.))*7.)/19.)-.5);
  vec3 disc=vec3(.80,.28,.16);disc=mix(disc,vec3(.96,.80,.48),smoothstep(ln-.05,ln+.05,cut*.42)*step(.02,cut));
  b=mix(b,disc,e);a2*=1.-e;
}else{
  b=dp<.35?vec3(.26,.42,.43):dp<.50?vec3(.15,.27,.32):dp<.585?vec3(.085,.17,.23):dp<.64?vec3(.10,.22,.18):vec3(.060,.105,.165);
  float mist=(dp<.585?1.:.35)*smoothstep(1500.,1900.,w.y)*(1.-smoothstep(1960.,2150.,w.y))*n(vec2(w.x/330.-t*.05,w.y/90.));
  b+=vec3(.13,.10,.02)*near*(dp<.35?1.:.42)+vec3(.22,.22,.16)*mist*.55*day;b*=mix(.62,1.,day);
  float k2=ds/1250.;vec3 gold=vec3(1.,.83,.52),rose=vec3(.96,.84,.62),slate=vec3(.62,.72,.76);
  s=mix(mix(gold,rose,smoothstep(.15,.62,k2)),slate,smoothstep(.62,1.15,k2));
  if(dp<.35)s=vec3(.60,.72,.66);else if(dp<.50)s=mix(vec3(.46,.62,.62),s,.3);else if(dp>.68&&dp<.725||dp>.64&&dp<.725&&w.y<1910.)s=mix(s,vec3(.93,.52,.30),.5);else if(dp>.825||dp>.585&&dp<.64)s=mix(s,vec3(.80,.80,.46),.45);
  // a low sun rakes across, so the strokes do not all burn alike
  s*=mix(.80,1.08,n(w/vec2(160.,60.)))*mix(.72,1.,day);a2*=mix(.05,1.,still_);
}
if(dp>.05)b*=mix(.80,1.,max(open,hush(calm,.30)));
o=mix(o,mix(b,s,a2),g);}
gl_FragColor=vec4(o,1.);}`));
  gl.bindAttribLocation(p,0,'a');gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error('link');gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  const u={};for(const k of['view','calm','calm2','calm3','pen','t','beat','glow','asp','two','nod','open','home','ink','lit','dink','dmask','dawn'])u[k]=gl.getUniformLocation(p,k);
  const ani=gl.getExtension('EXT_texture_filter_anisotropic');
  const tex=(k,img,fine)=>{let s=img;if(fine){const c=document.createElement('canvas');c.width=big?4096:2048;c.height=big?4096:2048;const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(img,0,0,c.width,c.height);s=c}
    const f=fine?gl.LUMINANCE:gl.RGB;gl.activeTexture(gl.TEXTURE0+k);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);gl.texImage2D(gl.TEXTURE_2D,0,f,f,gl.UNSIGNED_BYTE,s);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    if(fine){gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);if(ani)gl.texParameterf(gl.TEXTURE_2D,ani.TEXTURE_MAX_ANISOTROPY_EXT,4)}else gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)};
  tex(0,pic,true);tex(1,light,false);gl.uniform1i(u.ink,0);gl.uniform1i(u.lit,1);gl.uniform1i(u.dink,2);gl.uniform1i(u.dmask,3);
  for(const k of[2,3]){gl.activeTexture(gl.TEXTURE0+k);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,1,1,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,new Uint8Array(1))}
  let sunUp=null;loadDawn=()=>sunUp||(sunUp=Promise.all([load(big?'dawn-ink.webp':'dawn-small.webp'),load('dawn-mask.png')]).then(([a,b])=>{tex(2,a,true);tex(3,b,false);for(const f of[gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,f,gl.NEAREST)}));
  // where the other lit windows are, and when each goes dark
  const HOMES=[[50,1674,6.4],[239,1714,9.3],[382,1702,7.4],[533,1728,5.2],[746,1662,8.3],[890,1718,6.0],[1307,1732,9.9],[1464,1670,8.8],[1666,1670,6.8],[1868,1670,10.6],[2051,1670,5.0]];
  const size=()=>{const d=Math.min(devicePixelRatio||1,2);cv.width=W*d;cv.height=H*d;gl.viewport(0,0,cv.width,cv.height)};
  size();let t0=0,last=0,seen=true,two=0,nod=0,calmNow=[...soft],calm3=[...soft3];
  const one=now=>{
    const t=still?60:(now-t0)/1000,dt=Math.min(.1,(now-last)/1000);last=now;
    const pull=ease(cl((t-.7)/6.3)),m=still?1:ease(cl((now-moveAt)/2600)),rest=blend(near,wide,pull);
    view=blend(rest,far,asked?m:1-m);if(!asked&&moveAt<0)view=rest;carry=asked?m:moveAt<0?0:1-m;
    if(diveAt){const e=ease(cl((now-diveAt)/2000)),w=210,h=w*H/W;view={w:Math.exp(mix(Math.log(view.w),Math.log(w),e))};view.h=view.w*H/W;const z=(far.w-view.w)/(far.w-w);view.x=mix(far.x,825-w/2,z);view.y=mix(far.y,2010-h/2,z)}
    gl.uniform1f(u.open,diveAt?cl((now-diveAt)/500):dawnAt&&!still?1-cl((now-dawnAt-700)/900):0);
    if(dawnAt)dawn=still?1:Math.max(.0001,cl((now-dawnAt)/9000));else dawn=0;gl.uniform1f(u.dawn,dawn);if(dawnAt){view=far;if(!still){const e=ease(cl((now-dawnAt+1500)/4600)),w=430,h=w*H/W,vw=Math.exp(mix(Math.log(w),Math.log(far.w),e)),z=(vw-w)/(far.w-w);view={w:vw,h:vw*H/W,x:mix(825-w/2,far.x,z),y:mix(2010-h/2,far.y,z)}}}
    two+=((asked&&!(dawn>.3)&&(still||now-moveAt>1150)?1:0)-two)*(still?1:1-Math.exp(-dt*5));
    const up=mine&&!asked?-.16:asked?-.10:.035*Math.sin(t*.5)+.03*Math.sin(t*.23+2);nod+=(up-nod)*(still?1:1-Math.exp(-dt*2.2));
    const c2=th.style.opacity==='0'||!tw?[-9,-9,0,0]:(()=>{const[x,y]=spot();return[(x+tw/2)/W,(y+thh/2)/H,tw/2/W,thh*.42/H]})();
    for(let i=0;i<4;i++){const e=still?1:1-Math.exp(-dt*6);calmNow[i]+=(soft[i]-calmNow[i])*e;calm3[i]+=(soft3[i]-calm3[i])*e}
    const k=cl(t/6.5);gl.uniform4f(u.view,view.x,view.y,view.w,view.h);gl.uniform4f(u.calm,...calmNow);gl.uniform4f(u.calm3,...calm3);gl.uniform4f(u.calm2,...c2);gl.uniform1f(u.asp,W/H);
    gl.uniform1f(u.pen,k*k*(3-2*k)*.45+k*.62);gl.uniform1f(u.t,still?0:t);gl.uniform1f(u.beat,still?0:Math.floor(t*6)%7);gl.uniform1f(u.two,two);gl.uniform1f(u.nod,nod);
    gl.uniform1f(u.glow,still?.85:.76+.17*Math.sin(t*1.3)*Math.sin(t*.7+1)+.08*Math.sin(t*7.1)*Math.sin(t*2.9));
    gl.uniform3fv(u.home,HOMES.flatMap(([x,y,off])=>[x,y,t>off+.35?0:t>off?(t<off+.12?.25:.8*(1-(t-off)/.35)):cl(t*2)]));
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);place()};
  const loop=n=>{if(!t0)t0=last=n;if(seen&&!scene.inert&&n-last>30)one(n);requestAnimationFrame(loop)};
  new IntersectionObserver(e=>seen=e[0].isIntersecting).observe(scene);
  resized=()=>{frame();size();if(still)one(0)};if(still)kick=()=>one(performance.now());
  cv.addEventListener('webglcontextlost',e=>{e.preventDefault();scene.classList.add('plain')});
  still?one(0):requestAnimationFrame(loop);
}
let resized=()=>{frame();view=wide;place()},w0=innerWidth;
// a phone keyboard opening must not reframe the picture
addEventListener('resize',()=>{if(innerWidth===w0&&document.activeElement===q)return;w0=innerWidth;resized()});
const start=()=>{frame();view=still?wide:near;draw().catch(e=>{scene.classList.add('plain');view=wide;kick=place;place();console.info('Showing the still drawing.',e&&e.message||'')});think(true)};
Promise.race([document.fonts?Promise.all([document.fonts.load("30px 'Nothing You Could Do'"),document.fonts.load("60px 'IM Fell Double Pica'")]):0,wait(1500)]).catch(()=>{}).then(start);
const hot=window.claude?.hot;if(hot){hot.snapshot(()=>({v:q.value,desk:DeskState.save()}));const back=d=>{DeskState.load(d?.desk);if(d?.v){q.value=d.v;setTimeout(()=>q.dispatchEvent(new Event('input')),400)}};hot.ready?hot.ready(back):back(hot.data)}
}

/* reviews under the scene: only real ones, only with a yes */
fetch('/api/said').then(r=>r.json()).then(j=>{if(!j.said||!j.said.length)return;$('sp').textContent='Written by people after their call. A selection, not a rating.';for(const q of j.said){const f=document.createElement('figure'),b=document.createElement('blockquote'),c=document.createElement('figcaption');b.textContent=q.words;c.textContent=q.name;f.append(b,c);$('sq').append(f)}if(j.more){const p=document.createElement('p'),a=document.createElement('a');a.href='/said';a.textContent='Read the rest';p.append(a);$('sq').append(p)}}).catch(()=>{});
