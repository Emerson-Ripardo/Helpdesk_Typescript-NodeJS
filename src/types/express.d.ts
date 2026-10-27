import type { User } from '../lib/domain.js';
declare global {
  namespace Express { interface Request { user: User; tokenHash: string; } }
}
export {};
