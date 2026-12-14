import { memo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { splitMath } from '../lib/mathText';

/**
 * Oddiy matn + LaTeX formulalar (`$x^2$`, `$$\frac{a}{b}$$`). Xato formula butun sahifani buzmaydi:
 * KaTeX uni qizil matn qilib ko'rsatadi. `trust: false`, shuning uchun havola va HTML qo'shib bo'lmaydi.
 */
function render(value: string, display: boolean) {
  return katex.renderToString(value, { displayMode: display, throwOnError: false, strict: 'ignore', trust: false, output: 'htmlAndMathml' });
}

function RichTextBase({ text, className }: { text: string; className?: string }) {
  return (
    <span className={`rich-text${className ? ` ${className}` : ''}`}>
      {splitMath(text).map((part, index) => part.type === 'text'
        ? <span key={index}>{part.value}</span>
        : <span key={index} className={part.display ? 'rich-math-block' : 'rich-math'} dangerouslySetInnerHTML={{ __html: render(part.value, part.display) }} />)}
    </span>
  );
}

const RichText = memo(RichTextBase);
export default RichText;
