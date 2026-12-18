import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/app.css';

window.addEventListener('contextmenu', (event) => {
  const target = event.target as HTMLElement | null;
  if (target && !target.closest('input, textarea, [contenteditable="true"]')) {
    event.preventDefault();
  }
});

window.addEventListener('dragover', (event) => {
  if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
});

window.addEventListener('drop', (event) => {
  if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
});

createRoot(document.getElementById('root')!).render(<App />);
