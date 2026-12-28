// Shared server-side @google/genai clients for YaadSe's real-time demo AI, TTS, and STT.
// Never imported in browser code; reads GEMINI_API_KEY exclusively on the server.

import { GoogleGenAI } from '@google/genai';

function readGeminiApiKey(): string {
  return (process.env.GEMINI_API_KEY || '').trim().replace(/^['"]|['"]$/g, '');
}

let cachedKey: string | null = null;
let cachedAi: GoogleGenAI | null = null;
let cachedAudioAi: GoogleGenAI | null = null;

export function isGeminiConfigured(): boolean {
  return Boolean(readGeminiApiKey());
}

export function getGeminiClient(): GoogleGenAI | null {
  const key = readGeminiApiKey();
  if (!key) return null;
  if (cachedAi && cachedKey === key) return cachedAi;
  cachedKey = key;
  cachedAi = new GoogleGenAI({
    apiKey: key,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  cachedAudioAi = new GoogleGenAI({
    apiKey: key,
    apiVersion: 'v1beta',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  return cachedAi;
}

export function getGeminiAudioClient(): GoogleGenAI | null {
  const key = readGeminiApiKey();
  if (!key) return null;
  if (!cachedAudioAi || cachedKey !== key) {
    getGeminiClient();
  }
  return cachedAudioAi;
}
