import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = { children: ReactNode };
type State = { hasError: boolean };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };
  static getDerivedStateFromError(): State {
    return { hasError: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[Serrano's] Unhandled interface error", { error, info });
  }
  render() {
    if (this.state.hasError)
      return (
        <main className="fatal-error">
          <section>
            <p className="eyebrow">Something went wrong</p>
            <h1>Please refresh the page</h1>
            <p>
              The technical details are available in the browser console for
              troubleshooting.
            </p>
            <button
              className="primary-button"
              onClick={() => window.location.reload()}
            >
              Refresh application
            </button>
          </section>
        </main>
      );
    return this.props.children;
  }
}
