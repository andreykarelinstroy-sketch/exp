import React, { useState, useEffect, useRef } from 'react';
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

export const NewsCarousel: React.FC<NewsCarouselProps> = ({
  items,
  currencies,
  onQuickAction,
}) => {
  const activeItems = items.filter((item) => item.active);
  const [currentIndex, setCurrentIndex] = useState(0);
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
      setCurrentIndex((prev) => (prev + 1) % activeItems.length);
    }, 7000);
    return () => clearInterval(timer);
  }, [activeItems.length, isPaused]);

  if (activeItems.length === 0) return null;

  const safeIndex = currentIndex % activeItems.length;
  const current = activeItems[safeIndex];
  const linkedCurrency = current.fromCurrencyId
    ? currencies.find((c) => c.id === current.fromCurrencyId)
    : undefined;

  const goPrev = () => {
    hapticFeedback('light');
    setCurrentIndex((prev) => (prev - 1 + activeItems.length) % activeItems.length);
  };

  const goNext = () => {
    hapticFeedback('light');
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
      className="surface-luxury rounded-2xl p-4 sm:px-6 sm:py-4.5 relative overflow-hidden"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
          {linkedCurrency ? (
            <div className="mt-0.5 sm:mt-0 shrink-0">
              <CurrencyIcon currency={linkedCurrency} size="lg" />
            </div>
          ) : (
            <div className="w-10 h-10 rounded-xl bg-[#101622] border border-white/[0.1] flex items-center justify-center text-[#E2C98F] shrink-0 mt-0.5 sm:mt-0">
              <Megaphone className="w-4 h-4" />
            </div>
          )}

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px] sm:text-xs text-slate-400">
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

            <h2 className="font-display text-sm sm:text-base font-semibold text-white leading-snug text-balance">
              {current.title}
            </h2>

            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed max-w-3xl">
              {current.summary}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between md:justify-end gap-2.5 shrink-0 pt-1 md:pt-0">
          {current.ctaLabel && (
            <button
              type="button"
              onClick={() => {
                hapticFeedback('medium');
                onQuickAction(current.fromCurrencyId, current.toCurrencyId);
              }}
              className="min-h-[40px] px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-semibold rounded-xl text-xs transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <span>{current.ctaLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}

          {activeItems.length > 1 && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={goPrev}
                aria-label="Предыдущая новость"
                className="w-10 h-10 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] flex items-center justify-center text-slate-300 hover:text-white transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Следующая новость"
                className="w-10 h-10 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] flex items-center justify-center text-slate-300 hover:text-white transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {activeItems.length > 1 && (
        <div className="flex items-center gap-1.5 mt-3 pt-2.5 border-t border-white/[0.06]">
          {activeItems.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              aria-label={`Перейти к новости ${idx + 1}: ${item.title}`}
              onClick={() => {
                hapticFeedback('light');
                setCurrentIndex(idx);
              }}
              className={`h-1.5 rounded-full transition-all ${
                idx === safeIndex
                  ? 'w-7 bg-emerald-400'
                  : 'w-2 bg-white/15 hover:bg-white/30'
              }`}
            />
          ))}
        </div>
      )}
    </section>
  );
};
