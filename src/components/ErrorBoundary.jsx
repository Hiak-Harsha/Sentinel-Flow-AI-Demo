import React from "react";

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null, showDetails: false };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("[Sentinel Flow Error Boundary]", error, errorInfo);
    this.setState({ errorInfo });
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null, errorInfo: null, showDetails: false });
    if (this.props.onReset) {
      this.props.onReset();
    } else {
      window.location.reload();
    }
  };

  handleReturnHome = () => {
    this.setState({ hasError: false, error: null, errorInfo: null, showDetails: false });
    if (this.props.onReturnHome) {
      this.props.onReturnHome();
    } else {
      window.location.hash = "#/";
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[var(--surface-0)] text-[var(--text-primary)] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-8 text-center">
            <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            
            <h2 className="text-lg font-bold tracking-tight text-[var(--text-primary)] mb-2">Something went wrong</h2>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed mb-6">
              The monitoring dashboard could not be rendered due to an unexpected state. The application prevented a crash.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 justify-center mb-6">
              <button
                type="button"
                onClick={this.handleRetry}
                className="rounded-md bg-[var(--accent-solid)] hover:bg-[var(--accent-hover)] px-5 py-2 text-xs font-semibold text-slate-950 transition-colors"
              >
                ↻ Retry
              </button>
              <button
                type="button"
                onClick={this.handleReturnHome}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] px-5 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors"
              >
                Return to Overview
              </button>
            </div>

            <div className="text-left border-t border-[var(--border-subtle)] pt-4">
              <button
                type="button"
                onClick={() => this.setState((prev) => ({ showDetails: !prev.showDetails }))}
                className="text-[11px] font-mono text-[var(--accent-solid)] hover:underline flex items-center justify-between w-full"
              >
                <span>{this.state.showDetails ? "Hide technical diagnostic" : "Show technical diagnostic"}</span>
                <span>{this.state.showDetails ? "▲" : "▼"}</span>
              </button>

              {this.state.showDetails && (
                <div className="mt-3 rounded-md bg-[var(--surface-0)] p-3 text-[10px] font-mono text-rose-300 overflow-x-auto max-h-40 border border-[var(--border-subtle)]">
                  <p className="font-bold text-rose-400 mb-1">{this.state.error?.toString()}</p>
                  <pre className="text-[var(--text-muted)] whitespace-pre-wrap">{this.state.errorInfo?.componentStack}</pre>
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
