import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bell,
  BellRing,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Edit3,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AgendaCategoria,
  AgendaDemandaConclusaoRecord,
  AgendaDemandaDiariaDraft,
  AgendaDemandaDiariaRecord,
} from '../types/fleet';
import { AGENDA_CATEGORIAS } from '../services/agendaFirestore';
import { buildTodayDailyVirtualEventos } from '../services/dailyDemandsStorage';
import {
  AGENDA_ALERT_PRESETS,
  evaluateDailyDemandWindow,
  formatIntervalDurationLabel,
  formatIsoDateBr,
  formatLeadMinutesLabel,
  formatTimeRangeLabel,
  getLocalIsoDate,
  parseEventDateTime,
  playSoftAgendaChime,
  summarizeAgendaAlerts,
  timeToMinutes,
} from '../utils/agendaAlerts';

interface DailyDemandsViewProps {
  dailyDemands: AgendaDemandaDiariaRecord[];
  dailyHistory: AgendaDemandaConclusaoRecord[];
  nowMs: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onCreateDailyDemand: (draft: AgendaDemandaDiariaDraft) => void;
  onUpdateDailyDemand: (id: string, draft: AgendaDemandaDiariaDraft) => void;
  onDeleteDailyDemand: (id: string) => void;
  onToggleDailyDemandToday: (demand: AgendaDemandaDiariaRecord) => void;
  onDeleteDailyHistoryItem: (historyId: string) => void;
  readOnly?: boolean;
  onReadOnlyBlocked?: () => void;
}

type DailyViewMode = 'home' | 'process' | 'completed';
type DailyFilterTab = 'todas' | 'pendentes' | 'concluidas' | 'no-intervalo';
type ProcessStep = 1 | 2 | 3;

const CATEGORIA_STYLES: Record<AgendaCategoria, string> = {
  Operacional: 'bg-blue-50 text-[#0231cc] border-blue-200',
  Manutenção: 'bg-amber-50 text-amber-800 border-amber-200',
  Reunião: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  Vencimento: 'bg-rose-50 text-rose-800 border-rose-200',
  Outro: 'bg-slate-100 text-slate-700 border-slate-200',
};

function addDaysToIso(baseIso: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(baseIso);
  if (!match) return getLocalIsoDate();
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days);
  return getLocalIsoDate(d);
}

function formatIsoTimestampBr(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} às ${hh}:${min}`;
}

function getCompletionLocalDateIso(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return getLocalIsoDate(d);
}

export const DailyDemandsView: React.FC<DailyDemandsViewProps> = ({
  dailyDemands,
  dailyHistory,
  nowMs,
  soundEnabled,
  onToggleSound,
  onCreateDailyDemand,
  onUpdateDailyDemand,
  onDeleteDailyDemand,
  onToggleDailyDemandToday,
  onDeleteDailyHistoryItem,
  readOnly = false,
  onReadOnlyBlocked,
}) => {
  const todayIso = useMemo(() => getLocalIsoDate(new Date(nowMs)), [nowMs]);
  const tomorrowIso = useMemo(() => addDaysToIso(todayIso, 1), [todayIso]);

  const [viewMode, setViewMode] = useState<DailyViewMode>('home');
  const [processStep, setProcessStep] = useState<ProcessStep>(1);

  const [editingDailyId, setEditingDailyId] = useState<string | null>(null);
  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [hora, setHora] = useState('08:00');
  const [horaFim, setHoraFim] = useState('12:00');
  const [categoria, setCategoria] = useState<AgendaCategoria>('Operacional');
  const [alertasAntes, setAlertasAntes] = useState<number[]>([15, 30]);
  const [customAlertValue, setCustomAlertValue] = useState('');
  const [customAlertUnit, setCustomAlertUnit] = useState<'min' | 'horas'>('min');

  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    message: string;
    showCompletedLink?: boolean;
  } | null>(null);

  const [filterTab, setFilterTab] = useState<DailyFilterTab>('todas');
  const [searchQuery, setSearchQuery] = useState('');

  const [completedCategoryFilter, setCompletedCategoryFilter] = useState<
    'Todas' | AgendaCategoria
  >('Todas');
  const [completedSearchQuery, setCompletedSearchQuery] = useState('');

  useEffect(() => {
    if (!feedback) return;
    const t = window.setTimeout(() => setFeedback(null), 7000);
    return () => window.clearTimeout(t);
  }, [feedback]);

  const virtualDailyEventos = useMemo(
    () => buildTodayDailyVirtualEventos(dailyDemands, nowMs),
    [dailyDemands, nowMs]
  );

  const dailyAlertsSummary = useMemo(
    () => summarizeAgendaAlerts(virtualDailyEventos, nowMs),
    [virtualDailyEventos, nowMs]
  );

  const evaluatedDailyList = useMemo(() => {
    const list = dailyDemands.map((demand) => {
      const doneToday = demand.completedDates.includes(todayIso);
      const todayCompletion = dailyHistory.find(
        (h) => h.demandId === demand.id && h.dateIso === todayIso
      );
      const endHora =
        demand.horaFim && demand.horaFim >= demand.hora ? demand.horaFim : demand.hora;
      const windowEval = evaluateDailyDemandWindow(
        {
          id: demand.id,
          todayIso,
          horaInicio: demand.hora,
          horaFim: endHora,
          alertasAntesMinutos: demand.alertasAntesMinutos,
          doneToday,
        },
        nowMs
      );
      return {
        demand,
        doneToday,
        todayCompletion,
        windowEval,
        endHora,
      };
    });

    list.sort((a, b) => {
      if (a.doneToday !== b.doneToday) return a.doneToday ? 1 : -1;
      return `${a.demand.hora}-${a.endHora}`.localeCompare(`${b.demand.hora}-${b.endHora}`);
    });
    return list;
  }, [dailyDemands, dailyHistory, todayIso, nowMs]);

  const dailyTotal = dailyDemands.length;
  const dailyDoneToday = evaluatedDailyList.filter((d) => d.doneToday).length;
  const dailyPendingToday = dailyTotal - dailyDoneToday;
  const dailyInWindowNow = evaluatedDailyList.filter(
    (d) =>
      !d.doneToday &&
      (d.windowEval.phase === 'in-window' || d.windowEval.phase === 'pre-alert')
  ).length;
  const dailyProgressPct = dailyTotal > 0 ? Math.round((dailyDoneToday / dailyTotal) * 100) : 0;

  const filteredDailyList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return evaluatedDailyList.filter(({ demand, doneToday, windowEval, endHora }) => {
      if (filterTab === 'pendentes' && doneToday) return false;
      if (filterTab === 'concluidas' && !doneToday) return false;
      if (
        filterTab === 'no-intervalo' &&
        (doneToday ||
          (windowEval.phase !== 'in-window' && windowEval.phase !== 'pre-alert'))
      ) {
        return false;
      }
      if (!q) return true;
      return (
        demand.titulo.toLowerCase().includes(q) ||
        demand.descricao.toLowerCase().includes(q) ||
        demand.categoria.toLowerCase().includes(q) ||
        demand.hora.includes(q) ||
        endHora.includes(q)
      );
    });
  }, [evaluatedDailyList, filterTab, searchQuery]);

  const sortedHistory = useMemo(() => {
    return [...dailyHistory].sort((a, b) => {
      const am = a.completedAtIso ? new Date(a.completedAtIso).getTime() : 0;
      const bm = b.completedAtIso ? new Date(b.completedAtIso).getTime() : 0;
      if (bm !== am) return bm - am;
      return b.dateIso.localeCompare(a.dateIso);
    });
  }, [dailyHistory]);

  const filteredHistory = useMemo(() => {
    const q = completedSearchQuery.trim().toLowerCase();
    return sortedHistory.filter((item) => {
      if (
        completedCategoryFilter !== 'Todas' &&
        item.categoria !== completedCategoryFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.titulo.toLowerCase().includes(q) ||
        item.descricao.toLowerCase().includes(q) ||
        item.categoria.toLowerCase().includes(q) ||
        formatIsoDateBr(item.dateIso).includes(q) ||
        formatIsoTimestampBr(item.completedAtIso).toLowerCase().includes(q)
      );
    });
  }, [sortedHistory, completedCategoryFilter, completedSearchQuery]);

  const completedTodayCount = useMemo(
    () =>
      sortedHistory.filter(
        (h) => getCompletionLocalDateIso(h.completedAtIso) === todayIso
      ).length,
    [sortedHistory, todayIso]
  );

  const alertSchedulePreview = useMemo(() => {
    const dt = parseEventDateTime(todayIso, horaFim);
    if (!dt || alertasAntes.length === 0) return [];
    return [...alertasAntes]
      .sort((a, b) => b - a)
      .map((leadMin) => {
        const alertAt = new Date(dt.getTime() - leadMin * 60000);
        const hh = String(alertAt.getHours()).padStart(2, '0');
        const mm = String(alertAt.getMinutes()).padStart(2, '0');
        const dateIso = getLocalIsoDate(alertAt);
        return {
          leadMin,
          leadLabel: formatLeadMinutesLabel(leadMin),
          dateBr: formatIsoDateBr(dateIso),
          timeStr: `${hh}:${mm}`,
          alreadyPassed: alertAt.getTime() <= nowMs,
        };
      });
  }, [todayIso, horaFim, alertasAntes, nowMs]);

  const resetDraft = () => {
    setEditingDailyId(null);
    setTitulo('');
    setDescricao('');
    setHora('08:00');
    setHoraFim('12:00');
    setCategoria('Operacional');
    setAlertasAntes([15, 30]);
    setCustomAlertValue('');
    setFormError(null);
  };

  const handleStartNewDaily = () => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    resetDraft();
    setProcessStep(1);
    setViewMode('process');
  };

  const handleEditDaily = (demand: AgendaDemandaDiariaRecord) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    setEditingDailyId(demand.id);
    setTitulo(demand.titulo);
    setDescricao(demand.descricao);
    setHora(demand.hora);
    setHoraFim(
      demand.horaFim && demand.horaFim > demand.hora ? demand.horaFim : '12:00'
    );
    setCategoria(demand.categoria);
    setAlertasAntes(
      demand.alertasAntesMinutos.length > 0 ? demand.alertasAntesMinutos : [15]
    );
    setFormError(null);
    setProcessStep(1);
    setViewMode('process');
  };

  const toggleLeadMinute = (minutes: number) => {
    setAlertasAntes((prev) => {
      if (prev.includes(minutes)) {
        if (prev.length === 1) return prev;
        return prev.filter((m) => m !== minutes);
      }
      return [...prev, minutes].sort((a, b) => a - b);
    });
  };

  const handleAddCustomAlert = () => {
    const num = Math.round(Number(customAlertValue));
    if (!Number.isFinite(num) || num < 0) return;
    const mult = customAlertUnit === 'horas' ? 60 : 1;
    const totalMinutes = Math.min(1440, num * mult);
    setAlertasAntes((prev) => {
      if (prev.includes(totalMinutes)) return prev;
      return [...prev, totalMinutes].sort((a, b) => a - b).slice(0, 10);
    });
    setCustomAlertValue('');
  };

  const validateStep = (step: ProcessStep): boolean => {
    if (step === 1) {
      if (!titulo.trim()) {
        setFormError('Informe qual é a demanda diária antes de avançar.');
        return false;
      }
    }
    if (step === 2) {
      const startMin = timeToMinutes(hora);
      const endMin = timeToMinutes(horaFim);
      if (startMin === null || endMin === null) {
        setFormError('Selecione o horário inicial e o horário final do intervalo diário.');
        return false;
      }
      if (endMin <= startMin) {
        setFormError(
          'O horário final do intervalo deve ser maior que o horário inicial para definir o prazo.'
        );
        return false;
      }
    }
    if (step === 3) {
      if (alertasAntes.length === 0) {
        setFormError('Selecione pelo menos um alerta antes de encerrar o intervalo.');
        return false;
      }
    }
    setFormError(null);
    return true;
  };

  const handleNextStep = () => {
    if (!validateStep(processStep)) return;
    setProcessStep((prev) => (prev < 3 ? ((prev + 1) as ProcessStep) : prev));
  };

  const handleGoToStep = (target: ProcessStep) => {
    if (target <= processStep) {
      setFormError(null);
      setProcessStep(target);
      return;
    }
    for (let s = 1 as ProcessStep; s < target; s = (s + 1) as ProcessStep) {
      if (!validateStep(s)) return;
    }
    setFormError(null);
    setProcessStep(target);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    if (!validateStep(1) || !validateStep(2) || !validateStep(3)) return;

    const draft: AgendaDemandaDiariaDraft = {
      titulo: titulo.trim(),
      descricao: descricao.trim(),
      hora,
      horaFim,
      alertasAntesMinutos: [...alertasAntes].sort((a, b) => a - b),
      categoria,
    };

    if (editingDailyId) {
      onUpdateDailyDemand(editingDailyId, draft);
      setFeedback({ message: 'Demanda diária e intervalo atualizados com sucesso.' });
    } else {
      onCreateDailyDemand(draft);
      setFeedback({
        message: `Demanda diária criada com intervalo das ${hora} às ${horaFim}! Já está marcada para hoje e reabrirá automaticamente amanhã.`,
      });
    }
    resetDraft();
    setViewMode('home');
  };

  const handleToggleDailyTodayWithFeedback = (demand: AgendaDemandaDiariaRecord) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    const wasDoneToday = demand.completedDates.includes(todayIso);
    onToggleDailyDemandToday(demand);
    if (!wasDoneToday) {
      setFeedback({
        message: `Demanda diária "${demand.titulo}" concluída hoje! Registrada no histórico e já marcada para amanhã (${formatIsoDateBr(tomorrowIso)}).`,
        showCompletedLink: true,
      });
    } else {
      setFeedback({
        message: `Conclusão de hoje desfeita para "${demand.titulo}". Ela voltou para Pendente Hoje.`,
      });
    }
  };

  const handleExportHistoryCsv = () => {
    const header = [
      'Demanda Diária',
      'Categoria',
      'Detalhes',
      'Data da Rotina',
      'Intervalo Programado',
      'Cumprimento do Intervalo',
      'Concluída em',
    ];
    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const rows = filteredHistory.map((item) => [
      escapeCsv(item.titulo),
      escapeCsv(item.categoria),
      escapeCsv(item.descricao || ''),
      escapeCsv(formatIsoDateBr(item.dateIso)),
      escapeCsv(item.horaProgramada),
      escapeCsv(
        typeof item.withinInterval === 'boolean'
          ? item.withinInterval
            ? 'Dentro do intervalo'
            : 'Após o prazo'
          : '—'
      ),
      escapeCsv(formatIsoTimestampBr(item.completedAtIso)),
    ]);
    const csvContent =
      '\uFEFF' + [header.map(escapeCsv).join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `demandas_diarias_concluidas_${todayIso}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const dailyPresets = AGENDA_ALERT_PRESETS.filter((p) => p.minutes <= 120);
  const customLeadBadges = alertasAntes.filter(
    (m) => !dailyPresets.some((p) => p.minutes === m)
  );

  // =====================================================================
  // PROCESSO DE CADASTRO / EDIÇÃO DE DEMANDA DIÁRIA (PASSOS 1 -> 2 -> 3)
  // =====================================================================
  if (viewMode === 'process') {
    const stepsMeta: { step: ProcessStep; label: string; desc: string }[] = [
      { step: 1, label: 'Demanda', desc: 'O que deve ser feito todo dia' },
      { step: 2, label: 'Intervalo Diário', desc: 'De que horas até que horas' },
      { step: 3, label: 'Alertas e Salvar', desc: 'Avisos antes do prazo' },
    ];

    return (
      <div className="space-y-4 pb-8 max-w-4xl w-full mx-auto">
        <section className="rounded-2xl bg-white border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 bg-[#F8FAFD] border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setViewMode('home');
                  setFormError(null);
                  setEditingDailyId(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-[#012499] cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar às Demandas</span>
              </button>
              <h2 className="font-display text-sm sm:text-base font-extrabold text-[#012499]">
                {editingDailyId
                  ? 'Editar Demanda Diária'
                  : 'Nova Demanda Diária (Todo Dia)'}
              </h2>
            </div>

            <span className="text-[11px] font-bold uppercase tracking-wider text-[#2455F5]">
              Etapa {processStep} de 3
            </span>
          </div>

          <div className="px-5 py-3.5 border-b border-slate-100 bg-white flex flex-wrap items-center gap-2 sm:gap-4">
            {stepsMeta.map((item, idx) => {
              const isCurrent = processStep === item.step;
              const isDone = processStep > item.step;
              return (
                <React.Fragment key={item.step}>
                  {idx > 0 && <span className="text-slate-300 hidden sm:inline">→</span>}
                  <button
                    type="button"
                    onClick={() => handleGoToStep(item.step)}
                    className={`inline-flex items-center gap-2 text-left rounded-xl px-2.5 py-1.5 transition-colors cursor-pointer ${
                      isCurrent
                        ? 'bg-[#EEF4FC] text-[#012499]'
                        : isDone
                          ? 'text-[#0231cc] hover:bg-slate-50'
                          : 'text-slate-400 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-[11px] font-mono-tabular font-bold shrink-0 ${
                        isCurrent
                          ? 'bg-[#0231cc] text-white'
                          : isDone
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      {isDone ? '✓' : item.step}
                    </span>
                    <div>
                      <div className="text-xs font-bold leading-tight">{item.label}</div>
                      <div className="text-[10px] opacity-80 leading-tight">{item.desc}</div>
                    </div>
                  </button>
                </React.Fragment>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5">
            {processStep === 1 && (
              <div className="space-y-4">
                <div className="rounded-xl bg-[#F4F8FD] border border-blue-100 p-3.5 text-xs text-[#012499]">
                  <strong>Passo 1 de 3 — Demanda Diária:</strong> Descreva a atividade que precisa ser contada e cumprida todos os dias.
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                  <div className="sm:col-span-8">
                    <label
                      htmlFor="daily-proc-titulo"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Demanda Diária / O que deve concluir todo dia *
                    </label>
                    <input
                      id="daily-proc-titulo"
                      type="text"
                      autoFocus
                      value={titulo}
                      onChange={(e) => setTitulo(e.target.value)}
                      maxLength={200}
                      placeholder="Ex.: Registros de abastecimento, Conferir câmeras online, Checklist saída..."
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                    />
                  </div>

                  <div className="sm:col-span-4">
                    <label
                      htmlFor="daily-proc-categoria"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Categoria
                    </label>
                    <select
                      id="daily-proc-categoria"
                      value={categoria}
                      onChange={(e) => setCategoria(e.target.value as AgendaCategoria)}
                      className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                    >
                      {AGENDA_CATEGORIAS.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="daily-proc-desc"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Observações / Instruções da rotina (opcional)
                  </label>
                  <textarea
                    id="daily-proc-desc"
                    rows={3}
                    value={descricao}
                    onChange={(e) => setDescricao(e.target.value)}
                    maxLength={1200}
                    placeholder="Ex.: Conferir placas da entrega, validar planilhas, registrar apontamento..."
                    className="w-full p-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                  />
                </div>
              </div>
            )}

            {processStep === 2 && (
              <div className="space-y-4">
                <div className="rounded-xl bg-[#F4F8FD] border border-blue-100 p-3.5 text-xs text-[#012499]">
                  <strong>Passo 2 de 3 — Intervalo para Cumprimento:</strong> Defina de que horas até que horas{' '}
                  <span className="font-bold">&ldquo;{titulo.trim()}&rdquo;</span> deve ser cumprida todos os dias.
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="daily-proc-hora-inicio"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Início do intervalo (De) *
                    </label>
                    <input
                      id="daily-proc-hora-inicio"
                      type="time"
                      value={hora}
                      onChange={(e) => setHora(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                    />
                    <p className="text-[11px] text-slate-500">
                      Horário em que a demanda passa a valer para o dia.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="daily-proc-hora-fim"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Fim / Prazo do intervalo (Até) *
                    </label>
                    <input
                      id="daily-proc-hora-fim"
                      type="time"
                      value={horaFim}
                      onChange={(e) => setHoraFim(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                    />
                    <p className="text-[11px] text-slate-500">
                      Horário limite para concluir dentro do intervalo diário.
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Atalhos de intervalo diário
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: 'Abertura (07:30 – 08:00)', start: '07:30', end: '08:00' },
                      { label: 'Início Turno (06:00 – 09:00)', start: '06:00', end: '09:00' },
                      { label: 'Manhã (08:00 – 12:00)', start: '08:00', end: '12:00' },
                      { label: 'Tarde (13:00 – 17:00)', start: '13:00', end: '17:00' },
                      { label: 'Comercial (08:00 – 18:00)', start: '08:00', end: '18:00' },
                      { label: 'Fechamento (16:00 – 19:00)', start: '16:00', end: '19:00' },
                    ].map((preset) => {
                      const isSelected = hora === preset.start && horaFim === preset.end;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setHora(preset.start);
                            setHoraFim(preset.end);
                          }}
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-[#0231cc] border-[#0231cc] text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-800">
                      <Repeat className="w-4 h-4 text-emerald-600" />
                      <span>Renovação Diária Automática</span>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-white border border-emerald-300 font-mono-tabular text-[11px] font-bold text-emerald-800">
                      <Clock className="w-3 h-3" />
                      <span>
                        {formatTimeRangeLabel(hora, horaFim)}
                        {formatIntervalDurationLabel(hora, horaFim)
                          ? ` (${formatIntervalDurationLabel(hora, horaFim)})`
                          : ''}
                      </span>
                    </span>
                  </div>
                  <p className="text-xs text-emerald-900 leading-relaxed">
                    Esta demanda ficará marcada para <strong>hoje ({formatIsoDateBr(todayIso)}) das {hora} às {horaFim}</strong>. Ao concluir hoje, o histórico é salvo e na virada do dia ela reabre automaticamente no mesmo intervalo para <strong>amanhã ({formatIsoDateBr(tomorrowIso)})</strong>.
                  </p>
                </div>
              </div>
            )}

            {processStep === 3 && (
              <div className="space-y-4">
                <div className="rounded-xl bg-[#F4F8FD] border border-blue-100 p-3.5 text-xs text-[#012499]">
                  <strong>Passo 3 de 3 — Alertas antes do fim do intervalo:</strong> Escolha com quanto tempo de antecedência antes das {horaFim} deseja ser avisado.
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="text-[11px] font-bold uppercase text-slate-500">
                      Demanda diária selecionada
                    </div>
                    <div className="text-sm font-bold text-slate-900 mt-0.5">{titulo}</div>
                    {descricao && (
                      <div className="text-xs text-slate-600 mt-0.5">{descricao}</div>
                    )}
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-blue-200 font-mono-tabular font-bold text-[#012499]">
                    <Repeat className="w-3.5 h-3.5 text-emerald-600" />
                    <span>
                      Todo dia · {formatTimeRangeLabel(hora, horaFim)}
                      {formatIntervalDurationLabel(hora, horaFim)
                        ? ` (${formatIntervalDurationLabel(hora, horaFim)})`
                        : ''}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-blue-200/80 bg-[#F8FAFD] p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-[#0231cc]" />
                    <span className="text-xs font-bold uppercase tracking-wider text-[#012499]">
                      Selecione um ou mais alertas antes de encerrar o intervalo
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {dailyPresets.map((preset) => {
                      const selected = alertasAntes.includes(preset.minutes);
                      return (
                        <button
                          key={preset.minutes}
                          type="button"
                          onClick={() => toggleLeadMinute(preset.minutes)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[#0231cc] border-[#0231cc] text-white shadow-2xs'
                              : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {selected && <Check className="w-3 h-3" />}
                          <span>{preset.label}</span>
                        </button>
                      );
                    })}

                    {customLeadBadges.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => toggleLeadMinute(m)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#0231cc] bg-[#0231cc] text-white text-xs font-semibold cursor-pointer"
                      >
                        <span>{formatLeadMinutesLabel(m)}</span>
                        <X className="w-3 h-3" />
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70">
                    <span className="text-[11px] font-semibold text-slate-600">
                      Alerta personalizado:
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={720}
                      value={customAlertValue}
                      onChange={(e) => setCustomAlertValue(e.target.value)}
                      placeholder="Ex.: 10"
                      className="w-24 h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30"
                    />
                    <select
                      value={customAlertUnit}
                      onChange={(e) =>
                        setCustomAlertUnit(e.target.value as 'min' | 'horas')
                      }
                      className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30"
                    >
                      <option value="min">minutos antes</option>
                      <option value="horas">horas antes</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleAddCustomAlert}
                      className="inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-blue-300 bg-white hover:bg-blue-50 text-xs font-semibold text-[#012499] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Adicionar</span>
                    </button>
                  </div>

                  {alertSchedulePreview.length > 0 && (
                    <div className="pt-2 border-t border-slate-200/70 space-y-1.5">
                      <div className="text-[11px] font-bold text-[#012499]">
                        Previsão de disparo dos alertas (antes do fim do intervalo às {horaFim}):
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {alertSchedulePreview.map((p) => (
                          <span
                            key={p.leadMin}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                              p.alreadyPassed
                                ? 'bg-amber-50 border-amber-300 text-amber-900'
                                : 'bg-white border-blue-200 text-slate-800'
                            }`}
                          >
                            <BellRing className="w-3 h-3 text-[#0231cc]" />
                            <span>
                              {p.leadLabel}: {p.timeStr}
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {formError && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
                {formError}
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              {processStep > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    setFormError(null);
                    setProcessStep((prev) => (prev - 1) as ProcessStep);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Etapa Anterior</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setViewMode('home');
                    setFormError(null);
                    setEditingDailyId(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  <span>Cancelar</span>
                </button>
              )}

              {processStep < 3 ? (
                <button
                  type="button"
                  onClick={handleNextStep}
                  className="inline-flex items-center gap-1.5 px-5 h-10 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  <span>
                    {processStep === 1
                      ? 'Avançar: Intervalo Diário'
                      : 'Avançar: Alertas'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {editingDailyId ? 'Salvar Alterações' : 'Salvar Demanda Diária'}
                  </span>
                </button>
              )}
            </div>
          </form>
        </section>
      </div>
    );
  }

  // =====================================================================
  // HISTÓRICO DE DEMANDAS DIÁRIAS CONCLUÍDAS
  // =====================================================================
  if (viewMode === 'completed') {
    const latestCompleted = sortedHistory[0];

    return (
      <div className="space-y-4 pb-8">
        <section className="rounded-2xl bg-white border border-slate-200/90 p-5 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setViewMode('home')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-[#012499] cursor-pointer transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Voltar às Demandas</span>
                </button>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800">
                  <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>HISTÓRICO DE DEMANDAS DIÁRIAS CONCLUÍDAS</span>
                </div>
              </div>
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#012499]">
                Registro Diário de Entregas Concluídas
              </h2>
              <p className="text-xs text-slate-600 max-w-2xl">
                Cada conclusão diária fica gravada aqui com o intervalo programado, se foi cumprida dentro do prazo e o horário exato de registro.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {sortedHistory.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportHistoryCsv}
                  className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#0231cc]" />
                  <span>Exportar CSV</span>
                </button>
              )}
              {!readOnly && (
                <button
                  type="button"
                  onClick={handleStartNewDaily}
                  className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs sm:text-sm font-bold shadow-sm transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nova Demanda Diária</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 px-3.5 py-2.5 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                  Total Registradas
                </div>
                <div className="font-display text-xl font-extrabold text-emerald-700 font-mono-tabular">
                  {sortedHistory.length}
                </div>
              </div>
              <ClipboardCheck className="w-4 h-4 text-emerald-600" />
            </div>

            <div className="rounded-xl bg-[#F8FAFD] border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Concluídas Hoje
                </div>
                <div className="font-display text-xl font-extrabold text-[#0231cc] font-mono-tabular">
                  {completedTodayCount}
                </div>
              </div>
              <CheckCircle2 className="w-4 h-4 text-[#2455F5]" />
            </div>

            <div className="rounded-xl bg-[#F8FAFD] border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Última Conclusão
                </div>
                <div className="text-xs font-bold text-slate-800 truncate mt-0.5">
                  {latestCompleted
                    ? formatIsoTimestampBr(latestCompleted.completedAtIso)
                    : 'Nenhum registro'}
                </div>
              </div>
              <Clock className="w-4 h-4 text-slate-400 shrink-0" />
            </div>
          </div>
        </section>

        <section className="rounded-2xl bg-white border border-slate-200/90 p-5 shadow-xs space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="inline-flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200 self-start">
              {(['Todas', ...AGENDA_CATEGORIAS] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCompletedCategoryFilter(cat)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    completedCategoryFilter === cat
                      ? 'bg-[#0231cc] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={completedSearchQuery}
                onChange={(e) => setCompletedSearchQuery(e.target.value)}
                placeholder="Buscar no histórico por tarefa ou data..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
              />
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="py-12 text-center space-y-3 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
              <ClipboardCheck className="w-8 h-8 text-emerald-500/70 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-[#012499]">
                  {sortedHistory.length === 0
                    ? 'Nenhuma demanda diária concluída ainda'
                    : 'Nenhum registro corresponde ao filtro'}
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  {sortedHistory.length === 0
                    ? 'Assim que você clicar em "Concluir Hoje" em qualquer demanda diária, a entrega do dia será gravada aqui.'
                    : 'Limpe a busca ou troque o filtro para visualizar todos os registros.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('home')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-bold cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar às Demandas Diárias</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredHistory.map((item) => (
                <article
                  key={item.id}
                  className="rounded-xl border border-emerald-200/90 bg-emerald-50/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 border border-emerald-300 text-[11px] font-bold text-emerald-800">
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        <span>Concluída</span>
                      </span>

                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wide ${
                          CATEGORIA_STYLES[item.categoria]
                        }`}
                      >
                        {item.categoria}
                      </span>

                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 font-mono-tabular text-[11px] font-semibold text-slate-700">
                        <CalendarIcon className="w-3 h-3 text-[#2455F5]" />
                        <span>
                          Intervalo: {formatIsoDateBr(item.dateIso)} · {item.horaProgramada}
                        </span>
                      </span>

                      {typeof item.withinInterval === 'boolean' && (
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wide ${
                            item.withinInterval
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : 'bg-amber-50 border-amber-200 text-amber-800'
                          }`}
                        >
                          {item.withinInterval ? 'Dentro do intervalo' : 'Após o prazo'}
                        </span>
                      )}

                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-emerald-200 font-mono-tabular text-[11px] font-semibold text-emerald-800">
                        <Clock className="w-3 h-3 text-emerald-600" />
                        <span>Registrada em: {formatIsoTimestampBr(item.completedAtIso)}</span>
                      </span>
                    </div>

                    <h4 className="text-sm font-bold text-slate-900">{item.titulo}</h4>

                    {item.descricao && (
                      <p className="text-xs text-slate-600">{item.descricao}</p>
                    )}
                  </div>

                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => onDeleteDailyHistoryItem(item.id)}
                      title="Excluir este registro do histórico"
                      className="p-1.5 rounded-lg border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer shrink-0 self-end sm:self-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  // =====================================================================
  // TELA PRINCIPAL DA ABA DEMANDAS DIÁRIAS
  // =====================================================================
  return (
    <div className="space-y-4 pb-8">
      {feedback && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedback.message}</span>
          </div>
          {feedback.showCompletedLink && (
            <button
              type="button"
              onClick={() => setViewMode('completed')}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors cursor-pointer"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Ver no Histórico ({sortedHistory.length})</span>
            </button>
          )}
        </div>
      )}

      {/* Alertas Ativos de Demandas Diárias */}
      {dailyAlertsSummary.activeAlerts.length > 0 && (
        <div className="space-y-2.5">
          {dailyAlertsSummary.nowOrPreAlerts.length > 0 && (
            <div
              role="alert"
              className="rounded-2xl border-2 border-amber-400 bg-amber-50 px-4 py-3.5 shadow-xs space-y-2.5"
            >
              <div className="flex items-start sm:items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                  <BellRing className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-bold text-amber-950">
                    {dailyAlertsSummary.nowOrPreAlerts.length}{' '}
                    {dailyAlertsSummary.nowOrPreAlerts.length === 1
                      ? 'demanda diária próxima de encerrar o intervalo!'
                      : 'demandas diárias próximas de encerrar o intervalo!'}
                  </p>
                  <p className="text-xs text-amber-900/90">
                    Conclua dentro do intervalo programado para manter o índice em dia.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {dailyAlertsSummary.nowOrPreAlerts.map(({ evento, evaluation }) => {
                  const matchedDaily = dailyDemands.find(
                    (d) => evento.id === `daily:${d.id}:${todayIso}`
                  );
                  return (
                    <div
                      key={evento.id}
                      className="inline-flex flex-wrap items-center gap-2 rounded-lg bg-white border border-amber-300 px-3 py-1.5 text-xs text-amber-950"
                    >
                      <span className="font-bold">{matchedDaily?.titulo ?? evento.titulo}</span>
                      <span className="font-mono-tabular text-amber-800">
                        {matchedDaily
                          ? formatTimeRangeLabel(matchedDaily.hora, matchedDaily.horaFim)
                          : evento.hora}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-100 border border-amber-300 font-bold text-[11px]">
                        {evaluation.countdownLabel} · {evaluation.activeLeadLabel}
                      </span>
                      {!readOnly && matchedDaily && (
                        <button
                          type="button"
                          onClick={() => handleToggleDailyTodayWithFeedback(matchedDaily)}
                          className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Concluir Hoje
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {dailyAlertsSummary.overdueAlerts.length > 0 && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
            >
              <div className="flex items-start sm:items-center gap-2.5">
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5 sm:mt-0" />
                <div className="text-xs text-rose-900">
                  <span className="font-bold">
                    {dailyAlertsSummary.overdueAlerts.length}{' '}
                    {dailyAlertsSummary.overdueAlerts.length === 1
                      ? 'demanda diária com intervalo encerrado hoje:'
                      : 'demandas diárias com intervalo encerrado hoje:'}
                  </span>{' '}
                  {dailyAlertsSummary.overdueAlerts
                    .slice(0, 3)
                    .map(({ evento, evaluation }) => {
                      const d = dailyDemands.find(
                        (item) => evento.id === `daily:${item.id}:${todayIso}`
                      );
                      return `${d?.titulo ?? evento.titulo} (${
                        d ? formatTimeRangeLabel(d.hora, d.horaFim) : evento.hora
                      } · ${evaluation.countdownLabel})`;
                    })
                    .join(' · ')}
                  {dailyAlertsSummary.overdueAlerts.length > 3
                    ? ` (+${dailyAlertsSummary.overdueAlerts.length - 3})`
                    : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFilterTab('pendentes')}
                className="self-start sm:self-auto px-3 py-1.5 rounded-lg border border-rose-300 bg-white hover:bg-rose-100 text-rose-800 text-xs font-semibold transition-colors cursor-pointer shrink-0"
              >
                Ver pendentes
              </button>
            </div>
          )}
        </div>
      )}

      {/* Cabeçalho & Indicadores */}
      <section className="rounded-2xl bg-white border border-slate-200/90 p-5 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#EEF4FC] border border-blue-200/80 text-[11px] font-bold text-[#0231cc]">
                <Repeat className="w-3 h-3" />
                <span>DEMANDAS DIÁRIAS · TODO DIA</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-mono-tabular font-bold text-slate-700">
                Hoje: {formatIsoDateBr(todayIso)} → Amanhã: {formatIsoDateBr(tomorrowIso)}
              </span>
            </div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#012499]">
              Contagem Diária de Demandas ({dailyDoneToday} de {dailyTotal} concluídas hoje)
            </h2>
            <p className="text-xs text-slate-600 max-w-2xl">
              Cada demanda tem um intervalo diário para ser cumprido hoje e, ao virar o dia, reabre automaticamente para o dia seguinte mantendo o histórico salvo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleSound}
              className={`inline-flex items-center gap-1.5 px-3 h-10 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                soundEnabled
                  ? 'border-blue-200 bg-[#EEF4FC] text-[#012499] hover:bg-blue-100'
                  : 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-[#0231cc]" />
                  <span>Som ativo</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>Som mudo</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={playSoftAgendaChime}
              title="Testar som do alerta"
              className="px-3 h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Testar som
            </button>

            <button
              type="button"
              onClick={() => setViewMode('completed')}
              className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-xs font-bold text-emerald-800 transition-colors cursor-pointer"
            >
              <ClipboardCheck className="w-3.5 h-3.5 text-emerald-700" />
              <span>Histórico ({sortedHistory.length})</span>
            </button>

            {!readOnly && (
              <button
                type="button"
                onClick={handleStartNewDaily}
                className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs sm:text-sm font-bold shadow-sm transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>+ Nova Demanda Diária</span>
              </button>
            )}
          </div>
        </div>

        {/* Progresso e KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          <div className="rounded-xl bg-[#EEF4FC]/70 border border-blue-200/80 px-3.5 py-2.5 flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#012499]">
                Progresso Hoje
              </div>
              <div className="font-display text-xl font-extrabold text-[#0231cc] font-mono-tabular">
                {dailyProgressPct}% ({dailyDoneToday}/{dailyTotal})
              </div>
              <div className="text-[10px] font-semibold text-slate-600">
                {dailyTotal === 0
                  ? 'Nenhuma cadastrada'
                  : dailyPendingToday === 0
                    ? 'Todas concluídas hoje'
                    : `${dailyPendingToday} pendente${dailyPendingToday === 1 ? '' : 's'} hoje`}
              </div>
            </div>
            <Repeat className="w-4 h-4 text-[#0231cc]" />
          </div>

          <div className="rounded-xl bg-[#F8FAFD] border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                No Intervalo Agora
              </div>
              <div className="font-display text-xl font-extrabold text-[#012499] font-mono-tabular">
                {dailyInWindowNow}
              </div>
            </div>
            <Clock className="w-4 h-4 text-[#2455F5]" />
          </div>

          <div className="rounded-xl bg-[#F8FAFD] border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Alertas / Atrasadas
              </div>
              <div
                className={`font-display text-xl font-extrabold font-mono-tabular ${
                  dailyAlertsSummary.activeAlerts.length > 0
                    ? 'text-amber-600'
                    : 'text-slate-700'
                }`}
              >
                {dailyAlertsSummary.activeAlerts.length}
              </div>
            </div>
            <BellRing
              className={`w-4 h-4 ${
                dailyAlertsSummary.activeAlerts.length > 0
                  ? 'text-amber-500'
                  : 'text-slate-400'
              }`}
            />
          </div>

          <button
            type="button"
            onClick={() => setViewMode('completed')}
            className="rounded-xl bg-emerald-50/70 hover:bg-emerald-100/80 border border-emerald-200 px-3.5 py-2.5 flex items-center justify-between text-left transition-colors cursor-pointer"
          >
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                Histórico Concluídas
              </div>
              <div className="font-display text-xl font-extrabold text-emerald-700 font-mono-tabular">
                {sortedHistory.length}
              </div>
            </div>
            <ClipboardCheck className="w-4 h-4 text-emerald-600" />
          </button>
        </div>

        {dailyTotal > 0 && (
          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${dailyProgressPct}%` }}
            />
          </div>
        )}
      </section>

      {/* Lista de Demandas Diárias */}
      <section className="rounded-2xl bg-white border border-slate-200/90 p-5 shadow-xs space-y-4">
        {dailyTotal > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="inline-flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200 self-start">
              {(
                [
                  { id: 'todas', label: `Todas (${dailyTotal})` },
                  { id: 'pendentes', label: `Pendentes Hoje (${dailyPendingToday})` },
                  { id: 'no-intervalo', label: `No Intervalo (${dailyInWindowNow})` },
                  { id: 'concluidas', label: `Concluídas Hoje (${dailyDoneToday})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    filterTab === tab.id
                      ? 'bg-[#0231cc] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar demanda diária..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
              />
            </div>
          </div>
        )}

        {dailyTotal === 0 ? (
          <div className="py-10 text-center space-y-3 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
            <Repeat className="w-8 h-8 text-[#2455F5]/60 mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-[#012499]">
                Nenhuma demanda diária cadastrada ainda
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Cadastre rotinas que devem ser cumpridas todos os dias dentro de um intervalo de horário — ao virar o dia, elas reabrem automaticamente.
              </p>
            </div>
            {!readOnly && (
              <button
                type="button"
                onClick={handleStartNewDaily}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Criar Primeira Demanda Diária</span>
              </button>
            )}
          </div>
        ) : filteredDailyList.length === 0 ? (
          <div className="py-10 text-center space-y-2 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
            <p className="text-xs font-bold text-[#012499]">
              Nenhuma demanda diária corresponde ao filtro selecionado
            </p>
            <button
              type="button"
              onClick={() => {
                setFilterTab('todas');
                setSearchQuery('');
              }}
              className="text-xs font-bold text-[#0231cc] hover:underline cursor-pointer"
            >
              Limpar filtros
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredDailyList.map(
              ({ demand, doneToday, todayCompletion, windowEval, endHora }) => {
                const intervalLabel = formatTimeRangeLabel(demand.hora, endHora);
                const durationLabel = formatIntervalDurationLabel(demand.hora, endHora);
                const showWindowBar =
                  !doneToday &&
                  (windowEval.phase === 'in-window' || windowEval.phase === 'pre-alert') &&
                  durationLabel !== null;

                return (
                  <article
                    key={demand.id}
                    className={`rounded-xl border p-3.5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${windowEval.cardClass}`}
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {doneToday ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 border border-emerald-300 text-[11px] font-bold text-emerald-800">
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                            <span>
                              Concluída hoje ({formatIsoTimestampBr(todayCompletion?.completedAtIso)})
                            </span>
                          </span>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold ${windowEval.badgeClass}`}
                          >
                            {windowEval.phase === 'pre-alert' ? (
                              <BellRing className="w-3 h-3 shrink-0" />
                            ) : windowEval.phase === 'overdue' ? (
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                            ) : (
                              <Clock className="w-3 h-3 shrink-0" />
                            )}
                            <span>{windowEval.statusLabel}</span>
                          </span>
                        )}

                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-blue-200 font-mono-tabular text-[11px] font-bold text-[#012499]">
                          <Clock className="w-3 h-3 text-[#2455F5]" />
                          <span>
                            Intervalo: {intervalLabel}
                            {durationLabel ? ` (${durationLabel})` : ''}
                          </span>
                        </span>

                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 font-mono-tabular text-[11px] font-bold text-slate-700">
                          <Repeat className="w-3 h-3 text-[#2455F5]" />
                          <span>
                            {doneToday
                              ? `Marcada para amanhã: ${formatIsoDateBr(tomorrowIso)} (${intervalLabel})`
                              : `Hoje (${formatIsoDateBr(todayIso)})`}
                          </span>
                        </span>

                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wide ${
                            CATEGORIA_STYLES[demand.categoria]
                          }`}
                        >
                          {demand.categoria}
                        </span>

                        <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-mono-tabular font-bold text-slate-600">
                          {demand.completedDates.length}x concluída no histórico
                        </span>
                      </div>

                      <h4 className="text-sm font-bold text-slate-900">{demand.titulo}</h4>

                      {demand.descricao && (
                        <p className="text-xs text-slate-600">{demand.descricao}</p>
                      )}

                      {showWindowBar && (
                        <div className="pt-1 space-y-1 max-w-md">
                          <div className="flex items-center justify-between text-[10px] font-semibold text-slate-600 font-mono-tabular">
                            <span>Início {demand.hora}</span>
                            <span>{windowEval.progressPct}% do intervalo decorrido</span>
                            <span>Prazo {endHora}</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-white/90 border border-blue-200/70 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                windowEval.phase === 'pre-alert'
                                  ? 'bg-amber-500'
                                  : 'bg-[#0231cc]'
                              }`}
                              style={{ width: `${windowEval.progressPct}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {!readOnly && (
                      <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={() => handleToggleDailyTodayWithFeedback(demand)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                            doneToday
                              ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                              : 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
                          }`}
                        >
                          {doneToday ? (
                            <>
                              <RotateCcw className="w-3.5 h-3.5 text-slate-600" />
                              <span>Desfazer hoje</span>
                            </>
                          ) : (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Concluir Hoje</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleEditDaily(demand)}
                          title="Editar demanda diária e intervalo"
                          className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-[#012499] transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => onDeleteDailyDemand(demand.id)}
                          title="Excluir demanda diária"
                          className="p-1.5 rounded-lg border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </article>
                );
              }
            )}
          </div>
        )}
      </section>
    </div>
  );
};
