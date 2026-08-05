import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import pino from 'pino';

const logger = pino();

export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request data',
        details: err.issues,
      }
    });
  }

  if (err instanceof Error && (err.name === 'InvalidStateTransitionError' || err.message.includes('Invalid status transition'))) {
    return res.status(409).json({
      error: {
        code: 'ILLEGAL_STATE_TRANSITION',
        message: err.message,
      }
    });
  }

  if (err instanceof Error && err.message.includes('not found')) {
    return res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: err.message,
      }
    });
  }

  logger.error(err, 'Unhandled error in API route');
  return res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected server error occurred',
    }
  });
}
