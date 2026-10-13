'use client';

import React from 'react';

export interface ReaderErrorBoundaryProps {
  children: React.ReactNode;
  onReset: () => void;
}

export interface ReaderErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ReaderErrorBoundary extends React.Component<
  ReaderErrorBoundaryProps,
  ReaderErrorBoundaryState
> {
  constructor(props: ReaderErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ReaderErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[ReaderErrorBoundary] Caught rendering or GL failure:', error, info);
  }

  handleReset = (): void => {
    this.setState({ hasError: false, error: null });
    this.props.onReset();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-screen h-[100dvh] bg-[#EDE7DF] flex flex-col items-center justify-center p-6 text-stone-900 select-none">
          <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center border border-stone-200 animate-in fade-in zoom-in-95 duration-200">
            <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200">
              <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
            </div>
            <h2 className="text-xl font-serif font-bold text-stone-800 mb-2">
              Viewer Display Error
            </h2>
            <p className="text-sm text-stone-600 mb-6">
              A graphics or rendering failure occurred while displaying the book.
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              className="w-full px-5 py-2.5 bg-[#8B5E3C] hover:bg-[#724C30] text-white font-medium rounded-xl shadow-sm transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5E3C] focus-visible:ring-offset-2"
            >
              Open another PDF
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ReaderErrorBoundary;
