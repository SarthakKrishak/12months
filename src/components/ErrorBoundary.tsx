import { AlertTriangle, Download, RotateCw } from 'lucide-react';
import { Component, type ReactNode } from 'react';
import { LS_KEY } from '../lib/storage';

/**
 * Last line of defence: if rendering crashes, the data is untouched in storage.
 * Offer a raw download of it and a reload, so a bug can never cost the user their year.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('Year planner crashed:', error);
  }

  download = () => {
    const raw = localStorage.getItem(LS_KEY) ?? '{}';
    const url = URL.createObjectURL(new Blob([JSON.stringify({ app: 'year-planner', exportedAt: new Date().toISOString(), data: JSON.parse(raw) }, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `12months-rescue-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="crash">
        <div className="card">
          <span className="icon-wrap" style={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}>
            <AlertTriangle size={20} />
          </span>
          <h1>Something went wrong</h1>
          <p className="muted">Your data is safe. It is stored separately from the screen that crashed. Reload to carry on, or download a copy first to be sure.</p>
          <code className="faint" style={{ fontSize: 12, wordBreak: 'break-word' }}>
            {this.state.error.message}
          </code>
          <div className="row-actions" style={{ marginTop: 6 }}>
            <button className="btn primary" onClick={() => location.reload()}>
              <RotateCw size={14} /> Reload
            </button>
            <button className="btn" onClick={this.download}>
              <Download size={14} /> Download my data
            </button>
          </div>
        </div>
      </div>
    );
  }
}
