import React from 'react';
import ReactDOM from 'react-dom/client';
import VisualEditorDocsPage from './components/VisualEditorDocsPage';
import BrowserCanvasApp from './components/BrowserCanvasApp';
import './index.css';

class CanvasErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected error' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 bg-[#f3f5f8] flex items-center justify-center p-6">
          <div className="bg-white rounded-2xl p-6 shadow-xl border border-slate-900/10 max-w-md text-center">
            <h2 className="text-[16px] font-bold text-slate-900 mb-2">Recovered from Error</h2>
            <p className="text-[13px] text-slate-500 mb-4">{this.state.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="h-9 px-4 rounded-full bg-blue-600 text-white text-[12.5px] font-semibold cursor-pointer"
            >
              Return to Canvas
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const params = new URLSearchParams(window.location.search);
const isCanvasApp = params.get('app') === '1';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {isCanvasApp ? (
      <CanvasErrorBoundary>
        <BrowserCanvasApp />
      </CanvasErrorBoundary>
    ) : (
      <VisualEditorDocsPage />
    )}
  </React.StrictMode>
);
