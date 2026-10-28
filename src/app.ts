import express, { type ErrorRequestHandler } from 'express';
import { resolve } from 'node:path';
import db, { rows } from './config/database.js';
import { HttpError, categorias, prioridades, setores, statuses } from './lib/domain.js';
import { authenticate } from './lib/auth.js';
import { auth } from './routes/auth.js';
import { chamados } from './routes/chamados.js';
import { usuarios } from './routes/usuarios.js';
import { demandas } from './routes/demandas.js';
import { operacoes } from './routes/operacoes.js';
export function createApp(){
  const app=express();app.disable('x-powered-by');
  app.use((_req,res,next)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'");next();});
  app.use(express.json({limit:'256kb'}));
  app.get('/api',(_req,res)=>{res.json({mensagem:'API do Helpdesk funcionando!'});});
  const health: express.RequestHandler=async(_req,res)=>{const [connection]=await rows<{banco:string}>('SELECT DATABASE() banco');res.json({sucesso:true,mensagem:'Banco conectado com sucesso!',banco:connection?.banco});};
  app.get('/banco',health);app.get('/api/health',health);
  app.use('/api',(_req,res,next)=>{res.setHeader('Cache-Control','no-store');next();});
  app.use('/api/auth',auth);
  app.use('/api',authenticate);
  app.get('/api/config',(_req,res)=>{res.json({setores,categorias,prioridades,statuses});});
  app.use('/api/chamados',chamados);app.use('/api/usuarios',usuarios);app.use('/api/demandas',demandas);app.use('/api',operacoes);
  app.use('/api',(_req,res)=>{res.status(404).json({mensagem:'Rota não encontrada.'});});
  app.use(express.static(resolve('dist-web'), {
    setHeaders(res, filePath) {
      // Always load the HTML that points to the current frontend bundle.
      if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-store');
    }
  }));
  app.use((_req,res)=>{res.status(404).json({mensagem:'Página não encontrada.'});});
  const errors:ErrorRequestHandler=(error,_req,res,_next)=>{
    if(error instanceof HttpError){res.status(error.status).json({mensagem:error.message});return;}
    if(error.type==='entity.parse.failed'){res.status(400).json({mensagem:'JSON inválido.'});return;}
    if(error.type==='entity.too.large'){res.status(413).json({mensagem:'Requisição muito grande.'});return;}
    if(error.code==='ER_DUP_ENTRY'){res.status(409).json({mensagem:'Registro duplicado (verifique o e-mail).'});return;}
    if(error.code==='ER_NO_REFERENCED_ROW_2'){res.status(400).json({mensagem:'Registro relacionado não encontrado.'});return;}
    console.error(error.code??error.message);res.status(500).json({mensagem:'Erro interno. Verifique o banco e execute npm run db:setup.'});
  };app.use(errors);return app;
}
