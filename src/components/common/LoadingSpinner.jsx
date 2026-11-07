import React from 'react';
import { Loader2 } from 'lucide-react';

export default function LoadingSpinner({ message = 'Carregando dados...' }) {
  return (
    <div className="flex flex-col items-center justify-center p-8 text-slate-500">
      <Loader2 className="w-6 h-6 animate-spin text-slate-600 mb-2" strokeWidth={1.75} />
      <span className="text-xs font-medium text-slate-600">{message}</span>
    </div>
  );
}
