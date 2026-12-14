import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import { Analytics } from '@vercel/analytics/react';

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement
);
root.render(
  <React.StrictMode>
    <App />
    {/* Vercel Web Analytics: page views and visitors, no cookies. Only reports on the deployed site. */}
    <Analytics />
  </React.StrictMode>
);
