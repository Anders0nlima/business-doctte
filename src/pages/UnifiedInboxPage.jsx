import React, { useState, useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { useMultiClinicData } from '../hooks/useMultiClinicData';
import { multiClinicService } from '../services/multiClinicAnalyticsService';
import { mergeInboxItems } from '../utils/multiClinicHelpers';
import ScheduleModal from '../components/inbox/ScheduleModal';
import InboxLeadList from '../components/inbox/InboxLeadList';
import InboxChatPane from '../components/inbox/InboxChatPane';
import PageHeader from '../components/common/PageHeader';
import SelectDropdown from '../components/common/SelectDropdown';
import PageSkeleton from '../components/common/PageSkeleton';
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

  if (loading) return <PageSkeleton kpiCount={0} rowsCount={6} />;

  return (
    <div style={{ height: 'calc(100vh - 104px)', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHeader
        title="Caixa de Entrada"
        subtitle="Atendimento centralizado de WhatsApp e leads das unidades"
        actions={
          <SelectDropdown
            value={filterClinicId}
            onChange={setFilterClinicId}
            ariaLabel="Filtrar conversas por clínica"
            style={{ width: 'auto', minWidth: 220 }}
            options={[
              { value: 'ALL', label: `Todas as clínicas (${inboxItems.length})` },
              ...activeClinics.map((c) => ({
                value: c.clinic_id,
                label: c.alias_name || c.clinic?.name,
              })),
            ]}
          />
        }
      />

      <div
        className="list-panel"
        style={{
          flex: 1,
          display: 'flex',
          minHeight: 0,
        }}
      >
        <InboxLeadList
          leads={filteredLeads}
          selectedLead={selectedLead}
          onSelectLead={setSelectedLead}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          getClinicName={getClinicName}
        />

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
