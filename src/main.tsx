import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/globals.css';
import './styles/workspace-folder.css';
import './styles/suite.css';
import { startPerfProbe } from './lib/perfProbe';

startPerfProbe();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
