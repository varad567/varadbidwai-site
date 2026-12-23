// with the person check switched on
process.env.BOT='1';const{db,stop}=await import('./server.mjs');const S=(await(await fetch('http://localhost:8130/api/slots')).json()).slots,B={name:'asha',email:'a@x.in',starts_at:S[4],birth_date:'1996-04-14',birth_time:'05:42',birth_place:'Nashik, Maharashtra',terms:'2026-12-23',privacy:'2026-12-23'};
const go=async robot=>{const r=await fetch('http://localhost:8130/api/book',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...B,robot})});return[r.status,(await r.json()).error||'ok'].join()};
const r=[await go(),await go('x'),await go('person')];console.log(r.join(' | '),r.join()==='403,robot,403,robot,200,ok'?'ROBOT PASS':'ROBOT FAIL');await stop();process.exit(0);
