import React, { useState, useEffect, useCallback } from 'react';
import {
  Video,
  Users,
  Clock,
  Activity,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '../lib/supabase';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { virtualQueueService } from '../services/virtualQueueService';
import {
  classifyVirtualQueueEntries,
  calculateVirtualQueueKPIs,
  formatWaitDuration,
} from '../utils/virtualQueueHelpers';
import MetricCard from '../components/common/MetricCard';
import LoadingSpinner from '../components/common/LoadingSpinner';
import NetworkDoctorsPoolGrid from '../components/virtual-queue/NetworkDoctorsPoolGrid';
import VirtualQueueControlTable from '../components/virtual-queue/VirtualQueueControlTable';
import DispatchVirtualPatientModal from '../components/virtual-queue/DispatchVirtualPatientModal';
import './VirtualQueueHubPage.css';

export default function VirtualQueueHubPage() {
  const { currentOrg, selectedClinicIds, connectedClinics } = useBusinessAuth();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [entries, setEntries] = useState([]);
  const [doctors, setDoctors] = useState([]);

  // Persistência da aba selecionada
  const [activeTab, setActiveTab] = useState(() => {
    try {
      return localStorage.getItem('business_doctte_queue_active_tab') || 'waiting';
    } catch {
      return 'waiting';
    }
  });

  const handleSelectTab = useCallback((tab) => {
    setActiveTab(tab);
    try {
      localStorage.setItem('business_doctte_queue_active_tab', tab);
    } catch (e) {
      console.debug('Erro ao persistir aba da fila:', e);
    }
  }, []);

  const [dispatchEntry, setDispatchEntry] = useState(null);
  const [submittingDispatch, setSubmittingDispatch] = useState(false);

  const loadVirtualQueue = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);

      try {
        const res = await virtualQueueService.fetchNetworkVirtualQueue({
          businessId: currentOrg?.id || null,
          clinicIds: selectedClinicIds,
          connectedClinics,
        });
        setEntries(res.entries || []);
        setDoctors(res.doctors || []);
      } catch (err) {
        console.error('Erro ao carregar Fila Virtual:', err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [currentOrg?.id, selectedClinicIds, connectedClinics]
  );

  useEffect(() => {
    loadVirtualQueue(false);
  }, [loadVirtualQueue]);

  // Assinatura Realtime em clinic_flow + atualização suave respeitando visibilidade da aba
  useEffect(() => {
    if (!selectedClinicIds || selectedClinicIds.length === 0) return undefined;

    const channel = supabase
      .channel('business-virtual-queue-monitor')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'clinic_flow' },
        () => {
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
          loadVirtualQueue(true);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [selectedClinicIds, loadVirtualQueue]);

  const getClinicName = useCallback(
    (cId) => {
      const asset = (connectedClinics || []).find((c) => c.clinic_id === cId);
      return asset?.alias_name || asset?.clinic?.name || 'Unidade';
    },
    [connectedClinics]
  );

  const { waitingPool, activeCalls, expectedOnline, completedToday } =
    classifyVirtualQueueEntries(entries);
  const kpis = calculateVirtualQueueKPIs(entries, doctors);

  const handleConfirmDispatch = async ({
    flowId,
    targetUserId,
    targetDoctorName,
    priority,
    modality,
  }) => {
    setSubmittingDispatch(true);
    try {
      await virtualQueueService.dispatchVirtualEntry({
        flowId,
        action: 'assign',
        targetUserId,
        targetDoctorName,
        priority,
        modality,
      });
      toast.success(
        targetDoctorName
          ? `Paciente direcionado para ${targetDoctorName}`
          : 'Paciente atualizado na fila aberta da rede'
      );
      setDispatchEntry(null);
      await loadVirtualQueue(true);
    } catch (err) {
      toast.error(err?.message || 'Erro ao direcionar paciente.');
    } finally {
      setSubmittingDispatch(false);
    }
  };

  const handleTogglePriority = async (entry) => {
    const nextPriority = entry.isUrgent ? 'normal' : 'urgent';
    try {
      await virtualQueueService.dispatchVirtualEntry({
        flowId: entry.id,
        action: 'prioritize',
        priority: nextPriority,
      });
      toast.success(
        nextPriority === 'urgent'
          ? `${entry.patient_name} marcado como prioritário`
          : `Prioridade de ${entry.patient_name} normalizada`
      );
      await loadVirtualQueue(true);
    } catch {
      toast.error('Falha ao atualizar prioridade.');
    }
  };

  const handleReleaseEntry = async (entry) => {
    try {
      await virtualQueueService.dispatchVirtualEntry({
        flowId: entry.id,
        action: 'release',
      });
      toast.info(`${entry.patient_name} devolvido para a fila aberta.`);
      await loadVirtualQueue(true);
    } catch {
      toast.error('Falha ao devolver paciente para a fila.');
    }
  };

  const handleEnqueueExpected = async (entry) => {
    try {
      await virtualQueueService.dispatchVirtualEntry({
        flowId: entry.id,
        action: 'enqueue',
        modality: entry.virtual_queue_modality || 'remote_direct',
      });
      toast.success(`${entry.patient_name} liberado para atendimento.`);
      handleSelectTab('waiting');
      await loadVirtualQueue(true);
    } catch {
      toast.error('Falha ao liberar paciente.');
    }
  };

  if (loading) {
    return <LoadingSpinner message="Sincronizando atendimentos e médicos da rede..." />;
  }

  return (
    <div className="virtual-queue-page">
      {/* Cabeçalho Executivo */}
      <div className="virtual-queue-header">
        <div className="virtual-queue-title-group">
          <h1>Fila Virtual & Teleconsultas da Rede</h1>
          <p>
            Distribuição de atendimentos online e monitoramento de médicos em plantão nas unidades conectadas
          </p>
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => loadVirtualQueue(true)}
          disabled={refreshing}
        >
          <RefreshCw style={{ width: 14, height: 14 }} className={refreshing ? 'animate-spin' : ''} />
          <span>{refreshing ? 'Atualizando...' : 'Atualizar'}</span>
        </button>
      </div>

      {/* KPIs Executivos da Fila Virtual */}
      <div className="virtual-queue-kpi-grid">
        <MetricCard
          title="Aguardando Atendimento"
          value={kpis.totalWaiting}
          subvalue={`${kpis.hybridWaitingCount} na unidade · ${kpis.remoteWaitingCount} remoto`}
          badgeText={kpis.slaBreachedCount > 0 ? `${kpis.slaBreachedCount} acima de 15m` : 'Normal'}
          badgeType={kpis.slaBreachedCount > 0 ? 'negative' : 'brand'}
          icon={Users}
        />

        <MetricCard
          title="Médicos em Plantão"
          value={`${kpis.availableDoctorsCount} de ${kpis.totalDoctorsCount}`}
          subvalue={`${kpis.onlineDoctorsCount} conectados · ${kpis.offlineDoctorsCount} offline`}
          badgeText={kpis.availableDoctorsCount > 0 ? `${kpis.availableDoctorsCount} Disponíveis` : 'Nenhum Disponível'}
          badgeType={kpis.availableDoctorsCount > 0 ? 'positive' : 'neutral'}
          icon={Activity}
        />

        <MetricCard
          title="Tempo Médio de Espera"
          value={formatWaitDuration(kpis.avgWaitMinutes)}
          subvalue="Meta de resposta: até 15 min"
          badgeText={kpis.avgWaitMinutes > 15 ? 'Atenção' : 'Dentro da Meta'}
          badgeType={kpis.avgWaitMinutes > 15 ? 'negative' : 'positive'}
          icon={Clock}
        />

        <MetricCard
          title="Teleconsultas Realizadas Hoje"
          value={kpis.completedTodayCount}
          subvalue={`${kpis.activeCallsCount} em chamada ao vivo neste momento`}
          badgeText="Hoje"
          badgeType="brand"
          icon={Video}
        />
      </div>

      {/* Pool de Profissionais da Rede */}
      <NetworkDoctorsPoolGrid doctors={doctors} getClinicName={getClinicName} />

      {/* Tabela de Gestão e Roteamento da Fila Virtual */}
      <VirtualQueueControlTable
        activeTab={activeTab}
        setActiveTab={handleSelectTab}
        waitingPool={waitingPool}
        activeCalls={activeCalls}
        expectedOnline={expectedOnline}
        completedToday={completedToday}
        onOpenDispatchModal={(entry) => setDispatchEntry(entry)}
        onTogglePriority={handleTogglePriority}
        onReleaseEntry={handleReleaseEntry}
        onEnqueueExpected={handleEnqueueExpected}
      />

      {/* Modal Isolado de Direcionamento de Paciente */}
      <DispatchVirtualPatientModal
        entry={dispatchEntry}
        doctors={doctors}
        onClose={() => setDispatchEntry(null)}
        onConfirmDispatch={handleConfirmDispatch}
        submitting={submittingDispatch}
      />
    </div>
  );
}
