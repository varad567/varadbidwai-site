// The chart itself. Planet positions from Astronomy Engine (MIT, Don Cross).
// Sidereal zodiac, Lahiri ayanamsa; mean Rahu; each sign is one house, counted from the rising sign.
const Kundli=(()=>{
  const A=typeof Astronomy!=='undefined'?Astronomy:require('./astronomy.js'),R=Math.PI/180,n360=x=>((x%360)+360)%360;
  const NAMES={As:'Ascendant',Su:'Sun',Mo:'Moon',Ma:'Mars',Me:'Mercury',Ju:'Jupiter',Ve:'Venus',Sa:'Saturn',Ra:'Rahu',Ke:'Ketu'};
  return{NAMES,cast(y,m,d,h,min,lat,lng){
    const t=A.MakeTime(new Date(Date.UTC(y,m-1,d,h,min)-5.5*36e5)),T=t.tt/36525,tilt=A.e_tilt?A.e_tilt(t):null;
    const eps=(23.4392911-.0130042*T)*R,ay=23.85709+(5028.796195*T+1.1054348*T*T)/3600; // mean equinox of date
    const sid={};
    const toEcl=A.Rotation_EQJ_ECL();
    // J2000 ecliptic longitude, carried to the equinox of date by general precession
    const lon=v=>{const e=A.RotateVector(toEcl,v),l=Math.atan2(e.y,e.x),b=Math.atan2(e.z,Math.hypot(e.x,e.y));
      const eta=(47.0029*T-.03302*T*T)/3600*R,Pi=(174.876384-869.8089*T/3600)*R,p=(5029.0966*T+1.11113*T*T)/3600*R;
      const X=Math.cos(eta)*Math.cos(b)*Math.sin(Pi-l)-Math.sin(eta)*Math.sin(b),Y=Math.cos(b)*Math.cos(Pi-l);return n360((p+Pi-Math.atan2(X,Y))/R)};
    for(const[k,b]of[['Su','Sun'],['Mo','Moon'],['Ma','Mars'],['Me','Mercury'],['Ju','Jupiter'],['Ve','Venus'],['Sa','Saturn']])sid[k]=n360(lon(A.GeoVector(b,t,true))-ay);
    sid.Ra=n360(125.0445479-1934.1362891*T+.0020754*T*T-ay);sid.Ke=n360(sid.Ra+180);
    const ut=t.ut,gm=280.46061837+360.98564736629*ut+.000387933*(ut/36525)**2,ram=(gm+lng)*R;
    sid.As=n360(Math.atan2(Math.cos(ram),-(Math.sin(ram)*Math.cos(eps)+Math.tan(lat*R)*Math.sin(eps)))/R-ay);
    const sign=x=>Math.floor(x/30),up=sign(sid.As),houses=[...Array(12)].map((_,i)=>({sign:(up+i)%12+1,in:[]}));
    for(const k of Object.keys(NAMES))houses[(sign(sid[k])-up+12)%12].in.push(k);
    return{sid,houses};
  },
  // the rising sign a few minutes either side; if it differs, the birth time or town needs a second look
  shaky(y,m,d,h,min,lat,lng,by){const up=k=>this.cast(y,m,d,h,min+k,lat,lng).houses[0].sign;return up(-by)!==up(0)||up(by)!==up(0)}};
})();
if(typeof module!=='undefined')module.exports=Kundli;
