import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Boxes,
  Camera,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Download,
  Edit3,
  Eye,
  FileText,
  FolderOpen,
  ImagePlus,
  Layers,
  LayoutGrid,
  List,
  Loader2,
  MapPin,
  Minus,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  VideoOff,
  X,
} from 'lucide-react';
import {
  InventarioCategoria,
  InventarioItemDraft,
  InventarioItemRecord,
  InventarioUnidade,
} from '../types/fleet';
import {
  INVENTARIO_CATEGORIAS,
  INVENTARIO_UNIDADES,
} from '../services/inventarioStorage';
import {
  compressMaintenancePhotoBlob,
  compressMaintenancePhotoDataUrl,
  compressMaintenancePhotoFile,
  extractImagesFromClipboardData,
} from '../services/manutencoesStorage';
import { downloadCSV } from '../utils/formatters';
import {
  generateInventarioPdf,
  InventarioPdfItem,
  InventarioPdfReportConfig,
} from '../utils/inventarioPdf';

interface InventarioViewProps {
  items: InventarioItemRecord[];
  onCreateItem: (draft: InventarioItemDraft) => void;
  onUpdateItem: (id: string, draft: InventarioItemDraft) => void;
  onDeleteItem: (id: string) => void;
  onAdjustQuantidade: (id: string, nextQuantidade: number) => void;
  readOnly?: boolean;
  onReadOnlyBlocked?: () => void;
}

type InventarioTab = 'fluxo' | 'estoque';
type FlowStep = 1 | 2 | 3;
type StockStatusFilter = 'Todos' | 'Disponível' | 'Estoque Baixo' | 'Zerado';

const EMPTY_DRAFT: InventarioItemDraft = {
  fotoDataUrl: '',
  fotoFileName: '',
  descricao: '',
  categoria: 'Peças Mecânicas',
  codigo: '',
  localizacao: '',
  quantidade: 1,
  unidade: 'un',
  estoqueMinimo: 0,
  observacoes: '',
};

function getStockStatus(item: Pick<InventarioItemRecord, 'quantidade' | 'estoqueMinimo'>): {
  label: 'Zerado' | 'Estoque Baixo' | 'Disponível';
  textClass: string;
} {
  if (item.quantidade <= 0) {
    return { label: 'Zerado', textClass: 'text-rose-700' };
  }
  if (item.estoqueMinimo > 0 && item.quantidade <= item.estoqueMinimo) {
    return { label: 'Estoque Baixo', textClass: 'text-amber-700' };
  }
  return { label: 'Disponível', textClass: 'text-emerald-700' };
}

function formatBrDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.toLocaleDateString('pt-BR')} · ${d.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

export const InventarioView: React.FC<InventarioViewProps> = ({
  items,
  onCreateItem,
  onUpdateItem,
  onDeleteItem,
  onAdjustQuantidade,
  readOnly = false,
  onReadOnlyBlocked,
}) => {
  const [activeTab, setActiveTab] = useState<InventarioTab>(
    items.length > 0 ? 'fluxo' : 'fluxo'
  );
  const [flowStep, setFlowStep] = useState<FlowStep>(1);
  const [draft, setDraft] = useState<InventarioItemDraft>(EMPTY_DRAFT);
  const [flowError, setFlowError] = useState<string | null>(null);
  const [flowSuccessMsg, setFlowSuccessMsg] = useState<string | null>(null);
  const [processingPhoto, setProcessingPhoto] = useState(false);

  // Live Camera state (Step 1)
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  // Stock tab state
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'Todas' | InventarioCategoria>('Todas');
  const [statusFilter, setStatusFilter] = useState<StockStatusFilter>('Todos');
  const [groupByCategory, setGroupByCategory] = useState(true);
  const [viewLayout, setViewLayout] = useState<'grid' | 'table'>('grid');

  // Modals & Inline Edit (Stock tab)
  const [quickEditMode, setQuickEditMode] = useState(false);
  const [inlineDrafts, setInlineDrafts] = useState<
    Record<string, { descricao: string; codigo: string; localizacao: string; observacoes: string }>
  >({});
  const [lightboxItem, setLightboxItem] = useState<InventarioItemRecord | null>(null);
  const [editingItem, setEditingItem] = useState<InventarioItemRecord | null>(null);
  const [editDraft, setEditDraft] = useState<InventarioItemDraft>(EMPTY_DRAFT);
  const [editError, setEditError] = useState<string | null>(null);
  const [editProcessingPhoto, setEditProcessingPhoto] = useState(false);
  const editFileInputRef = useRef<HTMLInputElement | null>(null);
  const editCameraInputRef = useRef<HTMLInputElement | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InventarioItemRecord | null>(null);

  // Levantamento em PDF Modal state
  interface EditablePdfRow extends InventarioPdfItem {
    included: boolean;
    dirty: boolean;
  }
  const DEFAULT_PDF_RESUMO_INICIAL = [
    'Sensor 3',
    'Suporte 6',
    'Central 3',
    'Câmera com visão aos motoristas 3',
    'Câmera separada 3',
    'Conjunto de câmera 9',
  ].join('\n');
  const BOX_SUMMARIES_STORAGE_KEY = 'pb_inventario_box_summaries_v1';
  const BOX_TITLES_STORAGE_KEY = 'pb_inventario_box_titles_v1';
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfScope, setPdfScope] = useState<'filtered' | 'all'>('filtered');
  const [pdfResumoMode, setPdfResumoMode] = useState<'por_caixa' | 'custom'>('por_caixa');
  const [boxSummariesMap, setBoxSummariesMap] = useState<Record<string, string>>(() => {
    try {
      const raw = window.localStorage.getItem('pb_inventario_box_summaries_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed as Record<string, string>;
      }
    } catch {
      // ignore storage errors
    }
    return {};
  });
  const [boxTitlesMap, setBoxTitlesMap] = useState<Record<string, string>>(() => {
    try {
      const raw = window.localStorage.getItem('pb_inventario_box_titles_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed as Record<string, string>;
      }
    } catch {
      // ignore storage errors
    }
    return {};
  });
  const [pdfConfig, setPdfConfig] = useState<InventarioPdfReportConfig>({
    titulo: 'Levantamento de Estoque e Inventário',
    responsavel: '',
    unidadeFilial: 'Frota Pau Brasil — Oficina',
    dataLevantamento: new Date().toISOString().slice(0, 10),
    observacoesGerais: '',
    resumoTitulo: 'RESUMO POR CAIXA:',
    resumoInicial: DEFAULT_PDF_RESUMO_INICIAL,
    incluirFotos: true,
    agruparPorCategoria: true,
  });
  const [pdfRows, setPdfRows] = useState<EditablePdfRow[]>([]);
  const [pdfGenerating, setPdfGenerating] = useState(false);
  const [pdfFeedback, setPdfFeedback] = useState<string | null>(null);

  const updateBoxSummaryText = (boxKey: string, text: string) => {
    setBoxSummariesMap((prev) => {
      const next = { ...prev, [boxKey]: text };
      try {
        window.localStorage.setItem(BOX_SUMMARIES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const updateBoxTitle = (boxKey: string, title: string) => {
    setBoxTitlesMap((prev) => {
      const next = { ...prev, [boxKey]: title };
      try {
        window.localStorage.setItem(BOX_TITLES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const detectedBoxGroups = useMemo(() => {
    const groups = new Map<
      string,
      { key: string; totalItens: number; totalUnidades: number; autoDetails: string[] }
    >();

    for (const r of pdfRows) {
      if (!r.included) continue;
      const desc = r.descricao.trim();
      const loc = r.localizacao.trim();
      const caixaMatch = /\bcaixa\s*(\d+)\b/i.exec(desc) || /\bcaixa\s*(\d+)\b/i.exec(loc);
      const boxName = caixaMatch
        ? `Caixa ${Number(caixaMatch[1])}`
        : loc || desc || 'Itens Gerais';

      const existing = groups.get(boxName) ?? {
        key: boxName,
        totalItens: 0,
        totalUnidades: 0,
        autoDetails: [],
      };
      existing.totalItens += 1;
      existing.totalUnidades += Number(r.quantidade) || 0;

      const obs = r.observacoes.trim();
      const isGenericBoxName = /^caixa\s*\d+$/i.test(desc);
      if (obs) {
        existing.autoDetails.push(obs);
      } else if (!isGenericBoxName && desc && desc.toLowerCase() !== boxName.toLowerCase()) {
        existing.autoDetails.push(desc);
      }

      groups.set(boxName, existing);
    }

    return Array.from(groups.values())
      .sort((a, b) => a.key.localeCompare(b.key, 'pt-BR', { numeric: true }))
      .map((g) => ({
        key: g.key,
        nome: boxTitlesMap[g.key] !== undefined ? boxTitlesMap[g.key] : g.key,
        totalItens: g.totalItens,
        totalUnidades: g.totalUnidades,
        autoResumo: g.autoDetails.join(' · '),
        resumo:
          boxSummariesMap[g.key] !== undefined
            ? boxSummariesMap[g.key]
            : g.autoDetails.join('\n'),
      }));
  }, [pdfRows, boxSummariesMap, boxTitlesMap]);

  const activeResumoLines = useMemo(() => {
    if (pdfResumoMode === 'por_caixa') return [];
    return (pdfConfig.resumoInicial ?? '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
  }, [pdfResumoMode, pdfConfig.resumoInicial]);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, [stopCameraStream]);

  useEffect(() => {
    if (activeTab !== 'fluxo' || flowStep !== 1) {
      stopCameraStream();
    }
  }, [activeTab, flowStep, stopCameraStream]);

  const startLiveCamera = async (facing: 'environment' | 'user' = cameraFacing) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    setCameraError(null);
    setFlowError(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraError(
        'Câmera ao vivo indisponível neste navegador. Use "Câmera do Aparelho" ou "Escolher Foto".'
      );
      return;
    }

    stopCameraStream();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {
            // Autoplay fallback handled by playsInline
          });
        }
      }, 40);
    } catch {
      setCameraError(
        'Não foi possível acessar a câmera. Verifique a permissão ou use "Câmera do Aparelho" / "Escolher Foto".'
      );
      stopCameraStream();
    }
  };

  const captureFromLiveCamera = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Aguarde a imagem da câmera estabilizar antes de capturar.');
      return;
    }
    setProcessingPhoto(true);
    setFlowError(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Falha ao capturar quadro da câmera.');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const rawDataUrl = canvas.toDataURL('image/jpeg', 0.9);
      const compressed = await compressMaintenancePhotoDataUrl(
        rawDataUrl,
        `inventario-${new Date().toISOString().slice(0, 10)}.jpg`
      );
      setDraft((prev) => ({
        ...prev,
        fotoDataUrl: compressed.dataUrl,
        fotoFileName: compressed.fileName,
      }));
      stopCameraStream();
      setFlowSuccessMsg(null);
    } catch (err) {
      setFlowError(
        err instanceof Error ? err.message : 'Não foi possível capturar a foto.'
      );
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handlePhotoFile = async (file: File, target: 'flow' | 'edit') => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    if (target === 'flow') {
      setProcessingPhoto(true);
      setFlowError(null);
      setFlowSuccessMsg(null);
    } else {
      setEditProcessingPhoto(true);
      setEditError(null);
    }

    try {
      const item = await compressMaintenancePhotoFile(file, 'inventario.jpg');
      if (target === 'flow') {
        setDraft((prev) => ({
          ...prev,
          fotoDataUrl: item.dataUrl,
          fotoFileName: item.fileName,
        }));
        stopCameraStream();
      } else {
        setEditDraft((prev) => ({
          ...prev,
          fotoDataUrl: item.dataUrl,
          fotoFileName: item.fileName,
        }));
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Não foi possível processar esta foto.';
      if (target === 'flow') setFlowError(msg);
      else setEditError(msg);
    } finally {
      if (target === 'flow') setProcessingPhoto(false);
      else setEditProcessingPhoto(false);
    }
  };

  const handlePastePhoto = async (
    e: React.ClipboardEvent<HTMLElement>,
    target: 'flow' | 'edit'
  ) => {
    const { files, dataUrls } = extractImagesFromClipboardData(e.clipboardData);
    if (files.length === 0 && dataUrls.length === 0) return;
    e.preventDefault();
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }

    if (target === 'flow') {
      setProcessingPhoto(true);
      setFlowError(null);
      setFlowSuccessMsg(null);
    } else {
      setEditProcessingPhoto(true);
      setEditError(null);
    }

    try {
      const item =
        files.length > 0
          ? await compressMaintenancePhotoBlob(files[0], 'foto-inventario.jpg')
          : await compressMaintenancePhotoDataUrl(dataUrls[0], 'foto-inventario.jpg');
      if (target === 'flow') {
        setDraft((prev) => ({
          ...prev,
          fotoDataUrl: item.dataUrl,
          fotoFileName: item.fileName,
        }));
        stopCameraStream();
      } else {
        setEditDraft((prev) => ({
          ...prev,
          fotoDataUrl: item.dataUrl,
          fotoFileName: item.fileName,
        }));
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Não foi possível colar a imagem.';
      if (target === 'flow') setFlowError(msg);
      else setEditError(msg);
    } finally {
      if (target === 'flow') setProcessingPhoto(false);
      else setEditProcessingPhoto(false);
    }
  };

  const goToStep = (targetStep: FlowStep) => {
    setFlowError(null);
    if (targetStep === 2 && !draft.fotoDataUrl) {
      setFlowError('Passo 1 obrigatório: tire ou envie uma foto do item antes de avançar.');
      return;
    }
    if (targetStep === 3) {
      if (!draft.fotoDataUrl) {
        setFlowError('Passo 1 obrigatório: tire ou envie uma foto do item.');
        setFlowStep(1);
        return;
      }
      if (!draft.descricao.trim()) {
        setFlowError('Passo 2 obrigatório: registre a descrição do item antes de avançar.');
        return;
      }
    }
    setFlowStep(targetStep);
  };

  const handleSubmitFlow = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    if (!draft.fotoDataUrl) {
      setFlowError('Tire ou anexe a foto do item no Passo 1.');
      setFlowStep(1);
      return;
    }
    if (!draft.descricao.trim()) {
      setFlowError('Informe a descrição do item no Passo 2.');
      setFlowStep(2);
      return;
    }
    const cleanQty = Math.max(0, Math.round(Number(draft.quantidade) || 0));
    const finalDraft: InventarioItemDraft = {
      ...draft,
      descricao: draft.descricao.trim(),
      codigo: draft.codigo.trim().toUpperCase(),
      localizacao: draft.localizacao.trim(),
      observacoes: draft.observacoes.trim(),
      quantidade: cleanQty,
      estoqueMinimo: Math.max(0, Math.round(Number(draft.estoqueMinimo) || 0)),
    };

    onCreateItem(finalDraft);
    setFlowError(null);
    setFlowSuccessMsg(
      `"${finalDraft.descricao}" salvo no estoque com ${finalDraft.quantidade} ${finalDraft.unidade}.`
    );
    setDraft(EMPTY_DRAFT);
    setFlowStep(1);
  };

  // Stock stats & filtering
  const stockStats = useMemo(() => {
    const totalItems = items.length;
    const totalUnits = items.reduce((sum, item) => sum + item.quantidade, 0);
    const lowStock = items.filter(
      (item) =>
        item.quantidade > 0 &&
        item.estoqueMinimo > 0 &&
        item.quantidade <= item.estoqueMinimo
    ).length;
    const zeroStock = items.filter((item) => item.quantidade <= 0).length;
    const activeCategories = new Set(items.map((item) => item.categoria)).size;
    return { totalItems, totalUnits, lowStock, zeroStock, activeCategories };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== 'Todas' && item.categoria !== categoryFilter) return false;
      const st = getStockStatus(item).label;
      if (statusFilter !== 'Todos' && st !== statusFilter) return false;
      if (!q) return true;
      return (
        item.descricao.toLowerCase().includes(q) ||
        item.codigo.toLowerCase().includes(q) ||
        item.localizacao.toLowerCase().includes(q) ||
        item.categoria.toLowerCase().includes(q) ||
        item.observacoes.toLowerCase().includes(q)
      );
    });
  }, [items, search, categoryFilter, statusFilter]);

  const groupedStock = useMemo(() => {
    if (!groupByCategory) {
      return [{ categoria: 'Todos os Itens', entries: filteredItems }];
    }
    const groups: { categoria: string; entries: InventarioItemRecord[] }[] = [];
    for (const cat of INVENTARIO_CATEGORIAS) {
      const entries = filteredItems.filter((i) => i.categoria === cat);
      if (entries.length > 0) {
        groups.push({ categoria: cat, entries });
      }
    }
    return groups;
  }, [filteredItems, groupByCategory]);

  const handleExportCsv = () => {
    const headers = [
      'Código',
      'Descrição',
      'Categoria',
      'Localização',
      'Quantidade',
      'Unidade',
      'Estoque Mínimo',
      'Situação',
      'Observações',
      'Atualizado em',
    ];
    const rows = filteredItems.map((item) => [
      item.codigo || '—',
      item.descricao,
      item.categoria,
      item.localizacao || '—',
      item.quantidade,
      item.unidade,
      item.estoqueMinimo,
      getStockStatus(item).label,
      item.observacoes || '',
      formatBrDateTime(item.updatedAtIso),
    ]);
    downloadCSV(
      `inventario_pau_brasil_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
  };

  const commitInlineCardField = (item: InventarioItemRecord) => {
    if (readOnly) return;
    const edited = inlineDrafts[item.id];
    if (!edited) return;
    const nextDesc = edited.descricao.trim() || item.descricao;
    const nextCode = edited.codigo.trim().toUpperCase();
    const nextLoc = edited.localizacao.trim();
    const nextObs = edited.observacoes.trim();
    if (
      nextDesc === item.descricao &&
      nextCode === item.codigo &&
      nextLoc === item.localizacao &&
      nextObs === item.observacoes
    ) {
      return;
    }
    onUpdateItem(item.id, {
      fotoDataUrl: item.fotoDataUrl,
      fotoFileName: item.fotoFileName,
      descricao: nextDesc,
      categoria: item.categoria,
      codigo: nextCode,
      localizacao: nextLoc,
      quantidade: item.quantidade,
      unidade: item.unidade,
      estoqueMinimo: item.estoqueMinimo,
      observacoes: nextObs,
    });
  };

  const getInlineValue = (item: InventarioItemRecord) =>
    inlineDrafts[item.id] ?? {
      descricao: item.descricao,
      codigo: item.codigo,
      localizacao: item.localizacao,
      observacoes: item.observacoes,
    };

  const updateInlineValue = (
    item: InventarioItemRecord,
    field: 'descricao' | 'codigo' | 'localizacao' | 'observacoes',
    value: string
  ) => {
    setInlineDrafts((prev) => ({
      ...prev,
      [item.id]: {
        ...(prev[item.id] ?? {
          descricao: item.descricao,
          codigo: item.codigo,
          localizacao: item.localizacao,
          observacoes: item.observacoes,
        }),
        [field]: value,
      },
    }));
  };

  const buildPdfRowsFromSource = (sourceItems: InventarioItemRecord[]) =>
    sourceItems.map((item) => ({
      id: item.id,
      descricao: item.descricao,
      categoria: item.categoria,
      codigo: item.codigo,
      localizacao: item.localizacao,
      quantidade: item.quantidade,
      unidade: item.unidade,
      estoqueMinimo: item.estoqueMinimo,
      observacoes: item.observacoes,
      fotoDataUrl: item.fotoDataUrl,
      updatedAtIso: item.updatedAtIso,
      included: true,
      dirty: false,
    }));

  const openPdfModal = (scopeOverride?: 'filtered' | 'all') => {
    const hasFilterActive =
      search.trim() !== '' || categoryFilter !== 'Todas' || statusFilter !== 'Todos';
    const nextScope =
      scopeOverride ?? (hasFilterActive && filteredItems.length > 0 ? 'filtered' : 'all');
    const source = nextScope === 'filtered' ? filteredItems : items;

    setPdfScope(nextScope);
    setPdfConfig((prev) => ({
      ...prev,
      titulo:
        nextScope === 'filtered' && categoryFilter !== 'Todas'
          ? `Levantamento de Estoque — ${categoryFilter}`
          : 'Levantamento de Estoque e Inventário',
      dataLevantamento: prev.dataLevantamento || new Date().toISOString().slice(0, 10),
      agruparPorCategoria: groupByCategory,
    }));
    setPdfRows(buildPdfRowsFromSource(source));
    setPdfFeedback(null);
    setPdfModalOpen(true);
  };

  const handleSwitchPdfScope = (nextScope: 'filtered' | 'all') => {
    setPdfScope(nextScope);
    const source = nextScope === 'filtered' ? filteredItems : items;
    setPdfRows(buildPdfRowsFromSource(source));
    setPdfConfig((prev) => ({
      ...prev,
      titulo:
        nextScope === 'filtered' && categoryFilter !== 'Todas'
          ? `Levantamento de Estoque — ${categoryFilter}`
          : 'Levantamento de Estoque e Inventário',
    }));
    setPdfFeedback(null);
  };

  const updatePdfRowField = <K extends keyof EditablePdfRow>(
    id: string,
    field: K,
    value: EditablePdfRow[K]
  ) => {
    setPdfRows((prev) =>
      prev.map((row) =>
        row.id === id
          ? {
              ...row,
              [field]: value,
              dirty: field === 'included' ? row.dirty : true,
            }
          : row
      )
    );
  };

  const revertPdfRow = (id: string) => {
    const original = items.find((i) => i.id === id);
    if (!original) return;
    setPdfRows((prev) =>
      prev.map((row) =>
        row.id === id
          ? {
              ...row,
              descricao: original.descricao,
              categoria: original.categoria,
              codigo: original.codigo,
              localizacao: original.localizacao,
              quantidade: original.quantidade,
              unidade: original.unidade,
              estoqueMinimo: original.estoqueMinimo,
              observacoes: original.observacoes,
              dirty: false,
            }
          : row
      )
    );
  };

  const saveSinglePdfRowToStock = (row: EditablePdfRow) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    const original = items.find((i) => i.id === row.id);
    if (!original) return;
    onUpdateItem(row.id, {
      fotoDataUrl: original.fotoDataUrl,
      fotoFileName: original.fotoFileName,
      descricao: row.descricao.trim() || original.descricao,
      categoria: row.categoria,
      codigo: row.codigo.trim().toUpperCase(),
      localizacao: row.localizacao.trim(),
      quantidade: Math.max(0, Math.round(Number(row.quantidade) || 0)),
      unidade: row.unidade,
      estoqueMinimo: Math.max(0, Math.round(Number(row.estoqueMinimo) || 0)),
      observacoes: row.observacoes.trim(),
    });
    setPdfRows((prev) =>
      prev.map((r) =>
        r.id === row.id
          ? {
              ...r,
              descricao: r.descricao.trim() || original.descricao,
              codigo: r.codigo.trim().toUpperCase(),
              localizacao: r.localizacao.trim(),
              observacoes: r.observacoes.trim(),
              dirty: false,
            }
          : r
      )
    );
    setPdfFeedback(`"${row.descricao.trim() || original.descricao}" salvo no estoque.`);
  };

  const saveAllDirtyPdfRowsToStock = () => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    const dirtyRows = pdfRows.filter((r) => r.dirty);
    if (dirtyRows.length === 0) return;
    dirtyRows.forEach((row) => {
      const original = items.find((i) => i.id === row.id);
      if (!original) return;
      onUpdateItem(row.id, {
        fotoDataUrl: original.fotoDataUrl,
        fotoFileName: original.fotoFileName,
        descricao: row.descricao.trim() || original.descricao,
        categoria: row.categoria,
        codigo: row.codigo.trim().toUpperCase(),
        localizacao: row.localizacao.trim(),
        quantidade: Math.max(0, Math.round(Number(row.quantidade) || 0)),
        unidade: row.unidade,
        estoqueMinimo: Math.max(0, Math.round(Number(row.estoqueMinimo) || 0)),
        observacoes: row.observacoes.trim(),
      });
    });
    setPdfRows((prev) =>
      prev.map((r) => ({
        ...r,
        descricao: r.descricao.trim() || r.descricao,
        codigo: r.codigo.trim().toUpperCase(),
        localizacao: r.localizacao.trim(),
        observacoes: r.observacoes.trim(),
        dirty: false,
      }))
    );
    setPdfFeedback(`${dirtyRows.length} alteração(ões) salva(s) diretamente no estoque.`);
  };

  const handleDownloadPdf = async () => {
    const selected = pdfRows.filter((r) => r.included);
    if (selected.length === 0) {
      setPdfFeedback('Selecione ao menos um item para gerar o levantamento em PDF.');
      return;
    }
    setPdfGenerating(true);
    setPdfFeedback(null);
    try {
      if (pdfResumoMode === 'por_caixa') {
        await generateInventarioPdf(selected, {
          ...pdfConfig,
          resumoTitulo: 'RESUMO POR CAIXA:',
          boxSummaries: detectedBoxGroups.map((g) => ({
            nome: g.nome.trim() || g.key,
            resumo: g.resumo,
            totalItens: g.totalItens,
            totalUnidades: g.totalUnidades,
          })),
          resumoInicial: '',
        });
      } else {
        await generateInventarioPdf(selected, {
          ...pdfConfig,
          resumoTitulo: 'RESUMO DO LEVANTAMENTO:',
          boxSummaries: undefined,
          resumoInicial: pdfConfig.resumoInicial ?? '',
        });
      }
      setPdfFeedback(`PDF gerado com ${selected.length} item(ns).`);
    } catch {
      setPdfFeedback('Não foi possível gerar o PDF. Tente novamente.');
    } finally {
      setPdfGenerating(false);
    }
  };

  const openEditModal = (item: InventarioItemRecord) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    setEditingItem(item);
    setEditDraft({
      fotoDataUrl: item.fotoDataUrl,
      fotoFileName: item.fotoFileName,
      descricao: item.descricao,
      categoria: item.categoria,
      codigo: item.codigo,
      localizacao: item.localizacao,
      quantidade: item.quantidade,
      unidade: item.unidade,
      estoqueMinimo: item.estoqueMinimo,
      observacoes: item.observacoes,
    });
    setEditError(null);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    if (!editDraft.descricao.trim()) {
      setEditError('Informe a descrição do item.');
      return;
    }
    onUpdateItem(editingItem.id, {
      ...editDraft,
      descricao: editDraft.descricao.trim(),
      codigo: editDraft.codigo.trim().toUpperCase(),
      localizacao: editDraft.localizacao.trim(),
      observacoes: editDraft.observacoes.trim(),
      quantidade: Math.max(0, Math.round(Number(editDraft.quantidade) || 0)),
      estoqueMinimo: Math.max(0, Math.round(Number(editDraft.estoqueMinimo) || 0)),
    });
    setEditingItem(null);
    setEditError(null);
  };

  const renderStockCard = (item: InventarioItemRecord) => {
    const status = getStockStatus(item);
    return (
      <article
        key={item.id}
        className="rounded-xl bg-white border border-slate-200 overflow-hidden flex flex-col justify-between transition-colors hover:border-slate-300"
      >
        <div>
          {/* Photo Container */}
          <div className="relative aspect-[4/3] bg-slate-100 border-b border-slate-200 overflow-hidden">
            {item.fotoDataUrl ? (
              <>
                <img
                  src={item.fotoDataUrl}
                  alt={item.descricao}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setLightboxItem(item)}
                  title="Ampliar foto"
                  aria-label={`Ampliar foto de ${item.descricao}`}
                  className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-lg bg-slate-900/80 hover:bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Ampliar</span>
                </button>
              </>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-slate-400 bg-gradient-to-br from-slate-50 to-slate-100">
                <Package className="w-9 h-9 text-slate-300" />
                <span className="text-xs font-medium text-slate-500">Sem foto anexada</span>
              </div>
            )}
          </div>

          {/* Info */}
          <div className="p-4 space-y-2">
            {quickEditMode && !readOnly ? (
              <div className="space-y-2">
                <input
                  type="text"
                  value={getInlineValue(item).descricao}
                  onChange={(e) => updateInlineValue(item, 'descricao', e.target.value)}
                  onBlur={() => commitInlineCardField(item)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.currentTarget.blur();
                    }
                  }}
                  aria-label="Descrição do item"
                  className="w-full rounded-lg border border-blue-200 bg-blue-50/40 px-2.5 py-1.5 font-display text-sm font-bold text-[#012499] focus:border-[#0231cc] focus:bg-white focus:outline-none"
                />

                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    value={getInlineValue(item).codigo}
                    onChange={(e) => updateInlineValue(item, 'codigo', e.target.value.toUpperCase())}
                    onBlur={() => commitInlineCardField(item)}
                    placeholder="Código"
                    aria-label="Código do item"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-mono-tabular text-slate-800 uppercase focus:border-[#0231cc] focus:bg-white focus:outline-none"
                  />
                  <input
                    type="text"
                    value={getInlineValue(item).localizacao}
                    onChange={(e) => updateInlineValue(item, 'localizacao', e.target.value)}
                    onBlur={() => commitInlineCardField(item)}
                    placeholder="Localização"
                    aria-label="Localização do item"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-800 focus:border-[#0231cc] focus:bg-white focus:outline-none"
                  />
                </div>

                <textarea
                  rows={2}
                  value={getInlineValue(item).observacoes}
                  onChange={(e) => updateInlineValue(item, 'observacoes', e.target.value)}
                  onBlur={() => commitInlineCardField(item)}
                  placeholder="Observações (opcional)..."
                  aria-label="Observações do item"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-700 focus:border-[#0231cc] focus:bg-white focus:outline-none"
                />
              </div>
            ) : (
              <>
                <h3 className="font-display text-sm font-bold text-[#012499] leading-snug line-clamp-2">
                  {item.descricao}
                </h3>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <span>{item.categoria}</span>
                  {item.codigo && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular font-semibold text-slate-700">
                        {item.codigo}
                      </span>
                    </>
                  )}
                  {item.localizacao && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-slate-600">
                        <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                        {item.localizacao}
                      </span>
                    </>
                  )}
                </div>

                {item.observacoes && (
                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                    {item.observacoes}
                  </p>
                )}
              </>
            )}
          </div>
        </div>

        {/* Quantity & Actions Footer */}
        <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/70 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Quantidade em estoque</div>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className="font-mono-tabular text-xl font-extrabold text-[#0231cc] tabular-nums">
                  {item.quantidade}
                </span>
                <span className="text-xs font-semibold text-slate-600">{item.unidade}</span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className={`text-xs font-semibold ${status.textClass}`}>
                  {status.label}
                </span>
              </div>
            </div>

            {!readOnly && (
              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => onAdjustQuantidade(item.id, Math.max(0, item.quantidade - 1))}
                  disabled={item.quantidade <= 0}
                  title="Retirar 1 unidade"
                  aria-label={`Diminuir quantidade de ${item.descricao}`}
                  className="w-9 h-9 flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer transition-colors"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <div className="w-px h-5 bg-slate-200" />
                <button
                  type="button"
                  onClick={() => onAdjustQuantidade(item.id, item.quantidade + 1)}
                  title="Adicionar 1 unidade"
                  aria-label={`Aumentar quantidade de ${item.descricao}`}
                  className="w-9 h-9 flex items-center justify-center text-[#0231cc] hover:bg-blue-50 cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 text-xs">
            <span className="text-[11px] text-slate-500 tabular-nums truncate">
              Atualizado: {formatBrDateTime(item.updatedAtIso)}
            </span>
            {!readOnly && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => openEditModal(item)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#0231cc] hover:bg-blue-50 cursor-pointer transition-colors"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Editar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(item)}
                  aria-label={`Excluir ${item.descricao}`}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-5">
      {/* Top Sub-Tab Switcher (Fluxo de Registro | Estoque com Fotos) */}
      <div className="rounded-xl bg-white border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-[#012499]">
            Invetário da Frota e Oficina
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {stockStats.totalItems} item(ns) cadastrado(s) · {stockStats.totalUnits} unidade(s) em estoque · Gravado em tempo real no banco de dados
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Abas do Invetário"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'fluxo'}
            onClick={() => setActiveTab('fluxo')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeTab === 'fluxo'
                ? 'bg-[#0231cc] text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>1. Fluxo de Registro</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'estoque'}
            onClick={() => setActiveTab('estoque')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeTab === 'estoque'
                ? 'bg-[#0231cc] text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Boxes className="w-3.5 h-3.5" />
            <span>2. Estoque com Fotos ({stockStats.totalItems})</span>
          </button>
        </div>
      </div>

      {/* ================= TAB 1: FLUXO DE REGISTRO ================= */}
      {activeTab === 'fluxo' && (
        <div className="space-y-4">
          {/* Hidden Inputs for Camera / Gallery */}
          <input
            ref={nativeCameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handlePhotoFile(file, 'flow');
              e.target.value = '';
            }}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handlePhotoFile(file, 'flow');
              e.target.value = '';
            }}
          />

          {flowSuccessMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs font-semibold text-emerald-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{flowSuccessMsg}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFlowSuccessMsg(null)}
                  className="px-3 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                >
                  Continuar Registrando
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFlowSuccessMsg(null);
                    setActiveTab('estoque');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#0231cc] text-xs font-semibold text-white hover:bg-[#012499] cursor-pointer"
                >
                  Ver Estoque com Fotos
                </button>
              </div>
            </div>
          )}

          {/* 3-Step Sequential Flow Header */}
          <div className="rounded-xl bg-white border border-slate-200 p-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                {
                  step: 1 as FlowStep,
                  title: '1. Tirar Foto',
                  subtitle: draft.fotoDataUrl ? 'Foto capturada' : 'Câmera, galeria ou colar',
                  done: Boolean(draft.fotoDataUrl),
                },
                {
                  step: 2 as FlowStep,
                  title: '2. Registrar Descrição',
                  subtitle: draft.descricao.trim()
                    ? draft.descricao.trim()
                    : 'Nome, categoria e local',
                  done: Boolean(draft.descricao.trim()),
                },
                {
                  step: 3 as FlowStep,
                  title: '3. Registrar Quantidade',
                  subtitle: `${draft.quantidade} ${draft.unidade}`,
                  done: flowStep === 3 && Boolean(draft.fotoDataUrl) && Boolean(draft.descricao.trim()),
                },
              ].map((item) => {
                const isActive = flowStep === item.step;
                return (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => goToStep(item.step)}
                    className={`flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors cursor-pointer ${
                      isActive
                        ? 'border-[#0231cc] bg-[#EEF4FC]'
                        : item.done
                          ? 'border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50'
                          : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/70'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                        isActive
                          ? 'bg-[#0231cc] text-white'
                          : item.done
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white border border-slate-200 text-slate-600'
                      }`}
                    >
                      {item.done && !isActive ? <Check className="w-4 h-4" /> : item.step}
                    </span>
                    <div className="min-w-0">
                      <div
                        className={`text-xs font-bold ${
                          isActive ? 'text-[#012499]' : 'text-slate-800'
                        }`}
                      >
                        {item.title}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {item.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {flowError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{flowError}</span>
              </div>
              <button
                type="button"
                onClick={() => setFlowError(null)}
                className="text-rose-500 hover:text-rose-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* STEP 1: TIRAR FOTO */}
          {flowStep === 1 && (
            <div
              onPaste={(e) => void handlePastePhoto(e, 'flow')}
              className="rounded-xl bg-white border border-slate-200 p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#012499]">
                    Etapa 1 de 3 — Tirar Foto do Item
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Use a câmera ao vivo, câmera do celular, envie uma foto ou cole uma imagem (Ctrl+V).
                  </p>
                </div>

                {!readOnly && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (cameraOpen) stopCameraStream();
                        else void startLiveCamera(cameraFacing);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-semibold cursor-pointer transition-colors"
                    >
                      {cameraOpen ? <VideoOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
                      <span>{cameraOpen ? 'Fechar Câmera' : 'Abrir Câmera'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => nativeCameraInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer transition-colors"
                    >
                      <Camera className="w-3.5 h-3.5 text-[#0231cc]" />
                      <span>Câmera do Aparelho</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => galleryInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer transition-colors"
                    >
                      <ImagePlus className="w-3.5 h-3.5 text-[#0231cc]" />
                      <span>Escolher Foto</span>
                    </button>
                  </div>
                )}
              </div>

              {cameraError && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  {cameraError}
                </div>
              )}

              {/* Live Camera Viewport */}
              {cameraOpen && (
                <div className="rounded-xl border border-slate-200 bg-slate-950 overflow-hidden space-y-3 p-3">
                  <div className="relative mx-auto max-w-xl aspect-[4/3] rounded-lg overflow-hidden bg-black flex items-center justify-center">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => void captureFromLiveCamera()}
                      disabled={processingPhoto}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      {processingPhoto ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Camera className="w-4 h-4" />
                      )}
                      <span>Capturar Foto Agora</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = cameraFacing === 'environment' ? 'user' : 'environment';
                        setCameraFacing(next);
                        void startLiveCamera(next);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Trocar Câmera</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Captured Photo Preview or Drop/Paste Zone */}
              {!cameraOpen && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                  <div className="lg:col-span-7">
                    {draft.fotoDataUrl ? (
                      <div className="relative rounded-xl border border-slate-200 bg-slate-50 overflow-hidden aspect-[4/3] flex items-center justify-center">
                        <img
                          src={draft.fotoDataUrl}
                          alt="Foto capturada do item"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain"
                        />
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                fotoDataUrl: '',
                                fotoFileName: '',
                              }))
                            }
                            className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Trocar Foto</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <div
                        onClick={() => {
                          if (readOnly) {
                            onReadOnlyBlocked?.();
                            return;
                          }
                          galleryInputRef.current?.click();
                        }}
                        className="rounded-xl border-2 border-dashed border-slate-300 hover:border-[#0231cc] bg-slate-50/80 hover:bg-[#F4F8FE] transition-colors p-8 text-center cursor-pointer flex flex-col items-center justify-center min-h-[260px] gap-2.5"
                      >
                        {processingPhoto ? (
                          <>
                            <Loader2 className="w-9 h-9 text-[#0231cc] animate-spin" />
                            <div className="text-sm font-bold text-[#012499]">
                              Comprimindo e preparando imagem...
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="w-12 h-12 rounded-xl bg-[#E6F0FD] text-[#0231cc] flex items-center justify-center">
                              <Camera className="w-6 h-6" />
                            </div>
                            <div className="font-display text-sm font-bold text-[#012499]">
                              Nenhuma foto capturada ainda
                            </div>
                            <div className="text-xs text-slate-500 max-w-sm">
                              Clique acima em <span className="font-semibold text-slate-700">Abrir Câmera</span>,{' '}
                              <span className="font-semibold text-slate-700">Escolher Foto</span> ou pressione{' '}
                              <span className="font-mono-tabular font-semibold text-slate-700">Ctrl+V</span> aqui para colar uma foto.
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-5 space-y-3">
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs text-slate-600">
                      <div className="font-bold text-[#012499]">Como funciona o fluxo</div>
                      <p>1. Tire ou envie a foto nítida da peça ou material.</p>
                      <p>2. Registre a descrição, categoria e onde fica guardado.</p>
                      <p>3. Informe a quantidade e salve no estoque com fotos.</p>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-slate-500 px-1">
                      <ClipboardPaste className="w-3.5 h-3.5 text-[#0231cc] shrink-0" />
                      <span>Dica: você pode colar uma imagem direto com Ctrl+V.</span>
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => goToStep(2)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  <span>Próximo: Registrar Descrição</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: REGISTRAR DESCRIÇÃO */}
          {flowStep === 2 && (
            <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-5">
              <div>
                <h3 className="font-display text-sm font-bold text-[#012499]">
                  Etapa 2 de 3 — Registrar Descrição do Item
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Descreva o item fotografado e informe em qual categoria e local do estoque ele fica organizado.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-4 space-y-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 overflow-hidden aspect-[4/3] flex items-center justify-center">
                    {draft.fotoDataUrl ? (
                      <img
                        src={draft.fotoDataUrl}
                        alt="Prévia do item"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Package className="w-10 h-10 text-slate-300" />
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setFlowStep(1)}
                    className="w-full py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Alterar Foto
                  </button>
                </div>

                <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Descrição do Item *
                    </label>
                    <input
                      type="text"
                      value={draft.descricao}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, descricao: e.target.value }))
                      }
                      placeholder="Ex.: Filtro de óleo motor Cummins 6BT, Pneu 275/80 R22.5, Lanterna LED..."
                      autoFocus
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0231cc] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Categoria
                    </label>
                    <select
                      value={draft.categoria}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          categoria: e.target.value as InventarioCategoria,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:border-[#0231cc] focus:outline-none"
                    >
                      {INVENTARIO_CATEGORIAS.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Código / Referência (opcional)
                    </label>
                    <input
                      type="text"
                      value={draft.codigo}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, codigo: e.target.value.toUpperCase() }))
                      }
                      placeholder="Ex.: PEC-014, SKU-220"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-mono-tabular text-slate-900 focus:border-[#0231cc] focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Localização no Estoque (opcional)
                    </label>
                    <input
                      type="text"
                      value={draft.localizacao}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, localizacao: e.target.value }))
                      }
                      placeholder="Ex.: Prateleira A2 · Caixa 03 · Oficina Guarabira"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs text-slate-900 focus:border-[#0231cc] focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Observações (opcional)
                    </label>
                    <textarea
                      rows={2}
                      value={draft.observacoes}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, observacoes: e.target.value }))
                      }
                      placeholder="Aplicação, marca, modelo compatível ou detalhe adicional..."
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs text-slate-900 focus:border-[#0231cc] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setFlowStep(1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Voltar para Foto</span>
                </button>
                <button
                  type="button"
                  onClick={() => goToStep(3)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  <span>Próximo: Registrar Quantidade</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: REGISTRAR QUANTIDADE */}
          {flowStep === 3 && (
            <form
              onSubmit={handleSubmitFlow}
              className="rounded-xl bg-white border border-slate-200 p-5 space-y-5"
            >
              <div>
                <h3 className="font-display text-sm font-bold text-[#012499]">
                  Etapa 3 de 3 — Registrar Quantidade e Confirmar
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Defina a quantidade disponível em estoque e salve o item completo no banco de dados.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Controls */}
                <div className="lg:col-span-7 space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-2">
                      Quantidade em Estoque *
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 overflow-hidden">
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              quantidade: Math.max(0, prev.quantidade - 1),
                            }))
                          }
                          className="w-11 h-11 flex items-center justify-center text-slate-700 hover:bg-slate-200 cursor-pointer"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          value={draft.quantidade}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              quantidade: Math.max(0, Math.round(Number(e.target.value) || 0)),
                            }))
                          }
                          className="w-24 h-11 text-center font-mono-tabular text-lg font-extrabold text-[#012499] bg-white border-x border-slate-200 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              quantidade: prev.quantidade + 1,
                            }))
                          }
                          className="w-11 h-11 flex items-center justify-center text-[#0231cc] hover:bg-blue-100 cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {[5, 10, 20].map((inc) => (
                          <button
                            key={inc}
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                quantidade: prev.quantidade + inc,
                              }))
                            }
                            className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-mono-tabular font-bold text-[#0231cc] cursor-pointer"
                          >
                            +{inc}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Unidade de Medida
                      </label>
                      <select
                        value={draft.unidade}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            unidade: e.target.value as InventarioUnidade,
                          }))
                        }
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:border-[#0231cc] focus:outline-none"
                      >
                        {INVENTARIO_UNIDADES.map((u) => (
                          <option key={u.value} value={u.value}>
                            {u.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Estoque Mínimo p/ Alerta (opcional)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={draft.estoqueMinimo}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            estoqueMinimo: Math.max(0, Math.round(Number(e.target.value) || 0)),
                          }))
                        }
                        className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-mono-tabular text-slate-900 focus:border-[#0231cc] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Final Review Summary */}
                <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="text-xs font-bold text-[#012499]">
                    Conferência antes de salvar
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="w-20 h-20 rounded-lg border border-slate-200 bg-white overflow-hidden shrink-0">
                      {draft.fotoDataUrl ? (
                        <img
                          src={draft.fotoDataUrl}
                          alt={draft.descricao || 'Prévia'}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-300">
                          <Package className="w-6 h-6" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 space-y-1 text-xs">
                      <div className="font-bold text-slate-900 leading-snug">
                        {draft.descricao.trim() || 'Sem descrição'}
                      </div>
                      <div className="text-slate-500">
                        {draft.categoria}
                        {draft.codigo ? ` · ${draft.codigo}` : ''}
                      </div>
                      {draft.localizacao && (
                        <div className="text-slate-600">{draft.localizacao}</div>
                      )}
                      <div className="font-mono-tabular font-extrabold text-[#0231cc] pt-1">
                        {draft.quantidade} {draft.unidade}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setFlowStep(2)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Voltar para Descrição</span>
                </button>

                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Salvar no Inventário</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* ================= TAB 2: ESTOQUE COM FOTOS ================= */}
      {activeTab === 'estoque' && (
        <div className="space-y-4">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-xl bg-white border border-slate-200 p-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-slate-500">Itens Cadastrados</div>
                <div className="font-display text-2xl font-extrabold text-[#0231cc] tabular-nums mt-0.5">
                  {stockStats.totalItems}
                </div>
              </div>
              <Package className="w-7 h-7 text-[#0231cc]" />
            </div>

            <div className="rounded-xl bg-white border border-slate-200 p-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-slate-500">Unidades em Estoque</div>
                <div className="font-display text-2xl font-extrabold text-emerald-700 tabular-nums mt-0.5">
                  {stockStats.totalUnits}
                </div>
              </div>
              <Boxes className="w-7 h-7 text-emerald-600" />
            </div>

            <div className="rounded-xl bg-white border border-slate-200 p-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-slate-500">Estoque Baixo</div>
                <div className="font-display text-2xl font-extrabold text-amber-600 tabular-nums mt-0.5">
                  {stockStats.lowStock}
                </div>
              </div>
              <AlertTriangle className="w-7 h-7 text-amber-500" />
            </div>

            <div className="rounded-xl bg-white border border-slate-200 p-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-slate-500">Zerados</div>
                <div className="font-display text-2xl font-extrabold text-rose-600 tabular-nums mt-0.5">
                  {stockStats.zeroStock}
                </div>
              </div>
              <Layers className="w-7 h-7 text-rose-500" />
            </div>
          </div>

          {/* Filter & Organization Toolbar */}
          <div className="rounded-xl bg-white border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative min-w-[220px] flex-1 max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar descrição, código ou local..."
                  className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-[#0231cc] focus:outline-none"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as 'Todas' | InventarioCategoria)
                }
                aria-label="Filtrar por categoria"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#0231cc] focus:outline-none"
              >
                <option value="Todas">Todas as categorias</option>
                {INVENTARIO_CATEGORIAS.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['Todos', 'Disponível', 'Estoque Baixo', 'Zerado'] as StockStatusFilter[]).map(
                  (tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setStatusFilter(tab)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                        statusFilter === tab
                          ? 'bg-white text-[#0231cc] shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {viewLayout === 'grid' && (
                <button
                  type="button"
                  onClick={() => setGroupByCategory((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                    groupByCategory
                      ? 'border-[#0231cc] bg-[#EEF4FC] text-[#0231cc]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Por Categoria</span>
                </button>
              )}

              <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setViewLayout('grid')}
                  title="Visualização em grade com fotos"
                  className={`p-1.5 rounded-md cursor-pointer ${
                    viewLayout === 'grid'
                      ? 'bg-white text-[#0231cc] shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewLayout('table')}
                  title="Visualização em tabela"
                  className={`p-1.5 rounded-md cursor-pointer ${
                    viewLayout === 'table'
                      ? 'bg-white text-[#0231cc] shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <List className="w-4 h-4" />
                </button>
              </div>

              {!readOnly && viewLayout === 'grid' && (
                <button
                  type="button"
                  onClick={() => {
                    if (quickEditMode) {
                      setInlineDrafts({});
                    }
                    setQuickEditMode((prev) => !prev);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                    quickEditMode
                      ? 'border-[#0231cc] bg-[#EEF4FC] text-[#0231cc]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{quickEditMode ? 'Concluir Edição' : 'Alterar Digitações'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => openPdfModal()}
                disabled={items.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#0231cc]/30 bg-[#EEF4FC] hover:bg-blue-100 text-[#012499] text-xs font-bold cursor-pointer disabled:opacity-50 transition-colors"
              >
                <FileText className="w-3.5 h-3.5 text-[#0231cc]" />
                <span>Levantamento PDF</span>
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredItems.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5 text-[#0231cc]" />
                <span>CSV</span>
              </button>

              {!readOnly && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('fluxo');
                    setFlowStep(1);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Novo Item</span>
                </button>
              )}
            </div>
          </div>

          {quickEditMode && !readOnly && (
            <div className="rounded-xl border border-blue-200 bg-[#EEF4FC] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#012499]">
              <div className="flex items-center gap-2 font-semibold">
                <Edit3 className="w-4 h-4 text-[#0231cc] shrink-0" />
                <span>
                  Edição direta ativada: altere as descrições, códigos, localizações ou observações nos cartões abaixo — ao sair do campo, a alteração já é salva automaticamente.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setInlineDrafts({});
                  setQuickEditMode(false);
                }}
                className="px-3 py-1 rounded-lg bg-[#0231cc] text-white font-bold hover:bg-[#012499] cursor-pointer"
              >
                Concluir
              </button>
            </div>
          )}

          {/* Empty State */}
          {items.length === 0 ? (
            <div className="rounded-xl bg-white border border-slate-200 p-10 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-[#EEF4FC] text-[#0231cc] flex items-center justify-center mx-auto">
                <Boxes className="w-6 h-6" />
              </div>
              <h3 className="font-display text-sm font-bold text-[#012499]">
                Nenhum item registrado no estoque ainda
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Inicie o fluxo na primeira aba para tirar a foto, registrar a descrição e informar a quantidade de cada item do estoque.
              </p>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('fluxo');
                    setFlowStep(1);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-bold cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Registrar Primeiro Item</span>
                </button>
              )}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="rounded-xl bg-white border border-slate-200 p-8 text-center space-y-2">
              <div className="text-sm font-bold text-slate-800">
                Nenhum item encontrado para os filtros aplicados
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCategoryFilter('Todas');
                  setStatusFilter('Todos');
                }}
                className="text-xs font-semibold text-[#0231cc] hover:underline cursor-pointer"
              >
                Limpar filtros
              </button>
            </div>
          ) : viewLayout === 'grid' ? (
            <div className="space-y-6">
              {groupedStock.map((group) => {
                const groupUnits = group.entries.reduce((s, e) => s + e.quantidade, 0);
                return (
                  <section key={group.categoria} className="space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                      <h3 className="font-display text-sm font-bold text-[#012499]">
                        {group.categoria}
                      </h3>
                      <span className="text-xs text-slate-500 font-medium tabular-nums">
                        {group.entries.length} item(ns) · {groupUnits} unidade(s)
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                      {group.entries.map(renderStockCard)}
                    </div>
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-3">Foto</th>
                      <th className="py-2.5 px-3">Descrição</th>
                      <th className="py-2.5 px-3">Categoria</th>
                      <th className="py-2.5 px-3">Localização</th>
                      <th className="py-2.5 px-3 text-right">Quantidade</th>
                      <th className="py-2.5 px-3">Situação</th>
                      <th className="py-2.5 px-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredItems.map((item) => {
                      const status = getStockStatus(item);
                      return (
                        <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                          <td className="py-2 px-3">
                            {item.fotoDataUrl ? (
                              <button
                                type="button"
                                onClick={() => setLightboxItem(item)}
                                className="w-12 h-10 rounded-lg border border-slate-200 overflow-hidden block cursor-pointer"
                              >
                                <img
                                  src={item.fotoDataUrl}
                                  alt={item.descricao}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            ) : (
                              <div className="w-12 h-10 rounded-lg border border-slate-200 bg-slate-100 flex items-center justify-center text-slate-300">
                                <Package className="w-4 h-4" />
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-[#012499]">{item.descricao}</div>
                            {item.codigo && (
                              <div className="text-[11px] font-mono-tabular text-slate-500">
                                {item.codigo}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                            {item.categoria}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">
                            {item.localizacao || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              {!readOnly && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onAdjustQuantidade(item.id, Math.max(0, item.quantidade - 1))
                                  }
                                  disabled={item.quantidade <= 0}
                                  className="w-6 h-6 rounded border border-slate-200 inline-flex items-center justify-center hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                              )}
                              <span className="font-mono-tabular font-bold text-[#0231cc] tabular-nums">
                                {item.quantidade} {item.unidade}
                              </span>
                              {!readOnly && (
                                <button
                                  type="button"
                                  onClick={() => onAdjustQuantidade(item.id, item.quantidade + 1)}
                                  className="w-6 h-6 rounded border border-slate-200 inline-flex items-center justify-center text-[#0231cc] hover:bg-blue-50 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </td>
                          <td className={`py-2.5 px-3 font-semibold whitespace-nowrap ${status.textClass}`}>
                            {status.label}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            {!readOnly && (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(item)}
                                  className="p-1.5 rounded text-[#0231cc] hover:bg-blue-50 cursor-pointer"
                                  title="Editar item"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(item)}
                                  className="p-1.5 rounded text-rose-600 hover:bg-rose-50 cursor-pointer"
                                  title="Excluir item"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Lightbox Modal */}
      {lightboxItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
          onClick={() => setLightboxItem(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h4 className="font-display text-sm font-bold text-[#012499] truncate">
                  {lightboxItem.descricao}
                </h4>
                <div className="text-xs text-slate-500">
                  {lightboxItem.categoria} · Qtd: {lightboxItem.quantidade} {lightboxItem.unidade}
                  {lightboxItem.localizacao ? ` · ${lightboxItem.localizacao}` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLightboxItem(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-slate-950 max-h-[70vh] flex items-center justify-center p-3">
              <img
                src={lightboxItem.fotoDataUrl}
                alt={lightboxItem.descricao}
                referrerPolicy="no-referrer"
                className="max-h-[64vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={() => setEditingItem(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onPaste={(e) => void handlePastePhoto(e, 'edit')}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-xl w-full border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            <input
              ref={editCameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handlePhotoFile(file, 'edit');
                e.target.value = '';
              }}
            />
            <input
              ref={editFileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handlePhotoFile(file, 'edit');
                e.target.value = '';
              }}
            />

            <div className="px-5 py-3.5 bg-[#0231cc] text-white flex items-center justify-between">
              <h4 className="font-display text-sm font-bold">Editar Item do Invetário</h4>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {editError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  {editError}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-4">
                <div className="w-28 h-24 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                  {editProcessingPhoto ? (
                    <Loader2 className="w-5 h-5 text-[#0231cc] animate-spin" />
                  ) : editDraft.fotoDataUrl ? (
                    <img
                      src={editDraft.fotoDataUrl}
                      alt={editDraft.descricao}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Package className="w-7 h-7 text-slate-300" />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => editCameraInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5 text-[#0231cc]" />
                    <span>Tirar Nova Foto</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => editFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-[#0231cc]" />
                    <span>Escolher Arquivo</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Descrição *
                  </label>
                  <input
                    type="text"
                    value={editDraft.descricao}
                    onChange={(e) =>
                      setEditDraft((prev) => ({ ...prev, descricao: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-[#0231cc] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Categoria
                  </label>
                  <select
                    value={editDraft.categoria}
                    onChange={(e) =>
                      setEditDraft((prev) => ({
                        ...prev,
                        categoria: e.target.value as InventarioCategoria,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#0231cc] focus:outline-none"
                  >
                    {INVENTARIO_CATEGORIAS.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Código</label>
                  <input
                    type="text"
                    value={editDraft.codigo}
                    onChange={(e) =>
                      setEditDraft((prev) => ({ ...prev, codigo: e.target.value.toUpperCase() }))
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono-tabular text-slate-900 focus:border-[#0231cc] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Localização no Estoque
                  </label>
                  <input
                    type="text"
                    value={editDraft.localizacao}
                    onChange={(e) =>
                      setEditDraft((prev) => ({ ...prev, localizacao: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-[#0231cc] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Quantidade
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editDraft.quantidade}
                    onChange={(e) =>
                      setEditDraft((prev) => ({
                        ...prev,
                        quantidade: Math.max(0, Math.round(Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono-tabular text-slate-900 focus:border-[#0231cc] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Unidade</label>
                  <select
                    value={editDraft.unidade}
                    onChange={(e) =>
                      setEditDraft((prev) => ({
                        ...prev,
                        unidade: e.target.value as InventarioUnidade,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#0231cc] focus:outline-none"
                  >
                    {INVENTARIO_UNIDADES.map((u) => (
                      <option key={u.value} value={u.value}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Estoque Mínimo
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editDraft.estoqueMinimo}
                    onChange={(e) =>
                      setEditDraft((prev) => ({
                        ...prev,
                        estoqueMinimo: Math.max(0, Math.round(Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono-tabular text-slate-900 focus:border-[#0231cc] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Observações
                  </label>
                  <textarea
                    rows={2}
                    value={editDraft.observacoes}
                    onChange={(e) =>
                      setEditDraft((prev) => ({ ...prev, observacoes: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-[#0231cc] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-bold cursor-pointer"
              >
                Salvar Alterações
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Levantamento em PDF (Editável) Modal */}
      {pdfModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-4"
          onClick={() => setPdfModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-6xl w-full border border-slate-200 shadow-2xl overflow-hidden max-h-[94vh] flex flex-col"
          >
            {/* Top Blue Header */}
            <div className="bg-[#012499] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="w-5 h-5 text-[#93C5FD] shrink-0" />
                <div className="min-w-0">
                  <h4 className="font-display text-sm font-bold text-white leading-tight">
                    Levantamento em PDF — Conferência e Edição
                  </h4>
                  <p className="text-[11px] text-blue-100 truncate">
                    {pdfRows.filter((r) => r.included).length} de {pdfRows.length} item(ns) incluído(s) · Edite qualquer digitação abaixo antes de gerar o PDF
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {!readOnly && pdfRows.some((r) => r.dirty) && (
                  <button
                    type="button"
                    onClick={saveAllDirtyPdfRowsToStock}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>
                      Salvar Digitações no Estoque ({pdfRows.filter((r) => r.dirty).length})
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleDownloadPdf()}
                  disabled={pdfGenerating || pdfRows.filter((r) => r.included).length === 0}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-[#012499] hover:bg-blue-50 text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50 transition-colors"
                >
                  {pdfGenerating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>{pdfGenerating ? 'Gerando PDF...' : 'Baixar PDF'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPdfModalOpen(false)}
                  aria-label="Fechar levantamento PDF"
                  className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Config Controls */}
            <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5 space-y-3 shrink-0">
              {pdfFeedback && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 flex items-center justify-between gap-2 text-xs font-semibold text-emerald-800">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{pdfFeedback}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPdfFeedback(null)}
                    className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-bold text-[#012499] mb-1">
                    Título do Levantamento
                  </label>
                  <input
                    type="text"
                    value={pdfConfig.titulo}
                    onChange={(e) =>
                      setPdfConfig((prev) => ({ ...prev, titulo: e.target.value }))
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 focus:border-[#0231cc] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#012499] mb-1">
                    Unidade / Filial
                  </label>
                  <input
                    type="text"
                    value={pdfConfig.unidadeFilial}
                    onChange={(e) =>
                      setPdfConfig((prev) => ({ ...prev, unidadeFilial: e.target.value }))
                    }
                    placeholder="Ex.: Oficina Guarabira"
                    className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#0231cc] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#012499] mb-1">
                    Responsável / Conferente
                  </label>
                  <input
                    type="text"
                    value={pdfConfig.responsavel}
                    onChange={(e) =>
                      setPdfConfig((prev) => ({ ...prev, responsavel: e.target.value }))
                    }
                    placeholder="Seu nome"
                    className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#0231cc] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-end text-xs">
                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-bold text-[#012499] mb-1">
                    Data do Levantamento
                  </label>
                  <input
                    type="date"
                    value={pdfConfig.dataLevantamento}
                    onChange={(e) =>
                      setPdfConfig((prev) => ({ ...prev, dataLevantamento: e.target.value }))
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-[#0231cc] focus:outline-none"
                  />
                </div>

                <div className="lg:col-span-5">
                  <label className="block text-[11px] font-bold text-[#012499] mb-1">
                    Observações Gerais do Relatório (opcional)
                  </label>
                  <input
                    type="text"
                    value={pdfConfig.observacoesGerais}
                    onChange={(e) =>
                      setPdfConfig((prev) => ({
                        ...prev,
                        observacoesGerais: e.target.value,
                      }))
                    }
                    placeholder="Ex.: Conferência física mensal de peças e câmeras..."
                    className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#0231cc] focus:outline-none"
                  />
                </div>

                <div className="lg:col-span-5 flex flex-wrap items-center justify-between lg:justify-end gap-3 h-9">
                  <div className="inline-flex rounded-lg bg-slate-200/80 p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => handleSwitchPdfScope('filtered')}
                      className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                        pdfScope === 'filtered'
                          ? 'bg-white text-[#012499] shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Filtro Atual ({filteredItems.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchPdfScope('all')}
                      className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                        pdfScope === 'all'
                          ? 'bg-white text-[#012499] shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Todos ({items.length})
                    </button>
                  </div>

                  <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pdfConfig.incluirFotos}
                      onChange={(e) =>
                        setPdfConfig((prev) => ({ ...prev, incluirFotos: e.target.checked }))
                      }
                      className="accent-[#0231cc] rounded"
                    />
                    <span>Com fotos</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pdfConfig.agruparPorCategoria}
                      onChange={(e) =>
                        setPdfConfig((prev) => ({
                          ...prev,
                          agruparPorCategoria: e.target.checked,
                        }))
                      }
                      className="accent-[#0231cc] rounded"
                    />
                    <span>Por categoria</span>
                  </label>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#012499]">
                    Resumo no início do PDF:
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-lg bg-slate-200/80 p-0.5 text-[11px] font-semibold">
                      <button
                        type="button"
                        onClick={() => setPdfResumoMode('por_caixa')}
                        className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                          pdfResumoMode === 'por_caixa'
                            ? 'bg-white text-[#012499] shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Por Caixa (Resumo por escrito)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPdfResumoMode('custom')}
                        className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                          pdfResumoMode === 'custom'
                            ? 'bg-white text-[#012499] shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Texto livre geral
                      </button>
                    </div>
                  </div>
                </div>

                {pdfResumoMode === 'custom' && (
                  <textarea
                    rows={2}
                    value={pdfConfig.resumoInicial ?? ''}
                    onChange={(e) =>
                      setPdfConfig((prev) => ({
                        ...prev,
                        resumoInicial: e.target.value,
                      }))
                    }
                    placeholder="Ex.: Sensor 3&#10;Suporte 6"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#0231cc] focus:outline-none"
                  />
                )}
              </div>
            </div>

            {/* Editable A4 Document Preview */}
            <div className="flex-1 overflow-y-auto bg-slate-200/75 p-4 sm:p-6">
              <div className="max-w-[880px] mx-auto bg-white rounded-xl border border-slate-200 shadow-lg p-5 sm:p-7 space-y-5">
                {/* Simulated PDF Header */}
                <div className="rounded-xl bg-[#012499] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-bold tracking-wider text-[#93C5FD]">
                      PAU BRASIL — GESTÃO DE FROTAS E OFICINA
                    </div>
                    <h3 className="font-display text-base sm:text-lg font-bold text-white mt-0.5">
                      {pdfConfig.titulo.trim() || 'Levantamento de Estoque e Inventário'}
                    </h3>
                    <div className="text-[11px] text-blue-100 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                      {pdfConfig.unidadeFilial.trim() && (
                        <span>Unidade: {pdfConfig.unidadeFilial}</span>
                      )}
                      {pdfConfig.responsavel.trim() && (
                        <>
                          {pdfConfig.unidadeFilial.trim() && <span>·</span>}
                          <span>Responsável: {pdfConfig.responsavel}</span>
                        </>
                      )}
                      {(pdfConfig.unidadeFilial.trim() || pdfConfig.responsavel.trim()) && (
                        <span>·</span>
                      )}
                      <span>
                        Data:{' '}
                        {pdfConfig.dataLevantamento
                          ? pdfConfig.dataLevantamento.split('-').reverse().join('/')
                          : new Date().toLocaleDateString('pt-BR')}
                      </span>
                    </div>
                  </div>
                  <div className="text-right font-mono-tabular">
                    <div className="text-lg font-extrabold text-white leading-none">
                      {pdfRows.filter((r) => r.included).length} itens
                    </div>
                    <div className="text-[11px] text-blue-200 mt-1">
                      {pdfRows
                        .filter((r) => r.included)
                        .reduce((s, r) => s + (Number(r.quantidade) || 0), 0)}{' '}
                      unidade(s)
                    </div>
                  </div>
                </div>

                {/* Simulated Info + Resumo por Caixa (Editável por Escrito) */}
                {(pdfConfig.unidadeFilial.trim() ||
                  pdfConfig.responsavel.trim() ||
                  (pdfResumoMode === 'por_caixa' && detectedBoxGroups.length > 0) ||
                  activeResumoLines.length > 0 ||
                  pdfConfig.observacoesGerais.trim()) && (
                  <div className="rounded-xl bg-[#EEF4FC] border border-slate-300/80 px-4 py-3 space-y-3 text-xs">
                    {(pdfConfig.unidadeFilial.trim() || pdfConfig.responsavel.trim()) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-bold text-[#012499]">
                        {pdfConfig.unidadeFilial.trim() && (
                          <div>Unidade: {pdfConfig.unidadeFilial}</div>
                        )}
                        {pdfConfig.responsavel.trim() && (
                          <div>Responsável: {pdfConfig.responsavel}</div>
                        )}
                      </div>
                    )}

                    {pdfResumoMode === 'por_caixa' && detectedBoxGroups.length > 0 && (
                      <div
                        className={`${
                          pdfConfig.unidadeFilial.trim() || pdfConfig.responsavel.trim()
                            ? 'pt-2.5 border-t border-slate-300/70'
                            : ''
                        } space-y-2.5`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[10.5px] font-bold uppercase tracking-wide text-[#0231cc]">
                            Resumo por Caixa (digite o que tem em cada caixa):
                          </span>
                          <span className="text-[10.5px] font-semibold text-slate-600">
                            Salvo automaticamente para os próximos PDFs
                          </span>
                        </div>

                        <div className="space-y-2.5">
                          {detectedBoxGroups.map((box) => (
                            <div
                              key={box.key}
                              className="rounded-lg border border-slate-300/80 bg-white overflow-hidden"
                            >
                              <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 flex-1 min-w-0">
                                  <Edit3 className="w-3.5 h-3.5 text-[#0231cc]/70 shrink-0" />
                                  <input
                                    type="text"
                                    value={box.nome}
                                    onChange={(e) => updateBoxTitle(box.key, e.target.value)}
                                    placeholder={box.key}
                                    aria-label={`Nome da ${box.key}`}
                                    className="w-full max-w-[260px] rounded border border-slate-300/80 focus:border-[#0231cc] bg-white px-2 py-0.5 font-bold text-[#012499] text-xs focus:outline-none"
                                  />
                                </div>
                                <span className="font-mono-tabular text-[11px] font-bold text-[#0231cc] shrink-0">
                                  {box.totalItens} foto(s)/item(ns) · {box.totalUnidades} un
                                </span>
                              </div>
                              <div className="p-2">
                                <textarea
                                  rows={2}
                                  value={box.resumo}
                                  onChange={(e) =>
                                    updateBoxSummaryText(box.key, e.target.value)
                                  }
                                  placeholder={`Escreva tudo que tem em ${box.nome || box.key} (ex.: 1 Sensor, 2 Suportes, 1 Central, 1 Câmera com visão ao motorista, 1 Câmera separada, 3 Conjuntos de câmera)...`}
                                  aria-label={`Resumo por escrito de ${box.nome || box.key}`}
                                  className="w-full rounded-md border border-slate-200 focus:border-[#0231cc] bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none leading-relaxed"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {pdfResumoMode === 'custom' && activeResumoLines.length > 0 && (
                      <div
                        className={`${
                          pdfConfig.unidadeFilial.trim() || pdfConfig.responsavel.trim()
                            ? 'pt-2 border-t border-slate-300/70'
                            : ''
                        } space-y-1.5`}
                      >
                        <div className="text-[10.5px] font-bold uppercase tracking-wide text-[#0231cc]">
                          Resumo do Levantamento:
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1">
                          {activeResumoLines.map((line, i) => {
                            const pipeIdx = line.lastIndexOf('|');
                            let labelPart = line;
                            let qtyPart: string | null = null;
                            if (pipeIdx > 0) {
                              labelPart = line.slice(0, pipeIdx).trim();
                              qtyPart = line.slice(pipeIdx + 1).trim();
                            } else {
                              const m = /^(.*?)\s+(\d+)\s*$/.exec(line);
                              if (m) {
                                labelPart = m[1].trim();
                                qtyPart = m[2];
                              }
                            }
                            return (
                              <div
                                key={`${line}-${i}`}
                                className="flex items-center justify-between gap-2 text-slate-800 min-w-0"
                              >
                                <span className="truncate">• {labelPart}</span>
                                {qtyPart && (
                                  <span className="font-mono-tabular font-extrabold text-[#012499] shrink-0">
                                    {qtyPart}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {pdfConfig.observacoesGerais.trim() && (
                      <div className="pt-1.5 border-t border-slate-300/60 text-slate-800">
                        <span className="font-bold text-[#012499]">Observações: </span>
                        {pdfConfig.observacoesGerais}
                      </div>
                    )}
                  </div>
                )}

                {pdfRows.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-500">
                    Nenhum item disponível neste filtro. Alterne para &quot;Todos&quot; acima para incluir todo o estoque.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {pdfRows.map((row, idx) => (
                      <div
                        key={row.id}
                        className={`rounded-xl border p-3 transition-colors ${
                          !row.included
                            ? 'border-slate-200 bg-slate-50/70 opacity-55'
                            : row.dirty
                              ? 'border-amber-300 bg-amber-50/30'
                              : 'border-slate-200 bg-white hover:border-blue-200'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row gap-3 items-start">
                          {/* Checkbox + Index + Thumbnail */}
                          <div className="flex items-center gap-2.5 shrink-0">
                            <label
                              className="inline-flex items-center gap-1.5 cursor-pointer select-none"
                              title="Incluir este item no PDF"
                            >
                              <input
                                type="checkbox"
                                checked={row.included}
                                onChange={(e) =>
                                  updatePdfRowField(row.id, 'included', e.target.checked)
                                }
                                className="accent-[#0231cc] w-4 h-4 cursor-pointer"
                              />
                              <span className="font-mono-tabular text-[11px] font-bold text-[#012499] w-6">
                                #{idx + 1}
                              </span>
                            </label>

                            {pdfConfig.incluirFotos && (
                              <div className="w-24 h-18 rounded-lg border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                                {row.fotoDataUrl ? (
                                  <img
                                    src={row.fotoDataUrl}
                                    alt={row.descricao}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <Package className="w-5 h-5 text-slate-300" />
                                )}
                              </div>
                            )}
                          </div>

                          {/* Editable Text Fields */}
                          <div className="flex-1 min-w-0 w-full space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={row.descricao}
                                onChange={(e) =>
                                  updatePdfRowField(row.id, 'descricao', e.target.value)
                                }
                                placeholder="Descrição do item"
                                aria-label={`Descrição do item ${idx + 1}`}
                                className="flex-1 min-w-[200px] rounded-lg border border-slate-200 hover:border-blue-300 focus:border-[#0231cc] bg-white px-2.5 py-1.5 text-xs sm:text-sm font-bold text-[#012499] focus:outline-none"
                              />

                              {row.dirty && (
                                <div className="inline-flex items-center gap-1.5 shrink-0">
                                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                    Alterado
                                  </span>
                                  {!readOnly && (
                                    <button
                                      type="button"
                                      onClick={() => saveSinglePdfRowToStock(row)}
                                      className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                                    >
                                      Salvar no estoque
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => revertPdfRow(row.id)}
                                    className="text-[10px] font-semibold text-slate-500 hover:text-slate-800 underline cursor-pointer"
                                  >
                                    Desfazer
                                  </button>
                                </div>
                              )}
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 text-xs">
                              <div className="col-span-2 sm:col-span-4">
                                <select
                                  value={row.categoria}
                                  onChange={(e) =>
                                    updatePdfRowField(
                                      row.id,
                                      'categoria',
                                      e.target.value as InventarioCategoria
                                    )
                                  }
                                  aria-label={`Categoria do item ${idx + 1}`}
                                  className="w-full h-8 rounded-lg border border-slate-200 bg-slate-50/70 px-2 text-[11px] font-medium text-slate-800 focus:border-[#0231cc] focus:bg-white focus:outline-none"
                                >
                                  {INVENTARIO_CATEGORIAS.map((cat) => (
                                    <option key={cat} value={cat}>
                                      {cat}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div className="col-span-1 sm:col-span-2">
                                <input
                                  type="text"
                                  value={row.codigo}
                                  onChange={(e) =>
                                    updatePdfRowField(
                                      row.id,
                                      'codigo',
                                      e.target.value.toUpperCase()
                                    )
                                  }
                                  placeholder="Código"
                                  aria-label={`Código do item ${idx + 1}`}
                                  className="w-full h-8 rounded-lg border border-slate-200 bg-slate-50/70 px-2 text-[11px] font-mono-tabular uppercase text-slate-800 focus:border-[#0231cc] focus:bg-white focus:outline-none"
                                />
                              </div>

                              <div className="col-span-1 sm:col-span-3">
                                <input
                                  type="text"
                                  value={row.localizacao}
                                  onChange={(e) =>
                                    updatePdfRowField(row.id, 'localizacao', e.target.value)
                                  }
                                  placeholder="Localização"
                                  aria-label={`Localização do item ${idx + 1}`}
                                  className="w-full h-8 rounded-lg border border-slate-200 bg-slate-50/70 px-2 text-[11px] text-slate-800 focus:border-[#0231cc] focus:bg-white focus:outline-none"
                                />
                              </div>

                              <div className="col-span-2 sm:col-span-3 flex items-center gap-1">
                                <input
                                  type="number"
                                  min={0}
                                  value={row.quantidade}
                                  onChange={(e) =>
                                    updatePdfRowField(
                                      row.id,
                                      'quantidade',
                                      Math.max(0, Math.round(Number(e.target.value) || 0))
                                    )
                                  }
                                  aria-label={`Quantidade do item ${idx + 1}`}
                                  className="w-16 h-8 rounded-lg border border-slate-200 bg-white px-2 text-right font-mono-tabular text-xs font-extrabold text-[#0231cc] focus:border-[#0231cc] focus:outline-none"
                                />
                                <select
                                  value={row.unidade}
                                  onChange={(e) =>
                                    updatePdfRowField(
                                      row.id,
                                      'unidade',
                                      e.target.value as InventarioUnidade
                                    )
                                  }
                                  aria-label={`Unidade do item ${idx + 1}`}
                                  className="flex-1 h-8 rounded-lg border border-slate-200 bg-slate-50/70 px-1.5 text-[11px] font-semibold text-slate-700 focus:border-[#0231cc] focus:bg-white focus:outline-none"
                                >
                                  {INVENTARIO_UNIDADES.map((u) => (
                                    <option key={u.value} value={u.value}>
                                      {u.value}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            <input
                              type="text"
                              value={row.observacoes}
                              onChange={(e) =>
                                updatePdfRowField(row.id, 'observacoes', e.target.value)
                              }
                              placeholder="Observações / aplicação / detalhamento (aparece no PDF)..."
                              aria-label={`Observações do item ${idx + 1}`}
                              className="w-full h-8 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 text-[11px] text-slate-700 focus:border-[#0231cc] focus:bg-white focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-sm w-full border border-slate-200 shadow-2xl p-5 space-y-4"
          >
            <div className="space-y-1.5">
              <h4 className="font-display text-sm font-bold text-slate-900">
                Remover item do inventário?
              </h4>
              <p className="text-xs text-slate-600">
                O item <span className="font-semibold">{deleteTarget.descricao}</span> e sua foto serão removidos permanentemente do estoque e do banco de dados.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteItem(deleteTarget.id);
                  setDeleteTarget(null);
                }}
                className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                Confirmar Exclusão
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
