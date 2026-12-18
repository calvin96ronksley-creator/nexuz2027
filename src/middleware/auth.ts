import type { Request, Response, NextFunction } from 'express';
import { getUserBySessionToken } from '../db/repository.ts';
import type { users } from '../db/schema.ts';

export interface AuthRequest extends Request {
  dbUser?: typeof users.$inferSelect;
  sessionToken?: string;
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  return token || null;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Nicht angemeldet.' });
    return;
  }

  try {
    const user = await getUserBySessionToken(token);
    if (!user) {
      res.status(401).json({ error: 'Sitzung abgelaufen. Bitte erneut anmelden.' });
      return;
    }
    req.dbUser = user;
    req.sessionToken = token;
    next();
  } catch (error) {
    console.error('Error verifying session token:', error);
    res.status(500).json({ error: 'Authentifizierung derzeit nicht verfügbar.' });
  }
};
