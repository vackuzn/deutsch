import './styles.css';
import { registerSW } from 'virtual:pwa-register';
import { route } from './router';

const root = document.getElementById('app')!;
window.addEventListener('hashchange', () => route(root));
route(root);
registerSW({ immediate: true });
