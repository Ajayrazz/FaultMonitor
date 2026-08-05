import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { logger } from '../db/connection';

interface JwtPayload {
  operatorId: number;
  username: string;
}

declare global {
  namespace Express {
    interface Request {
      operator?: JwtPayload;
    }
  }
}

export const verifyOperator = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: No token provided' });
  }

  const token = authHeader.split(' ')[1];
  const secret = process.env.JWT_SECRET || 'super_secret_jwt_key_here';

  try {
    const decoded = jwt.verify(token, secret) as JwtPayload;
    req.operator = decoded;
    next();
  } catch (err) {
    logger.error({ err }, 'Failed to verify JWT');
    return res.status(403).json({ error: 'Forbidden: Invalid or expired token' });
  }
};
