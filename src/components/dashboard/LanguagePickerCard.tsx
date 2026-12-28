import { useEffect, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { CheckmarkCircle02Icon, TranslateIcon, VolumeHighIcon } from '@hugeicons/core-free-icons';
import { LANGUAGES } from '@/data/content';
import {
  BULBUL_V4_VOICES,
  buildReminderPreviewText,
  getBcp47ForLanguage,
  getVoiceGender,
  type AgentVoiceInfo,
} from '@/lib/sarvamExtras';
import { VoicePreviewButton } from '@/components/dashboard/VoicePreviewButton';
import { haptic } from '@/lib/haptics';

interface LanguagePickerCardProps {
  selectedLanguage: string;
  selectedSpeaker: string;
  agentVoice?: AgentVoiceInfo | null;
  elderName: string;
  sampleMedicineName: string;
  sampleNote?: string;
  canSaveDirectly: boolean;
  saving: boolean;
  onSpeakerChange: (speakerId: string) => void;
  onSelectAndSave: (languageName: string) => Promise<void>;
}

export function LanguagePickerCard({
  selectedLanguage,
  selectedSpeaker,
  agentVoice = null,
  elderName,
  sampleMedicineName,
  sampleNote = '',
  canSaveDirectly,
  saving,
  onSpeakerChange,
  onSelectAndSave,
}: LanguagePickerCardProps) {
  const [draftLang, setDraftLang] = useState<string>(selectedLanguage || 'Hindi');

  useEffect(() => {
    if (selectedLanguage) {
      setDraftLang(selectedLanguage);
    }
  }, [selectedLanguage]);

  const activePreview =
    LANGUAGES.find((l) => l.name === draftLang) ??
    LANGUAGES.find((l) => l.name === selectedLanguage) ??
    LANGUAGES[0];

  const langBcp47 = getBcp47ForLanguage(activePreview.name).toLowerCase();
  const activeAgentSpeaker =
    agentVoice?.perLanguageVoices?.[langBcp47] || agentVoice?.speaker || null;

  const isSelected = activePreview.name === selectedLanguage;
  const isMatchingAgentVoice = !activeAgentSpeaker || selectedSpeaker === activeAgentSpeaker;

  const voiceOptions = (() => {
    const base = [...BULBUL_V4_VOICES];
    if (activeAgentSpeaker && !base.some((v) => v.id === activeAgentSpeaker)) {
      base.unshift({
        id: activeAgentSpeaker,
        label: activeAgentSpeaker,
        hint: 'Live agent voice',
        gender: getVoiceGender(activeAgentSpeaker),
      });
    }
    return base;
  })();

  const previewText = buildReminderPreviewText({
    elderName: elderName.trim() || 'Amma',
    medicineName: sampleMedicineName.trim() || 'Vitamin D3',
    note: sampleNote.trim(),
    language: activePreview.name,
  });

  return (
    <section
      aria-label="Language and voice selector"
      className="rounded-2xl yaadse-card p-4 sm:p-5 flex flex-col gap-3"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <label
            htmlFor="compact-language-select"
            className="text-[12px] font-medium text-[#141413] inline-flex items-center gap-1.5"
          >
            <HugeiconsIcon
              icon={TranslateIcon}
              size={12}
              strokeWidth={2}
              aria-hidden="true"
              className="text-[#5E5B54]"
            />
            <span>Language (12)</span>
          </label>
          <select
            id="compact-language-select"
            value={activePreview.name}
            onChange={(e) => {
              setDraftLang(e.target.value);
              haptic.selection();
            }}
            className="h-9 px-3 rounded-lg yaadse-well text-[13px] text-[#141413]"
          >
            {LANGUAGES.map((lang) => (
              <option key={lang.id} value={lang.name}>
                {lang.name} ({lang.nativeName})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label
            htmlFor="compact-voice-select"
            className="text-[12px] font-medium text-[#141413] inline-flex items-center justify-between gap-2"
          >
            <span className="inline-flex items-center gap-1.5">
              <HugeiconsIcon
                icon={VolumeHighIcon}
                size={12}
                strokeWidth={2}
                aria-hidden="true"
                className="text-[#5E5B54]"
              />
              <span>Voice ({agentVoice?.model || 'bulbul:v4-flash'})</span>
            </span>
            {activeAgentSpeaker && !isMatchingAgentVoice ? (
              <button
                type="button"
                data-haptic="off"
                onClick={() => {
                  onSpeakerChange(activeAgentSpeaker);
                  haptic.rigid();
                }}
                className="text-[11px] font-medium text-[#141413] underline underline-offset-2 hover:opacity-75 cursor-pointer whitespace-nowrap"
              >
                Match call voice
              </button>
            ) : null}
          </label>
          <select
            id="compact-voice-select"
            value={selectedSpeaker}
            onChange={(e) => {
              onSpeakerChange(e.target.value);
              haptic.selection();
            }}
            className="h-9 px-3 rounded-lg yaadse-well text-[13px] text-[#141413]"
          >
            {voiceOptions.map((voice) => (
              <option key={voice.id} value={voice.id}>
                {voice.label} — {voice.hint}
                {activeAgentSpeaker === voice.id ? ' (Call voice)' : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="rounded-xl yaadse-well px-3.5 py-2.5 border border-[#141413]/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <p className="text-[12.5px] text-[#141413] leading-snug min-w-0">
          {previewText}
        </p>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <VoicePreviewButton
            compact
            language={activePreview.name}
            speaker={selectedSpeaker}
            label="Preview"
            text={previewText}
          />
          {isSelected ? (
            <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#3D5B1C] whitespace-nowrap">
              <HugeiconsIcon
                icon={CheckmarkCircle02Icon}
                size={13}
                strokeWidth={2}
                aria-hidden="true"
              />
              <span>Saved</span>
            </span>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => void onSelectAndSave(activePreview.name)}
              className="h-8 px-3 rounded-full yaadse-btn-dark text-[12px] font-medium cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {saving ? 'Saving…' : canSaveDirectly ? 'Set & save' : 'Set language'}
            </button>
          )}
        </div>
      </div>

      <p className="text-[11px] text-[#5E5B54] leading-snug">
        {agentVoice?.syncedFromAgent ? (
          <>
            Saved for demos, previews, and outgoing call metadata. Live Samvaad phone calls currently use <strong>{activeAgentSpeaker}</strong>; to change the voice on actual phone calls, update it in Sarvam Indus (Settings → Speakers &amp; voice).
          </>
        ) : (
          <>
            Saved for demos, previews, and outgoing call metadata. Live phone calls use your Samvaad agent&apos;s voice in Sarvam Indus (Settings → Speakers &amp; voice).
          </>
        )}
      </p>

      {activePreview.name === 'Assamese' ? (
        <p className="text-[11px] text-[#5E5B54]">
          Note: Assamese voice preview requires <code className="font-mono text-[10.5px]">as-IN</code> beta access from Sarvam.
        </p>
      ) : null}
    </section>
  );
}
