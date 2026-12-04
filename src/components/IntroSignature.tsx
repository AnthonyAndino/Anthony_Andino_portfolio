import React, { useEffect, useState, useRef } from 'react';
import { useLanguage } from '../i18n/LanguageContext';

interface IntroSignatureProps {
  onComplete: () => void;
}

export const SIGNATURE_PATH =
  'M 162 110 C 188 76, 222 36, 250 16 C 234 50, 206 88, 188 112 C 180 102, 198 86, 214 86 C 224 86, 224 102, 232 100 C 242 96, 246 84, 252 86 C 256 88, 252 100, 258 100 C 268 94, 282 62, 292 44 C 284 66, 272 90, 270 100 C 278 88, 290 82, 296 88 C 300 94, 298 100, 306 98 C 314 96, 318 84, 326 86 C 332 88, 324 100, 332 98 C 340 96, 344 84, 350 86 C 356 88, 352 98, 360 96 C 368 94, 374 82, 378 82 C 382 82, 372 114, 352 128 C 336 138, 322 134, 328 120 C 334 108, 364 104, 396 102 C 424 100, 426 62, 374 52 C 300 38, 148 40, 68 58 C 38 65, 42 78, 86 80 C 180 84, 340 87, 468 84 C 482 83, 492 83, 500 82';

/**
 * Intro animation showing stylized handwritten signature "Anthony"
 * drawing in with the vermillion thread, concluding with an upward trendline.
 * Plays on every page load (respects prefers-reduced-motion), skippable via click or any key.
 */
export const IntroSignature: React.FC<IntroSignatureProps> = ({ onComplete }) => {
  const { t, tx } = useLanguage();
  const [isDismissing, setIsDismissing] = useState<boolean>(false);
  const [signatureDrawn, setSignatureDrawn] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const handleSkip = () => {
    if (isDismissing) return;
    setIsDismissing(true);
    setTimeout(() => {
      onComplete();
    }, 500);
  };

  useEffect(() => {
    // Respect reduced motion preference
    const prefersReducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      onComplete();
      return;
    }

    // Keyboard listener to skip with Escape, Enter, Space
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        handleSkip();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    // Sequence timer: Signature draws for 2.1s, then trendline finishes, then auto dismiss
    const drawTimer = setTimeout(() => {
      setSignatureDrawn(true);
    }, 2050);

    const finishTimer = setTimeout(() => {
      handleSkip();
    }, 3300);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      clearTimeout(drawTimer);
      clearTimeout(finishTimer);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      onClick={handleSkip}
      className={`fixed inset-0 z-[1000] bg-[#0c0d0f] text-[#f4f1ea] flex flex-col items-center justify-center cursor-pointer select-none transition-opacity duration-500 ease-out will-change-[opacity] ${
        isDismissing ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      aria-label={t('intro.aria')}
    >
      {/* Background subtle grid pattern */}
      <div
        className="absolute inset-0 opacity-[0.03] pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(#ff3e00 1px, transparent 1px)',
          backgroundSize: '32px 32px'
        }}
      />

      <div className="relative max-w-3xl w-full px-6 flex flex-col items-center">
        {/* Category tag */}
        <div className="text-[10px] font-mono tracking-[0.3em] text-[#ff3e00] uppercase mb-5 opacity-80 animate-fade-in">
          {t('intro.category')}
        </div>

        {/* 
          SVG Signature Vector
          NOTE: To replace with your real vectorized signature:
          Replace the 'd' attribute of the main path below with your SVG path string!
        */}
        <div className="w-full max-w-lg sm:max-w-xl md:max-w-2xl h-40 sm:h-48 md:h-52 relative">
          <svg
            className="w-full h-full overflow-visible"
            viewBox="0 0 520 140"
            fill="none"
          >
            {/* Stylized signature stroke inspired by Anthony's signature */}
            <path
              d={SIGNATURE_PATH}
              pathLength={1000}
              stroke="#ff3e00"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="signature-stroke"
            />

            {/* Trazo final que se convierte en línea de tendencia ascendente curva con nodos de datos */}
            <path
              d="M 500 82 C 534 78, 558 50, 588 32 C 604 22, 618 17, 630 15"
              stroke="#ff3e00"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="180"
              strokeDashoffset={signatureDrawn ? 0 : 180}
              style={{ willChange: 'stroke-dashoffset' }}
              className="transition-[stroke-dashoffset] duration-700 ease-out"
            />

            {/* Puntos de datos en la línea de tendencia final */}
            {signatureDrawn && (
              <g className="animate-fade-in">
                {/* Data point 1 */}
                <circle cx="556" cy="54" r="3.5" fill="#f4f1ea" stroke="#ff3e00" strokeWidth="2" />
                {/* Final apex milestone node */}
                <circle cx="630" cy="15" r="7" fill="#0c0d0f" stroke="#ff3e00" strokeWidth="2" />
                <circle cx="630" cy="15" r="3" fill="#ff3e00" />
              </g>
            )}
          </svg>
        </div>

        {/* Subtitle */}
        <div className="mt-8 text-center space-y-1">
          <h1 className="font-display font-bold text-lg sm:text-xl tracking-[0.2em] text-[#f4f1ea] uppercase">
            ANTHONY JAFED ANDINO
          </h1>
          <p className="font-mono text-xs text-[#a1a1aa] tracking-widest uppercase">
            {tx('LICENCIADO EN INFORMÁTICA ADMINISTRATIVA · UNAH', "BACHELOR OF COMPUTER SCIENCE · UNAH")}
          </p>
        </div>

        {/* Skip instruction */}
        <div className="mt-12 flex items-center gap-2 text-[11px] font-mono text-[#71717a] hover:text-[#f4f1ea] transition-colors">
          <span className="w-1.5 h-1.5 rounded-full bg-[#ff3e00] animate-pulse" />
          <span>{tx('PRESIONA CUALQUIER TECLA O HAZ CLIC PARA ENTRAR', 'PRESS ANY KEY OR CLICK TO ENTER')}</span>
        </div>
      </div>

      <style>{`
        .signature-stroke {
          stroke-dasharray: 1005;
          stroke-dashoffset: 1005;
          will-change: stroke-dashoffset;
          animation: drawSignature 2.1s cubic-bezier(0.37, 0, 0.2, 1) forwards;
        }

        @keyframes drawSignature {
          0% {
            stroke-dashoffset: 1005;
          }
          100% {
            stroke-dashoffset: 0;
          }
        }
      `}</style>
    </div>
  );
};
