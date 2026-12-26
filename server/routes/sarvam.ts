import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { scanMedicineImageBuffer } from '../sarvam/vision.ts';
import { generateTtsPreview } from '../sarvam/tts.ts';
import { transcribeMedicineAudioBuffer } from '../sarvam/stt.ts';
import { translateSummaryText } from '../sarvam/translate.ts';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
});

function handleSingleUpload(fieldName: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    upload.single(fieldName)(req, res, (err: unknown) => {
      if (!err) return next();
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({
          ok: false,
          error: 'file_too_large',
          message: 'File is too large. Please keep uploads under 5 MB.',
        });
        return;
      }
      res.status(400).json({
        ok: false,
        error: 'upload_error',
        message: 'Could not read the uploaded file.',
      });
    });
  };
}

export function createSarvamRouter(): Router {
  const router = Router();

  router.post('/scan-medicine', handleSingleUpload('file'), async (req, res) => {
    if (!req.file?.buffer) {
      res.status(400).json({
        ok: false,
        error: 'missing_file',
        message: 'Please choose a JPG or PNG photo of the medicine label.',
      });
      return;
    }
    const language = typeof req.body?.language === 'string' ? req.body.language : undefined;
    const result = await scanMedicineImageBuffer({ bytes: req.file.buffer, language });
    if (!result.ok) {
      res.status(result.status).json(result);
      return;
    }
    res.json(result);
  });

  router.post('/tts-preview', async (req, res) => {
    const text = typeof req.body?.text === 'string' ? req.body.text : '';
    const language = typeof req.body?.language === 'string' ? req.body.language : 'Hindi';
    const result = await generateTtsPreview({ text, language });
    if (!result.ok) {
      res.status(result.status).json(result);
      return;
    }
    res.json(result);
  });

  router.post('/stt-medicine', handleSingleUpload('file'), async (req, res) => {
    if (!req.file?.buffer) {
      res.status(400).json({ ok: false, error: 'Please record a short voice clip first.' });
      return;
    }
    const language = typeof req.body?.language === 'string' ? req.body.language : undefined;
    const result = await transcribeMedicineAudioBuffer({
      bytes: req.file.buffer,
      mimeType: req.file.mimetype || 'audio/webm',
      filename: req.file.originalname || 'medicine.webm',
      language,
    });
    if (!result.ok) {
      res.status(result.status).json(result);
      return;
    }
    res.json(result);
  });

  router.post('/translate-summary', async (req, res) => {
    const text = typeof req.body?.text === 'string' ? req.body.text : '';
    const targetLanguage =
      typeof req.body?.target_language === 'string'
        ? req.body.target_language
        : typeof req.body?.targetLanguage === 'string'
          ? req.body.targetLanguage
          : 'English';
    const sourceLanguage =
      typeof req.body?.source_language === 'string'
        ? req.body.source_language
        : typeof req.body?.sourceLanguage === 'string'
          ? req.body.sourceLanguage
          : 'auto';

    const result = await translateSummaryText({ text, targetLanguage, sourceLanguage });
    if (!result.ok) {
      res.status(result.status).json(result);
      return;
    }
    res.json(result);
  });

  return router;
}
