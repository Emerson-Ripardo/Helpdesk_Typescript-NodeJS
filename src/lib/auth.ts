import { createHash, randomBytes } from 'node:crypto';
import type { RequestHandler } from 'express';
import { rows } from '../config/database.js';
import { fail, type Perfil, type User } from './domain.js';
export const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');
export const newToken = (): string => randomBytes(32).toString('hex');
export const authenticate: RequestHandler = async (req, _res, next) => {
  const token = req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/i)?.[1];
  if (!token) fail(401, 'Faça login para continuar.');
  const [user] = await rows<User>(`SELECT u.id,u.nome,u.email,u.perfil,u.setor,u.ativo,u.pontos FROM sessoes s JOIN usuarios u ON u.id=s.usuario_id WHERE s.token_hash=? AND s.expira_em>NOW() AND u.ativo=1`, [hashToken(token)]);
  if (!user) fail(401, 'Sessão expirada. Faça login novamente.');
  req.user = user; req.tokenHash = hashToken(token); next();
};
export const allow = (...roles: Perfil[]): RequestHandler => (req, _res, next) => {
  if (!roles.includes(req.user.perfil)) fail(403, 'Você não tem permissão para esta ação.'); next();
};
