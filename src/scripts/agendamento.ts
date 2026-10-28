import db, { rows, run } from '../config/database.js';

// Narrow, repeatable migration: does not seed users or rewrite existing tickets.
export async function migrateSchedule(): Promise<void> {
  const existing=await rows('SHOW COLUMNS FROM chamados LIKE ?', ['agendado_para']);
  if(!existing.length) await run('ALTER TABLE chamados ADD COLUMN agendado_para DATETIME NULL DEFAULT NULL, ADD INDEX idx_chamados_agendamento (agendado_para)');
}
if(process.argv[1] && /(?:^|[\\/])agendamento\.(?:ts|js)$/.test(process.argv[1])) {
  migrateSchedule().then(()=>console.log('Agendamento preparado; chamados existentes preservados.')).catch(error=>{ console.error(error.message); process.exitCode=1; }).finally(()=>db.end());
}
