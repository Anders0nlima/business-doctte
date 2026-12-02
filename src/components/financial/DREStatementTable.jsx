import React from 'react';
import { formatCurrencyBRL, formatPercentage } from '../../utils/multiClinicHelpers';
import { FileSpreadsheet, Info, TrendingUp, TrendingDown } from 'lucide-react';
import './DREStatementTable.css';

export default function DREStatementTable({ dre }) {
  const isZero = !dre || (dre.grossRevenue === 0 && dre.netRevenue === 0 && dre.operatingResult === 0);
  const isPositive = dre.operatingResult >= 0;
  const marginWidth = Math.min(100, Math.max(0, dre.operatingMarginPercentage || 0));

  return (
    <div className="card dre-container">
      <div className="dre-header">
        <div>
          <div className="dre-header-title">
            <FileSpreadsheet style={{ width: 16, height: 16, color: 'var(--accent-primary)' }} strokeWidth={1.5} />
            <span>Demonstrativo Consolidado de Contas</span>
          </div>
          <p className="dre-header-subtitle">
            Estrutura gerencial consolidada das receitas brutas, deduções, custos variáveis e despesas fixas
          </p>
        </div>
      </div>

      {/* Barra Didática de Margem Operacional */}
      {!isZero && (
        <div className="dre-margin-box">
          <div className="dre-margin-header">
            <span>Conversão de Faturamento em Margem Líquida</span>
            <span className={isPositive ? 'text-success' : 'text-danger'}>
              {formatPercentage(dre.operatingMarginPercentage)} da Receita Líquida
            </span>
          </div>
          <div className="dre-margin-track">
            <div
              className={`dre-margin-fill ${isPositive ? 'positive' : 'negative'}`}
              style={{ width: `${marginWidth}%` }}
            />
          </div>
        </div>
      )}

      {/* Linhas Hierárquicas do DRE */}
      <div className="dre-table">
        <div className="dre-row dre-row-revenue">
          <span>(=) Receita Operacional Bruta</span>
          <span className="dre-val">{formatCurrencyBRL(dre.grossRevenue)}</span>
        </div>

        <div className="dre-row dre-row-deduction">
          <span>(−) Deduções da Receita Bruta (Taxas de Meios de Pagamento & Tributos)</span>
          <span className="dre-val">({formatCurrencyBRL(dre.deductions)})</span>
        </div>

        <div className="dre-row dre-row-subtotal">
          <span>(=) Receita Operacional Líquida</span>
          <span className="dre-val">{formatCurrencyBRL(dre.netRevenue)}</span>
        </div>

        <div className="dre-row dre-row-deduction">
          <span>(−) Custos Variáveis (Insumos Médicos, Repasses & Exames)</span>
          <span className="dre-val">({formatCurrencyBRL(dre.variableCosts)})</span>
        </div>

        <div className="dre-row dre-row-subtotal">
          <span>(=) Margem de Contribuição Bruta</span>
          <span className="dre-val">
            {formatCurrencyBRL(dre.contributionMargin)}{' '}
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
              ({formatPercentage(dre.contributionMarginPercentage)})
            </span>
          </span>
        </div>

        <div className="dre-row dre-row-deduction">
          <span>(−) Despesas Operacionais e Administrativas Fixas</span>
          <span className="dre-val">({formatCurrencyBRL(dre.fixedExpenses)})</span>
        </div>

        <div className={`dre-row dre-row-total ${isPositive ? 'positive' : 'negative'}`}>
          <div className="flex items-center gap-2">
            {isPositive ? (
              <TrendingUp style={{ width: 16, height: 16, color: 'var(--success)' }} strokeWidth={1.5} />
            ) : (
              <TrendingDown style={{ width: 16, height: 16, color: 'var(--danger)' }} strokeWidth={1.5} />
            )}
            <span>(=) Resultado Operacional Líquido / EBITDA da Rede</span>
          </div>
          <span className="dre-val">
            {formatCurrencyBRL(dre.operatingResult)}{' '}
            <span style={{ fontSize: '0.75rem', fontWeight: 500 }}>
              ({formatPercentage(dre.operatingMarginPercentage)})
            </span>
          </span>
        </div>
      </div>

      {/* Banner Didático Acolhedor quando zerado */}
      {isZero && (
        <div className="dre-didactic-banner">
          <Info className="dre-didactic-banner-icon" style={{ width: 16, height: 16 }} strokeWidth={1.5} />
          <div>
            <strong>Nenhuma movimentação financeira consolidada no período selecionado.</strong>
            <p style={{ margin: '2px 0 0 0' }}>
              Os lançamentos de consultas, pagamentos no caixa/PDV e despesas lançadas no CRM Doctte de cada unidade
              conectada são sincronizados em tempo real e consolidados automaticamente nesta demonstração de resultado.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
