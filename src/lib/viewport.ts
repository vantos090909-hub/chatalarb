import { useEffect } from 'react';

/**
 * Publishes the part of the page the on-screen keyboard leaves visible as --app-top and --app-height,
 * so the message box stays above it. While it is open, <html> carries data-keyboard. iOS moves the page under the keyboard instead of resizing it.
 */
export function useVisibleViewport() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    const update = () => {
      // Pinch zoom also shrinks the visual viewport; the layout must not follow it.
      if (viewport.scale > 1.01) return;
      root.style.setProperty('--app-top', `${viewport.offsetTop}px`);
      root.style.setProperty('--app-height', `${viewport.height}px`);
      // iOS keeps innerHeight under the keyboard; Android shrinks it, which the short-screen rule in index.css covers.
      root.toggleAttribute('data-keyboard', window.innerHeight - viewport.height > 150);
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
      root.style.removeProperty('--app-top');
      root.style.removeProperty('--app-height');
      root.removeAttribute('data-keyboard');
    };
  }, []);
}
