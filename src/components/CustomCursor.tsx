import React, { useEffect, useState, useRef } from 'react';
import { useLanguage } from '../i18n/LanguageContext';

interface CustomCursorProps {
  color?: string; // default: #ff3e00
  sizeDefault?: number; // default: 26
  sizeHovered?: number; // default: 52
}

export const CustomCursor: React.FC<CustomCursorProps> = ({
  color = '#ff3e00',
  sizeDefault = 26,
  sizeHovered = 52,
}) => {
  const { t } = useLanguage();
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(true);
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const [isInputHovered, setIsInputHovered] = useState<boolean>(false);
  const [isOverRed, setIsOverRed] = useState<boolean>(false);
  const [isVisible, setIsVisible] = useState<boolean>(false);
  const [cursorText, setCursorText] = useState<string | null>(null);
  const [customStyle, setCustomStyle] = useState<{ color?: string; bg?: string } | null>(null);

  const cursorRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const scaleRef = useRef<number>(1);
  const posRef = useRef({
    targetX: -100,
    targetY: -100,
  });

  useEffect(() => {
    // Detect if device supports hover pointer
    const hasHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (!hasHover) {
      setIsTouchDevice(true);
      return;
    }
    setIsTouchDevice(false);

    let animationFrameId = 0;
    let lastTarget: HTMLElement | null = null;
    let lastStyleKey = '';
    let visibleLocal = false;

    const renderLoop = () => {
      animationFrameId = 0;
      if (cursorRef.current) {
        cursorRef.current.style.transform = `translate3d(${posRef.current.targetX}px, ${posRef.current.targetY}px, 0)`;
      }
    };

    const scheduleRender = () => {
      if (!animationFrameId) {
        animationFrameId = requestAnimationFrame(renderLoop);
      }
    };

    const updateHoverForTarget = (target: HTMLElement | null) => {
      if (target === lastTarget) return;
      lastTarget = target;

      if (!target) {
        setIsInputHovered(false);
        setIsHovered(false);
        setIsOverRed(false);
        setCursorText(null);
        if (lastStyleKey !== '') {
          lastStyleKey = '';
          setCustomStyle(null);
        }
        return;
      }

      // Detect text inputs
      const isInputField = target.matches('input[type="text"], input[type="email"], textarea');
      setIsInputHovered(isInputField);

      // Detect all clickable items including modal elements
      const clickable = target.closest(
        'a, button, [role="button"], input[type="submit"], input[type="button"], select, .cursor-pointer, [data-clickable="true"]'
      );
      setIsHovered(!!clickable || isInputField);

      // Detect if hovering over a vermillion/red element so cursor contrasts in white/cream!
      const overRed = target.closest(
        'button.bg-\\[\\#ff3e00\\], .bg-\\[\\#ff3e00\\], [data-cursor-contrast="true"], button[type="submit"]'
      );
      setIsOverRed(!!overRed);

      // Detect custom cursor text & styling (e.g., project rows with VER)
      const customTarget = target.closest('[data-cursor-text]') as HTMLElement | null;
      const noneTarget = target.closest('[data-cursor-none="true"]') as HTMLElement | null;

      // If noneTarget is closer to target than customTarget, suppress custom cursor text
      let isSuppressed = false;
      if (noneTarget) {
        if (!customTarget || customTarget.contains(noneTarget)) {
          isSuppressed = true;
        }
      }

      if (customTarget && !isSuppressed) {
        const txt = customTarget.getAttribute('data-cursor-text');
        if (!txt || txt === 'none') {
          setCursorText(null);
          if (lastStyleKey !== '') {
            lastStyleKey = '';
            setCustomStyle(null);
          }
        } else {
          const tColor = customTarget.getAttribute('data-cursor-color') || '';
          const bColor = customTarget.getAttribute('data-cursor-bg') || '';
          const nextKey = `${tColor}|${bColor}`;
          setCursorText(txt);
          if (nextKey !== lastStyleKey) {
            lastStyleKey = nextKey;
            setCustomStyle(tColor || bColor ? { color: tColor || undefined, bg: bColor || undefined } : null);
          }
        }
      } else {
        setCursorText(null);
        if (lastStyleKey !== '') {
          lastStyleKey = '';
          setCustomStyle(null);
        }
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      posRef.current.targetX = e.clientX;
      posRef.current.targetY = e.clientY;
      if (!visibleLocal) {
        visibleLocal = true;
        setIsVisible(true);
      }
      scheduleRender();
      updateHoverForTarget(e.target as HTMLElement | null);
    };

    const handleMouseDown = () => {
      if (innerRef.current) {
        innerRef.current.style.transform = `scale(${(scaleRef.current * 0.85).toFixed(3)})`;
      }
    };
    const handleMouseUp = () => {
      if (innerRef.current) {
        innerRef.current.style.transform = `scale(${scaleRef.current.toFixed(3)})`;
      }
    };
    const handleMouseLeave = () => {
      visibleLocal = false;
      lastTarget = null;
      setIsVisible(false);
    };
    const handleMouseEnter = () => {
      visibleLocal = true;
      setIsVisible(true);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mousedown', handleMouseDown, { passive: true });
    window.addEventListener('mouseup', handleMouseUp, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);
    document.addEventListener('mouseenter', handleMouseEnter);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mouseup', handleMouseUp);
      document.removeEventListener('mouseleave', handleMouseLeave);
      document.removeEventListener('mouseenter', handleMouseEnter);
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
    };
  }, []);

  if (isTouchDevice) {
    return null;
  }

  const baseScale = isHovered ? 1 : sizeDefault / sizeHovered;
  scaleRef.current = baseScale;
  const halfHovered = sizeHovered / 2;

  // Background and border colors with contrast inversion on red elements
  let bgColor = 'transparent';
  let borderColor = color;
  let textColor = '#ffffff';

  if (isHovered) {
    if (customStyle) {
      // Custom contrast styling when hovering over project row
      bgColor = customStyle.bg || color;
      borderColor = customStyle.color || '#ffffff';
      textColor = customStyle.color || '#ffffff';
    } else if (isOverRed) {
      // Invert to white/cream with dark vermillion text when over red button!
      bgColor = '#ffffff';
      borderColor = '#ffffff';
      textColor = color;
    } else if (isInputHovered) {
      bgColor = 'rgba(255, 62, 0, 0.15)';
      borderColor = color;
      textColor = color;
    } else {
      bgColor = color;
      borderColor = color;
      textColor = '#ffffff';
    }
  }

  const displayText = cursorText || (isInputHovered ? t('cursor.type') : t('cursor.go'));

  return (
    <div
      ref={cursorRef}
      className="fixed top-0 left-0 pointer-events-none z-[99999] select-none"
      style={{
        opacity: isVisible ? 1 : 0,
        transition: 'opacity 0.2s ease',
        willChange: 'transform',
      }}
      aria-hidden="true"
    >
      <div
        ref={innerRef}
        className="flex items-center justify-center rounded-full font-mono font-bold tracking-widest text-[9px] transition-[transform,background-color,border-color] duration-150 ease-out will-change-transform"
        style={{
          width: `${sizeHovered}px`,
          height: `${sizeHovered}px`,
          marginLeft: `-${halfHovered}px`,
          marginTop: `-${halfHovered}px`,
          backgroundColor: bgColor,
          border: `2px solid ${borderColor}`,
          color: textColor,
          transform: `scale(${baseScale.toFixed(3)})`,
          boxShadow: isHovered
            ? isOverRed
              ? '0 4px 18px rgba(0, 0, 0, 0.35)'
              : '0 4px 16px rgba(255, 62, 0, 0.35)'
            : 'none',
        }}
      >
        <span
          className="transition-opacity duration-150"
          style={{
            opacity: isHovered ? 1 : 0,
            transform: isHovered ? 'scale(1)' : 'scale(0.6)',
          }}
        >
          {displayText}
        </span>
      </div>
    </div>
  );
};
