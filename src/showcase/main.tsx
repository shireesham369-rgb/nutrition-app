// Development and pull-request-preview showcase. Built only when SHOWCASE=1 (see vite.config.ts);
// the production build never includes it, and a test checks that.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../tokens/index.css';
import { Showcase } from './Showcase.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Showcase />
  </StrictMode>,
);
