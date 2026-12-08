import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronLeft, ChevronRight, ArrowRight, Megaphone } from 'lucide-react';
import { NewsItem } from '../services/newsService';
import { Currency } from '../types/crypto';
import { CurrencyIcon } from './CurrencyIcon';
import { hapticFeedback } from '../services/telegramWebApp';

interface NewsCarouselProps {
  items: NewsItem[];
  currencies: Currency[];
  onQuickAction: (fromCurrencyId?: string, toCurrencyId?: string) => void;
}

const AUTO_ROTATE_MS = 5500;

export const NewsCarousel: React.FC<NewsCarouselProps> = ({
  items,
  currencies,
  onQuickAction,
}) => {
  const activeItems = items.filter((item) => item.active);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (currentIndex >= activeItems.length && activeItems.length > 0) {
      setCurrentIndex(0);
    }
  }, [activeItems.length, currentIndex]);

  useEffect(() => {
    if (activeItems.length <= 1 || isPaused) return;
    const timer = setInterval(() => {
      setDirection(1);
      setCurrentIndex((prev) => (prev + 1) % activeItems.length);
    }, AUTO_ROTATE_MS);
    return () => clearInterval(timer);
  }, [activeItems.length, isPaused, currentIndex]);

  if (activeItems.length === 0) return null;

  const safeIndex = currentIndex % activeItems.length;
  const current = activeItems[safeIndex];
  const linkedCurrency = current.fromCurrencyId
    ? currencies.find((c) => c.id === current.fromCurrencyId)
    : undefined;

  const goPrev = () => {
    hapticFeedback('light');
    setDirection(-1);
    setCurrentIndex((prev) => (prev - 1 + activeItems.length) % activeItems.length);
  };

  const goNext = () => {
    hapticFeedback('light');
    setDirection(1);
    setCurrentIndex((prev) => (prev + 1) % activeItems.length);
  };

  const formattedDate = new Date(current.createdAt || Date.now()).toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  return (
    <section
      aria-label="Новости платформы"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null || activeItems.length <= 1) return;
        const delta = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
        if (delta > 45) goPrev();
        else if (delta < -45) goNext();
        touchStartX.current = null;
      }}
      className="surface-luxury rounded-2xl p-5 sm:p-7 lg:px-9 lg:py-7 relative overflow-hidden"
    >
      {/* Subtle Ambient Accent Backlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full opacity-20 blur-3xl transition-colors duration-500"
        style={{
          background: linkedCurrency?.iconBg
            ? `radial-gradient(circle, ${linkedCurrency.iconBg} 0%, transparent 70%)`
            : 'radial-gradient(circle, #10B981 0%, transparent 70%)',
        }}
      />

      <div className="relative z-10 min-h-[116px] sm:min-h-[124px] flex flex-col justify-between gap-5">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={current.id}
            initial={{ opacity: 0, x: direction * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction * -24 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col lg:flex-row lg:items-center justify-between gap-5"
          >
            <div className="flex items-start sm:items-center gap-4 sm:gap-5 min-w-0 flex-1">
              {linkedCurrency ? (
                <div className="shrink-0 mt-0.5 sm:mt-0">
                  <CurrencyIcon currency={linkedCurrency} size="xl" />
                </div>
              ) : (
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#101622] border border-white/[0.12] flex items-center justify-center text-[#E2C98F] shrink-0 mt-0.5 sm:mt-0">
                  <Megaphone className="w-6 h-6" />
                </div>
              )}

              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span className="font-medium text-[#E2C98F]">{current.tag}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{formattedDate}</span>
                  {activeItems.length > 1 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {safeIndex + 1} / {activeItems.length}
                      </span>
                    </>
                  )}
                </div>

                <h2 className="font-display text-lg sm:text-2xl font-semibold text-white leading-snug tracking-tight text-balance">
                  {current.title}
                </h2>

                <p className="text-sm sm:text-[15px] text-slate-300/90 leading-relaxed max-w-3xl">
                  {current.summary}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between lg:justify-end gap-3 shrink-0 pt-1 lg:pt-0">
              {current.ctaLabel && (
                <button
                  type="button"
                  onClick={() => {
                    hapticFeedback('medium');
                    onQuickAction(current.fromCurrencyId, current.toCurrencyId);
                  }}
                  className="min-h-[44px] px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-bold rounded-xl text-xs sm:text-sm transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <span>{current.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              {activeItems.length > 1 && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={goPrev}
                    aria-label="Предыдущая новость"
                    className="w-11 h-11 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.09] flex items-center justify-center text-slate-300 hover:text-white transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={goNext}
                    aria-label="Следующая новость"
                    className="w-11 h-11 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.09] flex items-center justify-center text-slate-300 hover:text-white transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </AnimatePresence>

        {activeItems.length > 1 && (
          <div className="flex items-center gap-2 pt-3 border-t border-white/[0.07]">
            {activeItems.map((item, idx) => {
              const isActive = idx === safeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-label={`Перейти к новости ${idx + 1}: ${item.title}`}
                  onClick={() => {
                    hapticFeedback('light');
                    setDirection(idx > safeIndex ? 1 : -1);
                    setCurrentIndex(idx);
                  }}
                  className={`relative h-1.5 rounded-full overflow-hidden transition-all ${
                    isActive
                      ? 'w-12 sm:w-16 bg-white/15'
                      : 'w-4 bg-white/15 hover:bg-white/30'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      key={`${current.id}-${isPaused ? 'paused' : 'play'}`}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: isPaused ? 0 : 1 }}
                      transition={{ duration: AUTO_ROTATE_MS / 1000, ease: 'linear' }}
                      style={{ transformOrigin: 'left center' }}
                      className="absolute inset-0 bg-emerald-400 rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
