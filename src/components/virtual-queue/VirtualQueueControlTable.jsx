import React from 'react';
import {
  Clock,
  UserCheck,
  AlertTriangle,
  RotateCcw,
  Play,
  ExternalLink,
  Users,
  Video,
  CalendarCheck,
  CheckCircle2,
} from 'lucide-react';
import { formatWaitDuration } from '../../utils/virtualQueueHelpers';
import './VirtualQueueControlTable.css';

export default function VirtualQueueControlTable({
  activeTab,
  setActiveTab,
  waitingPool = [],
  activeCalls = [],
  expectedOnline = [],
  completedToday = [],
  onOpenDispatchModal,
  onTogglePriority,
  onReleaseEntry,
  onEnqueueExpected,
}) {
  const getCurrentList = () => {
    if (activeTab === 'active') return activeCalls;
    if (activeTab === 'expected') return expectedOnline;
    if (activeTab === 'completed') return completedToday;
    return waitingPool;
  };

  const list = getCurrentList();

  const getEmptyStateContent = () => {
    switch (activeTab) {
      case 'active':
        return {
          icon: Video,
          title: 'Nenhuma teleconsulta em andamento agora',
          desc: 'Quando um médico iniciar o atendimento por vídeo com um paciente da fila, a sessão ao vivo será listada aqui.',
        };
      case 'expected':
        return {
          icon: CalendarCheck,
          title: 'Nenhum paciente agendado para atendimento online hoje',
          desc: 'Pacientes com agendamento remoto nas clínicas conectadas aparecerão aqui para confirmação e entrada na fila virtual.',
        };
      case 'completed':
        return {
          icon: CheckCircle2,
          title: 'Nenhuma teleconsulta finalizada hoje',
          desc: 'Os atendimentos virtuais concluídos pelos profissionais da rede durante o dia serão registrados nesta lista.',
        };
      default:
        return {
          icon: Users,
          title: 'Fila de espera virtual vazia',
          desc: 'Todos os pacientes já foram atendidos ou não há ninguém aguardando triagem remota no momento nas clínicas selecionadas.',
        };
    }
  };

  const emptyInfo = getEmptyStateContent();
  const EmptyIcon = emptyInfo.icon;

  return (
    <div className="vq-control-card">
      <div className="vq-tabs-bar">
        <div className="vq-tabs-group">
          <button
            type="button"
            className={`vq-tab-btn ${activeTab === 'waiting' ? 'active' : ''}`}
            onClick={() => setActiveTab('waiting')}
          >
            <span>Aguardando Atendimento</span>
            <span className="vq-tab-count">{waitingPool.length}</span>
          </button>

          <button
            type="button"
            className={`vq-tab-btn ${activeTab === 'active' ? 'active' : ''}`}
            onClick={() => setActiveTab('active')}
          >
            <span>Em Teleconsulta</span>
            <span className="vq-tab-count">{activeCalls.length}</span>
          </button>

          <button
            type="button"
            className={`vq-tab-btn ${activeTab === 'expected' ? 'active' : ''}`}
            onClick={() => setActiveTab('expected')}
          >
            <span>Agendados Online</span>
            <span className="vq-tab-count">{expectedOnline.length}</span>
          </button>

          <button
            type="button"
            className={`vq-tab-btn ${activeTab === 'completed' ? 'active' : ''}`}
            onClick={() => setActiveTab('completed')}
          >
            <span>Atendidos Hoje</span>
            <span className="vq-tab-count">{completedToday.length}</span>
          </button>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="vq-empty-container">
          <div className="vq-empty-icon-box">
            <EmptyIcon style={{ width: 22, height: 22 }} strokeWidth={1.5} />
          </div>
          <div className="vq-empty-title">{emptyInfo.title}</div>
          <div className="vq-empty-desc">{emptyInfo.desc}</div>
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 56 }}>#</th>
                <th>Paciente</th>
                <th>Unidade de Origem</th>
                <th>Modalidade</th>
                <th>Médico Atribuído</th>
                <th>Tempo de Espera</th>
                <th style={{ textAlign: 'right' }}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {list.map((entry, idx) => {
                const isDirected = Boolean(entry.target_network_doctor_name || entry.professional);
                const triageNote = entry.pre_checklist?.triage_summary || entry.notes || '';

                return (
                  <tr key={entry.id}>
                    <td style={{ color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.75rem' }}>
                      {idx + 1}
                    </td>

                    <td>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-primary">{entry.patient_name}</span>
                        {entry.isUrgent && (
                          <span className="badge badge-red">Prioridade</span>
                        )}
                      </div>
                      {triageNote && (
                        <div className="text-muted" style={{ fontSize: '0.6875rem', marginTop: 2 }}>
                          {triageNote}
                        </div>
                      )}
                    </td>

                    <td>
                      <span className="font-medium text-secondary">{entry.clinic_name}</span>
                    </td>

                    <td>
                      <span className="badge badge-neutral">
                        {entry.isHybrid ? 'Híbrido (Na Unidade)' : '100% Remoto'}
                      </span>
                    </td>

                    <td>
                      {isDirected ? (
                        <span className="badge badge-blue">
                          {entry.target_network_doctor_name || entry.professional?.name}
                        </span>
                      ) : (
                        <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                          Fila aberta (qualquer médico)
                        </span>
                      )}
                    </td>

                    <td>
                      <span className={`vq-wait-badge ${entry.isSlaBreached ? 'sla-breached' : ''}`}>
                        <Clock style={{ width: 13, height: 13 }} strokeWidth={1.5} />
                        <span>{formatWaitDuration(entry.wait_minutes)}</span>
                      </span>
                    </td>

                    <td style={{ textAlign: 'right' }}>
                      <div className="vq-actions-row">
                        {activeTab === 'waiting' && (
                          <>
                            <button
                              type="button"
                              className="vq-action-btn primary"
                              onClick={() => onOpenDispatchModal(entry)}
                            >
                              <UserCheck style={{ width: 13, height: 13 }} />
                              <span>Direcionar</span>
                            </button>

                            <button
                              type="button"
                              className="vq-action-btn"
                              title={entry.isUrgent ? 'Remover urgência' : 'Definir como urgente'}
                              onClick={() => onTogglePriority(entry)}
                            >
                              <AlertTriangle
                                style={{
                                  width: 13,
                                  height: 13,
                                  color: entry.isUrgent ? 'var(--danger)' : 'var(--text-muted)',
                                }}
                              />
                            </button>

                            {isDirected && (
                              <button
                                type="button"
                                className="vq-action-btn"
                                title="Devolver para fila aberta"
                                onClick={() => onReleaseEntry(entry)}
                              >
                                <RotateCcw style={{ width: 13, height: 13 }} />
                              </button>
                            )}
                          </>
                        )}

                        {activeTab === 'expected' && (
                          <button
                            type="button"
                            className="vq-action-btn primary"
                            onClick={() => onEnqueueExpected(entry)}
                          >
                            <Play style={{ width: 13, height: 13 }} />
                            <span>Liberar p/ Fila</span>
                          </button>
                        )}

                        {activeTab === 'active' && entry.room_url && (
                          <a
                            href={entry.room_url}
                            target="_blank"
                            rel="noreferrer"
                            className="vq-action-btn primary"
                          >
                            <ExternalLink style={{ width: 13, height: 13 }} />
                            <span>Entrar na Sala</span>
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
