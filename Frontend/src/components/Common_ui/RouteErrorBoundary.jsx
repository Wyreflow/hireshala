import { Component } from "react";
import {
  attemptChunkRecoveryReload,
  isChunkLoadError,
} from "../../utils/chunkRecovery";

/**
 * Error boundary for root routes and individual portal content areas.
 * Logs caught errors, attempts chunk-load recovery when appropriate,
 * and resets automatically when `resetKey` (e.g. `location.pathname`) changes.
 */
export default class RouteErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, prevResetKey: props.resetKey };
  }

  static getDerivedStateFromProps(nextProps, prevState) {
    if (nextProps.resetKey !== prevState.prevResetKey) {
      return { hasError: false, prevResetKey: nextProps.resetKey };
    }
    return null;
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    const scopeLabel = this.props.scope
      ? `[RouteErrorBoundary:${this.props.scope}]`
      : "[RouteErrorBoundary]";
    console.error(scopeLabel, "Caught route error:", error, errorInfo);

    if (isChunkLoadError(error)) {
      attemptChunkRecoveryReload();
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      const fullScreen = this.props.fullScreen !== false;
      const containerClass = fullScreen
        ? "min-h-screen flex items-center justify-center bg-[#F8FAFD] px-4"
        : "min-h-[350px] h-full flex items-center justify-center bg-[#F8FAFD] px-4 py-8";

      return (
        <div className={containerClass}>
          <div
            role="alert"
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-2xs space-y-4"
          >
            <h2 className="text-lg font-bold text-slate-900">
              Something went wrong
            </h2>
            <p className="text-sm text-slate-600">
              We could not load this page. Please reload to continue.
            </p>
            <div className="flex items-center justify-center gap-3">
              {!fullScreen && (
                <button
                  type="button"
                  onClick={this.handleRetry}
                  className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-700 cursor-pointer transition-colors"
                >
                  Try Again
                </button>
              )}
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center justify-center rounded-xl bg-[#0052CC] hover:bg-[#0041a8] px-5 py-2.5 text-sm font-semibold text-white cursor-pointer transition-colors"
              >
                Reload Page
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
