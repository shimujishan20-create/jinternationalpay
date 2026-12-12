import { Component, type ErrorInfo, type ReactNode } from 'react';
import { getT } from '../i18n';
import type { Language } from '../types';

interface Props {
  children: ReactNode;
  lang: Language;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application boundary caught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      const t = getT(this.props.lang);
      let friendly: string = t.errorBoundaryDesc;
      if (this.state.errorMessage.includes('Quota exceeded')) {
        friendly =
          this.props.lang === 'bn'
            ? 'দৈনিক ডাটাবেস সীমা পূর্ণ হয়েছে। আগামীকাল আবার চেষ্টা করুন।'
            : 'Daily database quota has been reached. Quota resets tomorrow at midnight Pacific.';
      }
      return (
        <div className="min-h-dvh flex items-center justify-center bg-[#F5F9F7] p-6">
          <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-sm border border-[#DDEBE5]">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#ECF5F1] text-[#0B6B53] font-bold text-xl">
              !
            </div>
            <h2 className="text-xl font-bold text-[#10231D]">{t.errorBoundaryTitle}</h2>
            <p className="mt-2 text-sm text-[#5A6E67]">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 w-full min-h-[46px] rounded-xl bg-[#0B6B53] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#095945] transition-colors cursor-pointer"
            >
              {t.reloadBtn}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
