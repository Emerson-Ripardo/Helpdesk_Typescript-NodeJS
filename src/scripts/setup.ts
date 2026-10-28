import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import { connectionOptions } from '../config/database.js';
import db from '../config/database.js';

export async function setup(seed = false): Promise<void> {
  const name = process.env.DB_NAME || 'helpdesk';
  if (!/^[a-zA-Z0-9_]+$/.test(name)) throw new Error('DB_NAME deve conter apenas letras, números e _.');
  const conn = await mysql.createConnection(connectionOptions);
  try {
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await conn.query(`USE \`${name}\``);
    await conn.query("SET time_zone='-03:00'");
    const base = (await readFile(resolve('database/schema.sql'), 'utf8')).split('-- Contas iniciais')[0]!;
    for (const statement of base.split(';')) {
      const clean = statement.replace(/^--.*$/gm, '').trim();
      if (clean && !/^(CREATE DATABASE|USE )/i.test(clean)) await conn.query(clean);
    }
    const columns: Record<string, Record<string,string>> = {
      usuarios: {setor: 'VARCHAR(60) NULL'},
      chamados: {agendado_para: 'DATETIME NULL DEFAULT NULL', setor: "VARCHAR(60) NOT NULL DEFAULT 'Suporte de T.I'", equipe:'VARCHAR(80) NULL', primeira_resposta_em:'DATETIME NULL', sla_primeira_resposta_em:'DATETIME NULL', sla_resolucao_em:'DATETIME NULL', sla_pausado_em:'DATETIME NULL', sla_pausado_segundos:'INT NOT NULL DEFAULT 0', reaberturas:'INT NOT NULL DEFAULT 0'}
    };
    for (const [table, fields] of Object.entries(columns)) {
      const [existing] = await conn.query<mysql.RowDataPacket[]>(`SHOW COLUMNS FROM ${table}`);
      for (const [field, definition] of Object.entries(fields)) if (!existing.some(c => c.Field === field)) await conn.query(`ALTER TABLE ${table} ADD COLUMN ${field} ${definition}`);
    }
    for (const file of ['schema_features_update.sql','schema_demandas_fixas.sql']) {
      const sql = await readFile(resolve('database/migrations',file),'utf8');
      for (const statement of sql.split(';')) {
        const clean = statement.replace(/^--.*$/gm,'').trim();
        if (/^CREATE TABLE /i.test(clean)) await conn.query(clean.replace(/^CREATE TABLE /i,'CREATE TABLE IF NOT EXISTS '));
      }
    }
    await conn.query(`CREATE TABLE IF NOT EXISTS sessoes (token_hash CHAR(64) PRIMARY KEY, usuario_id INT NOT NULL, expira_em DATETIME NOT NULL, FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE, INDEX (expira_em)) ENGINE=InnoDB`);
    await conn.query(`UPDATE chamados SET sla_primeira_resposta_em=DATE_ADD(criado_em,INTERVAL CASE urgencia WHEN 'alta' THEN 4 WHEN 'media' THEN 8 ELSE 16 END HOUR), sla_resolucao_em=DATE_ADD(criado_em,INTERVAL CASE urgencia WHEN 'alta' THEN 24 WHEN 'media' THEN 48 ELSE 120 END HOUR) WHERE sla_primeira_resposta_em IS NULL`);
    if (seed) {
      const hash = await bcrypt.hash('Senha@123',12);
      for (const [nome,email,perfil] of [['Administrador','admin@helpdesk.local','admin'],['Técnico','rafael@helpdesk.local','atendente'],['Solicitante','marina@helpdesk.local','usuario']]) {
        await conn.query(`INSERT INTO usuarios (nome,email,senha_hash,perfil,setor) SELECT ?,?,?,?,'Suporte de T.I' WHERE NOT EXISTS (SELECT 1 FROM usuarios WHERE email=?)`, [nome,email,hash,perfil,email]);
      }
    }
    console.log(`Banco ${name} preparado${seed ? ' com contas de demonstração (somente e-mails novos)' : ''}.`);
  } finally { await conn.end(); }
}
if (process.argv[1] && /(?:^|[\\/])setup\.(?:ts|js)$/.test(process.argv[1])) {
  setup(process.argv.includes('--seed')).catch(error=>{ console.error(error.message); process.exitCode=1; }).finally(()=>db.end());
}
