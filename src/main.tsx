import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource/bricolage-grotesque/600.css';
import '@fontsource/bricolage-grotesque/700.css';
import '@fontsource/bricolage-grotesque/800.css';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/700.css';
import { App } from './App';
import { applyDocumentTheme, readStoredTheme } from './engine/theme';
import './index.css';
import { installGlobalErrorHandlers } from './privacy/safeLogger';
import { detectRuntimeEnvironment } from './privacy/storagePersistence';

applyDocumentTheme(readStoredTheme());
if (!detectRuntimeEnvironment().isCapacitorNative) {
  registerSW({ immediate: true });
}
installGlobalErrorHandlers(window);

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element #root not found');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
