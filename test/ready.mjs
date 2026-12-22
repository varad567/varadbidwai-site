// run before launch: finds facts only Varad can supply
import fs from 'fs';let n=0;for(const f of ['terms.html','refunds.html','privacy.html'])for(const m of new Set(fs.readFileSync(new URL('../public/'+f,import.meta.url),'utf8').match(/\[[A-Z][A-Z ,]+\]/g)||[])){n++;console.log(f,m)}console.log(n?n+' still to fill in':'Ready');process.exit(n?1:0);
