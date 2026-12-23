
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { installUzbekValidation } from './lib/validationMessages';
import { redirectTelegramRoot } from './lib/telegramRootRedirect';

installUzbekValidation();

void redirectTelegramRoot().then((redirected) => {
  if (redirected) return;
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
