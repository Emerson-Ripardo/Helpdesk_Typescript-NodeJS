import { createApp } from './app.js';
import db from './config/database.js';
const port=Number(process.env.PORT || 3000);
const server=createApp().listen(port,()=>console.log(`Helpdesk: http://localhost:${port}`));
server.on('error',error=>{console.error('Não foi possível iniciar o servidor:',error.message);process.exitCode=1;void db.end();});
for(const signal of ['SIGINT','SIGTERM'] as const) process.on(signal,()=>{server.close(()=>{void db.end().then(()=>process.exit(0));});});
