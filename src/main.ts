import './styles.css';
import { registerSW } from 'virtual:pwa-register';
import { route } from './router';
import { configureFeedback, syncFeedback } from './ui/feedback';
import { turnstileTokenProvider } from './ui/turnstile';

const feedbackUrl = import.meta.env.VITE_FEEDBACK_URL;
const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY;
if (feedbackUrl && siteKey) {
  configureFeedback({ url: feedbackUrl, appVersion: __APP_VERSION__, getToken: turnstileTokenProvider(siteKey) });
  window.addEventListener('online', () => void syncFeedback());
  void syncFeedback();
}

const root = document.getElementById('app')!;
window.addEventListener('hashchange', () => route(root));
route(root);
registerSW({ immediate: true });
