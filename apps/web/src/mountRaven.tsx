import { createRoot } from 'react-dom/client';
import App from './app/App.tsx';
import './styles/index.css';

export function mountRaven(): void {
  const root = document.getElementById('root');
  if (!root) throw new Error('Raven application root is missing.');
  createRoot(root).render(<App />);
}
