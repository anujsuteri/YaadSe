import { useEffect, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { CheckmarkCircle02Icon, TranslateIcon } from '@hugeicons/core-free-icons';
import { LANGUAGES } from '@/data/content';
import { buildReminderPreviewText } from '@/lib/sarvamExtras';
import { VoicePreviewButton } from '@/components/dashboard/VoicePreviewButton';

interface LanguagePickerCardProps {
  selectedLanguage: string;
  elderName: string;
  sampleMedicineName: string;
  sampleNote?: string;
  canSaveDirectly: boolean;
  saving: boolean;
  onSelectAndSave: (languageName: string) => Promise<void>;
}

export function LanguagePickerCard({
  selectedLanguage,
  elderName,
  sampleMedicineName,
  sampleNote = '',
  canSaveDirectly,
  saving,
  onSelectAndSave,
}: LanguagePickerCardProps) {
  const [previewLangName, setPreviewLangName] = useState<string>(selectedLanguage || 'Hindi');

  useEffect(() => {
    if (selectedLanguage) {
      setPreviewLangName(selectedLanguage);
    }
  }, [selectedLanguage]);

  const activePreview =
    LANGUAGES.find((l) => l.name === previewLangName) ??
    LANGUAGES.find((l) => l.name === selectedLanguage) ??
    LANGUAGES[0];

  const isSelected = activePreview.name === selectedLanguage;
  const previewText = buildReminderPreviewText({
    elderName: elderName.trim() || 'Amma',
    medicineName: sampleMedicineName.trim() || 'Vitamin D3',
    note: sampleNote.trim(),
    language: activePreview.name,
  });

  return (
    <section
      aria-label="Preview and choose call language"
      className="rounded-2xl yaadse-card p-4 sm:p-5 flex flex-col gap-3.5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
        <div>
          <h2 className="text-[15.5px] font-medium text-[#141413] inline-flex items-center gap-1.5">
            <HugeiconsIcon
              icon={TranslateIcon}
              size={15}
              strokeWidth={2}
              aria-hidden="true"
              className="text-[#5E5B54]"
            />
            <span>Preview &amp; set call language (12)</span>
          </h2>
          <p className="text-[12px] text-[#5E5B54]">
            Tap any language to hear a sample reminder with Bulbul v4 Flash before setting it for calls.
          </p>
        </div>
        <span className="self-start sm:self-center text-[11.5px] font-medium text-[#141413] bg-[#CFBD3D]/24 border border-[#CFBD3D] px-2.5 py-1 rounded-md whitespace-nowrap">
          Active: {selectedLanguage}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
        {LANGUAGES.map((lang) => {
          const isActiveSaved = lang.name === selectedLanguage;
          const isViewing = lang.name === activePreview.name;
          return (
            <button
              key={lang.id}
              type="button"
              onClick={() => setPreviewLangName(lang.name)}
              aria-pressed={isViewing}
              className={`rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer border flex flex-col gap-0.5 ${
                isViewing
                  ? 'bg-[#FFFFFF] border-[#141413] ring-1 ring-[#141413]/15'
                  : isActiveSaved
                    ? 'bg-[#CFBD3D]/14 border-[#CFBD3D] hover:bg-[#CFBD3D]/22'
                    : 'yaadse-well border-transparent hover:border-[#141413]/18'
              }`}
            >
              <span className="flex items-center justify-between gap-1">
                <span className="text-[12.5px] font-medium text-[#141413] truncate">
                  {lang.name}
                </span>
                {isActiveSaved ? (
                  <HugeiconsIcon
                    icon={CheckmarkCircle02Icon}
                    size={14}
                    strokeWidth={2}
                    aria-hidden="true"
                    className="text-[#3D5B1C] shrink-0"
                  />
                ) : null}
              </span>
              <span className="text-[12px] text-[#5E5B54] truncate">{lang.nativeName}</span>
            </button>
          );
        })}
      </div>

      <div className="rounded-xl yaadse-well p-3.5 sm:p-4 border border-[#141413]/10 flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-[11.5px] font-medium text-[#5E5B54]">
            Sample {activePreview.name} ({activePreview.nativeName}) reminder
          </p>
          <p className="text-[14px] text-[#141413] leading-relaxed font-medium">
            {previewText}
          </p>
          <p className="text-[11.5px] text-[#5E5B54] italic">{activePreview.transliteration}</p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <VoicePreviewButton
              language={activePreview.name}
              label={`Hear ${activePreview.name}`}
              text={previewText}
            />
            {isSelected ? (
              <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#3D5B1C]">
                <HugeiconsIcon
                  icon={CheckmarkCircle02Icon}
                  size={14}
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span>Currently set for calls</span>
              </span>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => void onSelectAndSave(activePreview.name)}
                className="h-9 px-4 rounded-full yaadse-btn-dark text-[12px] font-medium cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {saving
                  ? 'Saving…'
                  : canSaveDirectly
                    ? `Use ${activePreview.name} & save`
                    : `Use ${activePreview.name}`}
              </button>
            )}
          </div>

          {activePreview.name === 'Assamese' ? (
            <p className="text-[11px] text-[#5E5B54]">
              Note: Assamese voice preview requires `as-IN` beta access from Sarvam.
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
