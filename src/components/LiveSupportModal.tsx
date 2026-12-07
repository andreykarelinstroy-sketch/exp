import React, { useState, useRef, useEffect, useCallback } from 'react';
import { X, Send, Headphones } from 'lucide-react';
import { UserProfile } from '../types/user';
import {
  SupportThread,
  SUPPORT_UPDATED_EVENT,
  getOrCreateGuestChatId,
  getOrCreateThreadForParticipant,
  sendSupportMessage,
  markThreadReadByUser,
} from '../services/supportService';

interface LiveSupportModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile | null;
}

export const LiveSupportModal: React.FC<LiveSupportModalProps> = ({
  isOpen,
  onClose,
  currentUser,
}) => {
  const participantId = currentUser ? currentUser.id : getOrCreateGuestChatId();
  const participantLogin = currentUser ? currentUser.login : 'guest';
  const participantName = currentUser ? currentUser.name : 'Гость сайта';

  const [thread, setThread] = useState<SupportThread>(() =>
    getOrCreateThreadForParticipant({
      userId: participantId,
      userLogin: participantLogin,
      userName: participantName,
    })
  );
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const quickQuestions = [
    'Выдайте кошелёк для пополнения',
    'Где статус моей заявки?',
    'Забыл указать Memo/Tag',
    'Вопрос по заморозке вывода',
  ];

  const syncThread = useCallback(() => {
    const t = getOrCreateThreadForParticipant({
      userId: participantId,
      userLogin: participantLogin,
      userName: participantName,
    });
    setThread({ ...t, messages: [...t.messages] });
    if (isOpen) {
      markThreadReadByUser(participantId);
    }
  }, [participantId, participantLogin, participantName, isOpen]);

  useEffect(() => {
    syncThread();
  }, [syncThread]);

  useEffect(() => {
    const onUpdate = () => syncThread();
    window.addEventListener(SUPPORT_UPDATED_EVENT, onUpdate);
    window.addEventListener('storage', onUpdate);
    return () => {
      window.removeEventListener(SUPPORT_UPDATED_EVENT, onUpdate);
      window.removeEventListener('storage', onUpdate);
    };
  }, [syncThread]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [thread.messages.length, isOpen]);

  if (!isOpen) return null;

  const handleSend = (textToSend?: string) => {
    const text = (textToSend ?? input).trim();
    if (!text) return;

    const updated = sendSupportMessage({
      userId: participantId,
      userLogin: participantLogin,
      userName: participantName,
      sender: 'user',
      text,
    });
    setThread({ ...updated, messages: [...updated.messages] });
    setInput('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg surface-luxury rounded-2xl overflow-hidden flex flex-col h-[600px] max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between bg-[#080B10]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400">
              <Headphones className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-display text-sm font-semibold text-white">
                Поддержка KryptonEX
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Прямой диалог с оператором ·{' '}
                <span className="font-mono text-[#E2C98F]">{participantId}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/[0.06] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Message history */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#06080C]/70">
          {thread.messages.map((m) => {
            const isUser = m.sender === 'user';
            const timeStr = new Date(m.timestamp).toLocaleTimeString('ru-RU', {
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <div
                key={m.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <span className="text-[10px] text-slate-500 mb-1 px-1">
                  {isUser ? 'Вы' : 'Оператор KryptonEX'}
                </span>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs sm:text-sm leading-relaxed break-words ${
                    isUser
                      ? 'bg-emerald-600 text-white rounded-tr-none'
                      : 'bg-[#101520] text-slate-200 border border-white/[0.09] rounded-tl-none'
                  }`}
                >
                  {m.text}
                </div>
                <span className="text-[10px] text-slate-500 font-mono tabular-nums mt-1 px-1">
                  {timeStr}
                </span>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        {/* Quick prompt buttons */}
        <div className="px-4 py-2 border-t border-white/[0.07] bg-[#080B10] overflow-x-auto flex gap-1.5">
          {quickQuestions.map((q, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleSend(q)}
              className="px-2.5 py-1 text-[11px] bg-white/[0.04] hover:bg-white/[0.09] text-slate-300 hover:text-white rounded-lg transition-colors whitespace-nowrap shrink-0 border border-white/[0.08]"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Input box */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3 border-t border-white/[0.08] bg-[#090C12] flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Напишите сообщение оператору..."
            className="flex-1 px-3.5 py-2.5 bg-[#05070A] border border-white/[0.09] rounded-xl text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
          />
          <button
            type="submit"
            disabled={!input.trim()}
            className="p-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-[#04120C] font-bold rounded-xl transition-colors shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
