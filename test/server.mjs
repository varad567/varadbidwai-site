// the real functions, on a private copy of the database, with pretend mail and video services
import {PGlite} from '@electric-sql/pglite';import {btree_gist} from '@electric-sql/pglite/contrib/btree_gist';import http from 'http';import fs from 'fs';import path from 'path';import {createRequire} from 'module';
const root=path.resolve(import.meta.dirname,'..'),require=createRequire(import.meta.url),db=new PGlite({extensions:{btree_gist}});
await db.exec(`create schema extensions;set search_path=public,extensions;create schema auth;create table auth.users(id uuid primary key);create role anon;create role authenticated;create role service_role bypassrls;grant usage on schema auth to authenticated,service_role;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('req.uid',true),'')::uuid$$;alter default privileges in schema public grant all on tables to anon,authenticated,service_role;grant usage on schema public to anon,authenticated,service_role;`);
for(const f of fs.readdirSync(root+'/supabase/migrations').sort())await db.exec(fs.readFileSync(root+'/supabase/migrations/'+f,'utf8'));
export const log={mail:[],recalled:[],rooms:{}},state={mailDown:false,dbDown:false};export{db};
const real=globalThis.fetch;
globalThis.fetch=async(u,o={})=>{u=String(u);const b=o.body?JSON.parse(o.body):{},J=(s,j)=>new Response(j===undefined?'':JSON.stringify(j),{status:s});
  if(u.startsWith('https://db.test/')){if(state.dbDown)return J(500,{message:'x'});const fn=u.split('/rpc/')[1],k=Object.keys(b);
    try{await db.exec('set role service_role');const r=await db.query(`select to_jsonb(x) v from public.${fn}(${k.map((q,i)=>`${q} => $${i+1}`).join(',')}) x`,k.map(q=>b[q]!==null&&typeof b[q]==='object'?JSON.stringify(b[q]):b[q]));
      const set=['open_slots','take_emails','birthdays_today','reset_emails'].includes(fn);return J(200,set?r.rows.map(q=>fn==='open_slots'&&typeof q.v!=='object'?{starts_at:q.v}:q.v):r.rows[0].v)}catch(e){return J(400,{message:e.message})}}
  if(u.startsWith('https://api.resend.com')){if(state.mailDown)return J(500,{message:'down'});if(u.endsWith('/cancel')){log.recalled.push(u.split('/')[4]);return J(200,{})}const id='m'+(log.mail.length+1);log.mail.push({id,...b});return J(200,{id})}
  if(u.startsWith('https://api.daily.co/v1')){const p=u.slice(23);if(p==='/rooms'){if(log.rooms[b.name])return J(400,{info:'a room named '+b.name+' already exists'});return J(200,log.rooms[b.name]={url:'https://x.daily.co/'+b.name,...b})}if(p==='/meeting-tokens')return J(200,{token:'k-'+(b.properties.is_owner?'host':'guest')});return J(200,log.rooms[p.split('/')[2]])}
  return real(u,o)};
Object.assign(process.env,{SUPABASE_URL:'https://db.test',SUPABASE_SECRET_KEY:'sb_secret_x',RESEND_API_KEY:'x',DAILY_API_KEY:'x',MAIL_FROM:'V <v@x.in>',VARAD_EMAIL:'varad@x.in',CRON_SECRET:'shh',SITE_URL:'http://localhost:8130'});
const type={html:'text/html',js:'text/javascript',css:'text/css',webp:'image/webp',png:'image/png',jpg:'image/jpeg'};
export const server=http.createServer(async(q,r)=>{const u=new URL(q.url,'http://x');r.status=c=>(r.statusCode=c,r);r.json=j=>{r.setHeader('content-type','application/json');r.end(JSON.stringify(j))};
  if(u.pathname.startsWith('/api/')){let b='';for await(const c of q)b+=c;q.query=Object.fromEntries(u.searchParams);try{q.body=JSON.parse(b||'{}')}catch{q.body={}}return require(root+u.pathname+'.js')(q,r)}
  let f=root+(u.pathname==='/'?'/index.html':u.pathname);if(!fs.existsSync(f))f+='.html';if(!fs.existsSync(f))return r.status(404).end();r.setHeader('content-type',type[f.split('.').pop()]||'text/plain');r.end(fs.readFileSync(f))}).listen(8130);
