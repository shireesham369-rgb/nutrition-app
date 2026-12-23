// V2 milestone 2a: the two Today layouts for the product owner to compare. Preview builds only (see
// vite.config.ts). It keeps nothing: no storage, no app data, and no action changes a log.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../tokens/index.css';
import { TodayLayouts } from './TodayLayouts.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TodayLayouts />
  </StrictMode>,
);
