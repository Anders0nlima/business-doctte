import React from 'react';
import { formatCurrencyBRL, formatPercentage } from '../../utils/multiClinicHelpers';
import './DREStatementTable.css';

export default function DREStatementTable({ dre }) {
  const isZero = !dre || (dre.grossRevenue === 0 && dre.netRevenue === 0 && dre.operatingResult === 0);
  const isPositive = dre.operatingResult >= 0;
  const marginWidth = Math.min(100, Math.max(0, dre.operatingMarginPercentage || 0));

  return (
    <div className="list-panel dre-panel">
      <div className="list-panel-header">
        <div>
          <h3 className="list-panel-title">Demonstrativo de resultado (DRE)</h3>
          <p className="list-panel-subtitle">
            Consolidação automática de receitas, deduções, custos e despesas
          </p>
        </div>

        {!isZero && (
          <div className="dre-margin-inline">
            <span className="text-xs text-muted">Margem operacional</span>
            <span className={`text-xs font-semibold tabular-nums ${isPositive ? 'text-success' : 'text-danger'}`}>
              {formatPercentage(dre.operatingMarginPercentage)}
            </span>
          </div>
        )}
      </div>

      {!isZero && (
        <div className="dre-margin-strip">
          <div className="dre-margin-track">
            <div
              className={`dre-margin-fill ${isPositive ? 'positive' : 'negative'}`}
              style={{ width: `${marginWidth}%` }}
            />
          </div>
        </div>
      )}

      <div className="dre-table">
        <div className="dre-row dre-row-revenue">
          <span>(=) Receita operacional bruta</span>
          <span className="dre-val">{formatCurrencyBRL(dre.grossRevenue)}</span>
        </div>

        <div className="dre-row dre-row-deduction">
          <span>(−) Deduções (taxas de pagamento e tributos)</span>
          <span className="dre-val">({formatCurrencyBRL(dre.deductions)})</span>
        </div>

        <div className="dre-row dre-row-subtotal">
          <span>(=) Receita operacional líquida</span>
          <span className="dre-val">{formatCurrencyBRL(dre.netRevenue)}</span>
        </div>

        <div className="dre-row dre-row-deduction">
          <span>(−) Custos variáveis (insumos, repasses e exames)</span>
          <span className="dre-val">({formatCurrencyBRL(dre.variableCosts)})</span>
        </div>

        <div className="dre-row dre-row-subtotal">
          <span>(=) Margem de contribuição bruta</span>
          <span className="dre-val">
            {formatCurrencyBRL(dre.contributionMargin)}{' '}
            <span className="dre-pct">({formatPercentage(dre.contributionMarginPercentage)})</span>
          </span>
        </div>

        <div className="dre-row dre-row-deduction">
          <span>(−) Despesas operacionais e administrativas fixas</span>
          <span className="dre-val">({formatCurrencyBRL(dre.fixedExpenses)})</span>
        </div>

        <div className={`dre-row dre-row-total ${isPositive ? 'positive' : 'negative'}`}>
          <span>(=) Resultado operacional líquido (EBITDA)</span>
          <span className="dre-val">
            {formatCurrencyBRL(dre.operatingResult)}{' '}
            <span className="dre-pct">({formatPercentage(dre.operatingMarginPercentage)})</span>
          </span>
        </div>
      </div>

      {isZero && (
        <div className="dre-empty-note">
          Sem movimentações financeiras consolidadas no período selecionado.
        </div>
      )}
    </div>
  );
}
