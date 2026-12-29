import express, { Router, type Request, type Response } from 'express';
import { handleSamvaadWebhook } from '../webhookHandler.ts';

export function createWebhookRouter(): Router {
  const router = Router();

  // MUST stay mounted before express.json() so HMAC-SHA256 verification sees exact raw bytes.
  router.post(
    '/samvaad',
    express.raw({ type: '*/*', limit: '2mb' }),
    async (req: Request, res: Response) => {
      const rawBody = Buffer.isBuffer(req.body)
        ? req.body.toString('utf8')
        : typeof req.body === 'string'
          ? req.body
          : req.body && typeof req.body === 'object'
            ? JSON.stringify(req.body)
            : '';

      const queryToken = typeof req.query.token === 'string' ? req.query.token : null;
      const headerToken =
        typeof req.headers['x-webhook-token'] === 'string'
          ? req.headers['x-webhook-token']
          : null;
      const authHeader =
        typeof req.headers.authorization === 'string' ? req.headers.authorization : null;
      const signatureHeader =
        typeof req.headers['sarvam-signature'] === 'string'
          ? req.headers['sarvam-signature']
          : typeof req.headers['x-sarvam-signature'] === 'string'
            ? req.headers['x-sarvam-signature']
            : null;
      const timestampHeader =
        typeof req.headers['sarvam-timestamp'] === 'string'
          ? req.headers['sarvam-timestamp']
          : typeof req.headers['x-sarvam-timestamp'] === 'string'
            ? req.headers['x-sarvam-timestamp']
            : null;

      const result = await handleSamvaadWebhook({
        rawBody,
        queryToken,
        headerToken,
        authHeader,
        signatureHeader,
        timestampHeader,
      });
      res.status(result.status).json(result.body);
    }
  );

  return router;
}
