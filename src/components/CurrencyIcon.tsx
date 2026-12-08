import React from 'react';
import { Currency } from '../types/crypto';

interface CurrencyIconProps {
  currency: Pick<Currency, 'id' | 'symbol' | 'iconBg'>;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export const CurrencyIcon: React.FC<CurrencyIconProps> = ({ currency, size = 'md' }) => {
  const dims =
    size === 'sm'
      ? 'w-6 h-6'
      : size === 'lg'
      ? 'w-10 h-10'
      : size === 'xl'
      ? 'w-14 h-14 sm:w-16 sm:h-16'
      : 'w-8 h-8';
  const glyphSize =
    size === 'sm' ? 14 : size === 'lg' ? 20 : size === 'xl' ? 30 : 16;

  const renderGlyph = () => {
    switch (currency.id) {
      case 'btc':
        return (
          <svg width={glyphSize} height={glyphSize} viewBox="0 0 24 24" fill="none">
            <path
              d="M9.5 6.5V17.5M12.5 5V6.5M12.5 17.5V19M9.5 6.5H13.5C15 6.5 16 7.4 16 8.8C16 10.2 15 11.2 13.5 11.2H9.5M9.5 11.2H14C15.7 11.2 16.8 12.2 16.8 14C16.8 15.8 15.7 17.5 14 17.5H9.5"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        );
      case 'eth':
        return (
          <svg width={glyphSize} height={glyphSize} viewBox="0 0 24 24" fill="none">
            <path d="M12 3.5L6.5 12.2L12 15.3L17.5 12.2L12 3.5Z" fill="currentColor" fillOpacity="0.9" />
            <path d="M12 16.8L6.5 13.7L12 20.5L17.5 13.7L12 16.8Z" fill="currentColor" fillOpacity="0.65" />
          </svg>
        );
      case 'usdt':
        return (
          <svg width={glyphSize} height={glyphSize} viewBox="0 0 24 24" fill="none">
            <path
              d="M6.5 6.5H17.5M12 6.5V18M7.5 11.5C7.5 12.8 9.5 13.6 12 13.6C14.5 13.6 16.5 12.8 16.5 11.5"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
          </svg>
        );
      case 'ton':
        return (
          <svg width={glyphSize} height={glyphSize} viewBox="0 0 24 24" fill="none">
            <path
              d="M6.5 7.5H17.5L12 18.5L6.5 7.5Z"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path d="M12 7.5V18.5" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        );
      case 'sol':
        return (
          <svg width={glyphSize} height={glyphSize} viewBox="0 0 24 24" fill="none">
            <path d="M6.5 8H16L17.5 6.5H8L6.5 8Z" fill="currentColor" />
            <path d="M8 12.8H17.5L16 11.2H6.5L8 12.8Z" fill="currentColor" />
            <path d="M6.5 17.5H16L17.5 16H8L6.5 17.5Z" fill="currentColor" />
          </svg>
        );
      case 'bnb':
        return (
          <svg width={glyphSize} height={glyphSize} viewBox="0 0 24 24" fill="none">
            <path d="M12 5L14.5 7.5L12 10L9.5 7.5L12 5Z" fill="currentColor" />
            <path d="M12 14L14.5 16.5L12 19L9.5 16.5L12 14Z" fill="currentColor" />
            <path d="M5 12L7.5 9.5L10 12L7.5 14.5L5 12Z" fill="currentColor" />
            <path d="M14 12L16.5 9.5L19 12L16.5 14.5L14 12Z" fill="currentColor" />
          </svg>
        );
      case 'trx':
        return (
          <svg width={glyphSize} height={glyphSize} viewBox="0 0 24 24" fill="none">
            <path
              d="M5.5 6.5L18.5 9L11.5 19L5.5 6.5ZM5.5 6.5L12.5 11.5L18.5 9M12.5 11.5L11.5 19"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </svg>
        );
      case 'xrp':
        return (
          <svg width={glyphSize} height={glyphSize} viewBox="0 0 24 24" fill="none">
            <path
              d="M6.5 6.5L10.5 10.5C11.3 11.3 12.7 11.3 13.5 10.5L17.5 6.5M6.5 17.5L10.5 13.5C11.3 12.7 12.7 12.7 13.5 13.5L17.5 17.5"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
          </svg>
        );
      case 'ltc':
        return (
          <svg width={glyphSize} height={glyphSize} viewBox="0 0 24 24" fill="none">
            <path
              d="M11 6L8.5 17.5H16.5M7 12.5L13 10.5"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        );
      case 'rub':
        return (
          <svg width={glyphSize} height={glyphSize} viewBox="0 0 24 24" fill="none">
            <path
              d="M9 18V6.5H13.5C15.5 6.5 16.8 7.6 16.8 9.5C16.8 11.4 15.5 12.5 13.5 12.5H7.5M7.5 15.2H13.5"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        );
      case 'fiat-usd':
        return (
          <svg width={glyphSize} height={glyphSize} viewBox="0 0 24 24" fill="none">
            <path
              d="M12 5V19M15.2 8.2C14.7 7.3 13.5 6.8 12 6.8C10 6.8 8.8 7.8 8.8 9.2C8.8 12 15.2 11.2 15.2 14.5C15.2 16 13.8 17.2 11.8 17.2C10.1 17.2 8.9 16.5 8.4 15.5"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        );
      case 'ecr':
        return (
          <svg width={glyphSize} height={glyphSize} viewBox="0 0 24 24" fill="none">
            <path
              d="M7.5 7H16.5M7.5 12H14.5M7.5 17H16.5M7.5 7V17"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="17" cy="12" r="1.5" fill="currentColor" />
          </svg>
        );
      default:
        return (
          <span className="font-mono font-bold text-[10px] leading-none tracking-tight">
            {currency.symbol.slice(0, 4)}
          </span>
        );
    }
  };

  const isEcr = currency.id === 'ecr' || currency.symbol.toUpperCase() === 'ECR';

  if (isEcr) {
    return (
      <div
        className={`${dims} rounded-full flex items-center justify-center bg-white shrink-0 border border-white/25 shadow-inner overflow-hidden ${
          size === 'sm'
            ? 'p-[3px]'
            : size === 'lg'
            ? 'p-[5px]'
            : size === 'xl'
            ? 'p-[7px]'
            : 'p-[4px]'
        }`}
      >
        <img
          src="/assets/aistudio/image_41194a74.png"
          alt="ECR"
          className="w-full h-full object-contain"
          draggable={false}
        />
      </div>
    );
  }

  return (
    <div
      className={`${dims} rounded-full flex items-center justify-center text-white shrink-0 border border-white/15 shadow-inner relative overflow-hidden`}
      style={{
        background: `linear-gradient(135deg, ${currency.iconBg} 0%, rgba(10,14,22,0.92) 135%)`,
      }}
    >
      {renderGlyph()}
    </div>
  );
};
