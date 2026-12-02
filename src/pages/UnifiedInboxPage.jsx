import React, { useState, useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { useMultiClinicData } from '../hooks/useMultiClinicData';
import { multiClinicService } from '../services/multiClinicAnalyticsService';
import { mergeInboxItems } from '../utils/multiClinicHelpers';
import ScheduleModal from '../components/inbox/ScheduleModal';
import InboxLeadList from '../components/inbox/InboxLeadList';
import InboxChatPane from '../components/inbox/InboxChatPane';
import LoadingSpinner from '../components/common/LoadingSpinner';
import { toast } from 'sonner';

export default function UnifiedInboxPage() {
  const { user, selectedClinicIds, connectedClinics } = useBusinessAuth();
  const { data, loading, refetch } = useMultiClinicData(selectedClinicIds);
  const queryClient = useQueryClient();

  const inboxItems = useMemo(
    () =>
      mergeInboxItems({
        conversations: data.conversations,
        leads: data.leads,
      }),
    [data.conversations, data.leads]
  );

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedLead, setSelectedLead] = useState(null);
  const [filterClinicId, setFilterClinicId] = useState('ALL');
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [messageReply, setMessageReply] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  useEffect(() => {
    if (inboxItems.length === 0) {
      setSelectedLead(null);
      return;
    }
    setSelectedLead((prev) => {
      if (prev) {
        const refreshed = inboxItems.find((item) => item.id === prev.id);
        if (refreshed) return refreshed;
      }
      return inboxItems[0];
    });
  }, [inboxItems]);

  const { data: messages = [], isLoading: loadingMessages } = useQuery({
    queryKey: ['inbox-messages', selectedLead?.conversationId],
    queryFn: () => multiClinicService.fetchConversationMessages(selectedLead.conversationId),
    enabled: Boolean(selectedLead?.conversationId),
    staleTime: 1000 * 30,
    refetchOnWindowFocus: false,
  });

  const activeClinics = connectedClinics.filter((c) => selectedClinicIds.includes(c.clinic_id));

  const filteredLeads = inboxItems.filter((item) => {
    const matchesClinic = filterClinicId === 'ALL' || item.clinic_id === filterClinicId;
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      !term ||
      item.name?.toLowerCase().includes(term) ||
      item.phone?.includes(searchTerm) ||
      item.preview?.toLowerCase().includes(term);
    return matchesClinic && matchesSearch;
  });

  const getClinicName = (cId) => {
    const asset = connectedClinics.find((c) => c.clinic_id === cId);
    return asset?.alias_name || asset?.clinic?.name || 'Clínica';
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!messageReply.trim() || !selectedLead || sendingReply) return;

    setSendingReply(true);
    try {
      const result = await multiClinicService.sendInboxNoteOrReply({
        item: selectedLead,
        body: messageReply,
        senderUserId: user?.id || null,
        senderName: user?.user_metadata?.full_name || user?.email || 'Central Business',
      });
      setMessageReply('');

      if (result.kind === 'message' && selectedLead.conversationId) {
        await queryClient.invalidateQueries({
          queryKey: ['inbox-messages', selectedLead.conversationId],
        });
        toast.success('Nota interna registrada no histórico da conversa.');
      } else {
        await refetch();
        toast.success('Anotação registrada no cadastro do lead.');
      }
    } catch (err) {
      toast.error(err?.message || 'Erro ao registrar mensagem na conversa.');
    } finally {
      setSendingReply(false);
    }
  };

  if (loading) return <LoadingSpinner message="Carregando Caixa de Entrada Omnichannel..." />;

  return (
    <div style={{ height: 'calc(100vh - 100px)', display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Top Header & Filter Controls */}
      <div className="flex items-center justify-between" style={{ flexShrink: 0 }}>
        <div>
          <h1 className="text-xl font-bold text-primary">
            Caixa de Entrada Unificada (Meta Inbox Central)
          </h1>
          <p className="text-xs text-muted">
            Atendimento centralizado de WhatsApp e Leads de toda a rede
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Clinic filter dropdown */}
          <select
            value={filterClinicId}
            onChange={(e) => setFilterClinicId(e.target.value)}
            style={{
              fontSize: '0.75rem',
              padding: '6px 12px',
              border: '1px solid var(--border-light)',
              borderRadius: 'var(--radius-sm)',
              backgroundColor: 'var(--bg-primary)',
              color: 'var(--text-primary)',
              fontWeight: 500,
            }}
          >
            <option value="ALL">Todas as Clínicas ({inboxItems.length} conversas)</option>
            {activeClinics.map((c) => (
              <option key={c.clinic_id} value={c.clinic_id}>
                {c.alias_name || c.clinic?.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 2-Pane Inbox View */}
      <div
        className="card"
        style={{
          flex: 1,
          padding: 0,
          display: 'flex',
          overflow: 'hidden',
          borderRadius: 'var(--radius-md)',
        }}
      >
        {/* Left Pane: Lead List Component */}
        <InboxLeadList
          leads={filteredLeads}
          selectedLead={selectedLead}
          onSelectLead={setSelectedLead}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          getClinicName={getClinicName}
        />

        {/* Right Pane: Conversation Details & Chat Component */}
        <InboxChatPane
          selectedLead={selectedLead}
          messages={messages}
          loadingMessages={loadingMessages}
          getClinicName={getClinicName}
          onOpenSchedule={() => setScheduleModalOpen(true)}
          messageReply={messageReply}
          onMessageReplyChange={setMessageReply}
          onSendReply={handleSendReply}
          sendingReply={sendingReply}
        />
      </div>

      {/* Appointment Scheduler Modal */}
      <ScheduleModal
        isOpen={scheduleModalOpen}
        onClose={() => setScheduleModalOpen(false)}
        connectedClinics={activeClinics}
        initialLead={selectedLead}
        onSuccess={refetch}
      />
    </div>
  );
}
