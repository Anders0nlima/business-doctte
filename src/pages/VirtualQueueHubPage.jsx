import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw } from 'lucide-react';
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
import PageHeader from '../components/common/PageHeader';
import PageSkeleton from '../components/common/PageSkeleton';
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

  if (loading) return <PageSkeleton kpiCount={4} rowsCount={5} />;

  return (
    <div className="page-stack">
      <PageHeader
        title="Fila Virtual & Teleconsultas"
        subtitle="Distribuição de atendimentos online e plantão médico das unidades"
        actions={
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => loadVirtualQueue(true)}
            disabled={refreshing}
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            <span>{refreshing ? 'Atualizando...' : 'Atualizar'}</span>
          </button>
        }
      />

      <div className="virtual-queue-kpi-grid">
        <MetricCard
          title="Aguardando atendimento"
          value={kpis.totalWaiting}
          badgeText={kpis.slaBreachedCount > 0 ? `${kpis.slaBreachedCount} acima de 15m` : 'Normal'}
          badgeType={kpis.slaBreachedCount > 0 ? 'negative' : 'brand'}
          subvalue={`${kpis.hybridWaitingCount} na unidade · ${kpis.remoteWaitingCount} remoto`}
          progress={
            kpis.totalWaiting > 0 && kpis.slaBreachedCount > 0
              ? (kpis.slaBreachedCount / kpis.totalWaiting) * 100
              : undefined
          }
        />

        <MetricCard
          title="Médicos em plantão"
          value={`${kpis.availableDoctorsCount} de ${kpis.totalDoctorsCount}`}
          badgeText={kpis.availableDoctorsCount > 0 ? `${kpis.availableDoctorsCount} disponíveis` : 'Sem disponíveis'}
          badgeType={kpis.availableDoctorsCount > 0 ? 'positive' : 'neutral'}
          subvalue={`${kpis.onlineDoctorsCount} conectados · ${kpis.offlineDoctorsCount} offline`}
          progress={
            kpis.totalDoctorsCount > 0
              ? (kpis.availableDoctorsCount / kpis.totalDoctorsCount) * 100
              : 0
          }
        />

        <MetricCard
          title="Espera média"
          value={formatWaitDuration(kpis.avgWaitMinutes)}
          badgeText={kpis.avgWaitMinutes > 15 ? 'Acima da meta' : 'Dentro da meta'}
          badgeType={kpis.avgWaitMinutes > 15 ? 'negative' : 'positive'}
          subvalue="Meta de resposta: até 15 min"
          progress={kpis.avgWaitMinutes > 0 ? Math.min(100, (kpis.avgWaitMinutes / 15) * 100) : 0}
        />

        <MetricCard
          title="Teleconsultas hoje"
          value={kpis.completedTodayCount}
          badgeText={kpis.activeCallsCount > 0 ? `${kpis.activeCallsCount} ao vivo` : 'Nenhuma ao vivo'}
          badgeType={kpis.activeCallsCount > 0 ? 'brand' : 'neutral'}
          subvalue="Atendimentos finalizados no dia"
        />
      </div>

      <NetworkDoctorsPoolGrid doctors={doctors} getClinicName={getClinicName} />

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
