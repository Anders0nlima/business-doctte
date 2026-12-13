import React from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { formatCurrencyBRL } from '../../utils/multiClinicHelpers';

function formatCompactAxis(val) {
  const num = Number(val || 0);
  if (num >= 1000) {
    return `R$ ${(num / 1000).toFixed(1).replace('.0', '').replace('.', ',')}k`;
  }
  return `R$ ${num}`;
}

export default function DashboardEvolutionChart({ chartData = [] }) {
  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, color: 'var(--text-primary)' }}>
            Evolução de faturamento
          </h3>
          <p className="text-xs text-muted">Distribuição semanal das unidades selecionadas</p>
        </div>
      </div>
      <div style={{ height: 250, width: '100%' }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 8, right: 12, left: 6, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#f1f5f9" />
            <XAxis
              dataKey="name"
              tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              width={64}
              tickFormatter={formatCompactAxis}
              tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              formatter={(val, name) => [
                name === 'receita' ? formatCurrencyBRL(val) : val,
                name === 'receita' ? 'Faturamento' : 'Consultas',
              ]}
              contentStyle={{
                backgroundColor: '#ffffff',
                borderColor: 'var(--border-light)',
                fontSize: '12px',
                borderRadius: 'var(--radius-sm)',
                boxShadow: 'var(--shadow-md)',
              }}
            />
            <Area
              type="monotone"
              dataKey="receita"
              stroke="var(--accent-primary)"
              fill="var(--bg-tertiary)"
              fillOpacity={0.75}
              strokeWidth={2}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
