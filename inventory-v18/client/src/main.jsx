import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { applyTheme, cachedTheme } from './lib/theme.js';
import './styles.css';

const cached = cachedTheme();
if (cached) applyTheme(cached); // avoid colour flash before settings load
createRoot(document.getElementById('root')).render(<App />);
