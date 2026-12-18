import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Download,
  Edit3,
  Eye,
  Loader2,
  Play,
  PlayCircle,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import {
  ManutencaoFotoItem,
  ManutencaoSolicitacaoDraft,
  ManutencaoSolicitacaoPrioridade,
  ManutencaoSolicitacaoRecord,
  ManutencaoSolicitacaoStatus,
  ManutencaoSolicitacaoTipo,
  Vehicle,
} from '../types/fleet';
import {
  MANUTENCAO_PRIORIDADES,
  MANUTENCAO_TIPOS,
  compressMaintenancePhotoBlob,
  compressMaintenancePhotoDataUrl,
  compressMaintenancePhotoFile,
  extractImagesFromClipboardData,
} from '../services/manutencoesStorage';
import { downloadCSV } from '../utils/formatters';
import { getLocalIsoDate } from '../utils/agendaAlerts';

interface ManutencoesViewProps {
  vehicles: Vehicle[];
  manutencoes: ManutencaoSolicitacaoRecord[];
  onCreateManutencao: (draft: ManutencaoSolicitacaoDraft) => void;
  onUpdateManutencao: (id: string, draft: ManutencaoSolicitacaoDraft) => void;
  onDeleteManutencao: (id: string) => void;
  onChangeStatus: (id: string, nextStatus: ManutencaoSolicitacaoStatus) => void;
  readOnly?: boolean;
  onReadOnlyBlocked?: () => void;
}

type ViewMode = 'home' | 'process';
type ProcessStep = 1 | 2 | 3;

const MAX_PHOTOS_PER_REQUEST = 6;

const STATUS_BADGE_STYLE: Record<ManutencaoSolicitacaoStatus, string> = {
  Pendente: 'bg-amber-50 text-amber-800 border-amber-200',
  'Em Execução': 'bg-blue-50 text-[#0231cc] border-blue-200',
  Concluída: 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

const PRIORITY_STYLE: Record<ManutencaoSolicitacaoPrioridade, string> = {
  Urgente: 'text-rose-700 font-bold',
  Alta: 'text-amber-700 font-bold',
  Normal: 'text-slate-600 font-medium',
};

function formatBrDate(iso?: string): string {
  if (!iso) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-BR');
}

function formatBrDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const datePart = d.toLocaleDateString('pt-BR');
  const timePart = d.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${datePart} às ${timePart}`;
}

export const ManutencoesView: React.FC<ManutencoesViewProps> = ({
  vehicles,
  manutencoes,
  onCreateManutencao,
  onUpdateManutencao,
  onDeleteManutencao,
  onChangeStatus,
  readOnly = false,
  onReadOnlyBlocked,
}) => {
  const sortedVehicles = useMemo(() => {
    return [...vehicles].sort((a, b) => {
      const fa = a.fleetNumber.trim();
      const fb = b.fleetNumber.trim();
      if (fa && fb) {
        const na = Number(fa);
        const nb = Number(fb);
        if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) {
          return na - nb;
        }
        const cmp = fa.localeCompare(fb, 'pt-BR', { numeric: true });
        if (cmp !== 0) return cmp;
      }
      return a.plate.localeCompare(b.plate, 'pt-BR');
    });
  }, [vehicles]);

  const [viewMode, setViewMode] = useState<ViewMode>('home');
  const [processStep, setProcessStep] = useState<ProcessStep>(1);

  const [processFleetSearch, setProcessFleetSearch] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [tipo, setTipo] = useState<ManutencaoSolicitacaoTipo>('Corretiva');
  const [prioridade, setPrioridade] = useState<ManutencaoSolicitacaoPrioridade>('Normal');
  const [dataPrevista, setDataPrevista] = useState('');
  const [responsavel, setResponsavel] = useState('');
  const [fotos, setFotos] = useState<ManutencaoFotoItem[]>([]);

  const [photoLoading, setPhotoLoading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [pasteHighlight, setPasteHighlight] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<'Em Aberto' | ManutencaoSolicitacaoStatus>(
    'Em Aberto'
  );
  const [listSearch, setListSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<{
    dataUrl: string;
    fileName: string;
    context: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!feedback) return;
    const t = window.setTimeout(() => setFeedback(null), 5500);
    return () => window.clearTimeout(t);
  }, [feedback]);

  useEffect(() => {
    if (!pasteNotice) return;
    const t = window.setTimeout(() => setPasteNotice(null), 4500);
    return () => window.clearTimeout(t);
  }, [pasteNotice]);

  useEffect(() => {
    if (!previewPhoto) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewPhoto(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewPhoto]);

  const selectedVehicle = useMemo(
    () => sortedVehicles.find((v) => v.id === selectedVehicleId) ?? null,
    [sortedVehicles, selectedVehicleId]
  );

  const filteredProcessFleet = useMemo(() => {
    const q = processFleetSearch.trim().toLowerCase();
    if (!q) return sortedVehicles;
    return sortedVehicles.filter(
      (v) =>
        v.plate.toLowerCase().includes(q) ||
        v.fleetNumber.toLowerCase().includes(q) ||
        v.manufacturerModel.toLowerCase().includes(q) ||
        v.model.toLowerCase().includes(q) ||
        v.sector.toLowerCase().includes(q) ||
        v.category.toLowerCase().includes(q)
    );
  }, [sortedVehicles, processFleetSearch]);

  const kpis = useMemo(() => {
    const pendentes = manutencoes.filter((m) => m.status === 'Pendente').length;
    const emExecucao = manutencoes.filter((m) => m.status === 'Em Execução').length;
    const concluidas = manutencoes.filter((m) => m.status === 'Concluída').length;
    return {
      totalVeiculos: vehicles.length,
      emAberto: pendentes + emExecucao,
      pendentes,
      emExecucao,
      concluidas,
      totalSolicitacoes: manutencoes.length,
    };
  }, [vehicles.length, manutencoes]);

  const filteredManutencoes = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return [...manutencoes]
      .filter((m) => {
        if (statusFilter === 'Em Aberto') {
          if (m.status === 'Concluída') return false;
        } else if (m.status !== statusFilter) {
          return false;
        }
        if (!q) return true;
        return (
          m.plate.toLowerCase().includes(q) ||
          m.fleetNumber.toLowerCase().includes(q) ||
          m.vehicleModel.toLowerCase().includes(q) ||
          m.titulo.toLowerCase().includes(q) ||
          m.descricao.toLowerCase().includes(q) ||
          m.tipo.toLowerCase().includes(q) ||
          m.responsavel.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (statusFilter === 'Concluída') {
          return (b.completedAtIso ?? b.createdAtIso).localeCompare(
            a.completedAtIso ?? a.createdAtIso
          );
        }
        return b.createdAtIso.localeCompare(a.createdAtIso);
      });
  }, [manutencoes, statusFilter, listSearch]);

  const appendImageFiles = useCallback(
    async (files: File[], dataUrls: string[] = [], sourceLabel = 'anexada') => {
      if (readOnly) {
        onReadOnlyBlocked?.();
        return;
      }
      if (files.length === 0 && dataUrls.length === 0) return;

      const availableSlots = MAX_PHOTOS_PER_REQUEST - fotos.length;
      if (availableSlots <= 0) {
        setFormError(`Limite máximo de ${MAX_PHOTOS_PER_REQUEST} fotos por registro atingido.`);
        return;
      }

      setFormError(null);
      setPhotoLoading(true);
      try {
        const added: ManutencaoFotoItem[] = [];
        for (const file of files.slice(0, availableSlots)) {
          const item = await compressMaintenancePhotoFile(file);
          added.push(item);
        }
        const remaining = availableSlots - added.length;
        for (const dataUrl of dataUrls.slice(0, Math.max(0, remaining))) {
          const item = await compressMaintenancePhotoDataUrl(
            dataUrl,
            `foto-colada-${new Date().toLocaleTimeString('pt-BR').replace(/:/g, '-')}.jpg`
          );
          added.push(item);
        }
        if (added.length > 0) {
          setFotos((prev) => [...prev, ...added].slice(0, MAX_PHOTOS_PER_REQUEST));
          setPasteHighlight(true);
          window.setTimeout(() => setPasteHighlight(false), 900);
          setPasteNotice(
            added.length === 1
              ? `1 foto ${sourceLabel} e validada no registro.`
              : `${added.length} fotos ${sourceLabel}s e validadas no registro.`
          );
        }
      } catch (err) {
        setFormError(
          err instanceof Error
            ? err.message
            : 'Não foi possível processar a imagem selecionada ou colada.'
        );
      } finally {
        setPhotoLoading(false);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      }
    },
    [fotos.length, onReadOnlyBlocked, readOnly]
  );

  // Global paste listener while in guided registration process: captures Ctrl+V / Cmd+V images
  useEffect(() => {
    if (viewMode !== 'process') return;
    const handleWindowPaste = (e: ClipboardEvent) => {
      if (previewPhoto) return;
      const { files, dataUrls } = extractImagesFromClipboardData(e.clipboardData);
      if (files.length === 0 && dataUrls.length === 0) return;
      e.preventDefault();
      if (processStep !== 3) {
        setProcessStep(3);
      }
      void appendImageFiles(files, dataUrls, 'colada (Ctrl+V)');
    };

    window.addEventListener('paste', handleWindowPaste);
    return () => window.removeEventListener('paste', handleWindowPaste);
  }, [appendImageFiles, previewPhoto, processStep, viewMode]);

  const handlePasteAreaEvent = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const { files, dataUrls } = extractImagesFromClipboardData(e.clipboardData);
    if (files.length === 0 && dataUrls.length === 0) {
      setPasteNotice(
        'Nenhuma imagem encontrada na área de transferência. Copie uma foto ou print e pressione Ctrl+V.'
      );
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    void appendImageFiles(files, dataUrls, 'colada (Ctrl+V)');
  };

  const handleClipboardButtonClick = async () => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    setFormError(null);
    if (!navigator.clipboard || typeof navigator.clipboard.read !== 'function') {
      setPasteNotice(
        'Use Ctrl+V (ou Cmd+V no Mac) para colar a foto diretamente aqui na tela.'
      );
      return;
    }

    try {
      const items = await navigator.clipboard.read();
      const blobs: Blob[] = [];
      for (const item of items) {
        const imgType = item.types.find((t) => t.startsWith('image/'));
        if (imgType) {
          const blob = await item.getType(imgType);
          blobs.push(blob);
        }
      }
      if (blobs.length === 0) {
        setPasteNotice(
          'A área de transferência não contém nenhuma imagem copiada no momento.'
        );
        return;
      }

      const availableSlots = MAX_PHOTOS_PER_REQUEST - fotos.length;
      if (availableSlots <= 0) {
        setFormError(`Limite máximo de ${MAX_PHOTOS_PER_REQUEST} fotos por registro atingido.`);
        return;
      }

      setPhotoLoading(true);
      const added: ManutencaoFotoItem[] = [];
      for (const blob of blobs.slice(0, availableSlots)) {
        const item = await compressMaintenancePhotoBlob(
          blob,
          `foto-colada-${new Date().toLocaleTimeString('pt-BR').replace(/:/g, '-')}.jpg`
        );
        added.push(item);
      }
      if (added.length > 0) {
        setFotos((prev) => [...prev, ...added].slice(0, MAX_PHOTOS_PER_REQUEST));
        setPasteHighlight(true);
        window.setTimeout(() => setPasteHighlight(false), 900);
        setPasteNotice(
          added.length === 1
            ? '1 foto colada da área de transferência e validada.'
            : `${added.length} fotos coladas da área de transferência e validadas.`
        );
      }
    } catch {
      setPasteNotice(
        'Permissão do botão bloqueada pelo navegador. Basta pressionar Ctrl+V (ou Cmd+V) aqui nesta tela para colar a foto.'
      );
    } finally {
      setPhotoLoading(false);
    }
  };

  const resetDraft = () => {
    setEditingId(null);
    setSelectedVehicleId('');
    setTitulo('');
    setDescricao('');
    setTipo('Corretiva');
    setPrioridade('Normal');
    setDataPrevista('');
    setResponsavel('');
    setFotos([]);
    setProcessFleetSearch('');
    setFormError(null);
    setPasteNotice(null);
  };

  const handleStartProcess = () => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    resetDraft();
    setProcessStep(1);
    setViewMode('process');
  };

  const handleBackToHome = () => {
    resetDraft();
    setViewMode('home');
  };

  const handleStartEdit = (record: ManutencaoSolicitacaoRecord) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    setEditingId(record.id);
    setSelectedVehicleId(record.vehicleId);
    setTitulo(record.titulo);
    setDescricao(record.descricao);
    setTipo(record.tipo);
    setPrioridade(record.prioridade);
    setDataPrevista(record.dataPrevista);
    setResponsavel(record.responsavel);
    setFotos(record.fotos);
    setProcessFleetSearch('');
    setFormError(null);
    setPasteNotice(null);
    setProcessStep(1);
    setViewMode('process');
  };

  const validateStep = (step: ProcessStep): boolean => {
    const existingRecord = editingId
      ? manutencoes.find((m) => m.id === editingId) ?? null
      : null;

    if (step === 1) {
      if (!selectedVehicle && !existingRecord) {
        setFormError('Selecione a placa de um dos carros cadastrados antes de avançar.');
        return false;
      }
    }
    if (step === 2) {
      if (titulo.trim().length < 3) {
        setFormError('Descreva o que devemos fazer na manutenção (mínimo 3 caracteres).');
        return false;
      }
    }
    if (step === 3) {
      if (fotos.length === 0) {
        setFormError(
          'É obrigatório anexar ou colar (Ctrl+V) pelo menos 1 foto para validar e registrar a manutenção.'
        );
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

    const existingRecord = editingId
      ? manutencoes.find((m) => m.id === editingId) ?? null
      : null;

    const draft: ManutencaoSolicitacaoDraft = {
      vehicleId: selectedVehicle ? selectedVehicle.id : existingRecord!.vehicleId,
      plate: selectedVehicle ? selectedVehicle.plate : existingRecord!.plate,
      fleetNumber: selectedVehicle ? selectedVehicle.fleetNumber : existingRecord!.fleetNumber,
      vehicleModel: selectedVehicle
        ? selectedVehicle.manufacturerModel || selectedVehicle.model
        : existingRecord!.vehicleModel,
      vehicleCategory: selectedVehicle
        ? selectedVehicle.category
        : existingRecord!.vehicleCategory,
      vehicleSector: selectedVehicle ? selectedVehicle.sector : existingRecord!.vehicleSector,
      titulo: titulo.trim(),
      descricao: descricao.trim(),
      tipo,
      prioridade,
      dataPrevista,
      responsavel: responsavel.trim(),
      fotos,
      status: existingRecord ? existingRecord.status : 'Pendente',
    };

    if (editingId) {
      onUpdateManutencao(editingId, draft);
      setFeedback(`Registro de manutenção da placa ${draft.plate} atualizado e validado.`);
    } else {
      onCreateManutencao(draft);
      setFeedback(
        `Manutenção da placa ${draft.plate} validada com ${fotos.length} foto(s) e registrada!`
      );
    }
    resetDraft();
    setViewMode('home');
  };

  const handleExportCsv = () => {
    downloadCSV(
      `manutencoes_frota_${getLocalIsoDate()}.csv`,
      [
        'Placa',
        'Nº Frota',
        'Modelo',
        'Categoria',
        'Setor',
        'Manutenção a Fazer',
        'Detalhes',
        'Tipo',
        'Prioridade',
        'Data Prevista',
        'Responsável',
        'Qtd Fotos',
        'Status',
        'Registrada em',
        'Concluída em',
      ],
      filteredManutencoes.map((m) => [
        m.plate,
        m.fleetNumber || '—',
        m.vehicleModel,
        m.vehicleCategory,
        m.vehicleSector,
        m.titulo,
        m.descricao,
        m.tipo,
        m.prioridade,
        m.dataPrevista ? formatBrDate(m.dataPrevista) : 'Sem prazo',
        m.responsavel || '—',
        String(m.fotos.length),
        m.status,
        formatBrDateTime(m.createdAtIso),
        m.completedAtIso ? formatBrDateTime(m.completedAtIso) : '—',
      ])
    );
  };

  // =====================================================================
  // PROCESSO GUIADO DE REGISTRO DE MANUTENÇÃO (PASSOS 1 -> 2 -> 3)
  // =====================================================================
  if (viewMode === 'process') {
    const stepsMeta: { step: ProcessStep; label: string; desc: string }[] = [
      { step: 1, label: 'Placa / Veículo', desc: 'Escolha o carro cadastrado' },
      { step: 2, label: 'Manutenção', desc: 'O que devemos fazer' },
      { step: 3, label: 'Fotos e Registro', desc: 'Colar/anexar foto obrigatória' },
    ];

    const editingRecord = editingId
      ? manutencoes.find((m) => m.id === editingId) ?? null
      : null;
    const activePlateLabel = selectedVehicle
      ? `${selectedVehicle.plate}${selectedVehicle.fleetNumber ? ` · Frota ${selectedVehicle.fleetNumber}` : ''}`
      : editingRecord
        ? `${editingRecord.plate}${editingRecord.fleetNumber ? ` · Frota ${editingRecord.fleetNumber}` : ''}`
        : '';

    return (
      <div className="space-y-4 pb-6 w-full">
        <section className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden w-full">
          <div className="px-5 py-3.5 bg-[#F8FAFD] border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleBackToHome}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-[#012499] cursor-pointer transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar ao Início</span>
              </button>
              <h2 className="font-display text-sm sm:text-base font-extrabold text-[#012499]">
                {editingId
                  ? 'Editar Registro de Manutenção'
                  : 'Processo de Registro de Manutenção'}
              </h2>
            </div>

            <span className="text-[11px] font-bold uppercase tracking-wider text-[#2455F5] font-mono-tabular">
              Etapa {processStep} de 3
            </span>
          </div>

          {/* Stepper Indicators */}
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
            {/* PASSO 1: SELECIONAR CARRO CADASTRADO (PLACA) */}
            {processStep === 1 && (
              <div className="space-y-4">
                <div className="rounded-xl bg-[#F4F8FD] border border-blue-100 p-3.5 text-xs text-[#012499]">
                  <strong>Passo 1 de 3 — Placa do Veículo:</strong> Pesquise pela placa, nº da frota, modelo ou setor entre os{' '}
                  <strong>{sortedVehicles.length} carros cadastrados</strong>.
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    autoFocus
                    value={processFleetSearch}
                    onChange={(e) => {
                      setProcessFleetSearch(e.target.value);
                      setFormError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && processFleetSearch.trim()) {
                        e.preventDefault();
                        if (filteredProcessFleet.length >= 1) {
                          setSelectedVehicleId(filteredProcessFleet[0].id);
                          setProcessFleetSearch('');
                          setFormError(null);
                        }
                      }
                    }}
                    placeholder="Buscar por placa, nº frota, modelo ou setor..."
                    aria-label="Buscar carro cadastrado"
                    className="w-full h-11 pl-10 pr-10 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                  />
                  {processFleetSearch && (
                    <button
                      type="button"
                      onClick={() => setProcessFleetSearch('')}
                      aria-label="Limpar busca"
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Resultados da busca exibidos somente ao digitar na barra de pesquisa */}
                {processFleetSearch.trim().length > 0 && (
                  <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-white shadow-xs">
                    {filteredProcessFleet.map((vehicle) => {
                      const isSelected = selectedVehicleId === vehicle.id;
                      return (
                        <button
                          key={vehicle.id}
                          type="button"
                          onClick={() => {
                            setSelectedVehicleId(vehicle.id);
                            setProcessFleetSearch('');
                            setFormError(null);
                          }}
                          className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                            isSelected ? 'bg-[#EEF4FC]' : 'bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-bold text-[#012499] font-mono-tabular text-sm">
                                {vehicle.plate}
                              </span>
                              {vehicle.fleetNumber && (
                                <>
                                  <span className="text-slate-300" aria-hidden="true">
                                    ·
                                  </span>
                                  <span className="font-semibold text-slate-700 font-mono-tabular">
                                    Frota {vehicle.fleetNumber}
                                  </span>
                                </>
                              )}
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <span
                                className={
                                  vehicle.status === 'Ativo'
                                    ? 'text-emerald-700 font-semibold'
                                    : 'text-rose-700 font-semibold'
                                }
                              >
                                {vehicle.status}
                              </span>
                            </div>
                            <div className="text-xs text-slate-700 truncate mt-0.5">
                              {vehicle.manufacturerModel || vehicle.model} · {vehicle.category} ·{' '}
                              {vehicle.sector}
                            </div>
                          </div>

                          <span
                            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 whitespace-nowrap ${
                              isSelected
                                ? 'bg-[#0231cc] text-white'
                                : 'border border-slate-300 bg-white text-slate-700'
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5" />}
                            <span>{isSelected ? 'Selecionado' : 'Selecionar'}</span>
                          </span>
                        </button>
                      );
                    })}
                    {filteredProcessFleet.length === 0 && (
                      <div className="p-5 text-center text-xs text-slate-500">
                        Nenhuma placa encontrada para &ldquo;{processFleetSearch}&rdquo;.
                      </div>
                    )}
                  </div>
                )}

                {/* Veículo selecionado */}
                {selectedVehicle ? (
                  <div className="rounded-xl border border-[#2455F5]/40 bg-[#EEF4FC] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-[#0231cc] text-white flex items-center justify-center shrink-0">
                        <Truck className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-[#012499] font-mono-tabular text-sm">
                            {selectedVehicle.plate}
                          </span>
                          {selectedVehicle.fleetNumber && (
                            <>
                              <span className="text-slate-400" aria-hidden="true">
                                ·
                              </span>
                              <span className="font-semibold text-slate-700 font-mono-tabular">
                                Frota {selectedVehicle.fleetNumber}
                              </span>
                            </>
                          )}
                          <span className="text-slate-400" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-emerald-700 font-semibold">Selecionado</span>
                        </div>
                        <div className="text-xs text-slate-700 truncate mt-0.5">
                          {selectedVehicle.manufacturerModel || selectedVehicle.model} ·{' '}
                          {selectedVehicle.category} · {selectedVehicle.sector}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedVehicleId('')}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer shrink-0"
                    >
                      Trocar placa
                    </button>
                  </div>
                ) : (
                  sortedVehicles.length === 0 && (
                    <div className="rounded-xl border border-slate-200 p-6 text-center">
                      <Truck className="w-7 h-7 text-slate-300 mx-auto mb-1.5" />
                      <p className="text-xs font-semibold text-slate-700">
                        Nenhum carro cadastrado encontrado no momento.
                      </p>
                    </div>
                  )
                )}
              </div>
            )}

            {/* PASSO 2: O QUE DEVEMOS FAZER NA MANUTENÇÃO */}
            {processStep === 2 && (
              <div className="space-y-4">
                <div className="rounded-xl bg-[#F4F8FD] border border-blue-100 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#012499]">
                  <div>
                    <strong>Passo 2 de 3 — Manutenção a Fazer:</strong> Descreva o serviço necessário para o veículo selecionado.
                  </div>
                  {activePlateLabel && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-blue-200 font-bold font-mono-tabular text-[#012499]">
                      <Truck className="w-3.5 h-3.5 text-[#0231cc]" />
                      <span>{activePlateLabel}</span>
                    </span>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="mnt-proc-titulo"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    O que devemos fazer na manutenção <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="mnt-proc-titulo"
                    type="text"
                    autoFocus
                    value={titulo}
                    onChange={(e) => {
                      setTitulo(e.target.value);
                      setFormError(null);
                    }}
                    placeholder="Ex.: Trocar lona de freio traseiro, reparar vazamento de óleo, lanterna direita..."
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label
                      htmlFor="mnt-proc-tipo"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Tipo
                    </label>
                    <select
                      id="mnt-proc-tipo"
                      value={tipo}
                      onChange={(e) => setTipo(e.target.value as ManutencaoSolicitacaoTipo)}
                      className="w-full h-10 px-2.5 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                    >
                      {MANUTENCAO_TIPOS.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="mnt-proc-prioridade"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Prioridade
                    </label>
                    <select
                      id="mnt-proc-prioridade"
                      value={prioridade}
                      onChange={(e) =>
                        setPrioridade(e.target.value as ManutencaoSolicitacaoPrioridade)
                      }
                      className="w-full h-10 px-2.5 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                    >
                      {MANUTENCAO_PRIORIDADES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="mnt-proc-data"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Previsão (opcional)
                    </label>
                    <input
                      id="mnt-proc-data"
                      type="date"
                      value={dataPrevista}
                      onChange={(e) => setDataPrevista(e.target.value)}
                      className="w-full h-10 px-2.5 rounded-xl border border-slate-300 bg-white text-xs font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="mnt-proc-resp"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Responsável (opcional)
                    </label>
                    <input
                      id="mnt-proc-resp"
                      type="text"
                      value={responsavel}
                      onChange={(e) => setResponsavel(e.target.value)}
                      placeholder="Ex.: Oficina / João"
                      className="w-full h-10 px-2.5 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="mnt-proc-desc"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Observações / Detalhes (opcional)
                  </label>
                  <textarea
                    id="mnt-proc-desc"
                    rows={3}
                    value={descricao}
                    onChange={(e) => setDescricao(e.target.value)}
                    placeholder="Informe detalhes do defeito, peça envolvida ou urgência na operação..."
                    className="w-full p-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                  />
                </div>
              </div>
            )}

            {/* PASSO 3: FOTOS OBRIGATÓRIAS (COLAR FOTO CTRL+V) E REGISTRAR */}
            {processStep === 3 && (
              <div className="space-y-4">
                <div className="rounded-xl bg-[#F4F8FD] border border-blue-100 p-3.5 text-xs text-[#012499]">
                  <strong>Passo 3 de 3 — Foto de Validação:</strong> Cole (<kbd className="px-1.5 py-0.5 rounded bg-white border border-blue-200 font-mono-tabular text-[11px]">Ctrl+V</kbd>) ou anexe pelo menos 1 foto para validar e registrar a manutenção.
                </div>

                {/* Summary of Plate + Maintenance */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-[#012499] font-mono-tabular">
                      {activePlateLabel}
                      {selectedVehicle ? ` · ${selectedVehicle.manufacturerModel || selectedVehicle.model}` : ''}
                    </div>
                    <div className="text-sm font-bold text-slate-900 mt-0.5">{titulo}</div>
                    {descricao && (
                      <div className="text-xs text-slate-600 mt-0.5">{descricao}</div>
                    )}
                  </div>
                  <div className="text-xs text-slate-600 font-mono-tabular shrink-0">
                    {tipo} · Prioridade {prioridade}
                  </div>
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="text-xs font-semibold text-slate-700">
                      Fotos de validação <span className="text-rose-600">*</span>
                      <span className="ml-1.5 font-normal text-slate-500">
                        (mínimo 1 foto · máx. {MAX_PHOTOS_PER_REQUEST})
                      </span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                        fotos.length > 0 ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {fotos.length > 0 ? (
                        <>
                          <ShieldCheck className="w-4 h-4 shrink-0" />
                          <span>Validada com {fotos.length} foto(s)</span>
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          <span>Obrigatório pelo menos 1 foto</span>
                        </>
                      )}
                    </span>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => {
                      const list = e.target.files ? Array.from(e.target.files) : [];
                      void appendImageFiles(list, [], 'anexada');
                    }}
                    className="hidden"
                    disabled={readOnly || photoLoading}
                  />

                  <div
                    tabIndex={0}
                    onPaste={handlePasteAreaEvent}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragActive(false);
                      const dropped = e.dataTransfer.files
                        ? Array.from(e.dataTransfer.files).filter(
                            (f) => !f.type || f.type.startsWith('image/')
                          )
                        : [];
                      void appendImageFiles(dropped, [], 'anexada');
                    }}
                    aria-label="Área para colar foto com Ctrl+V, arrastar ou selecionar arquivo"
                    className={`rounded-xl border-2 border-dashed p-5 transition-colors focus:outline-none focus:ring-2 focus:ring-[#2455F5]/40 ${
                      pasteHighlight
                        ? 'border-emerald-500 bg-emerald-50/70'
                        : dragActive
                          ? 'border-[#2455F5] bg-[#EEF4FC]'
                          : fotos.length === 0
                            ? 'border-slate-300 bg-slate-50/70 hover:border-[#2455F5]'
                            : 'border-emerald-300 bg-emerald-50/30 hover:border-[#2455F5]'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-lg bg-[#EEF4FC] border border-[#CFE0F5] text-[#0231cc] flex items-center justify-center shrink-0">
                          {photoLoading ? (
                            <Loader2 className="w-5 h-5 animate-spin" />
                          ) : (
                            <ClipboardPaste className="w-5 h-5" />
                          )}
                        </div>
                        <div>
                          <div className="text-xs font-bold text-[#012499]">
                            {photoLoading
                              ? 'Processando foto...'
                              : 'Cole a foto aqui (Ctrl+V), arraste ou selecione do dispositivo'}
                          </div>
                          <p className="text-[11px] text-slate-600 mt-0.5">
                            Copie a foto ou tire um print e pressione <strong>Ctrl+V</strong> em qualquer lugar desta etapa ou clique no botão <strong>Colar foto</strong>.
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleClipboardButtonClick()}
                          disabled={readOnly || photoLoading || fotos.length >= MAX_PHOTOS_PER_REQUEST}
                          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
                        >
                          <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                          <span>Colar foto</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={readOnly || photoLoading || fotos.length >= MAX_PHOTOS_PER_REQUEST}
                          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#012499] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
                        >
                          <Camera className="w-3.5 h-3.5 shrink-0" />
                          <span>Escolher arquivo</span>
                        </button>
                      </div>
                    </div>

                    {pasteNotice && (
                      <p className="mt-2.5 text-xs font-semibold text-[#0231cc]">{pasteNotice}</p>
                    )}

                    {fotos.length > 0 && (
                      <div className="mt-4 pt-3 border-t border-slate-200/80 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {fotos.map((foto, idx) => (
                          <div
                            key={foto.id}
                            className="group relative rounded-lg border border-slate-200 bg-white overflow-hidden"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewPhoto({
                                  dataUrl: foto.dataUrl,
                                  fileName: foto.fileName,
                                  context: activePlateLabel
                                    ? `${activePlateLabel} · Foto ${idx + 1}`
                                    : `Foto ${idx + 1}`,
                                })
                              }
                              className="block w-full h-28 overflow-hidden cursor-pointer bg-slate-100"
                              title="Ampliar foto"
                            >
                              <img
                                src={foto.dataUrl}
                                alt={foto.fileName || `Foto de manutenção ${idx + 1}`}
                                className="w-full h-full object-cover"
                              />
                            </button>
                            <div className="px-2 py-1.5 flex items-center justify-between gap-1 text-[11px] bg-white">
                              <span className="truncate text-slate-600 font-medium">
                                Foto {idx + 1}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setFotos((prev) => prev.filter((item) => item.id !== foto.id))
                                }
                                aria-label={`Remover foto ${idx + 1}`}
                                className="p-1 rounded text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            {/* Wizard Footer Navigation */}
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              {processStep > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    setFormError(null);
                    setProcessStep((prev) => (prev > 1 ? ((prev - 1) as ProcessStep) : prev));
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Voltar</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleBackToHome}
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer whitespace-nowrap"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancelar</span>
                </button>
              )}

              {processStep < 3 ? (
                <button
                  type="button"
                  onClick={handleNextStep}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 min-h-[40px] rounded-xl bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#2455F5] hover:brightness-110 text-white text-sm font-semibold shadow-sm cursor-pointer whitespace-nowrap"
                >
                  <span>
                    {processStep === 1 ? 'Avançar: Manutenção' : 'Avançar: Foto Obrigatória'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={readOnly || photoLoading}
                  className={`inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-xl text-sm font-semibold transition-all cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                    fotos.length > 0
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                      : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {editingId ? 'Salvar Alterações' : 'Validar e Registrar Manutenção'}
                  </span>
                </button>
              )}
            </div>
          </form>
        </section>

        {previewPhoto && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Visualização da foto de manutenção"
            className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-[2px] flex items-center justify-center p-4"
            onClick={() => setPreviewPhoto(null)}
          >
            <div
              className="bg-white rounded-xl border border-slate-200 max-w-3xl w-full overflow-hidden shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#012499] truncate">
                    {previewPhoto.context}
                  </div>
                  <div className="text-xs text-slate-500 truncate">{previewPhoto.fileName}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewPhoto(null)}
                  aria-label="Fechar foto"
                  className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="bg-slate-950 flex items-center justify-center max-h-[75vh] overflow-auto p-3">
                <img
                  src={previewPhoto.dataUrl}
                  alt={previewPhoto.context}
                  className="max-w-full max-h-[68vh] object-contain rounded-lg"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =====================================================================
  // TELA INICIAL DE MANUTENÇÕES (BOTÃO DE INÍCIO + PLACAS + REGISTRADAS)
  // =====================================================================
  return (
    <div className="space-y-4 pb-6">
      {/* Start Hero Card + KPIs */}
      <section className="bg-white rounded-xl border border-slate-200 px-5 py-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0231cc]">
              <Wrench className="w-4 h-4 shrink-0" />
              <span>INÍCIO · REGISTRO DE MANUTENÇÕES</span>
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#012499] mt-0.5">
              Controle de Manutenções com Placas e Fotos
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 max-w-2xl">
              Clique em <strong>Iniciar Registro de Manutenção</strong> para escolher a placa do carro, informar o serviço necessário e validar com foto obrigatória (<kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-[11px] font-mono-tabular">Ctrl+V</kbd>).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!readOnly && (
              <button
                type="button"
                onClick={() => handleStartProcess()}
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#2455F5] hover:brightness-110 text-white text-sm font-bold shadow-sm transition-all cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                <span>Iniciar Registro de Manutenção</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
            <div className="text-[11px] text-slate-500">Carros cadastrados</div>
            <div className="text-base font-bold text-[#012499] font-mono-tabular">
              {kpis.totalVeiculos}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setStatusFilter('Pendente')}
            className="text-left rounded-lg border border-amber-200 bg-amber-50/70 hover:bg-amber-100/70 px-3 py-2 transition-colors cursor-pointer"
          >
            <div className="text-[11px] text-amber-800">Pendentes</div>
            <div className="text-base font-bold text-amber-900 font-mono-tabular">
              {kpis.pendentes}
            </div>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('Em Execução')}
            className="text-left rounded-lg border border-blue-200 bg-blue-50/70 hover:bg-blue-100/70 px-3 py-2 transition-colors cursor-pointer"
          >
            <div className="text-[11px] text-[#0231cc]">Em Execução</div>
            <div className="text-base font-bold text-[#012499] font-mono-tabular">
              {kpis.emExecucao}
            </div>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('Concluída')}
            className="text-left rounded-lg border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/70 px-3 py-2 transition-colors cursor-pointer"
          >
            <div className="text-[11px] text-emerald-800">Concluídas</div>
            <div className="text-base font-bold text-emerald-900 font-mono-tabular">
              {kpis.concluidas}
            </div>
          </button>
        </div>
      </section>

      {feedback && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 flex items-center justify-between gap-3 text-xs font-semibold text-emerald-900"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedback}</span>
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {statusFilter !== 'Concluída' && kpis.concluidas > 0 && feedback.includes('Concluídas') && (
              <button
                type="button"
                onClick={() => setStatusFilter('Concluída')}
                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
              >
                Ver Concluídas
              </button>
            )}
            {statusFilter === 'Concluída' && kpis.emAberto > 0 && feedback.includes('Em Aberto') && (
              <button
                type="button"
                onClick={() => setStatusFilter('Em Aberto')}
                className="px-2.5 py-1 rounded-lg bg-[#0231cc] hover:bg-[#012499] text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
              >
                Ver Em Aberto
              </button>
            )}
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Fechar aviso"
              className="p-1 rounded-md text-emerald-700 hover:bg-emerald-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Manutenções Registradas com Placas e Fotos */}
      <section
        aria-labelledby="lista-manutencoes-heading"
        className="bg-white rounded-xl border border-slate-200 overflow-hidden"
      >
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3
                id="lista-manutencoes-heading"
                className="font-display text-base font-bold text-[#012499]"
              >
                {statusFilter === 'Concluída'
                  ? 'Manutenções Concluídas'
                  : 'Manutenções Registradas'}
              </h3>
              <p className="text-xs text-slate-500 font-mono-tabular">
                {filteredManutencoes.length} nesta aba · {kpis.emAberto} em aberto · {kpis.concluidas} concluída(s)
              </p>
            </div>

              {filteredManutencoes.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Exportar CSV</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: 'Em Aberto', label: `Em Aberto (${kpis.emAberto})` },
                    { id: 'Pendente', label: `Pendentes (${kpis.pendentes})` },
                    { id: 'Em Execução', label: `Em Execução (${kpis.emExecucao})` },
                    { id: 'Concluída', label: `Concluídas (${kpis.concluidas})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      statusFilter === tab.id
                        ? tab.id === 'Concluída'
                          ? 'bg-emerald-600 text-white shadow-2xs'
                          : 'bg-white text-[#012499] shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={listSearch}
                  onChange={(e) => setListSearch(e.target.value)}
                  placeholder="Filtrar placa ou serviço..."
                  aria-label="Filtrar manutenções registradas"
                  className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                />
              </div>
            </div>
          </div>

          {filteredManutencoes.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <Wrench className="w-9 h-9 text-slate-300 mx-auto" />
              <div>
                <p className="text-sm font-semibold text-slate-700">
                  {manutencoes.length === 0
                    ? 'Nenhuma manutenção registrada ainda'
                    : statusFilter === 'Em Aberto' && !listSearch.trim()
                      ? 'Nenhuma manutenção em aberto no momento'
                      : statusFilter === 'Concluída' && !listSearch.trim()
                        ? 'Nenhuma manutenção concluída ainda'
                        : 'Nenhuma manutenção encontrada com os filtros atuais'}
                </p>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  {statusFilter === 'Em Aberto' && kpis.concluidas > 0 && !listSearch.trim()
                    ? `Você possui ${kpis.concluidas} manutenção(ões) concluída(s) na aba Concluídas, onde é possível reabrir se precisar.`
                    : 'Clique em Iniciar Registro de Manutenção para escolher a placa do carro, informar o serviço e colar ou anexar a foto obrigatória.'}
                </p>
              </div>
              {statusFilter === 'Em Aberto' && kpis.concluidas > 0 && !listSearch.trim() ? (
                <button
                  type="button"
                  onClick={() => setStatusFilter('Concluída')}
                  className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Ver Concluídas ({kpis.concluidas})</span>
                </button>
              ) : (
                !readOnly &&
                manutencoes.length === 0 && (
                  <button
                    type="button"
                    onClick={() => handleStartProcess()}
                    className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Iniciar Registro de Manutenção</span>
                  </button>
                )
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {filteredManutencoes.map((item) => {
                const isConfirmDelete = confirmDeleteId === item.id;
                return (
                  <article
                    key={item.id}
                    className="p-4 sm:px-5 hover:bg-slate-50/50 transition-colors space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-[#012499] font-mono-tabular text-sm">
                            {item.plate}
                          </span>
                          {item.fleetNumber && (
                            <>
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <span className="font-semibold text-slate-700 font-mono-tabular">
                                Frota {item.fleetNumber}
                              </span>
                            </>
                          )}
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-slate-700">{item.vehicleModel}</span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                              STATUS_BADGE_STYLE[item.status]
                            }`}
                          >
                            {item.status}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {item.fotos.length} foto{item.fotos.length > 1 ? 's' : ''}
                            </span>
                          </span>
                        </div>

                        <h4 className="text-sm font-bold text-slate-900">{item.titulo}</h4>
                        {item.descricao && (
                          <p className="text-xs text-slate-600 whitespace-pre-line">
                            {item.descricao}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono-tabular">
                          <span>{item.tipo}</span>
                          <span aria-hidden="true">·</span>
                          <span className={PRIORITY_STYLE[item.prioridade]}>
                            Prioridade {item.prioridade}
                          </span>
                          {item.dataPrevista && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Previsão: {formatBrDate(item.dataPrevista)}</span>
                            </>
                          )}
                          {item.responsavel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Resp.: {item.responsavel}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>Registrada em {formatBrDateTime(item.createdAtIso)}</span>
                          {item.completedAtIso && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-700 font-semibold">
                                Concluída em {formatBrDateTime(item.completedAtIso)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Row Actions */}
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {item.status === 'Pendente' && (
                          <button
                            type="button"
                            onClick={() => {
                              if (readOnly) {
                                onReadOnlyBlocked?.();
                                return;
                              }
                              onChangeStatus(item.id, 'Em Execução');
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[#0231cc] text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            <PlayCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>Executar</span>
                          </button>
                        )}

                        {item.status !== 'Concluída' ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (readOnly) {
                                onReadOnlyBlocked?.();
                                return;
                              }
                              onChangeStatus(item.id, 'Concluída');
                              setFeedback(
                                `Manutenção da placa ${item.plate} movida para Concluídas.`
                              );
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Concluir</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (readOnly) {
                                onReadOnlyBlocked?.();
                                return;
                              }
                              onChangeStatus(item.id, 'Pendente');
                              setFeedback(
                                `Manutenção da placa ${item.plate} reaberta e movida de volta para Em Aberto.`
                              );
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                            <span>Reabrir</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleStartEdit(item)}
                          disabled={readOnly}
                          title="Editar registro"
                          aria-label={`Editar manutenção ${item.plate}`}
                          className="p-2 min-h-[34px] min-w-[34px] rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer disabled:opacity-50"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        {isConfirmDelete ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                if (readOnly) {
                                  onReadOnlyBlocked?.();
                                  return;
                                }
                                onDeleteManutencao(item.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1.5 min-h-[34px] rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-600 cursor-pointer"
                            >
                              Não
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            disabled={readOnly}
                            title="Excluir registro"
                            aria-label={`Excluir manutenção ${item.plate}`}
                            className="p-2 min-h-[34px] min-w-[34px] rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Photos Strip */}
                    {item.fotos.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {item.fotos.map((foto, idx) => (
                          <button
                            key={foto.id}
                            type="button"
                            onClick={() =>
                              setPreviewPhoto({
                                dataUrl: foto.dataUrl,
                                fileName: foto.fileName,
                                context: `${item.plate} — ${item.titulo} (Foto ${idx + 1})`,
                              })
                            }
                            className="group relative w-24 h-16 rounded-lg border border-slate-200 overflow-hidden bg-slate-100 cursor-pointer shrink-0"
                            title="Clique para ampliar foto"
                          >
                            <img
                              src={foto.dataUrl}
                              alt={`${item.plate} foto ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/35 flex items-center justify-center transition-colors">
                              <Eye className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
      </section>

      {/* Lightbox Photo Preview Modal */}
      {previewPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Visualização da foto de manutenção"
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 max-w-3xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#012499] truncate">
                  {previewPhoto.context}
                </div>
                <div className="text-xs text-slate-500 truncate">{previewPhoto.fileName}</div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                aria-label="Fechar foto"
                className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-slate-950 flex items-center justify-center max-h-[75vh] overflow-auto p-3">
              <img
                src={previewPhoto.dataUrl}
                alt={previewPhoto.context}
                className="max-w-full max-h-[68vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
