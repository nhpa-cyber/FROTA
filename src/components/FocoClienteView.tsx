import React, { useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Filter,
  HeartHandshake,
  Lock,
  Plus,
  Search,
  Smile,
  Star,
  ThumbsUp,
  Trash2,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { FocoClienteDraft, FocoClienteRecord, FocoClienteSatisfaction, Vehicle } from '../types/fleet';
import { getLocalIsoDate } from '../utils/agendaAlerts';
import { downloadCSV } from '../utils/formatters';

interface FocoClienteViewProps {
  vehicles: Vehicle[];
  records: FocoClienteRecord[];
  onCreateRecord: (draft: FocoClienteDraft) => void;
  onUpdateRecord: (id: string, draft: FocoClienteDraft) => void;
  onDeleteRecord: (id: string) => void;
  readOnly?: boolean;
  onReadOnlyBlocked?: () => void;
}

type PeriodFilter = '12m' | '6m' | '30d' | 'all';

const SATISFACTION_COLORS: Record<
  FocoClienteSatisfaction,
  { badge: string; text: string; dot: string }
> = {
  Excelente: {
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    text: 'text-emerald-700',
    dot: '#16A34A',
  },
  Bom: {
    badge: 'bg-[#EEF4FC] text-[#012499] border-[#CFE0F5]',
    text: 'text-[#0231cc]',
    dot: '#0231cc',
  },
  Regular: {
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    text: 'text-amber-700',
    dot: '#D97706',
  },
  Insatisfeito: {
    badge: 'bg-rose-50 text-rose-800 border-rose-200',
    text: 'text-rose-700',
    dot: '#E11D48',
  },
};

function parseIsoDateLocal(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatBrDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return iso || '—';
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function parseFleetNum(fleet: string): number | null {
  const clean = fleet.trim();
  if (!clean || clean === 'N/A' || clean === '-') return null;
  const n = Number(clean);
  return Number.isFinite(n) ? n : null;
}

export const FocoClienteView: React.FC<FocoClienteViewProps> = ({
  vehicles,
  records,
  onCreateRecord,
  onUpdateRecord,
  onDeleteRecord,
  readOnly = false,
  onReadOnlyBlocked,
}) => {
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('12m');
  const [regionFilter, setRegionFilter] = useState<string>('Todas');
  const [satisfactionFilter, setSatisfactionFilter] = useState<
    'Todas' | FocoClienteSatisfaction
  >('Todas');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<FocoClienteRecord | null>(null);

  // Form states
  const [formVehicleId, setFormVehicleId] = useState('');
  const [formClientName, setFormClientName] = useState('');
  const [formRegion, setFormRegion] = useState('Distribuição');
  const [formDate, setFormDate] = useState(() => getLocalIsoDate());
  const [formSatisfaction, setFormSatisfaction] = useState<FocoClienteSatisfaction>('Excelente');
  const [formOnTime, setFormOnTime] = useState(true);
  const [formNotes, setFormNotes] = useState('');
  const [formResponsible, setFormResponsible] = useState('Gestor Frota');
  const [formError, setFormError] = useState<string | null>(null);

  const sortedVehicles = useMemo(() => {
    return [...vehicles].sort((a, b) => {
      const fa = parseFleetNum(a.fleetNumber);
      const fb = parseFleetNum(b.fleetNumber);
      if (fa !== null && fb !== null && fa !== fb) return fa - fb;
      if (fa !== null && fb === null) return -1;
      if (fa === null && fb !== null) return 1;
      return a.plate.localeCompare(b.plate, 'pt-BR');
    });
  }, [vehicles]);

  const periodCutoffDate = useMemo(() => {
    if (periodFilter === 'all') return null;
    const now = new Date();
    const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (periodFilter === '30d') cutoff.setDate(cutoff.getDate() - 30);
    else if (periodFilter === '6m') cutoff.setMonth(cutoff.getMonth() - 6);
    else cutoff.setMonth(cutoff.getMonth() - 12);
    return cutoff;
  }, [periodFilter]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records
      .filter((r) => {
        if (periodCutoffDate) {
          const dt = parseIsoDateLocal(r.deliveryDate);
          if (dt && dt < periodCutoffDate) return false;
        }
        if (regionFilter !== 'Todas' && r.region !== regionFilter) return false;
        if (satisfactionFilter !== 'Todas' && r.satisfaction !== satisfactionFilter) return false;
        if (q) {
          return (
            r.clientName.toLowerCase().includes(q) ||
            r.plate.toLowerCase().includes(q) ||
            r.fleetNumber.toLowerCase().includes(q) ||
            r.vehicleModel.toLowerCase().includes(q) ||
            r.notes.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.deliveryDate.localeCompare(a.deliveryDate));
  }, [records, periodCutoffDate, regionFilter, satisfactionFilter, search]);

  const metrics = useMemo(() => {
    const total = filteredRecords.length;
    const excelenteCount = filteredRecords.filter((r) => r.satisfaction === 'Excelente').length;
    const bomCount = filteredRecords.filter((r) => r.satisfaction === 'Bom').length;
    const regularCount = filteredRecords.filter((r) => r.satisfaction === 'Regular').length;
    const insatisfeitoCount = filteredRecords.filter((r) => r.satisfaction === 'Insatisfeito').length;
    const onTimeCount = filteredRecords.filter((r) => r.onTime).length;

    const satisfactionScorePct =
      total > 0
        ? Math.round(
            ((excelenteCount * 100 + bomCount * 75 + regularCount * 50 + insatisfeitoCount * 0) /
              (total * 100)) *
              100
          )
        : 100;

    const onTimePct = total > 0 ? Math.round((onTimeCount / total) * 100) : 100;

    return {
      total,
      excelenteCount,
      bomCount,
      regularCount,
      insatisfeitoCount,
      satisfactionScorePct,
      onTimePct,
    };
  }, [filteredRecords]);

  const openCreateModal = () => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    const defaultVehicle = sortedVehicles[0];
    setEditingRecord(null);
    setFormVehicleId(defaultVehicle?.id ?? '');
    setFormClientName('');
    setFormRegion(defaultVehicle?.sector || 'Distribuição');
    setFormDate(getLocalIsoDate());
    setFormSatisfaction('Excelente');
    setFormOnTime(true);
    setFormNotes('');
    setFormResponsible('Gestor Frota');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (rec: FocoClienteRecord) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    const matchedVehicle =
      sortedVehicles.find((v) => v.plate === rec.plate || v.id === rec.plate) ?? null;
    setEditingRecord(rec);
    setFormVehicleId(matchedVehicle?.id ?? '');
    setFormClientName(rec.clientName);
    setFormRegion(rec.region || matchedVehicle?.sector || 'Distribuição');
    setFormDate(rec.deliveryDate);
    setFormSatisfaction(rec.satisfaction);
    setFormOnTime(rec.onTime);
    setFormNotes(rec.notes || '');
    setFormResponsible(rec.responsible || 'Gestor Frota');
    setFormError(null);
    setModalOpen(true);
  };

  const handleVehicleChange = (nextId: string) => {
    setFormVehicleId(nextId);
    const v = sortedVehicles.find((item) => item.id === nextId);
    if (v && v.sector) {
      setFormRegion(v.sector);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    const vehicle = sortedVehicles.find((v) => v.id === formVehicleId);
    const plate = vehicle?.plate || editingRecord?.plate || 'SEM-PLACA';
    if (!formClientName.trim()) {
      setFormError('Informe o nome do cliente / estabelecimento.');
      return;
    }

    const draft: FocoClienteDraft = {
      plate,
      fleetNumber: vehicle?.fleetNumber || editingRecord?.fleetNumber || '',
      vehicleModel: vehicle?.manufacturerModel || vehicle?.model || editingRecord?.vehicleModel || '',
      clientName: formClientName.trim(),
      region: formRegion.trim() || 'Distribuição',
      deliveryDate: /^\d{4}-\d{2}-\d{2}$/.test(formDate) ? formDate : getLocalIsoDate(),
      satisfaction: formSatisfaction,
      onTime: formOnTime,
      notes: formNotes.trim(),
      responsible: formResponsible.trim() || 'Gestor Frota',
    };

    if (editingRecord) {
      onUpdateRecord(editingRecord.id, draft);
    } else {
      onCreateRecord(draft);
    }
    setModalOpen(false);
  };

  const handleExportCsv = () => {
    downloadCSV(
      `foco-no-cliente-${getLocalIsoDate()}.csv`,
      [
        'Data',
        'Placa',
        'Frota',
        'Modelo',
        'Cliente',
        'Região',
        'Satisfação',
        'No Prazo',
        'Responsável',
        'Observações',
      ],
      filteredRecords.map((r) => [
        formatBrDate(r.deliveryDate),
        r.plate,
        r.fleetNumber || '—',
        r.vehicleModel || '—',
        r.clientName,
        r.region,
        r.satisfaction,
        r.onTime ? 'Sim' : 'Não',
        r.responsible,
        r.notes || '',
      ])
    );
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Header Bar */}
      <section className="rounded-xl bg-white border border-slate-200 px-5 py-4">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3.5">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#EEF4FC] border border-[#CFE0F5] text-[#0231cc] flex items-center justify-center shrink-0">
              <HeartHandshake className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-[#2455F5]">
                <span>2.5 · FOCO NO CLIENTE</span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="text-slate-600 font-medium">
                  Qualidade e Satisfação nas Entregas da Frota
                </span>
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#012499] tracking-tight mt-0.5">
                Gestão de Foco no Cliente e Atendimento
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                Acompanhamento de pontualidade, pesquisas de satisfação e feedback dos clientes atendidos pela frota
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Período */}
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-700">
              <Calendar className="w-3.5 h-3.5 text-[#0231cc] shrink-0" />
              <span className="text-slate-600 hidden sm:inline">Período:</span>
              <select
                value={periodFilter}
                onChange={(e) => setPeriodFilter(e.target.value as PeriodFilter)}
                aria-label="Filtrar por período"
                className="bg-transparent text-xs font-bold text-slate-900 focus:outline-none cursor-pointer"
              >
                <option value="12m">Últimos 12 meses</option>
                <option value="6m">Últimos 6 meses</option>
                <option value="30d">Últimos 30 dias</option>
                <option value="all">Todo período</option>
              </select>
            </label>

            {/* Satisfação */}
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-700">
              <Smile className="w-3.5 h-3.5 text-[#0231cc] shrink-0" />
              <span className="text-slate-600 hidden sm:inline">Satisfação:</span>
              <select
                value={satisfactionFilter}
                onChange={(e) =>
                  setSatisfactionFilter(e.target.value as 'Todas' | FocoClienteSatisfaction)
                }
                aria-label="Filtrar por satisfação"
                className="bg-transparent text-xs font-bold text-slate-900 focus:outline-none cursor-pointer"
              >
                <option value="Todas">Todas</option>
                <option value="Excelente">Excelente</option>
                <option value="Bom">Bom</option>
                <option value="Regular">Regular</option>
                <option value="Insatisfeito">Insatisfeito</option>
              </select>
            </label>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Exportar CSV</span>
            </button>

            {!readOnly ? (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-xl bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#2455F5] hover:brightness-110 text-white text-xs font-bold shadow-xs transition-all cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Registrar Feedback</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
                <Lock className="w-3.5 h-3.5" />
                <span>Somente leitura</span>
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Top 4 KPI Strip */}
      <section
        aria-label="Indicadores de Foco no Cliente"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
      >
        {/* KPI 1: Total de Feedbacks */}
        <div className="rounded-xl bg-gradient-to-br from-[#012499] via-[#0231cc] to-[#011D7A] text-white border border-[#012499] p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums leading-none">
                {metrics.total}
              </div>
              <div className="text-xs text-blue-100 mt-1">Avaliações de Clientes</div>
            </div>
          </div>
          <span className="text-[11px] font-semibold text-blue-100 bg-white/15 px-2.5 py-1 rounded-lg">
            Ativo
          </span>
        </div>

        {/* KPI 2: Índice de Satisfação */}
        <div className="rounded-xl bg-white border border-slate-200 p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Smile className="w-5 h-5" />
            </div>
            <div>
              <div className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums leading-none">
                {metrics.satisfactionScorePct}%
              </div>
              <div className="text-xs font-medium text-slate-600 mt-1">Índice de Satisfação</div>
            </div>
          </div>
          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg">
            Meta ≥ 90%
          </span>
        </div>

        {/* KPI 3: Entregas no Prazo */}
        <div className="rounded-xl bg-white border border-slate-200 p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#EEF4FC] text-[#0231cc] flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <div className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums leading-none">
                {metrics.onTimePct}%
              </div>
              <div className="text-xs font-medium text-slate-600 mt-1">Entregas no Prazo</div>
            </div>
          </div>
          <span className="text-[11px] font-bold text-[#0231cc] bg-[#EEF4FC] px-2.5 py-1 rounded-lg">
            Pontualidade
          </span>
        </div>

        {/* KPI 4: Excelentes */}
        <div className="rounded-xl bg-white border border-slate-200 p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Star className="w-5 h-5" />
            </div>
            <div>
              <div className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums leading-none">
                {metrics.excelenteCount}
              </div>
              <div className="text-xs font-medium text-slate-600 mt-1">Avaliações Excelentes</div>
            </div>
          </div>
          <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg">
            Destaque
          </span>
        </div>
      </section>

      {/* Records Table Section */}
      <section className="rounded-xl bg-white border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 bg-[#0231cc] text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2">
            <HeartHandshake className="w-4 h-4 text-blue-200" />
            <h3 className="font-display text-sm font-bold">
              Registro de Avaliações e Foco no Cliente ({filteredRecords.length})
            </h3>
          </div>

          <div className="relative min-w-[240px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar cliente, placa ou observação..."
              className="w-full rounded-lg border border-white/20 bg-white/10 pl-9 pr-3 py-1.5 text-xs text-white placeholder:text-blue-100/70 focus:bg-white focus:text-slate-900 focus:outline-none"
            />
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-xs text-slate-600">
              Nenhum registro de foco no cliente encontrado para os filtros selecionados.
            </p>
            {!readOnly && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0231cc] text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Registrar Primeiro Feedback</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#EEF4FC] text-[#012499] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-bold">Data</th>
                  <th className="px-4 py-3 font-bold">Veículo / Frota</th>
                  <th className="px-4 py-3 font-bold">Cliente / Estabelecimento</th>
                  <th className="px-4 py-3 font-bold">Região</th>
                  <th className="px-4 py-3 font-bold">Satisfação</th>
                  <th className="px-4 py-3 font-bold">No Prazo</th>
                  <th className="px-4 py-3 font-bold">Observações</th>
                  {!readOnly && <th className="px-4 py-3 font-bold text-right">Ações</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRecords.map((rec) => {
                  const satStyle = SATISFACTION_COLORS[rec.satisfaction];
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 tabular-nums whitespace-nowrap text-slate-800 font-medium">
                        {formatBrDate(rec.deliveryDate)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-bold text-[#012499] tabular-nums">
                          {rec.plate}
                        </span>
                        {rec.fleetNumber && rec.fleetNumber !== 'N/A' && (
                          <span className="block text-[10px] text-slate-600 tabular-nums">
                            Frota {rec.fleetNumber}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {rec.clientName}
                      </td>
                      <td className="px-4 py-3 text-slate-800 whitespace-nowrap">
                        {rec.region}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-md border text-[11px] font-bold ${satStyle.badge}`}
                        >
                          {rec.satisfaction}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {rec.onTime ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Sim</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                            <span>Não (Atraso)</span>
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-700 max-w-xs truncate">
                        {rec.notes || '—'}
                      </td>
                      {!readOnly && (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(rec)}
                              title="Editar feedback"
                              className="p-1 rounded-md text-[#0231cc] hover:bg-[#EEF4FC] cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteRecord(rec.id)}
                              title="Excluir feedback"
                              className="p-1 rounded-md text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal: Registrar / Editar Feedback */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[1px]">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="foco-cliente-modal-title"
            className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-gradient-to-r from-[#012499] via-[#0231cc] to-[#2455F5] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <HeartHandshake className="w-5 h-5 text-blue-200 shrink-0" />
                <div>
                  <h3 id="foco-cliente-modal-title" className="font-display text-base font-bold">
                    {editingRecord ? 'Editar Feedback do Cliente' : 'Registrar Avaliação de Cliente'}
                  </h3>
                  <p className="text-[11px] text-blue-100">
                    Avalie a pontualidade e satisfação na entrega realizada pela frota
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar janela"
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 text-xs">
              {formError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800"
                >
                  {formError}
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  Veículo da Frota *
                </label>
                <select
                  value={formVehicleId}
                  onChange={(e) => handleVehicleChange(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 bg-white focus:border-[#0231cc] focus:outline-none"
                >
                  <option value="">Selecione um veículo...</option>
                  {sortedVehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.plate}
                      {v.fleetNumber && v.fleetNumber !== 'N/A'
                        ? ` · Frota ${v.fleetNumber}`
                        : ''}{' '}
                      — {v.manufacturerModel || v.model}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  Cliente / Estabelecimento *
                </label>
                <input
                  type="text"
                  value={formClientName}
                  onChange={(e) => setFormClientName(e.target.value)}
                  placeholder="Ex.: Supermercado Central Guarabira"
                  required
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-white focus:border-[#0231cc] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    Data da Entrega *
                  </label>
                  <input
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 bg-white focus:border-[#0231cc] focus:outline-none tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    Região / Operação
                  </label>
                  <input
                    type="text"
                    value={formRegion}
                    onChange={(e) => setFormRegion(e.target.value)}
                    placeholder="Ex.: Distribuição"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-white focus:border-[#0231cc] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    Nível de Satisfação *
                  </label>
                  <select
                    value={formSatisfaction}
                    onChange={(e) =>
                      setFormSatisfaction(e.target.value as FocoClienteSatisfaction)
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 bg-white focus:border-[#0231cc] focus:outline-none"
                  >
                    <option value="Excelente">Excelente</option>
                    <option value="Bom">Bom</option>
                    <option value="Regular">Regular</option>
                    <option value="Insatisfeito">Insatisfeito</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    Entrega no Prazo? *
                  </label>
                  <select
                    value={formOnTime ? 'yes' : 'no'}
                    onChange={(e) => setFormOnTime(e.target.value === 'yes')}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 bg-white focus:border-[#0231cc] focus:outline-none"
                  >
                    <option value="yes">Sim (No prazo acordado)</option>
                    <option value="no">Não (Houve atraso)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  Observações / Comentários do Cliente
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Feedback relatado pelo cliente ou motorista..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-white focus:border-[#0231cc] focus:outline-none"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#2455F5] hover:brightness-110 text-white text-xs font-bold cursor-pointer"
                >
                  {editingRecord ? 'Salvar Alterações' : 'Salvar Feedback'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
