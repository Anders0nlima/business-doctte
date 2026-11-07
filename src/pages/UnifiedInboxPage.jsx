import React, { useState, useEffect } from 'react';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { multiClinicService } from '../services/multiClinicAnalyticsService';
import ScheduleModal from '../components/inbox/ScheduleModal';
import LoadingSpinner from '../components/common/LoadingSpinner';
import EmptyState from '../components/common/EmptyState';
import {
  Inbox,
  CalendarPlus,
  Search,
  Phone,
  Mail,
  Building,
  CheckCircle2,
  Clock,
  Send,
} from 'lucide-react';
import { toast } from 'sonner';

export default function UnifiedInboxPage() {
  const { selectedClinicIds, connectedClinics } = useBusinessAuth();

  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedLead, setSelectedLead] = useState(null);
  const [filterClinicId, setFilterClinicId] = useState('ALL');
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [messageReply, setMessageReply] = useState('');

  const loadData = async () => {
    setLoading(true);
    const res = await multiClinicService.fetchMultiClinicData(selectedClinicIds);
    setLeads(res.leads || []);
    if (res.leads?.length > 0 && !selectedLead) {
      setSelectedLead(res.leads[0]);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, [selectedClinicIds]);

  const activeClinics = connectedClinics.filter((c) => selectedClinicIds.includes(c.clinic_id));

  const filteredLeads = leads.filter((l) => {
    const matchesClinic = filterClinicId === 'ALL' || l.clinic_id === filterClinicId;
    const matchesSearch =
      !searchTerm ||
      l.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      l.phone?.includes(searchTerm);
    return matchesClinic && matchesSearch;
  });

  const getClinicName = (cId) => {
    const asset = connectedClinics.find((c) => c.clinic_id === cId);
    return asset?.alias_name || asset?.clinic?.name || 'Clínica';
  };

  const handleSendReply = (e) => {
    e.preventDefault();
    if (!messageReply.trim()) return;
    toast.success(`Mensagem enviada para ${selectedLead?.name || 'Lead'}`);
    setMessageReply('');
  };

  if (loading) return <LoadingSpinner message="Carregando Caixa de Entrada Omnichannel..." />;

  return (
    <div className="h-[calc(100vh-100px)] flex flex-col space-y-4">
      {/* Top Header & Filter Controls */}
      <div className="flex items-center justify-between shrink-0">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Caixa de Entrada Unificada (Meta Inbox Central)
          </h1>
          <p className="text-xs text-slate-500">
            Atendimento centralizado de WhatsApp e Leads de toda a rede
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Clinic filter dropdown */}
          <select
            value={filterClinicId}
            onChange={(e) => setFilterClinicId(e.target.value)}
            className="text-xs px-3 py-1.5 border border-slate-300 rounded bg-white text-slate-700 font-medium"
          >
            <option value="ALL">Todas as Clínicas ({leads.length} conversas)</option>
            {activeClinics.map((c) => (
              <option key={c.clinic_id} value={c.clinic_id}>
                {c.alias_name || c.clinic?.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 2-Pane Inbox View */}
      <div className="flex-1 bg-white border border-slate-200 rounded-lg flex overflow-hidden shadow-none">
        {/* Left Pane: Conversation / Lead List */}
        <div className="w-80 border-r border-slate-200 flex flex-col">
          <div className="p-3 border-b border-slate-200">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                placeholder="Buscar por nome ou WhatsApp..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full text-xs pl-8 pr-3 py-1.5 border border-slate-200 rounded bg-slate-50 focus:bg-white focus:outline-none focus:border-slate-500"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {filteredLeads.length === 0 ? (
              <div className="p-6 text-xs text-slate-400 text-center">
                Nenhum lead ou conversa encontrada.
              </div>
            ) : (
              filteredLeads.map((lead) => {
                const isSelected = selectedLead?.id === lead.id;
                const clinicTag = getClinicName(lead.clinic_id);
                return (
                  <div
                    key={lead.id}
                    onClick={() => setSelectedLead(lead)}
                    className={`p-3 text-xs cursor-pointer transition-colors ${
                      isSelected ? 'bg-slate-100 border-l-2 border-slate-900' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-slate-900 truncate">
                        {lead.name}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {lead.created_at ? new Date(lead.created_at).toLocaleDateString('pt-BR') : 'Hoje'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 mb-1.5">
                      <span className="text-[10px] font-semibold px-1.5 py-0.2 bg-blue-50 text-blue-700 border border-blue-200 rounded">
                        [{clinicTag}]
                      </span>
                      <span className="text-[10px] px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded capitalize">
                        {lead.stage || 'Novo Lead'}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-500 truncate">
                      {lead.notes || 'Aguardando primeiro contato via WhatsApp...'}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Pane: Conversation Details & Scheduling */}
        {selectedLead ? (
          <div className="flex-1 flex flex-col bg-slate-50/50">
            {/* Lead Header */}
            <div className="h-14 px-6 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-700 text-xs">
                  {selectedLead.name?.charAt(0) || 'L'}
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                    <span>{selectedLead.name}</span>
                    <span className="text-[10px] font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                      [{getClinicName(selectedLead.clinic_id)}]
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 flex items-center gap-3">
                    <span className="flex items-center gap-1">
                      <Phone className="w-3 h-3" /> {selectedLead.phone || 'Sem telefone'}
                    </span>
                    {selectedLead.email && (
                      <span className="flex items-center gap-1">
                        <Mail className="w-3 h-3" /> {selectedLead.email}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Fast Appointment Button */}
              <button
                type="button"
                onClick={() => setScheduleModalOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded hover:bg-slate-800 transition-colors shadow-none"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                <span>Agendar na Unidade</span>
              </button>
            </div>

            {/* Conversation Flow Area */}
            <div className="flex-1 p-6 overflow-y-auto space-y-4">
              <div className="bg-white border border-slate-200 rounded-lg p-4 text-xs space-y-2">
                <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                  Informações de Captação
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-slate-500">Origem:</span>{' '}
                    <span className="font-medium text-slate-800">{selectedLead.source || 'Meta Ads (Instagram)'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Valor Estimado:</span>{' '}
                    <span className="font-medium text-slate-800">
                      {selectedLead.expected_value ? `R$ ${selectedLead.expected_value}` : 'R$ 250,00'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Simulated Omnichannel Chat Thread */}
              <div className="space-y-3">
                <div className="flex justify-start">
                  <div className="bg-white border border-slate-200 rounded-lg p-3 max-w-md text-xs shadow-none">
                    <div className="text-[10px] text-slate-400 mb-1">Paciente via WhatsApp</div>
                    <p className="text-slate-800">
                      Olá! Vi o anúncio da clínica no Instagram e gostaria de saber os horários disponíveis para avaliação essa semana.
                    </p>
                  </div>
                </div>

                <div className="flex justify-end">
                  <div className="bg-slate-800 text-white rounded-lg p-3 max-w-md text-xs shadow-none">
                    <div className="text-[10px] text-slate-300 mb-1">Central de Atendimento</div>
                    <p>
                      Olá! Atendemos em diversas unidades da rede. Você tem preferência pela unidade {getClinicName(selectedLead.clinic_id)}?
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Reply Bar */}
            <form onSubmit={handleSendReply} className="p-4 bg-white border-t border-slate-200 flex items-center gap-2">
              <input
                type="text"
                placeholder="Digite a resposta do atendente da central..."
                value={messageReply}
                onChange={(e) => setMessageReply(e.target.value)}
                className="flex-1 text-xs px-3 py-2 border border-slate-300 rounded focus:outline-none focus:border-slate-600"
              />
              <button
                type="submit"
                className="p-2 text-white bg-slate-900 rounded hover:bg-slate-800 transition-colors"
                title="Enviar Mensagem"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center p-6 text-xs text-slate-400">
            Selecione uma conversa ao lado para visualizar os detalhes.
          </div>
        )}
      </div>

      {/* Appointment Scheduler Modal */}
      <ScheduleModal
        isOpen={scheduleModalOpen}
        onClose={() => setScheduleModalOpen(false)}
        connectedClinics={activeClinics}
        initialLead={selectedLead}
        onSuccess={loadData}
      />
    </div>
  );
}
