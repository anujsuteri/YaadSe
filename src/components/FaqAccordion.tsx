import { useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { PlusSignIcon, MinusSignIcon } from '@hugeicons/core-free-icons';
import { FAQ_ITEMS } from '../data/content';

export function FaqAccordion() {
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0].id);

  const toggleItem = (id: string) => {
    setOpenId((prev) => (prev === id ? null : id));
  };

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="py-14 sm:py-20 bg-[#F3F1EB]"
    >
      <div className="max-w-2xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-8 sm:mb-10">
          <h2
            id="faq-heading"
            className="text-[28px] sm:text-[36px] font-normal leading-[1.1] tracking-[-0.025em] text-[#141413]"
          >
            Common questions
          </h2>
          <p className="mt-2 text-[14px] text-[#5E5B54]">
            Quick answers before you schedule a call.
          </p>
        </div>

        <div className="border-t border-b border-[#141413]/12 divide-y divide-[#141413]/10">
          {FAQ_ITEMS.map((item) => {
            const isOpen = openId === item.id;
            const panelId = `${item.id}-panel`;
            const buttonId = `${item.id}-button`;

            return (
              <div key={item.id}>
                <h3>
                  <button
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => toggleItem(item.id)}
                    className="w-full min-h-[52px] py-3.5 text-left flex items-center justify-between gap-4 hover:text-[#35332E] transition-colors cursor-pointer"
                  >
                    <span className="text-[15px] font-medium text-[#141413] leading-snug">
                      {item.question}
                    </span>
                    <span
                      className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[#141413] shrink-0"
                      aria-hidden="true"
                    >
                      <HugeiconsIcon
                        icon={isOpen ? MinusSignIcon : PlusSignIcon}
                        size={15}
                        strokeWidth={1.8}
                      />
                    </span>
                  </button>
                </h3>

                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  hidden={!isOpen}
                  className="pb-4 pr-8 text-[14px] text-[#5E5B54] leading-relaxed"
                >
                  <p>{item.answer}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
