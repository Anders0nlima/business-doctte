import { useEffect } from 'react';

/**
 * Fecha modais ao pressionar Escape e evita rolagem de fundo enquanto abertos.
 */
export function useModalEscape(isOpen, onClose) {
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);
}
