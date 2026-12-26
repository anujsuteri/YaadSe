// Local Sarvam Prism Decisions API helper for call triage.
// Official API: POST https://api.sarvam.ai/v2/systemone (model: "sarvam-prism")

import { sarvamCoreJson } from './client.ts';
import { getSarvamApiKey } from './config.ts';
import { parsePrismTriageResponse, type PrismAnswer } from './languages.ts';

export const SARVAM_PRISM_URL = 'https://api.sarvam.ai/v2/systemone';
export const SARVAM_PRISM_MODEL = 'sarvam-prism';
const PRISM_TIMEOUT_MS = 10000;

export async function classifyCallWithPrism(params: {
  transcript?: string | null;
  summary?: string | null;
  medicineTaken?: 'yes' | 'no' | 'unclear';
  problem?: string | null;
}): Promise<{ answer: PrismAnswer | null; error: string | null }> {
  const apiKey = getSarvamApiKey();
  if (!apiKey) {
    return { answer: null, error: 'SARVAM_API_KEY is not configured in Secrets or server/.env.' };
  }

  const stateParts = [
    params.summary?.trim() ? `Summary: ${params.summary.trim()}` : null,
    params.medicineTaken ? `Medicine taken: ${params.medicineTaken}` : null,
    params.problem?.trim() ? `Reported problem: ${params.problem.trim()}` : null,
    params.transcript?.trim()
      ? `Call transcript:\n${params.transcript.trim().slice(0, 6000)}`
      : null,
  ].filter(Boolean);

  if (stateParts.length === 0) {
    return { answer: null, error: 'No call content available for Prism classification.' };
  }

  const res = await sarvamCoreJson<unknown>({
    path: '/v2/systemone',
    method: 'POST',
    apiKey,
    timeoutMs: PRISM_TIMEOUT_MS,
    body: {
      model: SARVAM_PRISM_MODEL,
      state: stateParts.join('\n'),
      questions: {
        call_triage: {
          type: 'choice',
          instructions:
            'Classify this elderly parent medicine-reminder check-in call for their family. Be conservative with safety: choose urgent for any emergency symptoms.',
          criteria: {
            normal:
              'Routine check-in with no medical distress, no concerning symptoms, and medicine taken (or no issue reported).',
            'follow-up':
              'Non-emergency issue needing a family check-in soon, such as skipped medicine, unclear answer, mild discomfort (mild dizziness, acidity, knee stiffness, fatigue), or missed meal.',
            urgent:
              'Emergency or severe concern requiring immediate family call, such as chest pain/tightness, breathing difficulty, fainting/unconsciousness, a fall/injury, or severe distress.',
          },
        },
      },
    },
  });

  if (!res.ok) {
    return {
      answer: null,
      error: res.timedOut
        ? 'Sarvam Prism request timed out.'
        : `Sarvam Prism HTTP ${res.status}: ${res.error}`,
    };
  }

  const answer = parsePrismTriageResponse(res.data);
  if (!answer) {
    return { answer: null, error: 'Unexpected response shape from Sarvam Prism.' };
  }
  return { answer, error: null };
}
