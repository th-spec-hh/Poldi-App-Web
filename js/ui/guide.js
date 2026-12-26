import { html, useRef, useState, useEffect } from '../../vendor/preact-htm.js';
import { S, getString, setString, setScreen, notify } from '../store.js';
import { INTRO, NEWS, NEWS_VERSION, QUESTIONS, pendingGuide } from '../guide.js';
import { TopBar, PoldiButton } from './common.js';
import { Icon } from './icons.js';

let guide = null; // { pages, onClosed }

function openGuide(mode, onClosed = () => {}) {
  guide = { pages: mode === 'intro' ? INTRO : NEWS, onClosed };
  notify();
}

function closeGuide() {
  const { onClosed } = guide;
  guide = null;
  setString('guide_seen', String(NEWS_VERSION));
  notify();
  onClosed();
}

/** Beim Öffnen der App: einmalig Einführung oder Neuerungen, danach weiter mit onDone. */
export function showPendingGuide(onDone) {
  const hasData = S.shifts.length > 0 || getString('pdf_name') !== '';
  const mode = pendingGuide(Number(getString('guide_seen')) || 0, hasData);
  if (mode) openGuide(mode, onDone);
  else onDone();
}

export const GuideHost = () => guide && html`<${GuidePages} key=${guide.pages[0].title} pages=${guide.pages} />`;

/** Einführung zum Durchblättern bzw. „Neu in dieser Version“ (activity_guide.xml). */
function GuidePages({ pages }) {
  const pager = useRef(null);
  const [current, setCurrent] = useState(0);
  const isLast = current === pages.length - 1;
  const onScroll = (e) => setCurrent(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth));
  const next = () => {
    if (isLast) closeGuide();
    else pager.current.scrollTo({ left: (current + 1) * pager.current.clientWidth, behavior: 'smooth' });
  };
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') closeGuide(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return html`<div class="guide" role="dialog" aria-modal="true" aria-label=${pages[0].title}>
    <div class="guide-top"><button class="pressable" style=${{ visibility: isLast ? 'hidden' : 'visible' }} onClick=${closeGuide}>Überspringen</button></div>
    <div class="guide-pager" ref=${pager} onScroll=${onScroll}>
      ${pages.map((page) => html`<section class="guide-page"><div class="guide-page-inner">
        <div class="empty-icon"><${Icon} name=${page.icon} size=${44} /></div>
        <h2>${page.title}</h2>
        ${page.points.map((point) => html`<p>${point}</p>`)}
      </div></section>`)}
    </div>
    ${pages.length > 1 && html`<div class="guide-dots" role="img" aria-label=${`Seite ${current + 1} von ${pages.length}`}>
      ${pages.map((_, i) => html`<span class=${i === current ? 'on' : ''}></span>`)}
    </div>`}
    <div class="guide-bottom">
      <${PoldiButton} title=${!isLast ? 'Weiter' : (pages.length > 1 ? 'Los geht’s' : 'Verstanden')} onClick=${next} />
    </div>
  </div>`;
}

/** Menüpunkt „Hilfe“: häufige Fragen zum Aufklappen, dazu Einführung und Neuerungen (activity_help.xml). */
export function HelpView() {
  return html`<div class="screen">
    <${TopBar} title="Hilfe" icon="back" label="Zurück" onAction=${() => setScreen('main')} />
    <main class="content">
      <div class="stack" style=${{ gap: '8px' }}>
        <${PoldiButton} title="Einführung ansehen" style="light" size="small" onClick=${() => openGuide('intro')} />
        <${PoldiButton} title="Neu in dieser Version" style="light" size="small" onClick=${() => openGuide('news')} />
      </div>
      <h2 class="section">Häufige Fragen</h2>
      <div class="card" style=${{ overflow: 'hidden' }}>
        ${QUESTIONS.map(([question, answer]) => html`<details class="help-item">
          <summary><span>${question}</span><${Icon} name="chevronDown" size=${22} stroke=${2.8} /></summary>
          <p>${answer}</p>
        </details>`)}
      </div>
    </main>
  </div>`;
}
