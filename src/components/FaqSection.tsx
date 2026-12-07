import React, { useState } from 'react';
import { ChevronDown, MessageSquare, Shield, HelpCircle, Zap } from 'lucide-react';

interface FaqItem {
  q: string;
  a: string;
}

const FAQS: FaqItem[] = [
  {
    q: 'Сколько времени занимает процесс обмена?',
    a: 'В среднем от 2 до 15 минут с момента первого подтверждения транзакции в сети блокчейн. Для сетей Solana, TON и Tron зачисление происходит практически мгновенно (1-3 минуты). Для сети Bitcoin обычно требуется 2 подтверждения блоков (около 10-20 минут).',
  },
  {
    q: 'Требуется ли регистрация или прохождение верификации (KYC)?',
    a: 'Для стандартных обменов регистрация и отправка паспорта не требуются. Сервис работает по принципу конфиденциального non-custodial обмена. Исключение составляют транзакции, помеченные системой AML как имеющие высокий риск (связи с даркнетом, миксерами или санкционными адресами) — в таком случае может потребоваться подтверждение источника средств согласно международным нормам FATF.',
  },
  {
    q: 'В чем разница между плавающим и фиксированным курсом?',
    a: 'При фиксированном курсе вы получаете ровно ту сумму, которую видите на экране при оформлении заявки. Курс замораживается на 20 минут, защищая вас от резких колебаний на бирже. При плавающем курсе финальная сумма пересчитывается по фактическому рыночному курсу на момент получения необходимого числа подтверждений сети, при этом базовая комиссия сервиса ниже.',
  },
  {
    q: 'Что делать, если я забыл указать Memo или Destination Tag?',
    a: 'Если вы отправляли монеты (TON, XRP, BNB), требующие комментарий (Memo/Tag), и не указали его, напишите в онлайн-чат нашей службы поддержки с указанием номера заявки и хэша транзакции. Оператор вручную идентифицирует ваш платеж и завершит выплату.',
  },
  {
    q: 'Что будет, если я отправил неточную сумму депозита?',
    a: 'Если отправленная сумма превышает минимальный порог, наш автоматический смарт-шлюз пересчитает выплату пропорционально фактически поступившим средствам. Если сумма меньше минимального лимита сети, средства будут возвращены за вычетом сетевой комиссии майнеров.',
  },
  {
    q: 'Каковы гарантии безопасности?',
    a: 'Все выплаты производятся из собственных резервов ликвидности на холодных мультисиг-кошельках. Сервис не хранит средства пользователей дольше времени, необходимого для проведения сделки. Каждая заявка защищена криптографическим хэшем, который можно отследить в публичном блокчейн-эксплорере.',
  },
];

interface FaqSectionProps {
  onOpenSupport: () => void;
}

export const FaqSection: React.FC<FaqSectionProps> = ({ onOpenSupport }) => {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const toggle = (idx: number) => {
    setOpenIndex(openIndex === idx ? null : idx);
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-8">
      {/* Header */}
      <div className="max-w-2xl space-y-2">
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
          Часто задаваемые вопросы
        </h2>
        <p className="text-xs sm:text-sm text-slate-400">
          Ответы на вопросы о регламенте работы, подтверждениях сети и защите сделок
        </p>
      </div>

      {/* Accordion */}
      <div className="bg-[#0D1118] border border-white/[0.08] rounded-2xl divide-y divide-white/[0.07] overflow-hidden">
        {FAQS.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div key={idx}>
              <button
                type="button"
                onClick={() => toggle(idx)}
                className="w-full p-4 sm:p-5 flex items-center justify-between text-left hover:bg-white/[0.02] transition-colors"
              >
                <span className="font-semibold text-white text-sm sm:text-base pr-4">
                  {item.q}
                </span>
                <ChevronDown
                  className={`w-5 h-5 text-slate-400 shrink-0 transform transition-transform duration-200 ${
                    isOpen ? 'rotate-180 text-emerald-400' : ''
                  }`}
                />
              </button>

              {isOpen && (
                <div className="px-5 pb-5 text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {item.a}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Support callout card */}
      <div className="p-6 bg-[#0D1118] border border-white/[0.08] rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-white">Остались вопросы или нужна помощь?</h4>
            <p className="text-xs text-slate-400">
              Служба технической поддержки доступна круглосуточно 24/7
            </p>
          </div>
        </div>

        <button
          onClick={onOpenSupport}
          className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl text-xs transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Написать в поддержку</span>
        </button>
      </div>
    </div>
  );
};
