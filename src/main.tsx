import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import './tokens/index.css';
import { App } from './App.tsx';
import { listenForInstall } from './app/install.ts';

declare const __BUILD_VARIANT__: string;

// The router works below the deployed base path (production or a preview).
const basename = import.meta.env.BASE_URL.replace(/\/$/, '');

// The install prompt can arrive before the screens exist.
listenForInstall();
// Which build is running (tests compare two builds when checking updates).
document.documentElement.dataset.build = __BUILD_VARIANT__;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename={basename}>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
