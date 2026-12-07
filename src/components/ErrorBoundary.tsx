import React, { Component, ErrorInfo, ReactNode } from 'react';
import { ShieldAlert, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = 'Произошла ошибка синхронизации данных. Попробуйте обновить страницу.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && parsed.error) {
        if (String(parsed.error).includes('permission-denied') || String(parsed.error).includes('Missing or insufficient permissions')) {
          readable = 'Недостаточно прав доступа к облачной базе. Проверьте авторизацию аккаунта.';
        } else {
          readable = String(parsed.error);
        }
      }
    } catch {
      if (error?.message) readable = error.message;
    }
    return { hasError: true, message: readable };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#06080C] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full surface-luxury rounded-2xl p-7 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-red-950/50 border border-red-500/40 flex items-center justify-center text-red-400 mx-auto">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h2 className="font-display text-lg font-semibold text-white">
              Сбой подключения к сервису
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-bold text-xs rounded-xl transition-colors inline-flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Обновить страницу</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
