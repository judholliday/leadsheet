import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AUTOSAVE_KEY } from '../../store/leadSheetStore';

interface State {
  error: Error | null;
}

/** Shows a way out instead of a blank page if rendering fails. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Lead sheet crashed:', error, info.componentStack);
  }

  private startFresh = () => {
    // Keep a copy of the sheet that may have caused it, then start over.
    const saved = localStorage.getItem(AUTOSAVE_KEY);
    if (saved) localStorage.setItem(`${AUTOSAVE_KEY}-backup`, saved);
    localStorage.removeItem(AUTOSAVE_KEY);
    window.location.reload();
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100 p-6">
        <div className="max-w-md bg-white rounded-lg shadow p-6 flex flex-col gap-3">
          <h1 className="text-lg font-bold">Something went wrong</h1>
          <p className="text-sm text-gray-600">
            The lead sheet couldn't be shown. Reloading may fix it. If it keeps happening, start a new sheet; a copy of
            the current one is kept in this browser as <code>{AUTOSAVE_KEY}-backup</code>.
          </p>
          <p className="text-xs text-gray-400 break-words">{error.message}</p>
          <div className="flex gap-2">
            <button
              onClick={() => window.location.reload()}
              className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
            >
              Reload
            </button>
            <button
              onClick={this.startFresh}
              className="px-3 py-1.5 text-sm bg-white border border-red-300 text-red-600 rounded hover:bg-red-50"
            >
              Start a new sheet
            </button>
          </div>
        </div>
      </div>
    );
  }
}
