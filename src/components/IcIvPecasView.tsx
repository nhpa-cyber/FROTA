import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleDollarSign,
  Download,
  FileSpreadsheet,
  History,
  Info,
  ListChecks,
  Package,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { IC_IV_MARKET_DATA } from '../data/icIvPecasSeed';
import { LegalizedDocumentRecord, Vehicle } from '../types/fleet';
import {
  IC_IV_STORAGE_KEY,
  IcIvAggregatedProduct,
  IcIvClassification,
  IcIvDraftSupplierRow,
  IcIvImportSummary,
  IcIvState,
  appendLog,
  buildDefaultIcIvState,
  buildQuoteFromDraft,
  calcDraftSupplierTotal,
  computeIcIvAggregates,
  createEmptySupplierRow,
  fmtDate,
  fmtMoney,
  getIndefinidos,
  importGestranArrayBuffer,
  isValidIcIvBackup,
  normDesc,
  parseIcIvStateSafe,
} from '../utils/icIvPecasEngine';

type IcIvTabId =
  | 'painel'
  | 'catalogo'
  | 'cotacao'
  | 'importar'
  | 'revisao'
  | 'mercado'
  | 'backup';

type CatalogFilter = 'todos' | 'unico' | 'baixa';
type SortKey =
  | 'descricao'
  | 'qtd_fornecedores_historico'
  | 'melhor_fornecedor_historico'
  | 'melhor_preco_mediano'
  | 'valor_total_gasto_historico';

interface IcIvPecasViewProps {
  records: LegalizedDocumentRecord[];
  vehicles: Vehicle[];
  onAddRecords: (items: LegalizedDocumentRecord[]) => void;
  onUpdateRecord: (id: string, patch: Partial<LegalizedDocumentRecord>) => void;
  readOnly?: boolean;
  onReadOnlyBlocked?: () => void;
}

const IC_IV_STATE_DOC_ID = 'ic4-workspace-state';

function loadInitialLocalState(): IcIvState {
  if (typeof window === 'undefined') return buildDefaultIcIvState();
  const parsed = parseIcIvStateSafe(window.localStorage.getItem(IC_IV_STORAGE_KEY));
  return parsed ?? buildDefaultIcIvState();
}

export const IcIvPecasView: React.FC<IcIvPecasViewProps> = ({
  records,
  vehicles,
  onAddRecords,
  onUpdateRecord,
  readOnly = false,
  onReadOnlyBlocked,
}) => {
  const [state, setState] = useState<IcIvState>(() => loadInitialLocalState());
  const [activeTab, setActiveTab] = useState<IcIvTabId>('painel');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastSyncedJsonRef = useRef<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 3800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Hydrate and stay in sync with remote Firestore snapshots
  useEffect(() => {
    const remoteDoc = records.find((r) => r.id === IC_IV_STATE_DOC_ID) ?? records[0];
    if (!remoteDoc?.fileDataUrl) return;
    if (remoteDoc.fileDataUrl === lastSyncedJsonRef.current) return;
    const remoteParsed = parseIcIvStateSafe(remoteDoc.fileDataUrl);
    if (remoteParsed) {
      lastSyncedJsonRef.current = remoteDoc.fileDataUrl;
      setState(remoteParsed);
      try {
        window.localStorage.setItem(IC_IV_STORAGE_KEY, remoteDoc.fileDataUrl);
      } catch {
        // Ignore quota errors
      }
    }
  }, [records]);

  const persistState = useCallback(
    (next: IcIvState): boolean => {
      if (readOnly) {
        onReadOnlyBlocked?.();
        return false;
      }
      const serialized = JSON.stringify(next);
      lastSyncedJsonRef.current = serialized;
      setState(next);
      try {
        window.localStorage.setItem(IC_IV_STORAGE_KEY, serialized);
      } catch {
        // Ignore storage quota errors
      }

      const existing = records.find((r) => r.id === IC_IV_STATE_DOC_ID) ?? records[0];
      const nowBr = new Date().toLocaleDateString('pt-BR');
      const notes = `${next.rows.length} lançamentos · ${next.cotacoes.length} cotações`;

      if (existing) {
        onUpdateRecord(existing.id, {
          fileDataUrl: serialized,
          fileSize: serialized.length,
          uploadedAt: nowBr,
          notes,
        });
      } else {
        onAddRecords([
          {
            id: IC_IV_STATE_DOC_ID,
            folder: 'IC IV PEÇAS',
            subfolder: '',
            fileName: 'ic_iv_acompanhamento_pecas.json',
            fileType: 'application/json',
            fileSize: serialized.length,
            plate: 'GERAL',
            expiryDate: '',
            referenceDate: nowBr,
            notes,
            uploadedAt: nowBr,
            fileDataUrl: serialized,
          },
        ]);
      }
      return true;
    },
    [onAddRecords, onReadOnlyBlocked, onUpdateRecord, readOnly, records]
  );

  // Derived aggregations
  const produtos = useMemo(
    () => computeIcIvAggregates(state.rows, state.overrides),
    [state.rows, state.overrides]
  );

  const indefinidos = useMemo(
    () => getIndefinidos(state.rows, state.overrides),
    [state.rows, state.overrides]
  );

  const kpis = useMemo(() => {
    const totalProdutos = produtos.length;
    const totalGasto = produtos.reduce((acc, p) => acc + p.valor_total_gasto_historico, 0);
    const unicoCount = produtos.filter((p) => p.alerta_fornecedor_unico).length;
    const pctUnico = totalProdutos ? (unicoCount / totalProdutos) * 100 : 0;
    const totalCotacoes = state.cotacoes.length;
    return { totalProdutos, totalGasto, unicoCount, pctUnico, totalCotacoes };
  }, [produtos, state.cotacoes.length]);

  const topRiskProducts = useMemo(
    () =>
      produtos
        .filter((p) => p.alerta_fornecedor_unico)
        .sort((a, b) => b.valor_total_gasto_historico - a.valor_total_gasto_historico)
        .slice(0, 8),
    [produtos]
  );

  // Tab 02 · Catálogo state
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogFilter, setCatalogFilter] = useState<CatalogFilter>('todos');
  const [catalogSort, setCatalogSort] = useState<{ key: SortKey; dir: 1 | -1 }>({
    key: 'valor_total_gasto_historico',
    dir: -1,
  });
  const [expandedProductKey, setExpandedProductKey] = useState<string | null>(null);

  const filteredCatalog = useMemo(() => {
    let list = [...produtos];
    if (catalogSearch.trim()) {
      const q = normDesc(catalogSearch);
      list = list.filter((p) => normDesc(p.descricao).includes(q));
    }
    if (catalogFilter === 'unico') {
      list = list.filter((p) => p.alerta_fornecedor_unico);
    } else if (catalogFilter === 'baixa') {
      list = list.filter((p) => p.confianca_melhor_fornecedor === 'baixa');
    }

    const STRING_KEYS = new Set<SortKey>(['descricao', 'melhor_fornecedor_historico']);
    list.sort((a, b) => {
      const k = catalogSort.key;
      const va = a[k];
      const vb = b[k];
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      if (STRING_KEYS.has(k)) {
        return catalogSort.dir * String(va).localeCompare(String(vb), 'pt-BR');
      }
      return catalogSort.dir * (Number(va) - Number(vb));
    });

    return list;
  }, [produtos, catalogSearch, catalogFilter, catalogSort]);

  const handleSort = (key: SortKey) => {
    setCatalogSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 1 ? -1 : 1 } : { key, dir: 1 }
    );
  };

  // Tab 03 · Nova Cotação state
  const quoteRowCounterRef = useRef(3);
  const [cotProduto, setCotProduto] = useState('');
  const [cotPlaca, setCotPlaca] = useState('');
  const [cotJustificativa, setCotJustificativa] = useState('');
  const [draftRows, setDraftRows] = useState<IcIvDraftSupplierRow[]>(() => [
    createEmptySupplierRow('q-0'),
    createEmptySupplierRow('q-1'),
    createEmptySupplierRow('q-2'),
  ]);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const justificativaRef = useRef<HTMLTextAreaElement | null>(null);

  const matchedQuoteProduct = useMemo<IcIvAggregatedProduct | null>(() => {
    if (!cotProduto.trim()) return null;
    const dn = normDesc(cotProduto);
    return produtos.find((p) => p.descricao_norm === dn) ?? null;
  }, [cotProduto, produtos]);

  const bestDraftRowUid = useMemo(() => {
    const valid = draftRows
      .map((r) => ({
        uid: r.uid,
        preco: parseFloat(r.preco) || 0,
        total: calcDraftSupplierTotal(r),
      }))
      .filter((x) => x.preco > 0);
    if (valid.length === 0) return null;
    return valid.reduce((a, b) => (b.total < a.total ? b : a)).uid;
  }, [draftRows]);

  const handleAddDraftRow = () => {
    const idx = quoteRowCounterRef.current++;
    setDraftRows((prev) => [...prev, createEmptySupplierRow(`q-${idx}`)]);
  };

  const handleUpdateDraftRow = (
    uid: string,
    field: keyof Omit<IcIvDraftSupplierRow, 'uid'>,
    value: string
  ) => {
    setQuoteError(null);
    setDraftRows((prev) => prev.map((r) => (r.uid === uid ? { ...r, [field]: value } : r)));
  };

  const handleRemoveDraftRow = (uid: string) => {
    setQuoteError(null);
    setDraftRows((prev) => prev.filter((r) => r.uid !== uid));
  };

  const handleSaveQuote = () => {
    const res = buildQuoteFromDraft({
      desc: cotProduto,
      placa: cotPlaca,
      justificativa: cotJustificativa,
      draftRows,
    });
    if ('error' in res) {
      setQuoteError(res.error);
      if (res.focusJustificativa) {
        justificativaRef.current?.focus();
      }
      return;
    }

    const nextState: IcIvState = {
      ...state,
      rows: [...state.rows, ...res.addedRows],
      cotacoes: [...state.cotacoes, res.quote],
      logs: appendLog(
        state.logs,
        `Cotação registrada: "${res.quote.descricao}" — vencedor ${res.quote.vencedor} (${fmtMoney(
          res.quote.total_vencedor
        )}), ${res.quote.fornecedores.length} fornecedor(es) cotado(s).`
      ),
    };

    if (!persistState(nextState)) return;
    setQuoteError(null);
    setCotProduto('');
    setCotPlaca('');
    setCotJustificativa('');
    const baseIdx = quoteRowCounterRef.current;
    quoteRowCounterRef.current += 3;
    setDraftRows([
      createEmptySupplierRow(`q-${baseIdx}`),
      createEmptySupplierRow(`q-${baseIdx + 1}`),
      createEmptySupplierRow(`q-${baseIdx + 2}`),
    ]);
    showToast('Cotação salva e incorporada ao histórico da peça.');
  };

  const startQuoteForProduct = (descricao: string) => {
    setCotProduto(descricao);
    setQuoteError(null);
    setActiveTab('cotacao');
  };

  // Tab 04 · Importar GESTRAN state
  const [isDraggingXlsx, setIsDraggingXlsx] = useState(false);
  const [importSummary, setImportSummary] = useState<IcIvImportSummary | null>(null);
  const gestranInputRef = useRef<HTMLInputElement | null>(null);

  const handleGestranFile = async (file: File) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      const { nextState, summary } = importGestranArrayBuffer(buffer, state);
      setImportSummary(summary);
      if (nextState && persistState(nextState)) {
        showToast('Planilha GESTRAN processada e salva no banco de dados.');
      }
    } catch (err) {
      setImportSummary({
        error:
          'Falha ao ler o arquivo selecionado: ' +
          (err instanceof Error ? err.message : String(err)),
      });
    }
  };

  // Tab 05 · Revisão manual
  const handleClassifyIndefinido = (descNorm: string, tipo: IcIvClassification) => {
    const nextState: IcIvState = {
      ...state,
      overrides: {
        ...state.overrides,
        [descNorm]: tipo,
      },
      logs: appendLog(
        state.logs,
        `Item "${descNorm}" classificado manualmente como ${tipo}.`
      ),
    };
    if (persistState(nextState)) {
      showToast(`Classificação salva (${tipo}).`);
    }
  };

  // Tab 07 · Backup
  const [backupError, setBackupError] = useState<string | null>(null);
  const [pendingRestoreBackup, setPendingRestoreBackup] = useState<{
    fileName: string;
    data: IcIvState;
  } | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `frotacerto_ic_iv_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup JSON exportado.');
  };

  const handleSelectRestoreFile = async (file: File) => {
    setBackupError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const err = isValidIcIvBackup(parsed);
      if (err) {
        setBackupError(`Não foi possível restaurar este arquivo de backup (${err}). Nada foi alterado.`);
        return;
      }
      const st = parsed as IcIvState;
      setPendingRestoreBackup({
        fileName: file.name,
        data: {
          version: typeof st.version === 'number' ? st.version : 1,
          rows: st.rows,
          cotacoes: st.cotacoes,
          overrides: st.overrides ?? {},
          logs: Array.isArray(st.logs) ? st.logs : [],
        },
      });
    } catch (e) {
      setBackupError(
        `Não foi possível ler este arquivo de backup (${
          e instanceof Error ? e.message : 'JSON inválido'
        }). Nada foi alterado.`
      );
    } finally {
      if (restoreInputRef.current) restoreInputRef.current.value = '';
    }
  };

  const confirmRestoreBackup = () => {
    if (!pendingRestoreBackup) return;
    const restored: IcIvState = {
      ...pendingRestoreBackup.data,
      logs: appendLog(
        pendingRestoreBackup.data.logs,
        `Backup "${pendingRestoreBackup.fileName}" restaurado (${pendingRestoreBackup.data.rows.length} lançamentos).`
      ),
    };
    if (!persistState(restored)) return;
    setPendingRestoreBackup(null);
    setBackupError(null);
    showToast('Backup restaurado com sucesso.');
  };

  const confirmResetToOriginal = () => {
    const fresh = buildDefaultIcIvState();
    if (!persistState(fresh)) return;
    setConfirmResetOpen(false);
    setImportSummary(null);
    showToast('Base restaurada ao padrão original GESTRAN.');
  };

  const TABS: {
    id: IcIvTabId;
    label: string;
    badge?: number;
  }[] = [
    { id: 'painel', label: '01 · Painel' },
    { id: 'catalogo', label: '02 · Catálogo de Peças', badge: produtos.length },
    { id: 'cotacao', label: '03 · Nova Cotação', badge: state.cotacoes.length },
    { id: 'importar', label: '04 · Importar GESTRAN' },
    { id: 'revisao', label: '05 · Itens p/ Revisão', badge: indefinidos.length },
    { id: 'mercado', label: '06 · Preço de Mercado (Pneus)' },
    { id: 'backup', label: '07 · Backup' },
  ];

  const todayDisplay = useMemo(() => new Date().toLocaleDateString('pt-BR'), []);

  return (
    <div className="flex-1 flex flex-col gap-3">
      {/* Module Header Banner & Tab Rail */}
      <section className="rounded-xl bg-white border border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-4 py-3 bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#1445EB] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-sm sm:text-base font-bold tracking-[0.015em] [word-spacing:0.12em] truncate">
              2.4 · Item 6 — A UNIDADE ESTÁ ACOMPANHANDO O IC (IV)
            </h2>
            <p className="text-[0.74rem] text-blue-100/90 truncate">
              Bloco 2 · Parte 2.4 · Item 6 — Painel de Cotação &amp; Compra de Peças (Base GESTRAN · Revenda Pau Brasil)
            </p>
          </div>
          <div className="text-[0.73rem] font-mono-tabular text-blue-100/90 whitespace-nowrap">
            {state.rows.length} lançamentos · atualizado em {todayDisplay}
          </div>
        </div>

        {/* 7 Tabs Navigation */}
        <div className="px-3 py-2 bg-[#F4F8FE] border-t border-slate-200/80 overflow-x-auto">
          <nav
            aria-label="Abas do acompanhamento IC (IV)"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#E8F0FA] border border-[#D4E1F4] min-w-max"
          >
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#0231cc] text-white font-semibold shadow-sm'
                      : 'text-slate-700 font-medium hover:text-[#012499] hover:bg-white'
                  }`}
                >
                  <span>{tab.label}</span>
                  {typeof tab.badge === 'number' && tab.badge > 0 && (
                    <span
                      className={`font-mono-tabular text-[0.68rem] ${
                        isActive ? 'text-blue-200' : 'text-slate-400'
                      }`}
                    >
                      ({tab.badge})
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </section>

      {/* Toast Feedback */}
      {toastMsg && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 flex items-center justify-between gap-3 shadow-xs"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastMsg}</span>
          </span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            aria-label="Fechar aviso"
            className="text-emerald-600 hover:text-emerald-900 p-0.5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ================= TAB 01: PAINEL ================= */}
      {activeTab === 'painel' && (
        <div className="flex flex-col gap-3">
          <section
            aria-label="Indicadores de acompanhamento de peças"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5"
          >
            <div className="rounded-xl bg-white border border-slate-200/90 px-4 py-3 shadow-[0_1px_4px_rgba(15,23,42,0.04)] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[0.68rem] font-bold uppercase tracking-wider text-slate-400">
                  Peças catalogadas
                </div>
                <div className="font-mono-tabular text-xl font-bold text-[#012499] mt-0.5">
                  {kpis.totalProdutos}
                </div>
              </div>
              <div className="w-9 h-9 rounded-lg bg-[#E6F0FD] text-[#2455F5] flex items-center justify-center shrink-0">
                <Package className="w-4 h-4" />
              </div>
            </div>

            <div className="rounded-xl bg-white border border-slate-200/90 px-4 py-3 shadow-[0_1px_4px_rgba(15,23,42,0.04)] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[0.68rem] font-bold uppercase tracking-wider text-slate-400">
                  Gasto histórico em peças
                </div>
                <div className="font-mono-tabular text-lg font-bold text-[#012499] mt-0.5 truncate">
                  {fmtMoney(kpis.totalGasto)}
                </div>
              </div>
              <div className="w-9 h-9 rounded-lg bg-[#E6F0FD] text-[#2455F5] flex items-center justify-center shrink-0">
                <CircleDollarSign className="w-4 h-4" />
              </div>
            </div>

            <div className="rounded-xl bg-white border border-slate-200/90 px-4 py-3 shadow-[0_1px_4px_rgba(15,23,42,0.04)] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[0.68rem] font-bold uppercase tracking-wider text-slate-400">
                  Fornecedor único
                </div>
                <div className="font-mono-tabular text-xl font-bold text-amber-700 mt-0.5">
                  {kpis.unicoCount}{' '}
                  <span className="text-xs font-medium text-slate-400">
                    ({kpis.pctUnico.toFixed(0)}%)
                  </span>
                </div>
              </div>
              <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 border border-amber-200/70 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
            </div>

            <div className="rounded-xl bg-white border border-slate-200/90 px-4 py-3 shadow-[0_1px_4px_rgba(15,23,42,0.04)] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[0.68rem] font-bold uppercase tracking-wider text-slate-400">
                  Cotações registradas
                </div>
                <div className="font-mono-tabular text-xl font-bold text-emerald-700 mt-0.5">
                  {kpis.totalCotacoes}
                </div>
              </div>
              <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-200/70 flex items-center justify-center shrink-0">
                <BarChart3 className="w-4 h-4" />
              </div>
            </div>
          </section>

          <section className="rounded-xl bg-white border border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.04)] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-[#012499]">
                  Prioridade de negociação
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Maior gasto histórico + fornecedor único — cote estas peças primeiro para ampliar concorrência.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('catalogo')}
                className="px-3 py-1.5 rounded-lg bg-[#EEF4FC] hover:bg-[#DFEBFB] text-[#0231cc] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Ver catálogo completo
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200 text-[0.7rem] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-4">Peça</th>
                    <th className="py-2.5 px-4">Fornecedor único</th>
                    <th className="py-2.5 px-4 text-right">Gasto histórico</th>
                    <th className="py-2.5 px-4 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {topRiskProducts.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 px-4 text-center text-slate-400">
                        Nenhum item de fornecedor único identificado.
                      </td>
                    </tr>
                  ) : (
                    topRiskProducts.map((p) => (
                      <tr
                        key={p.descricao_norm}
                        className="hover:bg-amber-50/40 transition-colors"
                      >
                        <td className="py-2.5 px-4 font-semibold text-[#012499]">
                          {p.descricao}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">
                          {p.fornecedores[0]?.fornecedor ?? '—'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold text-rose-700">
                          {fmtMoney(p.valor_total_gasto_historico)}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => startQuoteForProduct(p.descricao)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0231cc] hover:bg-[#2455F5] text-white text-[0.72rem] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Cotar peça
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ================= TAB 02: CATÁLOGO DE PEÇAS ================= */}
      {activeTab === 'catalogo' && (
        <section className="rounded-xl bg-white border border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="p-4 border-b border-slate-200/80 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-[#012499]">
                  Catálogo de Peças
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {produtos.length} peças com histórico de compra. Clique em uma linha para abrir o comparativo por fornecedor e lançamentos.
                </p>
              </div>
              <span className="font-mono-tabular text-xs text-slate-500">
                Exibindo {filteredCatalog.length} de {produtos.length}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="relative flex-1">
                <Search
                  aria-hidden="true"
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="text"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder="Buscar peça (ex: filtro de ar, bateria, pneu...)"
                  className="w-full h-9 pl-9 pr-8 rounded-lg border border-slate-300 bg-white text-xs text-[#012499] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                />
                {catalogSearch && (
                  <button
                    type="button"
                    onClick={() => setCatalogSearch('')}
                    aria-label="Limpar busca"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200/80 shrink-0">
                {(
                  [
                    { id: 'todos', label: 'Todos' },
                    { id: 'unico', label: 'Fornecedor único' },
                    { id: 'baixa', label: 'Baixa confiança' },
                  ] as const
                ).map((flt) => (
                  <button
                    key={flt.id}
                    type="button"
                    onClick={() => setCatalogFilter(flt.id)}
                    className={`px-2.5 py-1 rounded-md text-xs whitespace-nowrap transition-colors cursor-pointer ${
                      catalogFilter === flt.id
                        ? 'bg-white text-[#012499] font-semibold shadow-xs'
                        : 'text-slate-600 hover:text-[#012499]'
                    }`}
                  >
                    {flt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[62vh]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-[0.7rem] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-2.5 px-4">
                    <button
                      type="button"
                      onClick={() => handleSort('descricao')}
                      className="inline-flex items-center gap-1 hover:text-[#012499] cursor-pointer"
                    >
                      <span>Peça</span>
                      <ArrowDownUp className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => handleSort('qtd_fornecedores_historico')}
                      className="inline-flex items-center gap-1 hover:text-[#012499] cursor-pointer"
                    >
                      <span>Fornecedores</span>
                      <ArrowDownUp className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => handleSort('melhor_fornecedor_historico')}
                      className="inline-flex items-center gap-1 hover:text-[#012499] cursor-pointer"
                    >
                      <span>Melhor fornecedor histórico</span>
                      <ArrowDownUp className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('melhor_preco_mediano')}
                      className="inline-flex items-center gap-1 hover:text-[#012499] cursor-pointer ml-auto"
                    >
                      <span>Preço mediano</span>
                      <ArrowDownUp className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('valor_total_gasto_historico')}
                      className="inline-flex items-center gap-1 hover:text-[#012499] cursor-pointer ml-auto"
                    >
                      <span>Gasto histórico</span>
                      <ArrowDownUp className="w-3 h-3" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCatalog.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 px-4 text-center text-slate-400">
                      Nenhuma peça encontrada com os filtros atuais.
                    </td>
                  </tr>
                ) : (
                  filteredCatalog.map((p) => {
                    const isOpen = expandedProductKey === p.descricao_norm;
                    const recentRows = state.rows
                      .filter((r) => r.descricao_norm === p.descricao_norm)
                      .sort((a, b) => (a.data < b.data ? 1 : -1))
                      .slice(0, 25);

                    return (
                      <React.Fragment key={p.descricao_norm}>
                        <tr
                          onClick={() =>
                            setExpandedProductKey((prev) =>
                              prev === p.descricao_norm ? null : p.descricao_norm
                            )
                          }
                          className={`cursor-pointer transition-colors ${
                            isOpen
                              ? 'bg-[#EEF4FC]'
                              : p.alerta_fornecedor_unico
                                ? 'bg-amber-50/35 hover:bg-amber-50/70'
                                : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-2.5 px-4 font-semibold text-[#012499]">
                            <span className="inline-flex items-center gap-1.5">
                              {isOpen ? (
                                <ChevronUp className="w-3.5 h-3.5 text-[#2455F5] shrink-0" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              )}
                              <span>{p.descricao}</span>
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono-tabular text-slate-700">
                            {p.qtd_fornecedores_historico}
                            {p.alerta_fornecedor_unico && (
                              <span className="ml-1.5 text-[0.68rem] font-semibold text-amber-700">
                                · único
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">
                            {p.melhor_fornecedor_historico ?? (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-tabular text-slate-700">
                            {fmtMoney(p.melhor_preco_mediano)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold text-[#012499]">
                            {fmtMoney(p.valor_total_gasto_historico)}
                          </td>
                        </tr>

                        {isOpen && (
                          <tr className="bg-[#F8FBFF]">
                            <td colSpan={5} className="p-4 border-b border-slate-200">
                              <div className="flex flex-col gap-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#012499]">
                                    Comparativo por fornecedor
                                  </h4>
                                  <button
                                    type="button"
                                    onClick={() => startQuoteForProduct(p.descricao)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0231cc] hover:bg-[#2455F5] text-white text-xs font-semibold transition-colors cursor-pointer"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Nova cotação para esta peça</span>
                                  </button>
                                </div>

                                <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                                  <table className="w-full text-left border-collapse text-[0.74rem]">
                                    <thead>
                                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[0.66rem] font-bold">
                                        <th className="py-2 px-3">Fornecedor</th>
                                        <th className="py-2 px-2">Nº compras</th>
                                        <th className="py-2 px-2 text-right">Mediana</th>
                                        <th className="py-2 px-2 text-right">Média</th>
                                        <th className="py-2 px-2 text-right">Mín–Máx</th>
                                        <th className="py-2 px-2 text-right">Mais recente</th>
                                        <th className="py-2 px-2">Data</th>
                                        <th className="py-2 px-3">Confiança</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {p.fornecedores
                                        .slice()
                                        .sort((a, b) => a.preco_mediana - b.preco_mediana)
                                        .map((f) => (
                                          <tr key={f.fornecedor}>
                                            <td className="py-2 px-3 font-medium text-[#012499]">
                                              {f.fornecedor}
                                            </td>
                                            <td className="py-2 px-2 font-mono-tabular">
                                              {f.ocorrencias}
                                            </td>
                                            <td className="py-2 px-2 text-right font-mono-tabular font-semibold">
                                              {fmtMoney(f.preco_mediana)}
                                            </td>
                                            <td className="py-2 px-2 text-right font-mono-tabular">
                                              {fmtMoney(f.preco_medio)}
                                            </td>
                                            <td className="py-2 px-2 text-right font-mono-tabular text-slate-500">
                                              {fmtMoney(f.preco_min)} – {fmtMoney(f.preco_max)}
                                            </td>
                                            <td className="py-2 px-2 text-right font-mono-tabular">
                                              {fmtMoney(f.preco_recente)}
                                            </td>
                                            <td className="py-2 px-2 font-mono-tabular text-slate-500">
                                              {fmtDate(f.ultima_data)}
                                            </td>
                                            <td className="py-2 px-3 capitalize font-semibold">
                                              <span
                                                className={
                                                  f.confianca === 'alta'
                                                    ? 'text-emerald-700'
                                                    : f.confianca === 'media'
                                                      ? 'text-amber-700'
                                                      : 'text-rose-700'
                                                }
                                              >
                                                {f.confianca}
                                              </span>
                                            </td>
                                          </tr>
                                        ))}
                                    </tbody>
                                  </table>
                                </div>

                                <div>
                                  <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#012499] mb-2">
                                    Últimos lançamentos ({recentRows.length})
                                  </h4>
                                  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                                    <table className="w-full text-left border-collapse text-[0.74rem]">
                                      <thead>
                                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[0.66rem] font-bold">
                                          <th className="py-2 px-3">Data</th>
                                          <th className="py-2 px-2">Placa</th>
                                          <th className="py-2 px-2">Fornecedor</th>
                                          <th className="py-2 px-2 text-right">Qtd</th>
                                          <th className="py-2 px-2 text-right">Vlr. Unit.</th>
                                          <th className="py-2 px-3 text-right">Vlr. Total</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {recentRows.map((r, rIdx) => (
                                          <tr key={`${r.id_linha}-${r.data}-${rIdx}`}>
                                            <td className="py-1.5 px-3 font-mono-tabular">
                                              {fmtDate(r.data)}
                                            </td>
                                            <td className="py-1.5 px-2 font-mono-tabular font-semibold text-[#012499]">
                                              {r.placa || '—'}
                                            </td>
                                            <td className="py-1.5 px-2 text-slate-700">
                                              {r.fornecedor}
                                            </td>
                                            <td className="py-1.5 px-2 text-right font-mono-tabular">
                                              {r.quantidade}
                                            </td>
                                            <td className="py-1.5 px-2 text-right font-mono-tabular">
                                              {fmtMoney(r.valor_unitario)}
                                            </td>
                                            <td className="py-1.5 px-3 text-right font-mono-tabular font-semibold">
                                              {fmtMoney(r.valor_total)}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ================= TAB 03: NOVA COTAÇÃO ================= */}
      {activeTab === 'cotacao' && (
        <div className="flex flex-col gap-3">
          <section className="rounded-xl bg-white border border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.04)] p-4 sm:p-5">
            <h3 className="font-display text-sm font-bold text-[#012499]">
              Nova Cotação
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 mb-4">
              Cadastre no mínimo 3 fornecedores antes de decidir a compra. O sistema destaca automaticamente o menor total.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
              <div className="md:col-span-2">
                <label className="block text-[0.7rem] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Peça / Descrição
                </label>
                <input
                  type="text"
                  list="ic4-produto-list"
                  value={cotProduto}
                  onChange={(e) => {
                    setQuoteError(null);
                    setCotProduto(e.target.value);
                  }}
                  placeholder="Digite ou selecione uma peça do catálogo..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-[#012499] focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                />
                <datalist id="ic4-produto-list">
                  {produtos.map((p) => (
                    <option key={p.descricao_norm} value={p.descricao} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-[0.7rem] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Placa do veículo (opcional)
                </label>
                <input
                  type="text"
                  list="ic4-placa-list"
                  value={cotPlaca}
                  onChange={(e) => setCotPlaca(e.target.value.toUpperCase())}
                  placeholder="Ex: NPR2601"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-mono-tabular uppercase text-[#012499] focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                />
                <datalist id="ic4-placa-list">
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.plate}>
                      {v.manufacturerModel}
                    </option>
                  ))}
                </datalist>
              </div>
            </div>

            {matchedQuoteProduct && (
              <div className="mb-3 rounded-lg border border-[#CFE0F5] bg-[#F4F8FE] px-3.5 py-2.5 text-xs text-[#012499] flex items-start gap-2.5">
                <Info className="w-4 h-4 text-[#2455F5] shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Histórico:</span> melhor preço mediano já pago foi{' '}
                  <span className="font-mono-tabular font-bold">
                    {fmtMoney(matchedQuoteProduct.melhor_preco_mediano)}
                  </span>{' '}
                  com{' '}
                  <span className="font-bold">
                    {matchedQuoteProduct.melhor_fornecedor_historico || '—'}
                  </span>{' '}
                  ({matchedQuoteProduct.qtd_fornecedores_historico} fornecedor(es) no histórico). Use como referência ao cotar.
                </div>
              </div>
            )}

            <div className="space-y-2.5 mb-3">
              {draftRows.map((row) => {
                const total = calcDraftSupplierTotal(row);
                const isBest = bestDraftRowUid === row.uid;
                return (
                  <div
                    key={row.uid}
                    className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end p-3 rounded-xl border transition-colors ${
                      isBest
                        ? 'bg-emerald-50/70 border-emerald-300'
                        : 'bg-slate-50/70 border-slate-200/90'
                    }`}
                  >
                    <div className="lg:col-span-3">
                      <label className="block text-[0.66rem] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Fornecedor
                      </label>
                      <input
                        type="text"
                        value={row.fornecedor}
                        onChange={(e) =>
                          handleUpdateDraftRow(row.uid, 'fornecedor', e.target.value)
                        }
                        placeholder="Nome do fornecedor"
                        className="w-full h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-[#012499] focus:outline-none focus:border-[#2455F5]"
                      />
                    </div>

                    <div className="lg:col-span-2">
                      <label className="block text-[0.66rem] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Preço unit. (R$)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={row.preco}
                        onChange={(e) => handleUpdateDraftRow(row.uid, 'preco', e.target.value)}
                        placeholder="0,00"
                        className="w-full h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-mono-tabular text-[#012499] focus:outline-none focus:border-[#2455F5]"
                      />
                    </div>

                    <div className="lg:col-span-1">
                      <label className="block text-[0.66rem] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Qtd.
                      </label>
                      <input
                        type="number"
                        step="1"
                        min="1"
                        value={row.qtd}
                        onChange={(e) => handleUpdateDraftRow(row.uid, 'qtd', e.target.value)}
                        className="w-full h-8 px-2 rounded-lg border border-slate-300 bg-white text-xs font-mono-tabular text-[#012499] focus:outline-none focus:border-[#2455F5]"
                      />
                    </div>

                    <div className="lg:col-span-1">
                      <label className="block text-[0.66rem] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Frete (R$)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={row.frete}
                        onChange={(e) => handleUpdateDraftRow(row.uid, 'frete', e.target.value)}
                        className="w-full h-8 px-2 rounded-lg border border-slate-300 bg-white text-xs font-mono-tabular text-[#012499] focus:outline-none focus:border-[#2455F5]"
                      />
                    </div>

                    <div className="lg:col-span-2">
                      <label className="block text-[0.66rem] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Prazo entrega
                      </label>
                      <input
                        type="text"
                        value={row.prazo}
                        onChange={(e) => handleUpdateDraftRow(row.uid, 'prazo', e.target.value)}
                        placeholder="Ex: 2 dias"
                        className="w-full h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-[#012499] focus:outline-none focus:border-[#2455F5]"
                      />
                    </div>

                    <div className="lg:col-span-1">
                      <label className="block text-[0.66rem] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Pagto.
                      </label>
                      <input
                        type="text"
                        value={row.pagamento}
                        onChange={(e) =>
                          handleUpdateDraftRow(row.uid, 'pagamento', e.target.value)
                        }
                        placeholder="30d"
                        className="w-full h-8 px-2 rounded-lg border border-slate-300 bg-white text-xs text-[#012499] focus:outline-none focus:border-[#2455F5]"
                      />
                    </div>

                    <div className="lg:col-span-2 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[0.66rem] font-bold uppercase tracking-wider text-slate-500">
                          Total
                        </div>
                        <div className="font-mono-tabular text-sm font-bold text-[#012499]">
                          {fmtMoney(total)}
                        </div>
                        {isBest && (
                          <div className="text-[0.66rem] font-bold uppercase tracking-wide text-emerald-700 inline-flex items-center gap-1">
                            <Sparkles className="w-3 h-3" />
                            <span>Menor total</span>
                          </div>
                        )}
                      </div>

                      {draftRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveDraftRow(row.uid)}
                          title="Remover linha"
                          aria-label="Remover fornecedor"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3 mb-4">
              <button
                type="button"
                onClick={handleAddDraftRow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#012499] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar fornecedor</span>
              </button>

              {draftRows.length < 3 && (
                <span className="text-xs font-medium text-amber-700">
                  Recomendado cotar ao menos 3 fornecedores ({draftRows.length} preenchido
                  {draftRows.length === 1 ? '' : 's'}).
                </span>
              )}
            </div>

            <div className="mb-3">
              <label className="block text-[0.7rem] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Justificativa (obrigatório se cotar menos de 3 ou não escolher o menor total)
              </label>
              <textarea
                ref={justificativaRef}
                rows={2}
                value={cotJustificativa}
                onChange={(e) => {
                  setQuoteError(null);
                  setCotJustificativa(e.target.value);
                }}
                placeholder="Ex: menor preço, mas prazo de entrega inviável — optamos pelo 2º colocado por disponibilidade imediata."
                className="w-full p-2.5 rounded-lg border border-slate-300 bg-white text-xs text-[#012499] focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
              />
            </div>

            {quoteError && (
              <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{quoteError}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleSaveQuote}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#2455F5] hover:brightness-110 text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Salvar cotação e registrar compra</span>
            </button>
          </section>

          <section className="rounded-xl bg-white border border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.04)] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200/80 flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[#012499]">
                Histórico de cotações registradas ({state.cotacoes.length})
              </h3>
            </div>
            <div className="overflow-x-auto max-h-[48vh]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[0.7rem] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4">Data</th>
                    <th className="py-2.5 px-3">Peça</th>
                    <th className="py-2.5 px-3">Placa</th>
                    <th className="py-2.5 px-3">Fornecedores cotados</th>
                    <th className="py-2.5 px-3">Vencedor</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                    <th className="py-2.5 px-4">Justificativa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {state.cotacoes.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 px-4 text-center text-slate-400">
                        Nenhuma cotação registrada ainda.
                      </td>
                    </tr>
                  ) : (
                    state.cotacoes
                      .slice()
                      .reverse()
                      .map((c, idx) => (
                        <tr key={`${c.data}-${c.descricao}-${idx}`} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-mono-tabular whitespace-nowrap">
                            {fmtDate(c.data)}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[#012499]">
                            {c.descricao}
                          </td>
                          <td className="py-2.5 px-3 font-mono-tabular text-slate-600">
                            {c.placa || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">
                            {c.fornecedores
                              .map((f) => `${f.fornecedor} (${fmtMoney(f.total)})`)
                              .join(', ')}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-emerald-700">
                            {c.vencedor}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold text-[#012499] whitespace-nowrap">
                            {fmtMoney(c.total_vencedor)}
                          </td>
                          <td className="py-2.5 px-4 text-slate-500">
                            {c.justificativa || '—'}
                          </td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ================= TAB 04: IMPORTAR GESTRAN ================= */}
      {activeTab === 'importar' && (
        <section className="rounded-xl bg-white border border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.04)] p-4 sm:p-5 flex flex-col gap-4">
          <div>
            <h3 className="font-display text-sm font-bold text-[#012499]">
              Importar Planilha GESTRAN
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Sempre que exportar uma nova planilha de Ordens de Serviço do GESTRAN, importe aqui para atualizar a base. Lançamentos já existentes são ignorados automaticamente.
            </p>
          </div>

          <div className="rounded-xl border border-[#CFE0F5] bg-[#F4F8FE] px-4 py-3 text-xs text-[#012499] flex items-start gap-2.5">
            <Info className="w-4 h-4 text-[#2455F5] shrink-0 mt-0.5" />
            <div>
              A leitura da planilha <span className="font-semibold">.xlsx / .xls / .xlsm</span> é feita diretamente no seu navegador no mesmo layout padrão de{' '}
              <span className="font-mono-tabular font-semibold">ordens-de-servico-ordens.xlsx</span>, validando todas as 11 colunas obrigatórias antes de atualizar a base.
            </div>
          </div>

          <div
            role="button"
            tabIndex={0}
            onClick={() => gestranInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                gestranInputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingXlsx(true);
            }}
            onDragLeave={() => setIsDraggingXlsx(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingXlsx(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void handleGestranFile(file);
            }}
            className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors cursor-pointer ${
              isDraggingXlsx
                ? 'border-[#2455F5] bg-[#EEF4FC]'
                : 'border-slate-300 bg-slate-50/70 hover:border-[#2455F5] hover:bg-[#F4F8FE]'
            }`}
          >
            <div className="w-11 h-11 rounded-xl bg-[#E6F0FD] text-[#2455F5] flex items-center justify-center mx-auto mb-2.5">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="font-display text-sm font-bold text-[#012499]">
              Arraste o arquivo .xlsx aqui ou clique para selecionar
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Mesmo layout da exportação GESTRAN (Produto/Serviço, Valor Total, Valor Unitário, Fornecedor, Quantidade, Emissão Despesa, Número da OS, Número Serviço, Unidade de Negócio, Número Doc. Despesa, Placa)
            </div>
            <input
              ref={gestranInputRef}
              type="file"
              accept=".xlsx,.xls,.xlsm"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleGestranFile(file);
                e.target.value = '';
              }}
            />
          </div>

          {importSummary && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs flex items-start justify-between gap-3 ${
                importSummary.error
                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {importSummary.error ? (
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                )}
                <div>
                  {importSummary.error ? (
                    <p>{importSummary.error}</p>
                  ) : (
                    <>
                      <p className="font-bold">Importação concluída.</p>
                      <p className="mt-1 font-mono-tabular">
                        + {importSummary.novosProduto} lançamento(s) de peça adicionados ·{' '}
                        {importSummary.duplicadas} duplicado(s) ignorado(s) ·{' '}
                        {importSummary.novosServico} serviço(s) descartados ·{' '}
                        {importSummary.novosEncargo} encargo/taxa descartados ·{' '}
                        {importSummary.novosIndefinido} item(ns) para revisão manual.
                      </p>
                    </>
                  )}
                </div>
              </div>

              {(importSummary.novosIndefinido ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('revisao')}
                  className="px-3 py-1.5 rounded-lg bg-[#0231cc] text-white font-semibold whitespace-nowrap cursor-pointer"
                >
                  Ir para Revisão
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {/* ================= TAB 05: ITENS P/ REVISÃO ================= */}
      {activeTab === 'revisao' && (
        <section className="rounded-xl bg-white border border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.04)] p-4 sm:p-5 flex flex-col gap-3">
          <div>
            <h3 className="font-display text-sm font-bold text-[#012499]">
              Itens para Revisão Manual
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              A classificação automática (Produto × Serviço) não decidiu com segurança para estes itens. Classifique manualmente — a decisão fica salva para as próximas importações.
            </p>
          </div>

          {indefinidos.length === 0 ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-6 text-center text-xs text-emerald-800 flex flex-col items-center gap-2">
              <ListChecks className="w-6 h-6 text-emerald-600" />
              <span className="font-semibold">
                Nenhum item pendente de classificação manual no momento.
              </span>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {indefinidos.map(([dn, desc]) => (
                <div
                  key={dn}
                  className="px-4 py-3 bg-white flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#012499]">{desc}</div>
                    <div className="text-[0.68rem] font-mono-tabular text-slate-400">{dn}</div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleClassifyIndefinido(dn, 'PRODUTO')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#EEF4FC] hover:bg-[#0231cc] text-[#0231cc] hover:text-white border border-[#CFE0F5] text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Package className="w-3.5 h-3.5" />
                      <span>Produto</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleClassifyIndefinido(dn, 'SERVIÇO')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-700 text-slate-700 hover:text-white border border-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      <span>Serviço</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ================= TAB 06: PREÇO DE MERCADO (PNEUS) ================= */}
      {activeTab === 'mercado' && (
        <div className="flex flex-col gap-3">
          <div className="rounded-xl border border-[#CFE0F5] bg-[#F4F8FE] px-4 py-3 text-xs text-[#012499] flex items-start gap-2.5">
            <Info className="w-4 h-4 text-[#2455F5] shrink-0 mt-0.5" />
            <div>
              <p className="leading-relaxed">{IC_IV_MARKET_DATA.aviso}</p>
              <p className="text-slate-500 mt-1 font-mono-tabular">
                Pesquisa realizada em {fmtDate(IC_IV_MARKET_DATA.pesquisado_em)}. Preços de varejo mudam com frequência — trate como ponto de partida, não como cotação final.
              </p>
            </div>
          </div>

          {IC_IV_MARKET_DATA.itens.map((item) => (
            <section
              key={`${item.medida}-${item.posicao}`}
              className="rounded-xl bg-white border border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.04)] overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-sm font-bold text-[#012499]">
                      {item.medida}
                    </h3>
                    <span className="text-xs font-semibold text-[#2455F5]">
                      · {item.posicao}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Peça atual: {item.peca_atual} — pago hoje:{' '}
                    <span className="font-mono-tabular font-bold text-[#012499]">
                      {fmtMoney(item.preco_atual_mediano)}
                    </span>{' '}
                    (mediana) na <span className="font-semibold">{item.fornecedor_atual}</span> · gasto histórico:{' '}
                    <span className="font-mono-tabular font-semibold">
                      {fmtMoney(item.gasto_historico)}
                    </span>
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[0.7rem] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-2 px-4">Marca</th>
                      <th className="py-2 px-3">Modelo (mesma posição de eixo)</th>
                      <th className="py-2 px-3 text-right">Faixa de preço (varejo)</th>
                      <th className="py-2 px-4 text-right">Comparativo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {item.marcas.map((m) => {
                      const faixa =
                        m.faixa_min == null
                          ? null
                          : m.faixa_min === m.faixa_max
                            ? fmtMoney(m.faixa_min)
                            : `${fmtMoney(m.faixa_min)} – ${fmtMoney(m.faixa_max)}`;
                      const abaixo =
                        m.faixa_min != null && m.faixa_min < item.preco_atual_mediano;
                      return (
                        <tr
                          key={m.marca}
                          className={abaixo ? 'bg-emerald-50/45' : 'hover:bg-slate-50'}
                        >
                          <td className="py-2.5 px-4 font-bold text-[#012499]">{m.marca}</td>
                          <td className="py-2.5 px-3 text-slate-600">{m.modelos}</td>
                          <td className="py-2.5 px-3 text-right font-mono-tabular text-[#012499]">
                            {faixa ?? (
                              <span className="text-slate-400">dado insuficiente</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {abaixo ? (
                              <span className="inline-flex items-center gap-1 text-[0.72rem] font-bold text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Abaixo do atual</span>
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ))}

          <section className="rounded-xl bg-white border border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.04)] p-4">
            <h3 className="font-display text-sm font-bold text-[#012499] mb-2">
              Ainda não pesquisado
            </h3>
            <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600 leading-relaxed">
              {IC_IV_MARKET_DATA.nao_pesquisado.map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {/* ================= TAB 07: BACKUP & HISTÓRICO ================= */}
      {activeTab === 'backup' && (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <section className="rounded-xl bg-white border border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.04)] p-4 flex flex-col justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-bold text-[#012499]">
                  Exportar Backup
                </h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Baixa um arquivo .json com toda a base atual (lançamentos importados + cotações + classificações manuais).
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportBackup}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#0231cc] hover:bg-[#2455F5] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Baixar backup (.json)</span>
              </button>
            </section>

            <section className="rounded-xl bg-white border border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.04)] p-4 flex flex-col justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-bold text-[#012499]">
                  Restaurar Backup
                </h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Carrega um arquivo .json exportado anteriormente para substituir a base atual na plataforma.
                </p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => restoreInputRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#012499] text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>Selecionar arquivo .json</span>
                </button>
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleSelectRestoreFile(file);
                  }}
                />
              </div>
            </section>

            <section className="rounded-xl bg-white border border-rose-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.04)] p-4 flex flex-col justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-bold text-rose-700">
                  Restaurar Base Original
                </h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Apaga cotações e importações adicionadas manualmente e retorna à base original GESTRAN (jan–jul/2026).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restaurar base original</span>
              </button>
            </section>
          </div>

          {backupError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{backupError}</span>
            </div>
          )}

          {pendingRestoreBackup && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="font-bold">Confirmar restauração:</span> o arquivo{' '}
                <span className="font-mono-tabular font-semibold">
                  {pendingRestoreBackup.fileName}
                </span>{' '}
                ({pendingRestoreBackup.data.rows.length} lançamentos) substituirá toda a base atual.
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPendingRestoreBackup(null)}
                  className="px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-amber-900 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={confirmRestoreBackup}
                  className="px-3 py-1.5 rounded-lg bg-[#0231cc] text-white font-semibold cursor-pointer"
                >
                  Confirmar restauração
                </button>
              </div>
            </div>
          )}

          {confirmResetOpen && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-900 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="font-bold">Confirmar restauração original:</span> todas as cotações manuais e importações feitas serão apagadas.
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-rose-300 bg-white text-rose-900 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={confirmResetToOriginal}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
                >
                  Sim, restaurar original
                </button>
              </div>
            </div>
          )}

          <section className="rounded-xl bg-white border border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.04)] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200/80 flex items-center gap-2">
              <History className="w-4 h-4 text-[#2455F5]" />
              <h3 className="font-display text-sm font-bold text-[#012499]">
                Histórico de movimentações recentes ({state.logs.length})
              </h3>
            </div>
            <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
              {state.logs.length === 0 ? (
                <div className="p-4 text-xs text-slate-400">Sem registros no histórico.</div>
              ) : (
                state.logs.map((entry, idx) => (
                  <div
                    key={`${entry.ts}-${idx}`}
                    className="px-4 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1"
                  >
                    <span className="text-[#012499]">{entry.msg}</span>
                    <span className="font-mono-tabular text-[0.7rem] text-slate-400 shrink-0">
                      {new Date(entry.ts).toLocaleString('pt-BR')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
