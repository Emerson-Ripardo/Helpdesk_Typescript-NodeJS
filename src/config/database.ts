import mysql, { type PoolConnection, type ResultSetHeader, type RowDataPacket } from 'mysql2/promise';
import 'dotenv/config';
export const connectionOptions = { host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 3306), user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || '', charset: 'utf8mb4', timezone: '-03:00', dateStrings: true };
const db = mysql.createPool({ ...connectionOptions, database: process.env.DB_NAME || 'helpdesk', connectionLimit: 10 });
db.on('connection', conn => { conn.query("SET time_zone = '-03:00'"); });
export type Executor = typeof db | PoolConnection;
export async function rows<T = Record<string, unknown>>(sql: string, params: unknown[] = [], conn: Executor = db): Promise<T[]> {
  const [result] = await conn.query<RowDataPacket[]>(sql, params); return result as T[];
}
export async function run(sql: string, params: unknown[] = [], conn: Executor = db): Promise<ResultSetHeader> {
  const [result] = await conn.query<ResultSetHeader>(sql, params); return result;
}
export async function transaction<T>(work: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await db.getConnection();
  try { await conn.beginTransaction(); const result = await work(conn); await conn.commit(); return result; }
  catch (error) { await conn.rollback(); throw error; } finally { conn.release(); }
}
export default db;
