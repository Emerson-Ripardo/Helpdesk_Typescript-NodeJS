import db from '../config/database.js';
import { checkSla } from '../lib/events.js';
checkSla(db).then(n=>console.log(`${n} chamado(s) atrasado(s) verificado(s).`)).catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>db.end());
