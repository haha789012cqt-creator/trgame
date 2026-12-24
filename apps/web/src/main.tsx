import { createRoot } from 'react-dom/client';
import { App } from './App';
import './prototype.css';
import './app.css';
import './city.css';
import './saga.css';
import './admin.css';

const root = document.getElementById('root');
if (root) createRoot(root).render(<App />);

// 骰子用 Canvas 画数字，提前把字体取回来
void document.fonts?.load('600 40px "TR Num"', '0123456789').catch(() => undefined);
