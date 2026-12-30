import { Component } from 'react';

export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('UI error', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="page-state page-state--error" role="alert" style={{ minHeight: '60vh' }}>
        <p className="page-state__title">This page ran into a problem</p>
        <span>{this.state.error.message}</span>
        <div className="inline" style={{ justifyContent: 'center' }}>
          <button className="btn btn--ghost btn--sm" onClick={() => this.setState({ error: null })}>Try again</button>
          <button className="btn btn--primary btn--sm" onClick={() => window.location.assign('/dashboard')}>Go to dashboard</button>
        </div>
      </div>
    );
  }
}
