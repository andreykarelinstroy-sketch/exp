import React, { useState, useRef, useEffect } from 'react';
import { X, Send, Headphones, Lock, ArrowRight } from 'lucide-react';
import { UserProfile } from '../types/user';
import {
  SupportMessage,
  SupportThread,
  ensureSupportThread,
  subscribeSupportThreadHeader,
  subscribeSupportThreadMessages,
  sendSupportMessage,
  markThreadReadByUser,
} from '../services/supportService';
import { signInWithGoogleCabinet } from '../services/userService';
import { hapticFeedback } from '../services/telegramWebApp';
import { playSound } from '../services/soundService';
import { notifyTelegramAdmin } from '../services/telegramNotifyService';

interface LiveSupportModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile | null;
  onOpenCabinet?: () => void;
}

const WELCOME_GREETING: SupportMessage = {
  id: 'welcome-greeting',
  sender: 'operator',
  text: 'Здравствуйте! Вы подключены к прямому чату с дежурным оператором KryptonEX. Задайте вопрос или запросите персональный адрес для пополнения.',
  timestamp: Date.now(),
};

export const LiveSupportModal: React.FC<LiveSupportModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onOpenCabinet,
}) => {
  const [threadHeader, setThreadHeader] = useState<SupportThread | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const msgsHydratedRef = useRef(false);
  const knownMsgIdsRef = useRef<Set<string>>(new Set());

  const quickQuestions = [
    'Выдайте кошелёк для пополнения',
    'Где статус моей заявки?',
    'Забыл указать Memo/Tag',
    'Вопрос по проверке вывода',
  ];

  useEffect(() => {
    msgsHydratedRef.current = false;
    knownMsgIdsRef.current = new Set();

    if (!isOpen || !currentUser) {
      setMessages([]);
      setThreadHeader(null);
      setChatError(null);
      return;
    }

    let cancelled = false;
    let unsubHeader: (() => void) | null = null;
    let unsubMessages: (() => void) | null = null;

    const setup = async () => {
      try {
        await ensureSupportThread({
          userId: currentUser.id,
          userLogin: currentUser.login,
          userName: currentUser.name,
        });
      } catch (err) {
        if (!cancelled) {
          console.error('Failed to ensure support thread:', err);
        }
      }

      if (cancelled) return;

      unsubHeader = subscribeSupportThreadHeader(
        currentUser.id,
        (header) => {
          setThreadHeader(header);
          if (header && header.unreadByUser > 0 && isOpen) {
            void markThreadReadByUser(currentUser.id).catch(() => {});
          }
        },
        (err) => {
          console.warn('Support header subscription warning:', err);
        }
      );

      unsubMessages = subscribeSupportThreadMessages(
        currentUser.id,
        (msgs) => {
          setMessages(msgs);
          setChatError(null);

          if (!msgsHydratedRef.current) {
            knownMsgIdsRef.current = new Set(msgs.map((m) => m.id));
            msgsHydratedRef.current = true;
            return;
          }

          let hasNewOperatorReply = false;
          const nextIds = new Set<string>();
          msgs.forEach((m) => {
            nextIds.add(m.id);
            if (!knownMsgIdsRef.current.has(m.id) && m.sender === 'operator') {
              hasNewOperatorReply = true;
            }
          });
          knownMsgIdsRef.current = nextIds;
          if (hasNewOperatorReply) {
            playSound('message');
          }
        },
        (err) => {
          console.error('Support messages subscription error:', err);
          setChatError('Не удалось синхронизировать сообщения. Попробуйте переоткрыть чат.');
        }
      );
    };

    void setup();

    return () => {
      cancelled = true;
      if (unsubHeader) unsubHeader();
      if (unsubMessages) unsubMessages();
    };
  }, [isOpen, currentUser?.id, currentUser?.login, currentUser?.name]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, isOpen]);

  if (!isOpen) return null;

  const displayedMessages = messages.length > 0 ? messages : [WELCOME_GREETING];

  const handleSend = async (textToSend?: string) => {
    if (!currentUser) return;
    const text = (textToSend ?? input).trim();
    if (!text || isSending) return;

    setChatError(null);
    setIsSending(true);
    try {
      await sendSupportMessage({
        userId: currentUser.id,
        userLogin: currentUser.login,
        userName: currentUser.name,
        sender: 'user',
        text,
      });
      hapticFeedback('light');
      playSound('outgoing');
      void notifyTelegramAdmin('support_message', {
        userLogin: currentUser.login,
        clientCode: currentUser.clientCode || currentUser.id,
        text,
      });
      if (textToSend === undefined) {
        setInput('');
      }
    } catch (err) {
      console.error('Failed to send support message:', err);
      setChatError('Не удалось отправить сообщение. Проверьте подключение или обновите страницу.');
    } finally {
      setIsSending(false);
    }
  };

  const handleQuickGoogleConnect = async () => {
    setAuthMsg(null);
    const res = await signInWithGoogleCabinet();
    if (!res.success) {
      setAuthMsg(res.error || 'Не удалось выполнить вход');
      return;
    }
    if (!res.profile && onOpenCabinet) {
      onClose();
      onOpenCabinet();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg surface-luxury rounded-t-3xl sm:rounded-2xl overflow-hidden flex flex-col h-[88dvh] sm:h-[600px] sm:max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1 bg-white/20 rounded-full mx-auto mt-2.5 shrink-0" />

        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-white/[0.08] flex items-center justify-between bg-[#080B10]">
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
                <span className="font-mono text-[#E2C98F]">
                  {currentUser ? currentUser.clientCode || `@${currentUser.login}` : 'Гость'}
                </span>
                {threadHeader?.status === 'resolved' && ' · Тикет закрыт'}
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

        {!currentUser ? (
          <div className="flex-1 flex flex-col items-center justify-center p-7 text-center space-y-5 bg-[#06080C]/80">
            <div className="w-12 h-12 rounded-xl bg-[#101520] border border-[#E2C98F]/35 flex items-center justify-center text-[#E2C98F]">
              <Lock className="w-5 h-5" />
            </div>
            <div className="space-y-2 max-w-sm">
              <h4 className="font-display text-base font-semibold text-white">
                Войдите для живого чата с оператором
              </h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Чтобы оператор видел ваш запрос в реальном времени и мог сразу выдать персональный кошелёк в кабинет, авторизуйтесь в 1 клик.
              </p>
            </div>

            {authMsg && (
              <p className="text-xs text-red-400 max-w-sm">{authMsg}</p>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5 w-full max-w-sm">
              <button
                type="button"
                onClick={handleQuickGoogleConnect}
                className="flex-1 py-2.5 px-4 bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-bold rounded-xl text-xs transition-colors"
              >
                Войти через Google
              </button>
              {onOpenCabinet && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCabinet();
                  }}
                  className="flex-1 py-2.5 px-4 bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] text-white font-medium rounded-xl text-xs transition-colors flex items-center justify-center gap-1.5"
                >
                  <span>В Кабинет</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {chatError && (
              <div className="px-4 py-2 bg-red-950/60 border-b border-red-500/35 text-xs text-red-300">
                {chatError}
              </div>
            )}

            {/* Message history */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#06080C]/70">
              {displayedMessages.map((m) => {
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
            <div className="px-3.5 sm:px-4 py-2 border-t border-white/[0.07] bg-[#080B10] overflow-x-auto no-scrollbar flex gap-1.5">
              {quickQuestions.map((q, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => void handleSend(q)}
                  className="px-3 py-1.5 sm:py-1 text-[11px] bg-white/[0.04] hover:bg-white/[0.09] text-slate-300 hover:text-white rounded-lg transition-colors whitespace-nowrap shrink-0 border border-white/[0.08]"
                >
                  {q}
                </button>
              ))}
            </div>

            {/* Input box */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend();
              }}
              className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-white/[0.08] bg-[#090C12] flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Напишите сообщение оператору..."
                className="flex-1 px-3.5 py-2.5 bg-[#05070A] border border-white/[0.09] rounded-xl text-base sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                disabled={!input.trim() || isSending}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center p-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-[#04120C] font-bold rounded-xl transition-colors shrink-0"
                aria-label="Отправить сообщение"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
