import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { scanMedicineImageBuffer } from '../sarvam/vision.ts';
import { generateTtsPreview, DEFAULT_TTS_MODEL, DEFAULT_V4_SPEAKER } from '../sarvam/tts.ts';
import { cleanEnv } from '../sarvam/config.ts';
import { fetchSamvaadAgentVoice } from '../sarvam/samvaad.ts';
import { transcribeMedicineAudioBuffer } from '../sarvam/stt.ts';
import { translateSummaryText } from '../sarvam/translate.ts';
import { generateDemoTurn, summarizeDemoTranscript, type DemoHistoryTurn } from '../sarvam/demoCall.ts';
import { requireAuth } from '../auth.ts';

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

  router.get('/agent-voice', async (_req, res) => {
    const envModel = cleanEnv('SARVAM_TTS_MODEL') || DEFAULT_TTS_MODEL;
    const envSpeaker = cleanEnv('SARVAM_TTS_SPEAKER');
    const live = await fetchSamvaadAgentVoice().catch(() => ({
      speaker: null,
      model: null,
      perLanguageVoices: {},
      sourceEndpoint: null,
    }));

    const speaker = live.speaker || envSpeaker || DEFAULT_V4_SPEAKER;
    const model = live.model || envModel;
    const source: 'samvaad' | 'env' | 'default' = live.speaker
      ? 'samvaad'
      : envSpeaker
        ? 'env'
        : 'default';

    res.json({
      ok: true,
      source,
      speaker,
      model,
      perLanguageVoices: live.perLanguageVoices,
      syncedFromAgent: source === 'samvaad',
    });
  });

  router.post('/scan-medicine', requireAuth, handleSingleUpload('file'), async (req, res) => {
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
    const body = (req.body ?? {}) as Record<string, unknown>;
    const text = typeof body.text === 'string' ? body.text : '';
    const language = typeof body.language === 'string' ? body.language : 'Hindi';
    const speaker = typeof body.speaker === 'string' ? body.speaker.trim() : undefined;
    const model = typeof body.model === 'string' ? body.model.trim() : undefined;
    const emotion = typeof body.emotion === 'string' ? body.emotion.trim() : undefined;
    const pace = typeof body.pace === 'number' ? body.pace : undefined;
    const pitch = typeof body.pitch === 'number' ? body.pitch : undefined;
    const loudness = typeof body.loudness === 'number' ? body.loudness : undefined;
    const temperature = typeof body.temperature === 'number' ? body.temperature : undefined;

    const result = await generateTtsPreview({
      text,
      language,
      speaker,
      model,
      emotion,
      pace,
      pitch,
      loudness,
      temperature,
    });
    if (!result.ok) {
      res.status(result.status).json(result);
      return;
    }
    res.json(result);
  });

  router.post('/demo-turn', async (req, res) => {
    const modeRaw = typeof req.body?.mode === 'string' ? req.body.mode : 'reply';
    const elderName =
      typeof req.body?.elderName === 'string' ? req.body.elderName.slice(0, 60) : 'Amma';
    const medicineName =
      typeof req.body?.medicineName === 'string'
        ? req.body.medicineName.slice(0, 100)
        : 'Amlodipine 5 mg';
    const medicineNote =
      typeof req.body?.medicineNote === 'string' ? req.body.medicineNote.slice(0, 140) : '';
    const language =
      typeof req.body?.language === 'string' ? req.body.language.slice(0, 40) : 'Hindi';
    const speaker =
      typeof req.body?.speaker === 'string' ? req.body.speaker.trim().slice(0, 64) : undefined;
    const parentText =
      typeof req.body?.parentText === 'string' ? req.body.parentText.slice(0, 320) : '';
    const includeAudio = req.body?.includeAudio !== false;

    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    const history: DemoHistoryTurn[] = rawHistory
      .filter(
        (item: unknown): item is { speaker: 'yaadse' | 'parent'; text: string } =>
          Boolean(
            item &&
              typeof item === 'object' &&
              'speaker' in item &&
              'text' in item &&
              (item.speaker === 'yaadse' || item.speaker === 'parent') &&
              typeof item.text === 'string'
          )
      )
      .slice(-12)
      .map((item: { speaker: 'yaadse' | 'parent'; text: string }) => ({
        speaker: item.speaker,
        text: item.text.slice(0, 320),
      }));

    if (modeRaw === 'summary') {
      const currentOutcome =
        req.body?.currentOutcome === 'taken' ||
        req.body?.currentOutcome === 'pending' ||
        req.body?.currentOutcome === 'paused'
          ? req.body.currentOutcome
          : 'unclear';
      const currentTriage =
        req.body?.currentTriage === 'urgent' || req.body?.currentTriage === 'follow-up'
          ? req.body.currentTriage
          : 'normal';

      const summary = await summarizeDemoTranscript({
        elderName,
        medicineName,
        language,
        history,
        currentOutcome,
        currentTriage,
      });
      if (!summary) {
        res.status(503).json({ ok: false, error: 'ai_unavailable' });
        return;
      }
      res.json(summary);
      return;
    }

    const mode: 'greeting' | 'reply' = modeRaw === 'greeting' ? 'greeting' : 'reply';
    if (mode === 'reply' && !parentText.trim()) {
      res.status(400).json({ ok: false, error: 'parentText is required.' });
      return;
    }

    const turn = await generateDemoTurn({
      mode,
      elderName,
      medicineName,
      medicineNote,
      language,
      speaker,
      history,
      parentText,
      includeAudio,
    });
    if (!turn) {
      res.status(503).json({ ok: false, error: 'ai_unavailable' });
      return;
    }
    res.json(turn);
  });

  router.post('/demo-stt', handleSingleUpload('file'), async (req, res) => {
    if (!req.file?.buffer) {
      res.status(400).json({ ok: false, error: 'Please record a short voice clip first.' });
      return;
    }
    const language = typeof req.body?.language === 'string' ? req.body.language : undefined;
    const result = await transcribeMedicineAudioBuffer({
      bytes: req.file.buffer,
      mimeType: req.file.mimetype || 'audio/webm',
      filename: req.file.originalname || 'reply.webm',
      language,
    });
    if (!result.ok) {
      res.status(result.status).json(result);
      return;
    }
    res.json(result);
  });

  router.post('/stt-medicine', requireAuth, handleSingleUpload('file'), async (req, res) => {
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

  router.post('/translate-summary', requireAuth, async (req, res) => {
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
