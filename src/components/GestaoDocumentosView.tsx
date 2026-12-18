import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  Edit3,
  FileSpreadsheet,
  Lock,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  GestaoChecklistKey,
  GestaoChecklistStatus,
  GestaoDocumentoRow,
} from '../types/fleet';
import {
  GESTAO_CHECKLIST_COLUMNS,
  INITIAL_GESTAO_DOCUMENTOS_ROWS,
  createAllOkChecklist,
} from '../data/gestaoDocumentosSeed';
import { getDaysToExpiryInfo } from '../utils/expiryCountdown';
import { formatCurrencyBRL, formatNumberBR } from '../utils/formatters';

interface GestaoDocumentosViewProps {
  rows: GestaoDocumentoRow[];
  onSaveRows: (nextRows: GestaoDocumentoRow[]) => void;
  readOnly?: boolean;
  onReadOnlyBlocked?: () => void;
}

type ViewTab = 'completa' | 'identificacao' | 'vencimentos' | 'fipe' | 'checklist';
type StatusFilter = 'todos' | 'liberado' | 'bloqueado' | 'critico';
type ModalTab = 'identificacao' | 'vencimentos' | 'fipe' | 'checklist';

function normalizeHeaderKey(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

function normalizeChecklistVal(raw: unknown): GestaoChecklistStatus {
  const s = String(raw ?? '').trim().toUpperCase();
  if (s === 'NOK' || s === 'NAO OK' || s === 'NÃO OK') return 'NOK';
  if (s === 'N/A' || s === 'NA') return 'N/A';
  return 'OK';
}

function parseExcelDateCell(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';
  if (typeof raw === 'number' && raw > 1000 && raw < 100000) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const dd = String(parsed.d).padStart(2, '0');
      const mm = String(parsed.m).padStart(2, '0');
      return `${dd}/${mm}/${parsed.y}`;
    }
  }
  const s = String(raw).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  return s;
}

function parsePtBrNumber(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const s = String(raw ?? '')
    .replace(/R\$/gi, '')
    .replace(/\s+/g, '')
    .replace(/\./g, '')
    .replace(',', '.');
  const num = Number(s);
  return Number.isFinite(num) ? num : 0;
}

const DOC_EXPIRY_FIELDS: { field: keyof GestaoDocumentoRow; label: string }[] = [
  { field: 'vencimentoCrlv', label: 'CRLV' },
  { field: 'vencimentoIpva', label: 'IPVA' },
  { field: 'vencimentoCnt', label: 'CNT' },
  { field: 'vencimentoAlvaraSanitario', label: 'Alvará Sanitário' },
  { field: 'vencimentoExtintor', label: 'Extintor' },
];

function getAutoDocumentStatusInfo(row: GestaoDocumentoRow): {
  status: 'Liberado' | 'Bloqueado';
  expiredDocs: string[];
} {
  const expiredDocs: string[] = [];
  for (const { field, label } of DOC_EXPIRY_FIELDS) {
    const val = String(row[field] ?? '');
    const info = getDaysToExpiryInfo(val);
    if (info !== null && info.diffDays <= 0) {
      expiredDocs.push(label);
    }
  }
  return {
    status: expiredDocs.length > 0 ? 'Bloqueado' : 'Liberado',
    expiredDocs,
  };
}

function isDateCritical(dateStr: string): boolean {
  const info = getDaysToExpiryInfo(dateStr);
  return info !== null && info.diffDays <= 30;
}

function hasAnyCriticalExpiry(row: GestaoDocumentoRow): boolean {
  return (
    isDateCritical(row.vencimentoCrlv) ||
    isDateCritical(row.vencimentoIpva) ||
    isDateCritical(row.vencimentoCnt) ||
    isDateCritical(row.vencimentoAlvaraSanitario) ||
    isDateCritical(row.vencimentoExtintor)
  );
}

function createEmptyRow(): GestaoDocumentoRow {
  return {
    id: `gd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    placa: '',
    empresa: 'PBM',
    numeroFrota: '',
    codTipo: 'CM',
    statusOperacional: 'ATIVO',
    setor: 'DISTRIBUIÇÃO',
    tipo: 'CAMINHÃO',
    modelo: '',
    numeroEixos: '2',
    proprioOuTerceiro: 'ADMINISTRADORA',
    fabricante: 'VOLKSWAGEN',
    anoFabricacao: String(new Date().getFullYear()),
    anoModelo: String(new Date().getFullYear()),
    cor: 'BRANCA',
    logomarca: 'Ambev',
    anoOperacao: String(new Date().getFullYear()),
    kmHorasAtual: 0,
    carroceria: 'FECHADA',
    tara: '',
    pbt: '',
    renavam: '',
    chassis: '',
    vencimentoCrlv: '',
    vencimentoIpva: '',
    vencimentoCnt: '',
    vencimentoAlvaraSanitario: '31/12/2026',
    vencimentoExtintor: '',
    numeroSerieExtintor: '',
    valorTabelaFipeNovo: 0,
    valorAtual: 0,
    capacidadeTanqueComb: '275',
    combustivel: 'Diesel S10',
    capacidadePallets: '',
    capacidadeCaixasPeso: '',
    status2: 'EM OPERAÇÃO',
    checklist: createAllOkChecklist(),
    idadeFrotaAnos: '1',
    prazoTrocaAnos: '9',
    prazoTrocaKmHora: '400000',
    mesAnoPrevistoTroca: '',
    anoCompra: '',
    idadeFrotaAnoMeses: '',
    codFipe: '',
    statusFinal: 'Liberado',
  };
}

function getNextChecklistStatus(cur: GestaoChecklistStatus): GestaoChecklistStatus {
  if (cur === 'OK') return 'NOK';
  if (cur === 'NOK') return 'N/A';
  return 'OK';
}

const ExpiryBadgeCell: React.FC<{ value: string }> = ({ value }) => {
  const info = getDaysToExpiryInfo(value);
  if (!value.trim()) {
    return <span className="text-slate-400 font-mono-tabular">—</span>;
  }
  if (!info) {
    return <span className="font-mono-tabular text-slate-700">{value}</span>;
  }
  const toneClass =
    info.diffDays <= 0
      ? 'bg-red-600 text-white border-red-700'
      : info.diffDays <= 30
        ? 'bg-amber-300 text-amber-950 border-amber-400'
        : 'bg-emerald-100 text-emerald-900 border-emerald-200';
  return (
    <span
      title={info.label}
      className={`inline-flex items-center justify-center px-2 py-0.5 rounded-md border text-[11px] font-bold font-mono-tabular whitespace-nowrap ${toneClass}`}
    >
      {value}
    </span>
  );
};

export const GestaoDocumentosView: React.FC<GestaoDocumentosViewProps> = ({
  rows,
  onSaveRows,
  readOnly = false,
  onReadOnlyBlocked,
}) => {
  const [search, setSearch] = useState('');
  const [viewTab, setViewTab] = useState<ViewTab>('completa');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [modalRow, setModalRow] = useState<GestaoDocumentoRow | null>(null);
  const [modalIsNew, setModalIsNew] = useState(false);
  const [modalTab, setModalTab] = useState<ModalTab>('identificacao');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const checkWritable = (): boolean => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return false;
    }
    return true;
  };

  const stats = useMemo(() => {
    const total = rows.length;
    let liberados = 0;
    let bloqueados = 0;
    let criticos = 0;
    for (const r of rows) {
      const auto = getAutoDocumentStatusInfo(r);
      if (auto.status === 'Liberado') liberados++;
      else bloqueados++;
      if (hasAnyCriticalExpiry(r)) criticos++;
    }
    return { total, liberados, bloqueados, criticos };
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      const autoStatus = getAutoDocumentStatusInfo(row).status;
      if (statusFilter === 'liberado' && autoStatus !== 'Liberado') {
        return false;
      }
      if (statusFilter === 'bloqueado' && autoStatus !== 'Bloqueado') {
        return false;
      }
      if (statusFilter === 'critico' && !hasAnyCriticalExpiry(row)) {
        return false;
      }
      if (!q) return true;
      return (
        row.placa.toLowerCase().includes(q) ||
        row.numeroFrota.toLowerCase().includes(q) ||
        row.modelo.toLowerCase().includes(q) ||
        row.logomarca.toLowerCase().includes(q) ||
        row.renavam.toLowerCase().includes(q) ||
        row.chassis.toLowerCase().includes(q) ||
        row.codFipe.toLowerCase().includes(q) ||
        autoStatus.toLowerCase().includes(q)
      );
    });
  }, [rows, search, statusFilter]);

  const handleOpenEditVencimentos = (row: GestaoDocumentoRow) => {
    if (!checkWritable()) return;
    setModalRow({ ...row, checklist: { ...row.checklist } });
    setModalIsNew(false);
    setModalTab('vencimentos');
  };

  const handleCycleChecklistCell = (rowId: string, key: GestaoChecklistKey) => {
    if (!checkWritable()) return;
    const next = rows.map((r) => {
      if (r.id !== rowId) return r;
      return {
        ...r,
        checklist: {
          ...r.checklist,
          [key]: getNextChecklistStatus(r.checklist[key]),
        },
      };
    });
    onSaveRows(next);
  };

  const handleDeleteRow = (rowId: string) => {
    if (!checkWritable()) return;
    onSaveRows(rows.filter((r) => r.id !== rowId));
    setConfirmDeleteId(null);
    if (expandedId === rowId) setExpandedId(null);
    setNotice({ type: 'ok', text: 'Veículo removido da planilha de Gestão de Documentos.' });
  };

  const handleRestoreDefaults = () => {
    if (!checkWritable()) return;
    onSaveRows(INITIAL_GESTAO_DOCUMENTOS_ROWS);
    setConfirmRestore(false);
    setNotice({
      type: 'ok',
      text: 'Base padrão restaurada com todas as 15 placas originais.',
    });
  };

  const handleOpenAdd = () => {
    if (!checkWritable()) return;
    setModalRow(createEmptyRow());
    setModalIsNew(true);
    setModalTab('identificacao');
  };

  const handleOpenEdit = (row: GestaoDocumentoRow) => {
    if (!checkWritable()) return;
    setModalRow({ ...row, checklist: { ...row.checklist } });
    setModalIsNew(false);
    setModalTab('identificacao');
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalRow) return;
    if (!checkWritable()) return;
    const placaClean = modalRow.placa.trim().toUpperCase();
    if (!placaClean) {
      setNotice({ type: 'err', text: 'Informe a placa do veículo antes de salvar.' });
      return;
    }
    const draftRow: GestaoDocumentoRow = {
      ...modalRow,
      placa: placaClean,
    };
    const autoInfo = getAutoDocumentStatusInfo(draftRow);
    const normalizedRow: GestaoDocumentoRow = {
      ...draftRow,
      statusFinal: autoInfo.status,
    };
    if (modalIsNew) {
      onSaveRows([normalizedRow, ...rows]);
      setNotice({
        type: 'ok',
        text: `Veículo ${placaClean} adicionado (${autoInfo.status} automaticamente).`,
      });
    } else {
      onSaveRows(rows.map((r) => (r.id === normalizedRow.id ? normalizedRow : r)));
      setNotice({
        type: 'ok',
        text:
          autoInfo.status === 'Liberado'
            ? `Veículo ${placaClean} salvo e liberado automaticamente com todas as documentações em dia.`
            : `Alterações em ${placaClean} salvas (Bloqueado: ${autoInfo.expiredDocs.join(', ')} vencido(s)).`,
      });
    }
    setModalRow(null);
  };

  const handleExportExcel = () => {
    const aoa: (string | number)[][] = [
      [
        'PLACA',
        'EMPRESA',
        'Nº FROTA',
        'COD.TIPO',
        'PLACA (REF)',
        'STATUS',
        'SETOR',
        'TIPO',
        'MODELO',
        'Nº EIXOS',
        'PRÓPRIO OU TERCEIRO',
        'FABRICANTE',
        'ANO FABRICAÇÃO',
        'ANO MODELO',
        'COR',
        'LOGOMARCA',
        'ANO OPERAÇÃO',
        'KM/HORAS ATUAL',
        'CARROCERIA',
        'TARA',
        'PBT',
        'RENAVAM',
        'CHASSIS',
        'VENCIMENTO CRLV',
        'VENCIMENTO IPVA',
        'VENCIMENTO CNT',
        'VENCIMENTO ALVARÁ VIGILÂNCIA SANITÁRIA',
        'VENCIMENTO EXTINTOR',
        'Nº SÉRIE EXTINTOR',
        'VALOR TABELA FIPE (NOVO)',
        'VALOR ATUAL',
        'CAPACIDADE DO TANQUE COMB',
        'COMBUSTÍVEL',
        'CAPACIDADE (Pallets)',
        'CAPACIDADE CAIXAS / PESO',
        'STATUS2',
        ...GESTAO_CHECKLIST_COLUMNS.map((c) => c.label),
        'IDADE FROTA EM ANOS',
        'PRAZO PARA TROCA EM ANOS',
        'PRAZO PARA TROCA EM KM/HORA',
        'MÊS / ANO PREVISTO PARA TROCA',
        'ANO COMPRA',
        'IDADE FROTA ANO / MESES',
        'COD. FIPE',
        'STATUS FINAL',
      ],
      ...filteredRows.map((r) => [
        r.placa,
        r.empresa,
        r.numeroFrota,
        r.codTipo,
        r.placa,
        r.statusOperacional,
        r.setor,
        r.tipo,
        r.modelo,
        r.numeroEixos,
        r.proprioOuTerceiro,
        r.fabricante,
        r.anoFabricacao,
        r.anoModelo,
        r.cor,
        r.logomarca,
        r.anoOperacao,
        r.kmHorasAtual,
        r.carroceria,
        r.tara,
        r.pbt,
        r.renavam,
        r.chassis,
        r.vencimentoCrlv,
        r.vencimentoIpva,
        r.vencimentoCnt,
        r.vencimentoAlvaraSanitario,
        r.vencimentoExtintor,
        r.numeroSerieExtintor,
        r.valorTabelaFipeNovo,
        r.valorAtual,
        r.capacidadeTanqueComb,
        r.combustivel,
        r.capacidadePallets,
        r.capacidadeCaixasPeso,
        r.status2,
        ...GESTAO_CHECKLIST_COLUMNS.map((c) => r.checklist[c.key]),
        r.idadeFrotaAnos,
        r.prazoTrocaAnos,
        r.prazoTrocaKmHora,
        r.mesAnoPrevistoTroca,
        r.anoCompra,
        r.idadeFrotaAnoMeses,
        r.codFipe,
        getAutoDocumentStatusInfo(r).status,
      ]),
    ];

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Gestao_Documentos');
    XLSX.writeFile(wb, `gestao_documentos_frota_${new Date().toISOString().slice(0, 10)}.xlsx`);
    setNotice({ type: 'ok', text: `Planilha exportada com ${filteredRows.length} veículos.` });
  };

  const handleImportExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!checkWritable()) return;

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      if (!firstSheet) {
        setNotice({ type: 'err', text: 'Nenhuma aba encontrada na planilha enviada.' });
        return;
      }

      const matrix = XLSX.utils.sheet_to_json<unknown[]>(firstSheet, {
        header: 1,
        defval: '',
        raw: true,
      });

      const headerIdx = matrix.findIndex((row) =>
        row.some((cell) => normalizeHeaderKey(String(cell)) === 'PLACA')
      );
      if (headerIdx === -1) {
        setNotice({
          type: 'err',
          text: 'Cabeçalho PLACA não encontrado. Verifique se o arquivo segue a planilha padrão.',
        });
        return;
      }

      const rawHeaders = matrix[headerIdx].map((h) => normalizeHeaderKey(String(h)));
      const dataRows = matrix.slice(headerIdx + 1);

      const findFirstCol = (candidates: string[]): number => {
        for (const c of candidates) {
          const idx = rawHeaders.findIndex((h) => h === c || h.includes(c));
          if (idx !== -1) return idx;
        }
        return -1;
      };
      const findLastCol = (candidates: string[]): number => {
        for (const c of candidates) {
          for (let i = rawHeaders.length - 1; i >= 0; i--) {
            if (rawHeaders[i] === c || rawHeaders[i].includes(c)) return i;
          }
        }
        return -1;
      };

      const colPlaca = findFirstCol(['PLACA']);
      const colEmpresa = findFirstCol(['EMPRESA']);
      const colFrota = findFirstCol(['N FROTA', 'NO FROTA', 'FROTA']);
      const colCodTipo = findFirstCol(['COD TIPO']);
      const colStatusOp = findFirstCol(['STATUS']);
      const colSetor = findFirstCol(['SETOR']);
      const colTipo = findFirstCol(['TIPO']);
      const colModelo = findFirstCol(['MODELO']);
      const colEixos = findFirstCol(['N EIXOS', 'NO EIXOS', 'EIXOS']);
      const colProp = findFirstCol(['PROPRIO OU TERCEIRO']);
      const colFab = findFirstCol(['FABRICANTE']);
      const colAnoFab = findFirstCol(['ANO FABRICACAO']);
      const colAnoMod = findFirstCol(['ANO MODELO']);
      const colCor = findFirstCol(['COR']);
      const colLogo = findFirstCol(['LOGOMARCA']);
      const colAnoOp = findFirstCol(['ANO OPERACAO']);
      const colKm = findFirstCol(['KM HORAS ATUAL', 'KM ATUAL']);
      const colCarroceria = findFirstCol(['CARROCERIA']);
      const colTara = findFirstCol(['TARA']);
      const colPbt = findFirstCol(['PBT']);
      const colRenavam = findFirstCol(['RENAVAM']);
      const colChassis = findFirstCol(['CHASSIS', 'CHASSI']);
      const colCrlv = findFirstCol(['VENCIMENTO CRLV']);
      const colIpva = findFirstCol(['VENCIMENTO IPVA']);
      const colCnt = findFirstCol(['VENCIMENTO CNT']);
      const colAlvara = findFirstCol([
        'VENCIMENTO ALVARA VIGILANCIA SANITARIA',
        'VENCIMENTO ALVARA VIGILANICA SANITARIA',
        'ALVARA VIGILANCIA',
      ]);
      const colExtVenc = findFirstCol(['VENCIMENTO EXTINTOR']);
      const colExtSerie = findFirstCol(['N SERIE EXTINTOR', 'SERIE EXTINTOR']);
      const colFipeNovo = findFirstCol(['VALOR TABELA FIPE']);
      const colValorAtual = findFirstCol(['VALOR ATUAL']);
      const colTanque = findFirstCol(['CAPACIDADE DO TANQUE']);
      const colComb = findFirstCol(['COMBUSTIVEL']);
      const colPallets = findFirstCol(['CAPACIDADE PALLETS']);
      const colCaixas = findFirstCol(['CAPACIDADE CAIXAS']);
      const colStatus2 = findFirstCol(['STATUS2']);
      const colIdadeAnos = findFirstCol(['IDADE FROTA EM ANOS']);
      const colPrazoAnos = findFirstCol(['PRAZO PARA TROCA EM ANOS']);
      const colPrazoKm = findFirstCol(['PRAZO PARA TROCA EM KM']);
      const colPrevTroca = findFirstCol(['MES ANO PREVISTO PARA TROCA']);
      const colAnoCompra = findFirstCol(['ANO COMPRA']);
      const colIdadeMeses = findFirstCol(['IDADE FROTA ANO MESES']);
      const colCodFipe = findFirstCol(['COD FIPE']);
      const colStatusFinal = findLastCol(['STATUS FINAL', 'STATUS']);

      const checklistColMap: Partial<Record<GestaoChecklistKey, number>> = {
        macaco: findFirstCol(['MACACO']),
        chaveRoda: findFirstCol(['CHAVE DE RODA']),
        caboForca: findFirstCol(['CABO DE FORCA']),
        pinoCambao: findFirstCol(['PINO CAMBAO']),
        triangulo: findFirstCol(['TRIANGULO']),
        extintor: findLastCol(['EXTINTOR']),
        cone: findFirstCol(['CONE']),
        tacografo: findFirstCol(['TACOGRAFO']),
        step: findFirstCol(['STEP']),
        pneus: findFirstCol(['PNEUS']),
        plataforma: findFirstCol(['PLATAFORMA']),
        estribo: findFirstCol(['ESTRIBO']),
        kitErgonomico: findFirstCol(['KIT ERGONOMICO']),
        sensorCinto: findFirstCol(['SENSOR DE CINTO']),
      };

      // Avoid mapping "VENCIMENTO EXTINTOR" or "N SERIE EXTINTOR" as the checklist Extintor column
      if (
        checklistColMap.extintor !== undefined &&
        (checklistColMap.extintor === colExtVenc || checklistColMap.extintor === colExtSerie)
      ) {
        const exactExt = rawHeaders.findIndex((h) => h === 'EXTINTOR');
        checklistColMap.extintor = exactExt;
      }

      const byPlate = new Map<string, GestaoDocumentoRow>();
      rows.forEach((r) => byPlate.set(r.placa.trim().toUpperCase(), r));

      let importedCount = 0;

      for (const rawRow of dataRows) {
        const plateRaw = colPlaca >= 0 ? String(rawRow[colPlaca] ?? '').trim().toUpperCase() : '';
        if (!plateRaw || plateRaw === 'PLACA') continue;

        const existing = byPlate.get(plateRaw) ?? {
          ...createEmptyRow(),
          id: `gd-${plateRaw.toLowerCase()}`,
          placa: plateRaw,
        };

        const getStr = (idx: number, fallback: string) =>
          idx >= 0 && String(rawRow[idx] ?? '').trim() !== ''
            ? String(rawRow[idx]).trim()
            : fallback;

        const checklist: Record<GestaoChecklistKey, GestaoChecklistStatus> = {
          ...existing.checklist,
        };
        for (const item of GESTAO_CHECKLIST_COLUMNS) {
          const cIdx = checklistColMap[item.key] ?? -1;
          if (cIdx >= 0 && String(rawRow[cIdx] ?? '').trim() !== '') {
            checklist[item.key] = normalizeChecklistVal(rawRow[cIdx]);
          }
        }

        const statusFinalRaw =
          colStatusFinal >= 0 && colStatusFinal !== colStatusOp
            ? String(rawRow[colStatusFinal] ?? '').trim()
            : '';

        const updated: GestaoDocumentoRow = {
          ...existing,
          placa: plateRaw,
          empresa: getStr(colEmpresa, existing.empresa),
          numeroFrota: getStr(colFrota, existing.numeroFrota),
          codTipo: getStr(colCodTipo, existing.codTipo),
          statusOperacional: getStr(colStatusOp, existing.statusOperacional),
          setor: getStr(colSetor, existing.setor),
          tipo: getStr(colTipo, existing.tipo),
          modelo: getStr(colModelo, existing.modelo),
          numeroEixos: getStr(colEixos, existing.numeroEixos),
          proprioOuTerceiro: getStr(colProp, existing.proprioOuTerceiro),
          fabricante: getStr(colFab, existing.fabricante),
          anoFabricacao: getStr(colAnoFab, existing.anoFabricacao),
          anoModelo: getStr(colAnoMod, existing.anoModelo),
          cor: getStr(colCor, existing.cor),
          logomarca: getStr(colLogo, existing.logomarca),
          anoOperacao: getStr(colAnoOp, existing.anoOperacao),
          kmHorasAtual:
            colKm >= 0 && String(rawRow[colKm] ?? '').trim() !== ''
              ? Math.round(parsePtBrNumber(rawRow[colKm]))
              : existing.kmHorasAtual,
          carroceria: getStr(colCarroceria, existing.carroceria),
          tara: getStr(colTara, existing.tara),
          pbt: getStr(colPbt, existing.pbt),
          renavam: getStr(colRenavam, existing.renavam),
          chassis: getStr(colChassis, existing.chassis),
          vencimentoCrlv:
            colCrlv >= 0 && String(rawRow[colCrlv] ?? '').trim() !== ''
              ? parseExcelDateCell(rawRow[colCrlv])
              : existing.vencimentoCrlv,
          vencimentoIpva:
            colIpva >= 0 && String(rawRow[colIpva] ?? '').trim() !== ''
              ? parseExcelDateCell(rawRow[colIpva])
              : existing.vencimentoIpva,
          vencimentoCnt:
            colCnt >= 0 && String(rawRow[colCnt] ?? '').trim() !== ''
              ? parseExcelDateCell(rawRow[colCnt])
              : existing.vencimentoCnt,
          vencimentoAlvaraSanitario:
            colAlvara >= 0 && String(rawRow[colAlvara] ?? '').trim() !== ''
              ? parseExcelDateCell(rawRow[colAlvara])
              : existing.vencimentoAlvaraSanitario,
          vencimentoExtintor:
            colExtVenc >= 0 && String(rawRow[colExtVenc] ?? '').trim() !== ''
              ? parseExcelDateCell(rawRow[colExtVenc])
              : existing.vencimentoExtintor,
          numeroSerieExtintor: getStr(colExtSerie, existing.numeroSerieExtintor),
          valorTabelaFipeNovo:
            colFipeNovo >= 0 && String(rawRow[colFipeNovo] ?? '').trim() !== ''
              ? parsePtBrNumber(rawRow[colFipeNovo])
              : existing.valorTabelaFipeNovo,
          valorAtual:
            colValorAtual >= 0 && String(rawRow[colValorAtual] ?? '').trim() !== ''
              ? parsePtBrNumber(rawRow[colValorAtual])
              : existing.valorAtual,
          capacidadeTanqueComb: getStr(colTanque, existing.capacidadeTanqueComb),
          combustivel: getStr(colComb, existing.combustivel),
          capacidadePallets: getStr(colPallets, existing.capacidadePallets),
          capacidadeCaixasPeso: getStr(colCaixas, existing.capacidadeCaixasPeso),
          status2: getStr(colStatus2, existing.status2),
          checklist,
          idadeFrotaAnos: getStr(colIdadeAnos, existing.idadeFrotaAnos),
          prazoTrocaAnos: getStr(colPrazoAnos, existing.prazoTrocaAnos),
          prazoTrocaKmHora: getStr(colPrazoKm, existing.prazoTrocaKmHora),
          mesAnoPrevistoTroca: getStr(colPrevTroca, existing.mesAnoPrevistoTroca),
          anoCompra:
            colAnoCompra >= 0 && String(rawRow[colAnoCompra] ?? '').trim() !== ''
              ? parseExcelDateCell(rawRow[colAnoCompra])
              : existing.anoCompra,
          idadeFrotaAnoMeses: getStr(colIdadeMeses, existing.idadeFrotaAnoMeses),
          codFipe: getStr(colCodFipe, existing.codFipe),
          statusFinal: statusFinalRaw || existing.statusFinal,
        };
        updated.statusFinal = getAutoDocumentStatusInfo(updated).status;

        byPlate.set(plateRaw, updated);
        importedCount++;
      }

      if (importedCount === 0) {
        setNotice({ type: 'err', text: 'Nenhuma linha válida de veículo foi encontrada no arquivo.' });
        return;
      }

      onSaveRows(Array.from(byPlate.values()));
      setNotice({
        type: 'ok',
        text: `Importação concluída: ${importedCount} veículos atualizados na planilha.`,
      });
    } catch {
      setNotice({ type: 'err', text: 'Não foi possível ler a planilha enviada.' });
    }
  };

  const showIdent = viewTab === 'completa' || viewTab === 'identificacao';
  const showVenc = viewTab === 'completa' || viewTab === 'vencimentos';
  const showFipe = viewTab === 'completa' || viewTab === 'fipe';
  const showChecklist = viewTab === 'completa' || viewTab === 'checklist';

  const totalVisibleCols =
    2 + // # + sticky PLACA
    (showIdent ? 21 : 0) +
    (showVenc ? 6 : 0) +
    (showFipe ? 14 : 0) +
    (showChecklist ? 14 : 0) +
    2; // sticky STATUS + Ações

  return (
    <div className="flex-1 flex flex-col gap-4 py-1">
      {/* Header Banner */}
      <section className="rounded-2xl bg-gradient-to-r from-[#0231cc] via-[#012499] to-[#0231cc] px-5 py-4 sm:px-6 sm:py-5 shadow-[0_10px_26px_rgba(2,49,204,0.18)] border border-[#2956E0]/60">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5 text-[#93C5FD]" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold tracking-wide text-[#93C5FD] uppercase">
                Bloco 1 · Gestão Documental Completa
              </div>
              <h2 className="font-display text-lg sm:text-[1.35rem] font-bold text-white leading-tight mt-0.5">
                GESTÃO DE DOCUMENTOS DA FROTA
              </h2>
              <p className="text-xs sm:text-[0.82rem] text-blue-100/85 mt-0.5 leading-snug max-w-3xl">
                Planilha completa com todas as colunas de identificação, vencimentos legais, valores FIPE, vida útil, checklist de 14 itens e status de liberação.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleImportExcelFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => {
                if (!checkWritable()) return;
                fileInputRef.current?.click();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/25 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Importar Excel</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/25 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar Excel</span>
            </button>
            {confirmRestore ? (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold whitespace-nowrap shrink-0">
                <span>Restaurar 15 placas?</span>
                <button
                  type="button"
                  onClick={handleRestoreDefaults}
                  className="px-2 py-0.5 rounded-lg bg-slate-950 text-white hover:bg-slate-800 cursor-pointer"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRestore(false)}
                  className="px-1.5 py-0.5 rounded-lg bg-white/70 text-slate-900 hover:bg-white cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (!checkWritable()) return;
                  setConfirmRestore(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/25 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restaurar Base (15)</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenAdd}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-[#012499] hover:bg-blue-50 text-xs font-bold shadow-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Novo Veículo</span>
            </button>
          </div>
        </div>
      </section>

      {notice && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border text-xs font-semibold ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-1 rounded-md hover:bg-black/5 cursor-pointer"
            aria-label="Fechar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setStatusFilter('todos')}
          className={`text-left rounded-xl p-4 bg-white border transition-all cursor-pointer ${
            statusFilter === 'todos'
              ? 'border-[#0231cc] ring-2 ring-[#0231cc]/15'
              : 'border-slate-200/90 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Total de Veículos
            </span>
            <FileSpreadsheet className="w-4 h-4 text-[#0231cc]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#012499] font-mono-tabular">
            {stats.total}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Frota na planilha</div>
        </button>

        <button
          type="button"
          onClick={() =>
            setStatusFilter((prev) => (prev === 'liberado' ? 'todos' : 'liberado'))
          }
          className={`text-left rounded-xl p-4 bg-white border transition-all cursor-pointer ${
            statusFilter === 'liberado'
              ? 'border-emerald-600 ring-2 ring-emerald-500/20'
              : 'border-slate-200/90 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Liberados
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-emerald-700 font-mono-tabular">
            {stats.liberados}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Status Liberado</div>
        </button>

        <button
          type="button"
          onClick={() =>
            setStatusFilter((prev) => (prev === 'bloqueado' ? 'todos' : 'bloqueado'))
          }
          className={`text-left rounded-xl p-4 bg-white border transition-all cursor-pointer ${
            statusFilter === 'bloqueado'
              ? 'border-red-600 ring-2 ring-red-500/20'
              : 'border-slate-200/90 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Bloqueados
            </span>
            <Lock className="w-4 h-4 text-red-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-red-700 font-mono-tabular">
            {stats.bloqueados}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Status Bloqueado</div>
        </button>

        <button
          type="button"
          onClick={() =>
            setStatusFilter((prev) => (prev === 'critico' ? 'todos' : 'critico'))
          }
          className={`text-left rounded-xl p-4 bg-white border transition-all cursor-pointer ${
            statusFilter === 'critico'
              ? 'border-amber-600 ring-2 ring-amber-500/20'
              : 'border-slate-200/90 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Vencimentos Críticos
            </span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-amber-700 font-mono-tabular">
            {stats.criticos}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Vencidos ou até 30 dias</div>
        </button>
      </section>

      {/* Filter & View Tabs Bar */}
      <section className="rounded-xl bg-white border border-slate-200/90 p-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EAF1FA] border border-[#D6E2F2] overflow-x-auto max-w-full">
          {(
            [
              { id: 'completa', label: 'Planilha Completa (Todas Colunas)' },
              { id: 'identificacao', label: 'Identificação & Specs' },
              { id: 'vencimentos', label: 'Vencimentos' },
              { id: 'fipe', label: 'FIPE & Troca' },
              { id: 'checklist', label: 'Checklist (14 Itens)' },
            ] as const
          ).map((tab) => {
            const active = viewTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                  active
                    ? 'bg-[#0231cc] text-white font-semibold shadow-sm'
                    : 'text-slate-600 font-medium hover:text-[#012499] hover:bg-white/90'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar placa, modelo, frota, FIPE..."
              className="w-full h-9 pl-9 pr-8 rounded-lg border border-slate-200 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/40"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Limpar busca"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <span className="text-xs font-semibold text-slate-500 font-mono-tabular whitespace-nowrap">
            {filteredRows.length} de {rows.length} placas
          </span>
        </div>
      </section>

      {/* Main Spreadsheet Table */}
      <section className="rounded-xl bg-white border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-900 text-white text-[11px] font-bold uppercase tracking-wide">
                <th className="px-2.5 py-2.5 text-center border-r border-slate-700 whitespace-nowrap">
                  #
                </th>
                <th className="sticky left-0 z-20 bg-slate-900 px-3 py-2.5 text-left border-r border-slate-700 whitespace-nowrap shadow-[2px_0_6px_rgba(0,0,0,0.2)]">
                  PLACA
                </th>

                {showIdent && (
                  <>
                    <th className="px-2.5 py-2.5 text-left border-r border-slate-700 whitespace-nowrap">EMPRESA</th>
                    <th className="px-2.5 py-2.5 text-center border-r border-slate-700 whitespace-nowrap">Nº FROTA</th>
                    <th className="px-2.5 py-2.5 text-center border-r border-slate-700 whitespace-nowrap">COD.TIPO</th>
                    <th className="px-2.5 py-2.5 text-left border-r border-slate-700 whitespace-nowrap">STATUS</th>
                    <th className="px-2.5 py-2.5 text-left border-r border-slate-700 whitespace-nowrap">SETOR</th>
                    <th className="px-2.5 py-2.5 text-left border-r border-slate-700 whitespace-nowrap">TIPO</th>
                    <th className="px-2.5 py-2.5 text-left border-r border-slate-700 whitespace-nowrap">MODELO</th>
                    <th className="px-2.5 py-2.5 text-center border-r border-slate-700 whitespace-nowrap">Nº EIXOS</th>
                    <th className="px-2.5 py-2.5 text-left border-r border-slate-700 whitespace-nowrap">PRÓPRIO OU TERCEIRO</th>
                    <th className="px-2.5 py-2.5 text-left border-r border-slate-700 whitespace-nowrap">FABRICANTE</th>
                    <th className="px-2.5 py-2.5 text-center border-r border-slate-700 whitespace-nowrap">ANO FABRICAÇÃO</th>
                    <th className="px-2.5 py-2.5 text-center border-r border-slate-700 whitespace-nowrap">ANO MODELO</th>
                    <th className="px-2.5 py-2.5 text-left border-r border-slate-700 whitespace-nowrap">COR</th>
                    <th className="px-2.5 py-2.5 text-left border-r border-slate-700 whitespace-nowrap">LOGOMARCA</th>
                    <th className="px-2.5 py-2.5 text-center border-r border-slate-700 whitespace-nowrap">ANO OPERAÇÃO</th>
                    <th className="px-2.5 py-2.5 text-right border-r border-slate-700 whitespace-nowrap">KM/HORAS ATUAL</th>
                    <th className="px-2.5 py-2.5 text-left border-r border-slate-700 whitespace-nowrap">CARROCERIA</th>
                    <th className="px-2.5 py-2.5 text-right border-r border-slate-700 whitespace-nowrap">TARA</th>
                    <th className="px-2.5 py-2.5 text-right border-r border-slate-700 whitespace-nowrap">PBT</th>
                    <th className="px-2.5 py-2.5 text-left border-r border-slate-700 whitespace-nowrap">RENAVAM</th>
                    <th className="px-2.5 py-2.5 text-left border-r border-slate-700 whitespace-nowrap">CHASSIS</th>
                  </>
                )}

                {showVenc && (
                  <>
                    <th className="px-2.5 py-2.5 text-center border-r border-slate-700 whitespace-nowrap">VENCIMENTO CRLV</th>
                    <th className="px-2.5 py-2.5 text-center border-r border-slate-700 whitespace-nowrap">VENCIMENTO IPVA</th>
                    <th className="px-2.5 py-2.5 text-center border-r border-slate-700 whitespace-nowrap">VENCIMENTO CNT</th>
                    <th className="px-2.5 py-2.5 text-center border-r border-slate-700 whitespace-nowrap">
                      VENCIMENTO ALVARÁ VIGILÂNCIA SANITÁRIA
                    </th>
                    <th className="px-2.5 py-2.5 text-center border-r border-slate-700 whitespace-nowrap">VENCIMENTO EXTINTOR</th>
                    <th className="px-2.5 py-2.5 text-center border-r border-slate-700 whitespace-nowrap">Nº SÉRIE EXTINTOR</th>
                  </>
                )}

                {showFipe && (
                  <>
                    <th className="px-2.5 py-2.5 text-right border-r border-slate-700 whitespace-nowrap">VALOR TABELA FIPE (NOVO)</th>
                    <th className="px-2.5 py-2.5 text-right border-r border-slate-700 whitespace-nowrap">VALOR ATUAL</th>
                    <th className="px-2.5 py-2.5 text-center border-r border-slate-700 whitespace-nowrap">CAPACIDADE DO TANQUE COMB</th>
                    <th className="px-2.5 py-2.5 text-left border-r border-slate-700 whitespace-nowrap">COMBUSTÍVEL</th>
                    <th className="px-2.5 py-2.5 text-center border-r border-slate-700 whitespace-nowrap">CAPACIDADE (Pallets)</th>
                    <th className="px-2.5 py-2.5 text-center border-r border-slate-700 whitespace-nowrap">CAPACIDADE CAIXAS / PESO</th>
                    <th className="px-2.5 py-2.5 text-left border-r border-slate-700 whitespace-nowrap">STATUS2</th>
                  </>
                )}

                {showChecklist &&
                  GESTAO_CHECKLIST_COLUMNS.map((col) => (
                    <th
                      key={col.key}
                      className="px-2.5 py-2.5 text-center border-r border-slate-700 whitespace-nowrap"
                    >
                      {col.label}
                    </th>
                  ))}

                {showFipe && (
                  <>
                    <th className="px-2.5 py-2.5 text-center border-r border-slate-700 whitespace-nowrap">IDADE FROTA EM ANOS</th>
                    <th className="px-2.5 py-2.5 text-center border-r border-slate-700 whitespace-nowrap">PRAZO PARA TROCA EM ANOS</th>
                    <th className="px-2.5 py-2.5 text-right border-r border-slate-700 whitespace-nowrap">PRAZO PARA TROCA EM KM/HORA</th>
                    <th className="px-2.5 py-2.5 text-center border-r border-slate-700 whitespace-nowrap">MÊS / ANO PREVISTO PARA TROCA</th>
                    <th className="px-2.5 py-2.5 text-center border-r border-slate-700 whitespace-nowrap">ANO COMPRA</th>
                    <th className="px-2.5 py-2.5 text-center border-r border-slate-700 whitespace-nowrap">IDADE FROTA ANO / MESES</th>
                    <th className="px-2.5 py-2.5 text-center border-r border-slate-700 whitespace-nowrap">COD. FIPE</th>
                  </>
                )}

                <th className="sticky right-[86px] z-20 bg-slate-900 px-3 py-2.5 text-center border-l border-r border-slate-700 whitespace-nowrap shadow-[-2px_0_6px_rgba(0,0,0,0.2)]">
                  STATUS
                </th>
                <th className="sticky right-0 z-20 bg-slate-900 px-2.5 py-2.5 text-center whitespace-nowrap w-[86px]">
                  AÇÕES
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={totalVisibleCols} className="px-6 py-10 text-center text-slate-500">
                    <p className="font-semibold text-slate-700">
                      Nenhum veículo encontrado para os filtros aplicados.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearch('');
                        setStatusFilter('todos');
                      }}
                      className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0231cc] text-white text-xs font-semibold hover:bg-[#1445EB] cursor-pointer"
                    >
                      Limpar filtros
                    </button>
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, idx) => {
                  const isExpanded = expandedId === row.id;
                  const autoInfo = getAutoDocumentStatusInfo(row);
                  const isBloqueado = autoInfo.status === 'Bloqueado';
                  const rowBg = idx % 2 === 0 ? 'bg-white' : 'bg-[#F8FAFC]';

                  return (
                    <React.Fragment key={row.id}>
                      <tr className={`${rowBg} hover:bg-blue-50/50 transition-colors`}>
                        <td className="px-2.5 py-2 text-center font-mono-tabular text-slate-500 border-r border-slate-200">
                          {idx + 1}
                        </td>
                        <td
                          className={`sticky left-0 z-10 ${rowBg} px-3 py-2 font-bold text-[#012499] border-r border-slate-200 whitespace-nowrap shadow-[2px_0_6px_rgba(15,23,42,0.06)]`}
                        >
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : row.id)}
                            className="inline-flex items-center gap-1.5 hover:text-[#2455F5] cursor-pointer font-mono-tabular"
                            title="Abrir ficha completa do veículo"
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5 text-[#2455F5]" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                            )}
                            <span>{row.placa}</span>
                          </button>
                        </td>

                        {showIdent && (
                          <>
                            <td className="px-2.5 py-2 text-slate-700 border-r border-slate-200 whitespace-nowrap">{row.empresa}</td>
                            <td className="px-2.5 py-2 text-center font-mono-tabular font-semibold text-slate-800 border-r border-slate-200 whitespace-nowrap">{row.numeroFrota}</td>
                            <td className="px-2.5 py-2 text-center font-mono-tabular text-slate-700 border-r border-slate-200 whitespace-nowrap">{row.codTipo}</td>
                            <td className="px-2.5 py-2 text-slate-700 border-r border-slate-200 whitespace-nowrap">{row.statusOperacional}</td>
                            <td className="px-2.5 py-2 text-slate-700 border-r border-slate-200 whitespace-nowrap">{row.setor}</td>
                            <td className="px-2.5 py-2 text-slate-700 border-r border-slate-200 whitespace-nowrap">{row.tipo}</td>
                            <td className="px-2.5 py-2 font-medium text-slate-900 border-r border-slate-200 whitespace-nowrap">{row.modelo}</td>
                            <td className="px-2.5 py-2 text-center font-mono-tabular text-slate-700 border-r border-slate-200 whitespace-nowrap">{row.numeroEixos}</td>
                            <td className="px-2.5 py-2 text-slate-700 border-r border-slate-200 whitespace-nowrap">{row.proprioOuTerceiro}</td>
                            <td className="px-2.5 py-2 text-slate-700 border-r border-slate-200 whitespace-nowrap">{row.fabricante}</td>
                            <td className="px-2.5 py-2 text-center font-mono-tabular text-slate-700 border-r border-slate-200 whitespace-nowrap">{row.anoFabricacao}</td>
                            <td className="px-2.5 py-2 text-center font-mono-tabular text-slate-700 border-r border-slate-200 whitespace-nowrap">{row.anoModelo}</td>
                            <td className="px-2.5 py-2 text-slate-700 border-r border-slate-200 whitespace-nowrap">{row.cor}</td>
                            <td className="px-2.5 py-2 font-medium text-slate-800 border-r border-slate-200 whitespace-nowrap">{row.logomarca}</td>
                            <td className="px-2.5 py-2 text-center font-mono-tabular text-slate-700 border-r border-slate-200 whitespace-nowrap">{row.anoOperacao}</td>
                            <td className="px-2.5 py-2 text-right font-mono-tabular text-slate-800 border-r border-slate-200 whitespace-nowrap">
                              {formatNumberBR(row.kmHorasAtual)}
                            </td>
                            <td className="px-2.5 py-2 text-slate-700 border-r border-slate-200 whitespace-nowrap">{row.carroceria}</td>
                            <td className="px-2.5 py-2 text-right font-mono-tabular text-slate-700 border-r border-slate-200 whitespace-nowrap">{row.tara}</td>
                            <td className="px-2.5 py-2 text-right font-mono-tabular text-slate-700 border-r border-slate-200 whitespace-nowrap">{row.pbt}</td>
                            <td className="px-2.5 py-2 font-mono-tabular text-slate-800 border-r border-slate-200 whitespace-nowrap">{row.renavam}</td>
                            <td className="px-2.5 py-2 font-mono-tabular text-slate-800 border-r border-slate-200 whitespace-nowrap">{row.chassis}</td>
                          </>
                        )}

                        {showVenc && (
                          <>
                            <td className="px-2.5 py-2 text-center border-r border-slate-200 whitespace-nowrap">
                              <ExpiryBadgeCell value={row.vencimentoCrlv} />
                            </td>
                            <td className="px-2.5 py-2 text-center border-r border-slate-200 whitespace-nowrap">
                              <ExpiryBadgeCell value={row.vencimentoIpva} />
                            </td>
                            <td className="px-2.5 py-2 text-center border-r border-slate-200 whitespace-nowrap">
                              <ExpiryBadgeCell value={row.vencimentoCnt} />
                            </td>
                            <td className="px-2.5 py-2 text-center border-r border-slate-200 whitespace-nowrap">
                              <ExpiryBadgeCell value={row.vencimentoAlvaraSanitario} />
                            </td>
                            <td className="px-2.5 py-2 text-center border-r border-slate-200 whitespace-nowrap">
                              <ExpiryBadgeCell value={row.vencimentoExtintor} />
                            </td>
                            <td className="px-2.5 py-2 text-center font-mono-tabular text-slate-800 border-r border-slate-200 whitespace-nowrap">
                              {row.numeroSerieExtintor}
                            </td>
                          </>
                        )}

                        {showFipe && (
                          <>
                            <td className="px-2.5 py-2 text-right font-mono-tabular text-slate-800 border-r border-slate-200 whitespace-nowrap">
                              {formatCurrencyBRL(row.valorTabelaFipeNovo)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono-tabular text-slate-800 border-r border-slate-200 whitespace-nowrap">
                              {formatCurrencyBRL(row.valorAtual)}
                            </td>
                            <td className="px-2.5 py-2 text-center font-mono-tabular text-slate-700 border-r border-slate-200 whitespace-nowrap">
                              {row.capacidadeTanqueComb}
                            </td>
                            <td className="px-2.5 py-2 text-slate-700 border-r border-slate-200 whitespace-nowrap">{row.combustivel}</td>
                            <td className="px-2.5 py-2 text-center font-mono-tabular text-slate-700 border-r border-slate-200 whitespace-nowrap">{row.capacidadePallets}</td>
                            <td className="px-2.5 py-2 text-center font-mono-tabular text-slate-700 border-r border-slate-200 whitespace-nowrap">{row.capacidadeCaixasPeso}</td>
                            <td className="px-2.5 py-2 text-slate-700 border-r border-slate-200 whitespace-nowrap">{row.status2}</td>
                          </>
                        )}

                        {showChecklist &&
                          GESTAO_CHECKLIST_COLUMNS.map((col) => {
                            const val = row.checklist[col.key] || 'OK';
                            const cellTone =
                              val === 'OK'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                : val === 'NOK'
                                  ? 'bg-red-100 text-red-800 border-red-300 hover:bg-red-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200';
                            return (
                              <td
                                key={col.key}
                                className="px-2 py-2 text-center border-r border-slate-200 whitespace-nowrap"
                              >
                                <button
                                  type="button"
                                  onClick={() => handleCycleChecklistCell(row.id, col.key)}
                                  title={`Clique para alternar ${col.label} (OK / NOK / N/A)`}
                                  className={`px-2 py-0.5 rounded-md border text-[11px] font-bold cursor-pointer transition-colors ${cellTone}`}
                                >
                                  {val}
                                </button>
                              </td>
                            );
                          })}

                        {showFipe && (
                          <>
                            <td className="px-2.5 py-2 text-center font-mono-tabular text-slate-800 border-r border-slate-200 whitespace-nowrap">{row.idadeFrotaAnos}</td>
                            <td className="px-2.5 py-2 text-center font-mono-tabular text-slate-800 border-r border-slate-200 whitespace-nowrap">{row.prazoTrocaAnos}</td>
                            <td className="px-2.5 py-2 text-right font-mono-tabular text-slate-800 border-r border-slate-200 whitespace-nowrap">{row.prazoTrocaKmHora}</td>
                            <td className="px-2.5 py-2 text-center font-mono-tabular text-slate-800 border-r border-slate-200 whitespace-nowrap">{row.mesAnoPrevistoTroca}</td>
                            <td className="px-2.5 py-2 text-center font-mono-tabular text-slate-800 border-r border-slate-200 whitespace-nowrap">{row.anoCompra}</td>
                            <td className="px-2.5 py-2 text-center font-mono-tabular text-slate-800 border-r border-slate-200 whitespace-nowrap">{row.idadeFrotaAnoMeses}</td>
                            <td className="px-2.5 py-2 text-center font-mono-tabular text-slate-800 border-r border-slate-200 whitespace-nowrap">{row.codFipe}</td>
                          </>
                        )}

                        <td
                          className={`sticky right-[86px] z-10 ${rowBg} px-2.5 py-2 text-center border-l border-r border-slate-200 whitespace-nowrap shadow-[-2px_0_6px_rgba(15,23,42,0.06)]`}
                        >
                          <button
                            type="button"
                            onClick={() => handleOpenEditVencimentos(row)}
                            title={
                              isBloqueado
                                ? `Bloqueado automaticamente (${autoInfo.expiredDocs.join(', ')} vencido). Clique para atualizar vencimentos.`
                                : 'Liberado automaticamente — todas as documentações estão em dia.'
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                              isBloqueado
                                ? 'bg-red-600 text-white hover:bg-red-700'
                                : 'bg-emerald-600 text-white hover:bg-emerald-700'
                            }`}
                          >
                            {isBloqueado ? (
                              <Lock className="w-3 h-3" />
                            ) : (
                              <ShieldCheck className="w-3 h-3" />
                            )}
                            <span>{autoInfo.status}</span>
                          </button>
                        </td>

                        <td
                          className={`sticky right-0 z-10 ${rowBg} px-2 py-2 text-center whitespace-nowrap w-[86px]`}
                        >
                          {confirmDeleteId === row.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDeleteRow(row.id)}
                                className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold hover:bg-red-700 cursor-pointer"
                              >
                                Sim
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold hover:bg-slate-300 cursor-pointer"
                              >
                                Não
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(row)}
                                title="Editar veículo"
                                className="p-1.5 rounded-lg text-slate-600 hover:text-[#0231cc] hover:bg-blue-50 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!checkWritable()) return;
                                  setConfirmDeleteId(row.id);
                                }}
                                title="Excluir veículo"
                                className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>

                      {/* Expanded Organized Ficha Drawer */}
                      {isExpanded && (
                        <tr className="bg-[#F4F8FE]">
                          <td colSpan={totalVisibleCols} className="p-4 border-b border-slate-200">
                            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                              <div className="rounded-xl bg-white border border-slate-200 p-3.5">
                                <div className="text-[11px] font-bold uppercase tracking-wider text-[#0231cc] mb-2">
                                  Identificação & Specs
                                </div>
                                <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                                  <dt className="text-slate-500">Empresa / Frota:</dt>
                                  <dd className="font-semibold text-slate-800">{row.empresa} · Nº {row.numeroFrota}</dd>
                                  <dt className="text-slate-500">Modelo / Fab:</dt>
                                  <dd className="font-semibold text-slate-800">{row.modelo}</dd>
                                  <dt className="text-slate-500">Ano Fab / Mod:</dt>
                                  <dd className="font-mono-tabular text-slate-800">{row.anoFabricacao} / {row.anoModelo}</dd>
                                  <dt className="text-slate-500">Logomarca / Cor:</dt>
                                  <dd className="text-slate-800">{row.logomarca} · {row.cor}</dd>
                                  <dt className="text-slate-500">KM Atual / Eixos:</dt>
                                  <dd className="font-mono-tabular text-slate-800">{formatNumberBR(row.kmHorasAtual)} km · {row.numeroEixos} eixos</dd>
                                  <dt className="text-slate-500">RENAVAM:</dt>
                                  <dd className="font-mono-tabular text-slate-800">{row.renavam}</dd>
                                  <dt className="text-slate-500">CHASSIS:</dt>
                                  <dd className="font-mono-tabular text-slate-800 break-all">{row.chassis}</dd>
                                </dl>
                              </div>

                              <div className="rounded-xl bg-white border border-slate-200 p-3.5">
                                <div className="text-[11px] font-bold uppercase tracking-wider text-[#0231cc] mb-2">
                                  Vencimentos Legais
                                </div>
                                <div className="space-y-1.5 text-xs">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-slate-600">CRLV:</span>
                                    <ExpiryBadgeCell value={row.vencimentoCrlv} />
                                  </div>
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-slate-600">IPVA:</span>
                                    <ExpiryBadgeCell value={row.vencimentoIpva} />
                                  </div>
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-slate-600">CNT:</span>
                                    <ExpiryBadgeCell value={row.vencimentoCnt} />
                                  </div>
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-slate-600">Alvará Vigilância Sanitária:</span>
                                    <ExpiryBadgeCell value={row.vencimentoAlvaraSanitario} />
                                  </div>
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-slate-600">Extintor (Série {row.numeroSerieExtintor}):</span>
                                    <ExpiryBadgeCell value={row.vencimentoExtintor} />
                                  </div>
                                </div>
                              </div>

                              <div className="rounded-xl bg-white border border-slate-200 p-3.5">
                                <div className="text-[11px] font-bold uppercase tracking-wider text-[#0231cc] mb-2">
                                  FIPE, Capacidade & Troca
                                </div>
                                <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                                  <dt className="text-slate-500">FIPE (Novo):</dt>
                                  <dd className="font-mono-tabular font-semibold text-slate-800">{formatCurrencyBRL(row.valorTabelaFipeNovo)}</dd>
                                  <dt className="text-slate-500">Valor Atual:</dt>
                                  <dd className="font-mono-tabular font-semibold text-slate-800">{formatCurrencyBRL(row.valorAtual)}</dd>
                                  <dt className="text-slate-500">Cod. FIPE:</dt>
                                  <dd className="font-mono-tabular text-slate-800">{row.codFipe}</dd>
                                  <dt className="text-slate-500">Tanque / Comb.:</dt>
                                  <dd className="text-slate-800">{row.capacidadeTanqueComb}L · {row.combustivel}</dd>
                                  <dt className="text-slate-500">Pallets / Caixas:</dt>
                                  <dd className="font-mono-tabular text-slate-800">{row.capacidadePallets} / {row.capacidadeCaixasPeso}</dd>
                                  <dt className="text-slate-500">Compra / Idade:</dt>
                                  <dd className="font-mono-tabular text-slate-800">{row.anoCompra} ({row.idadeFrotaAnoMeses})</dd>
                                  <dt className="text-slate-500">Prev. Troca:</dt>
                                  <dd className="font-mono-tabular font-semibold text-slate-800">{row.mesAnoPrevistoTroca} ({row.prazoTrocaAnos}a)</dd>
                                </dl>
                              </div>

                              <div className="rounded-xl bg-white border border-slate-200 p-3.5">
                                <div className="text-[11px] font-bold uppercase tracking-wider text-[#0231cc] mb-2">
                                  Checklist (14 Itens)
                                </div>
                                <div className="grid grid-cols-2 gap-1.5">
                                  {GESTAO_CHECKLIST_COLUMNS.map((col) => {
                                    const val = row.checklist[col.key] || 'OK';
                                    const tone =
                                      val === 'OK'
                                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                        : val === 'NOK'
                                          ? 'bg-red-100 text-red-800 border-red-300'
                                          : 'bg-slate-100 text-slate-600 border-slate-300';
                                    return (
                                      <button
                                        key={col.key}
                                        type="button"
                                        onClick={() => handleCycleChecklistCell(row.id, col.key)}
                                        className="flex items-center justify-between gap-1 px-2 py-1 rounded-lg border border-slate-200 hover:border-blue-300 text-[11px] cursor-pointer"
                                      >
                                        <span className="truncate text-slate-700">{col.label}</span>
                                        <span className={`px-1.5 py-0.2 rounded border text-[10px] font-bold ${tone}`}>
                                          {val}
                                        </span>
                                      </button>
                                    );
                                  })}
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

      {/* Add / Edit Modal */}
      {modalRow && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setModalRow(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-gradient-to-r from-[#0231cc] to-[#012499] text-white flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold">
                  {modalIsNew ? 'Novo Veículo — Gestão de Documentos' : `Editar Veículo · ${modalRow.placa}`}
                </h3>
                <p className="text-xs text-blue-100/85">
                  Preencha os campos por grupo e salve as alterações na planilha.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalRow(null)}
                className="p-1.5 rounded-lg hover:bg-white/15 text-white cursor-pointer"
                aria-label="Fechar janela"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 pt-3 border-b border-slate-200 flex flex-wrap gap-1.5 bg-slate-50">
              {(
                [
                  { id: 'identificacao', label: 'Identificação & Specs' },
                  { id: 'vencimentos', label: 'Vencimentos' },
                  { id: 'fipe', label: 'FIPE & Troca' },
                  { id: 'checklist', label: 'Checklist (14 Itens)' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setModalTab(tab.id)}
                  className={`px-3 py-2 text-xs font-semibold rounded-t-lg border-b-2 cursor-pointer transition-colors ${
                    modalTab === tab.id
                      ? 'border-[#0231cc] text-[#0231cc] bg-white'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSaveModal} className="flex-1 overflow-y-auto p-6 space-y-4">
              {modalTab === 'identificacao' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  {(
                    [
                      ['PLACA *', 'placa'],
                      ['EMPRESA', 'empresa'],
                      ['Nº FROTA', 'numeroFrota'],
                      ['COD.TIPO', 'codTipo'],
                      ['STATUS', 'statusOperacional'],
                      ['SETOR', 'setor'],
                      ['TIPO', 'tipo'],
                      ['MODELO', 'modelo'],
                      ['Nº EIXOS', 'numeroEixos'],
                      ['PRÓPRIO OU TERCEIRO', 'proprioOuTerceiro'],
                      ['FABRICANTE', 'fabricante'],
                      ['ANO FABRICAÇÃO', 'anoFabricacao'],
                      ['ANO MODELO', 'anoModelo'],
                      ['COR', 'cor'],
                      ['LOGOMARCA', 'logomarca'],
                      ['ANO OPERAÇÃO', 'anoOperacao'],
                      ['CARROCERIA', 'carroceria'],
                      ['TARA', 'tara'],
                      ['PBT', 'pbt'],
                      ['RENAVAM', 'renavam'],
                      ['CHASSIS', 'chassis'],
                    ] as [string, keyof GestaoDocumentoRow][]
                  ).map(([label, field]) => (
                    <label key={field} className="flex flex-col gap-1">
                      <span className="font-bold text-slate-600">{label}</span>
                      <input
                        type="text"
                        value={String(modalRow[field] ?? '')}
                        onChange={(e) =>
                          setModalRow((prev) =>
                            prev ? { ...prev, [field]: e.target.value } : prev
                          )
                        }
                        className="h-9 px-3 rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/40"
                      />
                    </label>
                  ))}
                  <label className="flex flex-col gap-1">
                    <span className="font-bold text-slate-600">KM/HORAS ATUAL</span>
                    <input
                      type="number"
                      value={modalRow.kmHorasAtual}
                      onChange={(e) =>
                        setModalRow((prev) =>
                          prev ? { ...prev, kmHorasAtual: Number(e.target.value) || 0 } : prev
                        )
                      }
                      className="h-9 px-3 rounded-lg border border-slate-300 text-slate-900 font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#2455F5]/40"
                    />
                  </label>
                </div>
              )}

              {modalTab === 'vencimentos' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  {(
                    [
                      ['VENCIMENTO CRLV (DD/MM/AAAA)', 'vencimentoCrlv'],
                      ['VENCIMENTO IPVA (DD/MM/AAAA)', 'vencimentoIpva'],
                      ['VENCIMENTO CNT (DD/MM/AAAA)', 'vencimentoCnt'],
                      ['VENCIMENTO ALVARÁ VIGILÂNCIA SANITÁRIA', 'vencimentoAlvaraSanitario'],
                      ['VENCIMENTO EXTINTOR (DD/MM/AAAA)', 'vencimentoExtintor'],
                      ['Nº SÉRIE EXTINTOR', 'numeroSerieExtintor'],
                    ] as [string, keyof GestaoDocumentoRow][]
                  ).map(([label, field]) => (
                    <label key={field} className="flex flex-col gap-1">
                      <span className="font-bold text-slate-600">{label}</span>
                      <input
                        type="text"
                        value={String(modalRow[field] ?? '')}
                        onChange={(e) =>
                          setModalRow((prev) =>
                            prev ? { ...prev, [field]: e.target.value } : prev
                          )
                        }
                        className="h-9 px-3 rounded-lg border border-slate-300 text-slate-900 font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#2455F5]/40"
                      />
                    </label>
                  ))}
                </div>
              )}

              {modalTab === 'fipe' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  <label className="flex flex-col gap-1">
                    <span className="font-bold text-slate-600">VALOR TABELA FIPE (NOVO)</span>
                    <input
                      type="number"
                      step="0.01"
                      value={modalRow.valorTabelaFipeNovo}
                      onChange={(e) =>
                        setModalRow((prev) =>
                          prev
                            ? { ...prev, valorTabelaFipeNovo: Number(e.target.value) || 0 }
                            : prev
                        )
                      }
                      className="h-9 px-3 rounded-lg border border-slate-300 text-slate-900 font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#2455F5]/40"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-bold text-slate-600">VALOR ATUAL</span>
                    <input
                      type="number"
                      step="0.01"
                      value={modalRow.valorAtual}
                      onChange={(e) =>
                        setModalRow((prev) =>
                          prev ? { ...prev, valorAtual: Number(e.target.value) || 0 } : prev
                        )
                      }
                      className="h-9 px-3 rounded-lg border border-slate-300 text-slate-900 font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#2455F5]/40"
                    />
                  </label>
                  {(
                    [
                      ['CAPACIDADE DO TANQUE COMB', 'capacidadeTanqueComb'],
                      ['COMBUSTÍVEL', 'combustivel'],
                      ['CAPACIDADE (Pallets)', 'capacidadePallets'],
                      ['CAPACIDADE CAIXAS / PESO', 'capacidadeCaixasPeso'],
                      ['STATUS2', 'status2'],
                      ['IDADE FROTA EM ANOS', 'idadeFrotaAnos'],
                      ['PRAZO PARA TROCA EM ANOS', 'prazoTrocaAnos'],
                      ['PRAZO PARA TROCA EM KM/HORA', 'prazoTrocaKmHora'],
                      ['MÊS / ANO PREVISTO PARA TROCA', 'mesAnoPrevistoTroca'],
                      ['ANO COMPRA', 'anoCompra'],
                      ['IDADE FROTA ANO / MESES', 'idadeFrotaAnoMeses'],
                      ['COD. FIPE', 'codFipe'],
                    ] as [string, keyof GestaoDocumentoRow][]
                  ).map(([label, field]) => (
                    <label key={field} className="flex flex-col gap-1">
                      <span className="font-bold text-slate-600">{label}</span>
                      <input
                        type="text"
                        value={String(modalRow[field] ?? '')}
                        onChange={(e) =>
                          setModalRow((prev) =>
                            prev ? { ...prev, [field]: e.target.value } : prev
                          )
                        }
                        className="h-9 px-3 rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/40"
                      />
                    </label>
                  ))}
                </div>
              )}

              {modalTab === 'checklist' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                  {GESTAO_CHECKLIST_COLUMNS.map((col) => (
                    <div
                      key={col.key}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70"
                    >
                      <span className="font-semibold text-slate-800">{col.label}</span>
                      <select
                        value={modalRow.checklist[col.key]}
                        onChange={(e) => {
                          const val = e.target.value as GestaoChecklistStatus;
                          setModalRow((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  checklist: { ...prev.checklist, [col.key]: val },
                                }
                              : prev
                          );
                        }}
                        className="h-8 px-2 rounded-lg border border-slate-300 bg-white font-bold text-slate-800"
                      >
                        <option value="OK">OK</option>
                        <option value="NOK">NOK</option>
                        <option value="N/A">N/A</option>
                      </select>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                {(() => {
                  const previewAuto = getAutoDocumentStatusInfo(modalRow);
                  const isBlk = previewAuto.status === 'Bloqueado';
                  return (
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-slate-700">STATUS AUTOMÁTICO:</span>
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold border ${
                          isBlk
                            ? 'bg-red-50 text-red-800 border-red-200'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        }`}
                      >
                        {isBlk ? (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            <span>
                              Bloqueado ({previewAuto.expiredDocs.join(', ')} vencido)
                            </span>
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Liberado automaticamente (documentação em dia)</span>
                          </>
                        )}
                      </span>
                    </div>
                  );
                })()}

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setModalRow(null)}
                    className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-[#0231cc] text-white text-xs font-bold hover:bg-[#1445EB] cursor-pointer"
                  >
                    Salvar Alterações
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
