import React, { useMemo, useState } from 'react';
import {
  UserCheck,
  AlertTriangle,
  RotateCcw,
  Play,
  ExternalLink,
} from 'lucide-react';
import { formatWaitDuration } from '../../utils/virtualQueueHelpers';
import DataPanel from '../common/DataPanel';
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
  const [searchTerm, setSearchTerm] = useState('');

  const rawList = useMemo(() => {
    if (activeTab === 'active') return activeCalls;
    if (activeTab === 'expected') return expectedOnline;
    if (activeTab === 'completed') return completedToday;
    return waitingPool;
  }, [activeTab, activeCalls, expectedOnline, completedToday, waitingPool]);

  const list = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return rawList;
    return rawList.filter(
      (entry) =>
        String(entry.patient_name || '').toLowerCase().includes(q) ||
        String(entry.clinic_name || '').toLowerCase().includes(q) ||
        String(entry.target_network_doctor_name || entry.professional?.name || '').toLowerCase().includes(q)
    );
  }, [rawList, searchTerm]);

  const tabOptions = [
    { id: 'waiting', label: 'Aguardando', count: waitingPool.length },
    { id: 'active', label: 'Em teleconsulta', count: activeCalls.length },
    { id: 'expected', label: 'Agendados online', count: expectedOnline.length },
    { id: 'completed', label: 'Atendidos hoje', count: completedToday.length },
  ];

  const getEmptyMessage = () => {
    switch (activeTab) {
      case 'active':
        return {
          title: 'Nenhuma teleconsulta em andamento',
          desc: 'Sessões iniciadas por vídeo com pacientes da fila aparecerão aqui em tempo real.',
        };
      case 'expected':
        return {
          title: 'Nenhum agendamento online para hoje',
          desc: 'Pacientes com consulta remota agendada nas unidades aparecerão aqui para liberação.',
        };
      case 'completed':
        return {
          title: 'Nenhuma teleconsulta finalizada hoje',
          desc: 'Os atendimentos virtuais concluídos durante o dia serão listados aqui.',
        };
      default:
        return {
          title: 'Fila de espera virtual vazia',
          desc: 'Não há pacientes aguardando triagem remota nas clínicas selecionadas.',
        };
    }
  };

  const emptyInfo = getEmptyMessage();

  return (
    <DataPanel
      title="Roteamento de atendimentos"
      count={list.length}
      filterOptions={tabOptions}
      activeFilter={activeTab}
      onFilterChange={setActiveTab}
      filterAriaLabel="Etapas da fila virtual"
      searchValue={searchTerm}
      onSearchChange={setSearchTerm}
      searchPlaceholder="Buscar paciente, unidade ou médico..."
      enableSlashShortcut
    >
      <div key={activeTab} className="tab-panel-enter">
        {list.length === 0 ? (
          <div className="vq-empty-container">
            <div className="vq-empty-title">{emptyInfo.title}</div>
            <div className="vq-empty-desc">{emptyInfo.desc}</div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 48 }}>#</th>
                <th>Paciente</th>
                <th>Unidade</th>
                <th>Modalidade</th>
                <th>Médico atribuído</th>
                <th>Espera</th>
                <th style={{ textAlign: 'right' }}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {list.map((entry, idx) => {
                const isDirected = Boolean(entry.target_network_doctor_name || entry.professional);
                const triageNote = entry.pre_checklist?.triage_summary || entry.notes || '';

                return (
                  <tr key={entry.id}>
                    <td className="text-muted font-semibold">
                      {String(idx + 1).padStart(2, '0')}
                    </td>

                    <td>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-primary">{entry.patient_name}</span>
                        {entry.isUrgent && (
                          <span className="badge badge-red">Prioridade</span>
                        )}
                      </div>
                      {triageNote && (
                        <div className="text-muted text-xs" style={{ marginTop: 2 }}>
                          {triageNote}
                        </div>
                      )}
                    </td>

                    <td className="text-secondary font-medium">{entry.clinic_name}</td>

                    <td>
                      <span className="badge badge-neutral badge-tag">
                        {entry.isHybrid ? 'Híbrido (Unidade)' : 'Remoto'}
                      </span>
                    </td>

                    <td>
                      {isDirected ? (
                        <span className="badge badge-blue">
                          {entry.target_network_doctor_name || entry.professional?.name}
                        </span>
                      ) : (
                        <span className="text-muted text-xs">Fila aberta</span>
                      )}
                    </td>

                    <td>
                      <span className={`vq-wait-text ${entry.isSlaBreached ? 'sla-breached' : ''}`}>
                        {formatWaitDuration(entry.wait_minutes)}
                      </span>
                    </td>

                    <td style={{ textAlign: 'right' }}>
                      <div className="vq-actions-row">
                        {activeTab === 'waiting' && (
                          <>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => onOpenDispatchModal(entry)}
                            >
                              <UserCheck size={13} />
                              <span>Direcionar</span>
                            </button>

                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              title={entry.isUrgent ? 'Remover urgência' : 'Definir como urgente'}
                              onClick={() => onTogglePriority(entry)}
                              aria-label={entry.isUrgent ? 'Remover urgência' : 'Definir como urgente'}
                            >
                              <AlertTriangle
                                size={13}
                                color={entry.isUrgent ? 'var(--danger)' : 'var(--text-muted)'}
                              />
                            </button>

                            {isDirected && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                title="Devolver para fila aberta"
                                onClick={() => onReleaseEntry(entry)}
                                aria-label="Devolver para fila aberta"
                              >
                                <RotateCcw size={13} />
                              </button>
                            )}
                          </>
                        )}

                        {activeTab === 'expected' && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => onEnqueueExpected(entry)}
                          >
                            <Play size={13} />
                            <span>Liberar</span>
                          </button>
                        )}

                        {activeTab === 'active' && entry.room_url && (
                          <a
                            href={entry.room_url}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-primary btn-sm"
                          >
                            <ExternalLink size={13} />
                            <span>Entrar</span>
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
    </DataPanel>
  );
}
