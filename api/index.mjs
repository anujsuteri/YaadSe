// Vercel Serverless Function entrypoint routing all /api/* traffic to YaadSe's Express API.
// bodyParser is disabled so Express receives exact raw bytes for Samvaad webhook HMAC verification.
import handler from './_server.mjs';

export const config = {
  api: {
    bodyParser: false,
  },
};

export default handler;
