import React from 'react';
import { Loader2 } from 'lucide-react';

export default function LoadingSpinner({ message = 'Carregando dados...' }) {
  return (
    <div className="flex flex-col items-center justify-center p-6 text-muted">
      <Loader2
        style={{ width: 24, height: 24, marginBottom: 8, color: 'var(--text-secondary)' }}
        className="animate-spin"
        strokeWidth={1.75}
      />
      <span className="text-xs font-medium text-secondary">{message}</span>
    </div>
  );
}
