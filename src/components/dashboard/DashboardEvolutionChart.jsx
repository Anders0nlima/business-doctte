import React from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { formatCurrencyBRL } from '../../utils/multiClinicHelpers';

export default function DashboardEvolutionChart({ chartData = [] }) {
  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3
            className="text-xs font-bold text-primary"
            style={{ textTransform: 'uppercase', letterSpacing: '0.04em' }}
          >
            Evolução de Faturamento e Volume de Consultas
          </h3>
          <p className="text-xs text-muted">Distribuição semanal das clínicas selecionadas</p>
        </div>
      </div>
      <div style={{ height: 260, width: '100%' }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <XAxis
              dataKey="name"
              tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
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
              }}
            />
            <Area
              type="monotone"
              dataKey="receita"
              stroke="var(--accent-primary)"
              fill="var(--info-bg)"
              strokeWidth={2}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

