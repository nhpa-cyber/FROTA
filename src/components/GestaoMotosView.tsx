import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bike,
  CheckCircle2,
  ClipboardList,
  ClipboardPaste,
  Copy,
  Download,
  Droplets,
  Edit3,
  FileSpreadsheet,
  FilterX,
  Plus,
  Search,
  Trash2,
  Upload,
  UserCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {
  MotoManutencaoDraft,
  MotoManutencaoRecord,
  MotoMotoristaItem,
  MotoServiceType,
} from '../types/fleet';
import {
  MOTOS_IMPORT_HEADERS,
  MOTOS_TEXT_TEMPLATE,
  MOTO_SERVICE_TYPES,
  computeKmRestante,
  downloadMotosTemplateXlsx,
  parseMotosSpreadsheetFile,
  parseMotosSpreadsheetText,
} from '../services/motosStorage';
import { downloadCSV } from '../utils/formatters';
import { PauBrasilTreeMark } from './Sidebar';

interface GestaoMotosViewProps {
  records: MotoManutencaoRecord[];
  motoristas: MotoMotoristaItem[];
  onCreateRecord: (draft: MotoManutencaoDraft) => void;
  onUpdateRecord: (id: string, draft: MotoManutencaoDraft) => void;
  onDeleteRecord: (id: string) => void;
  onImportData: (
    importedRecords: MotoManutencaoRecord[],
    importedMotoristas: MotoMotoristaItem[],
    mode: 'merge' | 'replace'
  ) => void;
  onSaveMotoristas: (nextMotoristas: MotoMotoristaItem[]) => void;
  onClearAllRecords: () => void;
  readOnly?: boolean;
  onReadOnlyBlocked?: () => void;
}

const SERVICE_COLOR_MAP: Record<MotoServiceType, { hex: string; shortLabel: string }> = {
  'Troca de Óleo': { hex: '#0231cc', shortLabel: 'Troca de Óleo' },
  Revisão: { hex: '#1D4ED8', shortLabel: 'Revisão' },
  'Pneu Traseiro': { hex: '#2563EB', shortLabel: 'Pneu Traseiro' },
  'Kit Tração': { hex: '#3B82F6', shortLabel: 'Kit Tração' },
  'Caixa de Direção': { hex: '#012499', shortLabel: 'Caixa de Direção' },
  'Pneu Dianteiro': { hex: '#60A5FA', shortLabel: 'Pneu Dianteiro' },
  'Pastilhas de Freio': { hex: '#38BDF8', shortLabel: 'Pastilhas de Freio' },
  Bateria: { hex: '#1E3A8A', shortLabel: 'Bateria' },
  'Outros Serviços': { hex: '#0EA5E9', shortLabel: 'Outros Serviços' },
};

function formatKm(val: number | null): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '---';
  return val.toLocaleString('pt-BR');
}

function formatBrDate(iso?: string): string {
  if (!iso) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  return '—';
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeDonutArc(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngle: number,
  endAngle: number
): string {
  const span = endAngle - startAngle;
  if (span <= 0.01) return '';
  const safeEnd = span >= 359.99 ? startAngle + 359.99 : endAngle;
  const startOuter = polarToCartesian(cx, cy, outerR, safeEnd);
  const endOuter = polarToCartesian(cx, cy, outerR, startAngle);
  const startInner = polarToCartesian(cx, cy, innerR, safeEnd);
  const endInner = polarToCartesian(cx, cy, innerR, startAngle);
  const largeArc = safeEnd - startAngle <= 180 ? '0' : '1';

  return [
    'M',
    startOuter.x,
    startOuter.y,
    'A',
    outerR,
    outerR,
    0,
    largeArc,
    0,
    endOuter.x,
    endOuter.y,
    'L',
    endInner.x,
    endInner.y,
    'A',
    innerR,
    innerR,
    0,
    largeArc,
    1,
    startInner.x,
    startInner.y,
    'Z',
  ].join(' ');
}

const EMPTY_DRAFT: MotoManutencaoDraft = {
  motorista: '',
  placa: '',
  tipoServico: 'Troca de Óleo',
  dataServico: new Date().toISOString().slice(0, 10),
  kmTroca: null,
  kmProximaRevisao: null,
  kmAtual: null,
  observacoes: '',
};

export const GestaoMotosView: React.FC<GestaoMotosViewProps> = ({
  records,
  motoristas,
  onCreateRecord,
  onUpdateRecord,
  onDeleteRecord,
  onImportData,
  onSaveMotoristas,
  onClearAllRecords,
  readOnly = false,
  onReadOnlyBlocked,
}) => {
  const [driverFilter, setDriverFilter] = useState<string>('ALL');
  const [serviceFilter, setServiceFilter] = useState<string>('ALL');
  const [plateFilter, setPlateFilter] = useState<string>('ALL');
  const [tableSearch, setTableSearch] = useState<string>('');

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<MotoManutencaoDraft>(EMPTY_DRAFT);
  const [formError, setFormError] = useState<string | null>(null);

  const [rosterModalOpen, setRosterModalOpen] = useState(false);
  const [newDriverName, setNewDriverName] = useState('');
  const [newDriverPlate, setNewDriverPlate] = useState('');
  const [newDriverModel, setNewDriverModel] = useState('');

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importTab, setImportTab] = useState<'write' | 'file'>('write');
  const [importRnName, setImportRnName] = useState('');
  const [importPasteText, setImportPasteText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [copiedTemplate, setCopiedTemplate] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [lastImportedFile, setLastImportedFile] = useState<File | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    sourceLabel: string;
    records: MotoManutencaoRecord[];
    motoristas: MotoMotoristaItem[];
    skippedRows: number;
  } | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('replace');
  const [importing, setImporting] = useState(false);

  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [recordsModalOpen, setRecordsModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!feedback) return;
    const t = window.setTimeout(() => setFeedback(null), 5000);
    return () => window.clearTimeout(t);
  }, [feedback]);

  // Unique option lists across records + roster
  const allDriverOptions = useMemo(() => {
    const set = new Set<string>();
    for (const m of motoristas) {
      if (m.ativo && m.motorista.trim()) set.add(m.motorista.trim());
    }
    for (const r of records) {
      if (r.motorista.trim()) set.add(r.motorista.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [motoristas, records]);

  const allPlateOptions = useMemo(() => {
    const set = new Set<string>();
    for (const m of motoristas) {
      if (m.ativo && m.placa.trim()) set.add(m.placa.trim().toUpperCase());
    }
    for (const r of records) {
      if (r.placa.trim()) set.add(r.placa.trim().toUpperCase());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [motoristas, records]);

  const filteredRecords = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return records.filter((r) => {
      if (driverFilter !== 'ALL' && r.motorista !== driverFilter) return false;
      if (serviceFilter !== 'ALL' && r.tipoServico !== serviceFilter) return false;
      if (plateFilter !== 'ALL' && r.placa !== plateFilter) return false;
      if (q) {
        const hay = `${r.motorista} ${r.placa} ${r.tipoServico} ${r.observacoes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, driverFilter, serviceFilter, plateFilter, tableSearch]);

  const modalRecords = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    if (!q) return records;
    return records.filter((r) => {
      const hay = `${r.motorista} ${r.placa} ${r.tipoServico} ${r.observacoes}`.toLowerCase();
      return hay.includes(q);
    });
  }, [records, tableSearch]);

  const hasActiveFilters =
    driverFilter !== 'ALL' ||
    serviceFilter !== 'ALL' ||
    plateFilter !== 'ALL';

  const resetFilters = () => {
    setDriverFilter('ALL');
    setServiceFilter('ALL');
    setPlateFilter('ALL');
    setTableSearch('');
  };

  // KPI metrics
  const kpis = useMemo(() => {
    const totalRegistros = filteredRecords.length;
    const activeRosterNames = new Set(
      motoristas.filter((m) => m.ativo && m.motorista.trim()).map((m) => m.motorista.trim())
    );
    const filteredDriversWithMaintenance = new Set(
      filteredRecords.map((r) => r.motorista.trim()).filter(Boolean)
    );

    const totalMotoristasScope =
      !hasActiveFilters && activeRosterNames.size > 0
        ? new Set([...activeRosterNames, ...filteredDriversWithMaintenance]).size
        : filteredDriversWithMaintenance.size;

    let trocasOleo = 0;
    let revisoes = 0;
    let overdueCount = 0;

    for (const r of filteredRecords) {
      if (r.tipoServico === 'Troca de Óleo') trocasOleo += 1;
      else if (r.tipoServico === 'Revisão') revisoes += 1;

      const rem = computeKmRestante(r);
      if (rem !== null && rem <= 0) overdueCount += 1;
    }

    return {
      totalRegistros,
      totalMotoristasScope,
      driversWithMaintenanceCount: filteredDriversWithMaintenance.size,
      trocasOleo,
      revisoes,
      demaisServicos: Math.max(0, totalRegistros - trocasOleo - revisoes),
      overdueCount,
    };
  }, [filteredRecords, motoristas, hasActiveFilters]);

  // Chart 1: Serviços realizados por tipo (9 columns)
  const serviceChartData = useMemo(() => {
    const counts = new Map<MotoServiceType, number>();
    for (const s of MOTO_SERVICE_TYPES) counts.set(s, 0);
    for (const r of filteredRecords) {
      counts.set(r.tipoServico, (counts.get(r.tipoServico) ?? 0) + 1);
    }
    const items = MOTO_SERVICE_TYPES.map((type) => ({
      type,
      count: counts.get(type) ?? 0,
      color: SERVICE_COLOR_MAP[type].hex,
    }));
    const maxCount = Math.max(1, ...items.map((i) => i.count));
    return { items, maxCount };
  }, [filteredRecords]);

  // Chart 2: Manutenções por motorista (horizontal ranking)
  const driverChartData = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of filteredRecords) {
      const name = r.motorista.trim();
      if (!name) continue;
      map.set(name, (map.get(name) ?? 0) + 1);
    }
    const sorted = Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'pt-BR'));
    const maxCount = Math.max(1, ...sorted.map((s) => s.count));
    return { items: sorted, maxCount };
  }, [filteredRecords]);

  // Chart 3: Acompanhamento por motorista (Com Manutenção vs Sem Manutenção)
  const driverComplianceStats = useMemo(() => {
    const rosterSet = new Set(
      motoristas.filter((m) => m.ativo && m.motorista.trim()).map((m) => m.motorista.trim())
    );
    const withMaintSet = new Set(
      records.map((r) => r.motorista.trim()).filter(Boolean)
    );
    const totalSet = new Set([...rosterSet, ...withMaintSet]);
    const total = totalSet.size;
    const comManutencao = withMaintSet.size;
    const semManutencao = Math.max(0, total - comManutencao);

    return {
      total,
      comManutencao,
      semManutencao,
      comPct: total > 0 ? Math.round((comManutencao / total) * 100) : 0,
      semPct: total > 0 ? Math.round((semManutencao / total) * 100) : 0,
    };
  }, [motoristas, records]);

  // Donut arcs calculation for Chart 3
  const driverDonutArcs = useMemo(() => {
    const { total, comManutencao, semManutencao } = driverComplianceStats;
    if (total === 0) return [];
    const comAngle = (comManutencao / total) * 360;
    const semAngle = (semManutencao / total) * 360;
    const arcs: { label: string; color: string; path: string }[] = [];
    if (comManutencao > 0) {
      arcs.push({
        label: 'Com Manutenção',
        color: '#0231cc',
        path: describeDonutArc(64, 64, 54, 34, 0, comAngle),
      });
    }
    if (semManutencao > 0) {
      arcs.push({
        label: 'Sem Manutenção',
        color: '#60A5FA',
        path: describeDonutArc(64, 64, 54, 34, comAngle, comAngle + semAngle),
      });
    }
    return arcs;
  }, [driverComplianceStats]);

  // Donut arcs calculation for Chart 4: Distribuição por Serviço
  const serviceDistArcs = useMemo(() => {
    const total = kpis.totalRegistros;
    if (total === 0) return [];
    const segments = [
      { label: 'Troca de Óleo', count: kpis.trocasOleo, color: '#012499' },
      { label: 'Revisão', count: kpis.revisoes, color: '#2563EB' },
      { label: 'Demais Serviços', count: kpis.demaisServicos, color: '#60A5FA' },
    ];
    let cursor = 0;
    const arcs: { label: string; count: number; color: string; path: string }[] = [];
    for (const seg of segments) {
      if (seg.count <= 0) continue;
      const span = (seg.count / total) * 360;
      arcs.push({
        ...seg,
        path: describeDonutArc(64, 64, 54, 34, cursor, cursor + span),
      });
      cursor += span;
    }
    return arcs;
  }, [kpis]);

  const openNewRecordModal = () => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    setEditingId(null);
    setDraft({
      ...EMPTY_DRAFT,
      motorista: driverFilter !== 'ALL' ? driverFilter : '',
      placa: plateFilter !== 'ALL' ? plateFilter : '',
      tipoServico:
        serviceFilter !== 'ALL' ? (serviceFilter as MotoServiceType) : 'Troca de Óleo',
    });
    setFormError(null);
    setFormModalOpen(true);
  };

  const openEditRecordModal = (rec: MotoManutencaoRecord) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    setEditingId(rec.id);
    setDraft({
      motorista: rec.motorista,
      placa: rec.placa,
      tipoServico: rec.tipoServico,
      dataServico: rec.dataServico,
      kmTroca: rec.kmTroca,
      kmProximaRevisao: rec.kmProximaRevisao,
      kmAtual: rec.kmAtual,
      observacoes: rec.observacoes,
    });
    setFormError(null);
    setFormModalOpen(true);
  };

  const handleDriverInputChange = (name: string) => {
    const matchRoster = motoristas.find(
      (m) => m.motorista.trim().toLowerCase() === name.trim().toLowerCase()
    );
    setDraft((prev) => ({
      ...prev,
      motorista: name,
      placa: prev.placa || matchRoster?.placa || '',
    }));
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.motorista.trim()) {
      setFormError('Informe o nome do motorista.');
      return;
    }
    if (editingId) {
      onUpdateRecord(editingId, draft);
      setFeedback('Registro de manutenção da moto atualizado.');
    } else {
      onCreateRecord(draft);
      setFeedback('Registro de manutenção da moto adicionado.');
    }
    setFormModalOpen(false);
    setEditingId(null);
  };

  const openImportModal = (tab: 'write' | 'file' = 'write') => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    setImportTab(tab);
    setImportRnName(driverFilter !== 'ALL' ? driverFilter : '');
    setImportError(null);
    setLastImportedFile(null);
    setPendingImport(null);
    setImportMode(records.length === 0 ? 'replace' : 'merge');
    setImportModalOpen(true);
  };

  const attachKnownPlatesToImport = (
    importedRecords: MotoManutencaoRecord[],
    importedMotoristas: MotoMotoristaItem[]
  ) => {
    const plateByDriver = new Map<string, string>();
    for (const m of motoristas) {
      if (m.motorista.trim() && m.placa.trim()) {
        plateByDriver.set(m.motorista.trim().toLowerCase(), m.placa.trim().toUpperCase());
      }
    }
    for (const r of records) {
      if (r.motorista.trim() && r.placa.trim() && !plateByDriver.has(r.motorista.trim().toLowerCase())) {
        plateByDriver.set(r.motorista.trim().toLowerCase(), r.placa.trim().toUpperCase());
      }
    }

    const enrichedRecords = importedRecords.map((rec) => {
      if (rec.placa) return rec;
      const linkedPlate = plateByDriver.get(rec.motorista.trim().toLowerCase()) ?? '';
      return linkedPlate ? { ...rec, placa: linkedPlate } : rec;
    });

    const enrichedMotoristas = importedMotoristas.map((drv) => {
      if (drv.placa) return drv;
      const linkedPlate = plateByDriver.get(drv.motorista.trim().toLowerCase()) ?? '';
      return linkedPlate ? { ...drv, placa: linkedPlate } : drv;
    });

    return { records: enrichedRecords, motoristas: enrichedMotoristas };
  };

  const processSpreadsheetFile = async (file: File, rnOverride?: string) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    const defaultRn = (rnOverride ?? importRnName).trim();
    setLastImportedFile(file);
    setImporting(true);
    setImportError(null);
    try {
      const parsed = await parseMotosSpreadsheetFile(file, { defaultMotorista: defaultRn });
      if (parsed.records.length === 0 && parsed.motoristas.length === 0) {
        setPendingImport(null);
        setImportError(
          !defaultRn && parsed.skippedRows > 0
            ? 'Informe o Nome do RN no campo acima (ou inclua a coluna NOME DO RN na planilha) para vincular os registros.'
            : 'Nenhuma linha válida encontrada na planilha. Verifique as colunas (TIPO DE SERVIÇO, KM DA TROCA, KM DA PRÓXIMA REVISÃO, KM ATUAL, KM RESTANTE).'
        );
        return;
      }
      const enriched = attachKnownPlatesToImport(parsed.records, parsed.motoristas);
      setPendingImport({
        sourceLabel: file.name,
        records: enriched.records,
        motoristas: enriched.motoristas,
        skippedRows: parsed.skippedRows,
      });
      setImportMode(records.length === 0 ? 'replace' : 'merge');
    } catch {
      setPendingImport(null);
      setImportError(
        'Não foi possível ler a planilha. Utilize arquivos .xlsx, .xls ou .csv válidos.'
      );
    } finally {
      setImporting(false);
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processSpreadsheetFile(file);
  };

  const handleAnalyzeImportText = (textOverride?: string, rnOverride?: string) => {
    setImportError(null);
    const raw = textOverride ?? importPasteText;
    const defaultRn = (rnOverride ?? importRnName).trim();
    if (!raw.trim()) {
      setPendingImport(null);
      setImportError('Cole ou digite os dados conforme o modelo antes de processar.');
      return;
    }
    const parsed = parseMotosSpreadsheetText(raw, { defaultMotorista: defaultRn });
    if (parsed.records.length === 0 && parsed.motoristas.length === 0) {
      setPendingImport(null);
      setImportError(
        !defaultRn && parsed.skippedRows > 0
          ? 'Informe o Nome do RN no campo acima (ou inclua a coluna NOME DO RN no texto) para vincular os registros.'
          : 'Nenhum registro válido foi reconhecido. Verifique o Nome do RN e as colunas (TIPO DE SERVIÇO, KM DA TROCA, KM DA PRÓXIMA REVISÃO, KM ATUAL, KM RESTANTE).'
      );
      return;
    }
    const enriched = attachKnownPlatesToImport(parsed.records, parsed.motoristas);
    setPendingImport({
      sourceLabel: 'Importação por escrito',
      records: enriched.records,
      motoristas: enriched.motoristas,
      skippedRows: parsed.skippedRows,
    });
    setImportMode(records.length === 0 ? 'replace' : 'merge');
  };

  const handleImportRnChange = (nextRn: string) => {
    setImportRnName(nextRn);
    if (importTab === 'write' && importPasteText.trim() && (pendingImport || importError)) {
      handleAnalyzeImportText(importPasteText, nextRn);
    } else if (importTab === 'file' && lastImportedFile) {
      void processSpreadsheetFile(lastImportedFile, nextRn);
    }
  };

  const handleCopyTextTemplate = async () => {
    try {
      await navigator.clipboard.writeText(MOTOS_TEXT_TEMPLATE);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = MOTOS_TEXT_TEMPLATE;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedTemplate(true);
    window.setTimeout(() => setCopiedTemplate(false), 2500);
  };

  const handleConfirmImport = () => {
    if (!pendingImport) return;
    onImportData(pendingImport.records, pendingImport.motoristas, importMode);
    setFeedback(
      `Importação concluída: ${pendingImport.records.length} registro(s) e ${pendingImport.motoristas.length} RN(s)/motorista(s).`
    );
    setImportModalOpen(false);
    setPendingImport(null);
    setImportPasteText('');
    setImportError(null);
  };

  const handleAddRosterDriver = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    if (!newDriverName.trim()) return;
    const item: MotoMotoristaItem = {
      id: `motdrv-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      motorista: newDriverName.trim(),
      placa: newDriverPlate.trim().toUpperCase(),
      modelo: newDriverModel.trim(),
      ativo: true,
    };
    onSaveMotoristas([item, ...motoristas]);
    setNewDriverName('');
    setNewDriverPlate('');
    setNewDriverModel('');
  };

  const handleToggleRosterActive = (id: string) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    onSaveMotoristas(
      motoristas.map((m) => (m.id === id ? { ...m, ativo: !m.ativo } : m))
    );
  };

  const handleRemoveRosterDriver = (id: string) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    onSaveMotoristas(motoristas.filter((m) => m.id !== id));
  };

  const handleExportCsv = () => {
    if (filteredRecords.length === 0) return;
    const headers = [
      'Motorista',
      'Placa',
      'Tipo de Serviço',
      'Data',
      'KM da Troca',
      'KM da Próxima Revisão',
      'KM Atual',
      'KM Restante',
      'Observações',
    ];
    const rows: (string | number)[][] = filteredRecords.map((r) => {
      const kmRestante = computeKmRestante(r);
      return [
        r.motorista,
        r.placa || '---',
        r.tipoServico,
        formatBrDate(r.dataServico),
        r.kmTroca ?? '---',
        r.kmProximaRevisao ?? '---',
        r.kmAtual ?? '---',
        kmRestante ?? '---',
        r.observacoes || '',
      ];
    });
    downloadCSV('gestao_manutencao_motos_rn.csv', headers, rows);
  };

  return (
    <div className="flex-1 flex flex-col gap-4 py-1">
      {/* Hidden spreadsheet input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={handleFileSelected}
        className="hidden"
      />

      {/* Hero Header */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0231cc] via-[#012499] to-[#0231cc] px-5 py-4 sm:px-6 sm:py-5 shadow-[0_10px_26px_rgba(2,49,204,0.18)] border border-[#2956E0]/60">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full bg-[#38BDF8]/10 blur-3xl"
        />

        <div className="relative z-10 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0 shadow-[inset_0_1px_1px_rgba(255,255,255,0.25)]">
              <Bike className="w-5 h-5 sm:w-6 sm:h-6 text-[#93C5FD]" />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold tracking-wide text-[#93C5FD]">
                <span>Frota em dia, entrega garantida!</span>
                <span aria-hidden="true" className="text-white/35">
                  ·
                </span>
                <span className="font-mono-tabular text-blue-100/90">
                  {records.length} registro{records.length === 1 ? '' : 's'} na base
                </span>
                {kpis.overdueCount > 0 && (
                  <>
                    <span aria-hidden="true" className="text-white/35">
                      ·
                    </span>
                    <span className="text-amber-300 font-bold">
                      {kpis.overdueCount} revisão(ões) com KM vencido
                    </span>
                  </>
                )}
              </div>

              <h2 className="font-display text-lg sm:text-[1.42rem] font-bold text-white tracking-[0.015em] [word-spacing:0.14em] leading-tight mt-0.5">
                GESTÃO DE MANUTENÇÃO — MOTOS RN
              </h2>

              <p className="text-xs sm:text-[0.82rem] text-blue-100/85 mt-0.5 leading-snug max-w-2xl">
                Controle de trocas de óleo, revisões, serviços por motorista, acompanhamento por placa e quilometragem restante.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openNewRecordModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-white text-[#012499] hover:bg-blue-50 text-xs font-bold shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Novo Registro</span>
            </button>

            <button
              type="button"
              onClick={() => openImportModal('write')}
              disabled={importing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-white/12 hover:bg-white/20 border border-white/25 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0 text-[#93C5FD]" />
              <span>{importing ? 'Lendo planilha...' : 'Importar Planilha'}</span>
            </button>

            <button
              type="button"
              onClick={() => setRosterModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-white/12 hover:bg-white/20 border border-white/25 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Users className="w-4 h-4 shrink-0 text-[#93C5FD]" />
              <span>Motoristas ({allDriverOptions.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setTableSearch('');
                setConfirmClear(false);
                setConfirmDeleteId(null);
                setRecordsModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-white/12 hover:bg-white/20 border border-white/25 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ClipboardList className="w-4 h-4 shrink-0 text-[#93C5FD]" />
              <span>Ver todos os registros ({records.length})</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredRecords.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-white/12 hover:bg-white/20 border border-white/25 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Download className="w-4 h-4 shrink-0 text-[#93C5FD]" />
              <span>Exportar CSV</span>
            </button>
          </div>
        </div>
      </section>

      {feedback && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
            aria-label="Fechar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 4 KPI Cards Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="relative overflow-hidden rounded-2xl bg-white border border-slate-200/90 px-4 py-3.5 shadow-[0_2px_10px_rgba(2,49,204,0.05)] flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-full bg-[#012499] text-white flex items-center justify-center shrink-0 shadow-sm">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-mono-tabular text-2xl sm:text-[1.7rem] font-extrabold text-[#012499] leading-none">
              {kpis.totalRegistros.toLocaleString('pt-BR')}
            </div>
            <div className="text-xs font-semibold text-slate-600 mt-1">Registros</div>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl bg-white border border-slate-200/90 px-4 py-3.5 shadow-[0_2px_10px_rgba(2,49,204,0.05)] flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-full bg-[#012499] text-white flex items-center justify-center shrink-0 shadow-sm">
            <Users className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-mono-tabular text-2xl sm:text-[1.7rem] font-extrabold text-[#012499] leading-none">
              {kpis.totalMotoristasScope.toLocaleString('pt-BR')}
            </div>
            <div className="text-xs font-semibold text-slate-600 mt-1">Motoristas</div>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl bg-white border border-slate-200/90 px-4 py-3.5 shadow-[0_2px_10px_rgba(2,49,204,0.05)] flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-full bg-[#012499] text-white flex items-center justify-center shrink-0 shadow-sm">
            <Droplets className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-mono-tabular text-2xl sm:text-[1.7rem] font-extrabold text-[#012499] leading-none">
              {kpis.trocasOleo.toLocaleString('pt-BR')}
            </div>
            <div className="text-xs font-semibold text-slate-600 mt-1">Trocas de óleo</div>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl bg-white border border-slate-200/90 px-4 py-3.5 shadow-[0_2px_10px_rgba(2,49,204,0.05)] flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-full bg-[#012499] text-white flex items-center justify-center shrink-0 shadow-sm">
            <Wrench className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-mono-tabular text-2xl sm:text-[1.7rem] font-extrabold text-[#012499] leading-none">
              {kpis.revisoes.toLocaleString('pt-BR')}
            </div>
            <div className="text-xs font-semibold text-slate-600 mt-1">Revisões</div>
          </div>
        </div>
      </section>

      {/* 3 Filters Row */}
      <section className="rounded-2xl bg-white border border-slate-200/90 p-3.5 shadow-[0_2px_10px_rgba(2,49,204,0.04)]">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label
              htmlFor="moto-filter-driver"
              className="flex items-center gap-1.5 text-xs font-bold text-[#012499] mb-1.5"
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Filtrar por motorista</span>
            </label>
            <select
              id="moto-filter-driver"
              value={driverFilter}
              onChange={(e) => setDriverFilter(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0231cc]/30"
            >
              <option value="ALL">Todos os motoristas</option>
              {allDriverOptions.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="moto-filter-service"
              className="flex items-center gap-1.5 text-xs font-bold text-[#012499] mb-1.5"
            >
              <Wrench className="w-3.5 h-3.5 shrink-0" />
              <span>Filtrar por serviço</span>
            </label>
            <select
              id="moto-filter-service"
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0231cc]/30"
            >
              <option value="ALL">Todos os serviços</option>
              {MOTO_SERVICE_TYPES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="moto-filter-plate"
              className="flex items-center gap-1.5 text-xs font-bold text-[#012499] mb-1.5"
            >
              <Bike className="w-3.5 h-3.5 shrink-0" />
              <span>Filtrar por placa</span>
            </label>
            <div className="flex items-center gap-2">
              <select
                id="moto-filter-plate"
                value={plateFilter}
                onChange={(e) => setPlateFilter(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0231cc]/30"
              >
                <option value="ALL">Todas as placas</option>
                {allPlateOptions.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  title="Limpar filtros"
                  className="inline-flex items-center gap-1 px-3 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold shrink-0 cursor-pointer"
                >
                  <FilterX className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Limpar</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Main Charts Section */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left: Serviços realizados por tipo */}
        <div className="xl:col-span-5 rounded-2xl bg-white border border-slate-200/90 shadow-[0_2px_12px_rgba(2,49,204,0.05)] overflow-hidden flex flex-col">
          <div className="bg-[#012499] text-white px-4 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold tracking-wide">
              <BarChart3 className="w-4 h-4 text-[#93C5FD]" />
              <span>Serviços realizados por tipo</span>
            </div>
            {serviceFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setServiceFilter('ALL')}
                className="text-[11px] font-semibold text-blue-200 hover:text-white cursor-pointer"
              >
                Mostrar todos
              </button>
            )}
          </div>

          <div className="p-4 flex-1 flex flex-col justify-end min-h-[250px]">
            {filteredRecords.length === 0 ? (
              <div className="my-auto text-center text-xs text-slate-400 py-8">
                Sem registros para exibir o gráfico de serviços.
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <div className="min-w-[440px]">
                  <div className="grid grid-cols-9 gap-2 items-end h-44 border-b border-slate-200 pb-1">
                    {serviceChartData.items.map((item) => {
                      const heightPct =
                        item.count > 0
                          ? Math.max(8, Math.round((item.count / serviceChartData.maxCount) * 100))
                          : 0;
                      const isSelected = serviceFilter === item.type;
                      return (
                        <button
                          key={item.type}
                          type="button"
                          onClick={() =>
                            setServiceFilter((prev) =>
                              prev === item.type ? 'ALL' : item.type
                            )
                          }
                          title={`${item.type}: ${item.count} registro(s)`}
                          className={`group flex flex-col items-center justify-end h-full cursor-pointer focus-visible:outline-none ${
                            serviceFilter !== 'ALL' && !isSelected ? 'opacity-45' : ''
                          }`}
                        >
                          <span className="font-mono-tabular text-[11px] font-bold text-slate-700 mb-1">
                            {item.count}
                          </span>
                          <div className="w-full max-w-[34px] h-32 flex items-end justify-center">
                            {heightPct > 0 && (
                              <svg
                                viewBox="0 0 32 100"
                                preserveAspectRatio="none"
                                className="w-full h-full overflow-visible"
                              >
                                <rect
                                  x="1"
                                  y={100 - heightPct}
                                  width="30"
                                  height={heightPct}
                                  rx="3"
                                  fill={item.color}
                                  className="transition-opacity group-hover:opacity-85"
                                />
                              </svg>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-9 gap-2 pt-2">
                    {serviceChartData.items.map((item) => (
                      <div
                        key={item.type}
                        className="text-[10px] leading-tight font-medium text-slate-600 text-center break-words"
                      >
                        {item.type}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Middle: Manutenções por motorista */}
        <div className="xl:col-span-4 rounded-2xl bg-white border border-slate-200/90 shadow-[0_2px_12px_rgba(2,49,204,0.05)] overflow-hidden flex flex-col">
          <div className="bg-[#012499] text-white px-4 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold tracking-wide">
              <Users className="w-4 h-4 text-[#93C5FD]" />
              <span>Manutenções por motorista</span>
            </div>
            {driverFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setDriverFilter('ALL')}
                className="text-[11px] font-semibold text-blue-200 hover:text-white cursor-pointer"
              >
                Ver todos
              </button>
            )}
          </div>

          <div className="p-4 flex-1 max-h-[280px] overflow-y-auto space-y-2">
            {driverChartData.items.length === 0 ? (
              <div className="text-center text-xs text-slate-400 py-14">
                Nenhum motorista com manutenção neste filtro.
              </div>
            ) : (
              driverChartData.items.map((d) => {
                const widthPct = Math.max(
                  6,
                  Math.round((d.count / driverChartData.maxCount) * 100)
                );
                const isSelected = driverFilter === d.name;
                return (
                  <button
                    key={d.name}
                    type="button"
                    onClick={() =>
                      setDriverFilter((prev) => (prev === d.name ? 'ALL' : d.name))
                    }
                    className={`w-full flex items-center gap-2.5 text-left group cursor-pointer rounded-md px-1 py-0.5 hover:bg-slate-50 transition-colors ${
                      driverFilter !== 'ALL' && !isSelected ? 'opacity-45' : ''
                    }`}
                  >
                    <span className="w-28 sm:w-32 text-xs font-medium text-slate-700 truncate text-right shrink-0">
                      {d.name}
                    </span>
                    <div className="flex-1 h-4 bg-slate-100 rounded-r-md overflow-hidden">
                      <svg
                        viewBox="0 0 100 10"
                        preserveAspectRatio="none"
                        className="w-full h-full block"
                      >
                        <rect
                          x="0"
                          y="0"
                          width={widthPct}
                          height="10"
                          rx="2"
                          fill={isSelected ? '#012499' : '#1477EB'}
                        />
                      </svg>
                    </div>
                    <span className="font-mono-tabular w-8 text-right text-xs font-bold text-slate-700 shrink-0">
                      {d.count}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: 2 Stacked Donut Charts */}
        <div className="xl:col-span-3 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-4">
          {/* Top Donut: Acompanhamento por motorista */}
          <div className="rounded-2xl bg-white border border-slate-200/90 shadow-[0_2px_12px_rgba(2,49,204,0.05)] overflow-hidden flex flex-col">
            <div className="bg-[#012499] text-white px-4 py-2.5 flex items-center gap-2 text-xs font-bold tracking-wide">
              <UserCheck className="w-4 h-4 text-[#93C5FD]" />
              <span>Acompanhamento por motorista</span>
            </div>

            <div className="p-3.5 flex items-center justify-between gap-3 flex-1">
              <div className="relative w-24 h-24 shrink-0">
                <svg viewBox="0 0 128 128" className="w-full h-full">
                  <circle cx="64" cy="64" r="44" fill="none" stroke="#E2E8F0" strokeWidth="18" />
                  {driverDonutArcs.map((arc) => (
                    <path key={arc.label} d={arc.path} fill={arc.color} />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="font-mono-tabular text-base font-extrabold text-slate-900 leading-none">
                    {driverComplianceStats.total}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500 mt-0.5">
                    Motoristas
                  </span>
                </div>
              </div>

              <div className="flex-1 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#0231cc] shrink-0" />
                    <span className="text-slate-700 font-medium truncate">Com Manutenção</span>
                  </div>
                  <span className="font-mono-tabular font-bold text-slate-900 shrink-0">
                    {driverComplianceStats.comManutencao}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#60A5FA] shrink-0" />
                    <span className="text-slate-700 font-medium truncate">Sem Manutenção</span>
                  </div>
                  <span className="font-mono-tabular font-bold text-slate-900 shrink-0">
                    {driverComplianceStats.semManutencao}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Donut: Distribuição por Serviço */}
          <div className="rounded-2xl bg-white border border-slate-200/90 shadow-[0_2px_12px_rgba(2,49,204,0.05)] overflow-hidden flex flex-col">
            <div className="bg-[#012499] text-white px-4 py-2.5 flex items-center gap-2 text-xs font-bold tracking-wide">
              <Wrench className="w-4 h-4 text-[#93C5FD]" />
              <span>Distribuição por Serviço</span>
            </div>

            <div className="p-3.5 flex items-center justify-between gap-3 flex-1">
              <div className="relative w-24 h-24 shrink-0">
                <svg viewBox="0 0 128 128" className="w-full h-full">
                  <circle cx="64" cy="64" r="44" fill="none" stroke="#E2E8F0" strokeWidth="18" />
                  {serviceDistArcs.map((arc) => (
                    <path key={arc.label} d={arc.path} fill={arc.color} />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="font-mono-tabular text-base font-extrabold text-slate-900 leading-none">
                    {kpis.totalRegistros}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500 mt-0.5">
                    Registros
                  </span>
                </div>
              </div>

              <div className="flex-1 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#012499] shrink-0" />
                    <span className="text-slate-700 font-medium truncate">Troca de Óleo</span>
                  </div>
                  <span className="font-mono-tabular font-bold text-slate-900 shrink-0">
                    {kpis.trocasOleo}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB] shrink-0" />
                    <span className="text-slate-700 font-medium truncate">Revisão</span>
                  </div>
                  <span className="font-mono-tabular font-bold text-slate-900 shrink-0">
                    {kpis.revisoes}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#60A5FA] shrink-0" />
                    <span className="text-slate-700 font-medium truncate">Demais Serviços</span>
                  </div>
                  <span className="font-mono-tabular font-bold text-slate-900 shrink-0">
                    {kpis.demaisServicos}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Modal: Detalhamento das Manutenções (Todos os Registros) */}
      {recordsModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="w-full max-w-5xl max-h-[90vh] rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col">
            <div className="bg-[#012499] text-white px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-[#93C5FD] shrink-0" />
                <span className="text-xs sm:text-sm font-bold tracking-wide">
                  Detalhamento das Manutenções
                </span>
                <span className="font-mono-tabular text-[11px] font-semibold text-blue-200">
                  · {modalRecords.length} registro{modalRecords.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-3.5 h-3.5 text-white/60 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    placeholder="Buscar motorista, placa ou serviço..."
                    className="w-full h-8 pl-8 pr-7 rounded-lg bg-white/12 border border-white/20 text-xs text-white placeholder:text-white/65 focus:outline-none focus:ring-2 focus:ring-white/35"
                  />
                  {tableSearch && (
                    <button
                      type="button"
                      onClick={() => setTableSearch('')}
                      aria-label="Limpar busca na tabela"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-white/70 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {records.length > 0 && !readOnly && (
                  confirmClear ? (
                    <div className="flex items-center gap-1.5 bg-rose-600/90 px-2.5 py-1 rounded-lg text-[11px]">
                      <span>Limpar tudo?</span>
                      <button
                        type="button"
                        onClick={() => {
                          onClearAllRecords();
                          setConfirmClear(false);
                          setFeedback('Base de manutenções das motos limpa.');
                        }}
                        className="font-bold underline cursor-pointer"
                      >
                        Confirmar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="opacity-80 hover:opacity-100 cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-rose-500/30 border border-white/20 text-[11px] font-semibold text-white cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Limpar Base</span>
                    </button>
                  )
                )}

                <button
                  type="button"
                  onClick={() => setRecordsModalOpen(false)}
                  aria-label="Fechar janela de registros"
                  className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {modalRecords.length === 0 ? (
              <div className="py-14 px-6 text-center space-y-3 overflow-y-auto">
                <Bike className="w-10 h-10 text-slate-300 mx-auto" />
                <div className="text-sm font-bold text-slate-700">
                  {records.length === 0
                    ? 'Nenhum registro de manutenção de moto cadastrado ainda'
                    : 'Nenhum registro corresponde à busca digitada'}
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  {records.length === 0
                    ? 'Cadastre um novo atendimento manualmente ou importe sua planilha de manutenção das motos (.xlsx / .csv).'
                    : 'Limpe o campo de busca para visualizar todos os registros.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {records.length === 0 ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setRecordsModalOpen(false);
                          openNewRecordModal();
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-bold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Novo Registro</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRecordsModalOpen(false);
                          openImportModal('write');
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        <span>Importar Planilha / Por Escrito</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setTableSearch('')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-bold cursor-pointer"
                    >
                      <FilterX className="w-3.5 h-3.5" />
                      <span>Limpar Busca</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="overflow-auto flex-1">
                <table className="w-full text-left border-collapse min-w-[760px]">
                  <thead className="sticky top-0 z-10 bg-[#0A2E9C] text-white text-[11px] font-bold uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-2.5">Motorista</th>
                      <th className="px-3 py-2.5">Tipo de Serviço</th>
                      <th className="px-3 py-2.5 text-right">KM da Troca</th>
                      <th className="px-3 py-2.5 text-right">KM da Próxima Revisão</th>
                      <th className="px-3 py-2.5 text-right">KM Atual</th>
                      <th className="px-3 py-2.5 text-right">KM Restante</th>
                      {!readOnly && <th className="px-3 py-2.5 text-center">Ações</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {modalRecords.map((rec, idx) => {
                      const kmRestante = computeKmRestante(rec);
                      const kmRestanteClass =
                        kmRestante === null
                          ? 'text-slate-400'
                          : kmRestante <= 0
                            ? 'text-rose-700 font-bold'
                            : kmRestante <= 500
                              ? 'text-amber-700 font-bold'
                              : 'text-emerald-700 font-bold';

                      return (
                        <tr
                          key={rec.id}
                          className={`${
                            idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'
                          } hover:bg-blue-50/50 transition-colors`}
                        >
                          <td className="px-4 py-2.5 font-semibold text-slate-800 whitespace-nowrap">
                            <div>{rec.motorista}</div>
                            {rec.dataServico && (
                              <div className="text-[10px] font-normal text-slate-400">
                                {formatBrDate(rec.dataServico)}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 font-medium">
                              <svg viewBox="0 0 8 8" className="w-2 h-2 shrink-0" aria-hidden="true">
                                <circle cx="4" cy="4" r="4" fill={SERVICE_COLOR_MAP[rec.tipoServico].hex} />
                              </svg>
                              <span>{rec.tipoServico}</span>
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono-tabular text-slate-700 whitespace-nowrap">
                            {formatKm(rec.kmTroca)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono-tabular text-slate-700 whitespace-nowrap">
                            {formatKm(rec.kmProximaRevisao)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono-tabular text-slate-700 whitespace-nowrap">
                            {formatKm(rec.kmAtual)}
                          </td>
                          <td className={`px-3 py-2.5 text-right font-mono-tabular whitespace-nowrap ${kmRestanteClass}`}>
                            {kmRestante === null ? '---' : `${kmRestante.toLocaleString('pt-BR')} km`}
                          </td>
                          {!readOnly && (
                            <td className="px-3 py-2.5 text-center whitespace-nowrap">
                              {confirmDeleteId === rec.id ? (
                                <span className="inline-flex items-center gap-1.5 text-[11px]">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onDeleteRecord(rec.id);
                                      setConfirmDeleteId(null);
                                    }}
                                    className="font-bold text-rose-600 hover:underline cursor-pointer"
                                  >
                                    Excluir
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="text-slate-500 hover:text-slate-800 cursor-pointer"
                                  >
                                    Não
                                  </button>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openEditRecordModal(rec)}
                                    title="Editar registro"
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-[#0231cc] hover:bg-blue-50 cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(rec.id)}
                                    title="Excluir registro"
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </span>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="border-t border-slate-200 bg-slate-50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 shrink-0">
              <div className="flex items-center gap-2 font-semibold">
                <FileSpreadsheet className="w-4 h-4 text-[#012499]" />
                <span>Base: Planilha / Registros de manutenção das motos RN</span>
              </div>
              <div className="flex items-center gap-1.5 font-display font-bold text-[#012499]">
                <PauBrasilTreeMark className="w-4 h-4" fill="#16A34A" />
                <span>Pau Brasil</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Novo / Editar Registro */}
      {formModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="bg-[#012499] text-white px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Bike className="w-4 h-4 text-[#93C5FD]" />
                <span>
                  {editingId
                    ? 'Editar Manutenção de Moto'
                    : 'Novo Registro de Manutenção de Moto'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setFormModalOpen(false)}
                className="p-1 rounded-lg text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-5 space-y-4">
              {formError && (
                <div className="flex items-center gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Motorista *
                  </label>
                  <input
                    type="text"
                    list="motos-driver-datalist"
                    value={draft.motorista}
                    onChange={(e) => handleDriverInputChange(e.target.value)}
                    placeholder="Ex.: Jean Regis"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0231cc]/30"
                  />
                  <datalist id="motos-driver-datalist">
                    {allDriverOptions.map((d) => (
                      <option key={d} value={d} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Placa
                  </label>
                  <input
                    type="text"
                    value={draft.placa}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        placa: e.target.value.toUpperCase(),
                      }))
                    }
                    placeholder="Ex.: RGU1A23"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono-tabular text-slate-900 uppercase focus:outline-none focus:ring-2 focus:ring-[#0231cc]/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Data do Serviço
                  </label>
                  <input
                    type="date"
                    value={draft.dataServico}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, dataServico: e.target.value }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0231cc]/30"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tipo de Serviço *
                  </label>
                  <select
                    value={draft.tipoServico}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        tipoServico: e.target.value as MotoServiceType,
                      }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0231cc]/30"
                  >
                    {MOTO_SERVICE_TYPES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    KM da Troca
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={draft.kmTroca ?? ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        kmTroca: e.target.value === '' ? null : Number(e.target.value),
                      }))
                    }
                    placeholder="Opcional"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0231cc]/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    KM da Próxima Revisão
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={draft.kmProximaRevisao ?? ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        kmProximaRevisao:
                          e.target.value === '' ? null : Number(e.target.value),
                      }))
                    }
                    placeholder="Opcional"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0231cc]/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    KM Atual
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={draft.kmAtual ?? ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        kmAtual: e.target.value === '' ? null : Number(e.target.value),
                      }))
                    }
                    placeholder="Opcional"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0231cc]/30"
                  />
                </div>

                <div className="flex flex-col justify-end">
                  <div className="h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-500">KM Restante:</span>
                    <span className="font-mono-tabular font-bold text-[#012499]">
                      {draft.kmProximaRevisao !== null && draft.kmAtual !== null
                        ? `${(draft.kmProximaRevisao - draft.kmAtual).toLocaleString('pt-BR')} km`
                        : '---'}
                    </span>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Observações
                  </label>
                  <textarea
                    rows={2}
                    value={draft.observacoes}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, observacoes: e.target.value }))
                    }
                    placeholder="Detalhes adicionais sobre o serviço..."
                    className="w-full p-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0231cc]/30"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setFormModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-bold cursor-pointer"
                >
                  {editingId ? 'Salvar Alterações' : 'Adicionar Registro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Motoristas / Motos Roster */}
      {rosterModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[85vh]">
            <div className="bg-[#012499] text-white px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Users className="w-4 h-4 text-[#93C5FD]" />
                <span>Cadastro de Motoristas e Motos</span>
              </div>
              <button
                type="button"
                onClick={() => setRosterModalOpen(false)}
                className="p-1 rounded-lg text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              <p className="text-xs text-slate-600">
                Cadastre os motoristas ativos das motos para acompanhar corretamente o indicador{' '}
                <strong className="text-slate-800">Com Manutenção vs Sem Manutenção</strong>.
              </p>

              {!readOnly && (
                <form
                  onSubmit={handleAddRosterDriver}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2"
                >
                  <input
                    type="text"
                    value={newDriverName}
                    onChange={(e) => setNewDriverName(e.target.value)}
                    placeholder="Nome do motorista *"
                    className="sm:col-span-5 h-9 px-3 rounded-xl border border-slate-200 text-xs"
                  />
                  <input
                    type="text"
                    value={newDriverPlate}
                    onChange={(e) => setNewDriverPlate(e.target.value.toUpperCase())}
                    placeholder="Placa"
                    className="sm:col-span-3 h-9 px-3 rounded-xl border border-slate-200 text-xs font-mono-tabular uppercase"
                  />
                  <input
                    type="text"
                    value={newDriverModel}
                    onChange={(e) => setNewDriverModel(e.target.value)}
                    placeholder="Modelo (ex. CG 160)"
                    className="sm:col-span-2 h-9 px-3 rounded-xl border border-slate-200 text-xs"
                  />
                  <button
                    type="submit"
                    className="sm:col-span-2 h-9 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-bold cursor-pointer"
                  >
                    Adicionar
                  </button>
                </form>
              )}

              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-64 overflow-y-auto">
                {motoristas.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    Nenhum motorista cadastrado manualmente ainda.
                  </div>
                ) : (
                  motoristas.map((m) => (
                    <div
                      key={m.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 truncate">{m.motorista}</div>
                        <div className="text-[11px] text-slate-500">
                          {m.placa || 'Sem placa'} {m.modelo ? `· ${m.modelo}` : ''}
                        </div>
                      </div>
                      {!readOnly && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleRosterActive(m.id)}
                            className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                              m.ativo
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {m.ativo ? 'Ativo' : 'Inativo'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveRosterDriver(m.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Remover motorista"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Import Spreadsheet / Por Escrito */}
      {importModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[92vh] rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
            <div className="bg-[#012499] text-white px-5 py-3.5 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileSpreadsheet className="w-5 h-5 text-[#93C5FD] shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm font-bold leading-tight truncate">
                    Importar Manutenções — Motos RN
                  </h3>
                  <p className="text-[11px] text-blue-100 truncate">
                    Importe por escrito (colando do Excel/texto) ou enviando arquivo (.xlsx, .xls, .csv)
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={downloadMotosTemplateXlsx}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Baixar Modelo (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setImportModalOpen(false)}
                  aria-label="Fechar modal de importação"
                  className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
              {/* Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setImportTab('write');
                      setImportError(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                      importTab === 'write'
                        ? 'bg-white text-[#012499] shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" />
                    <span>Importar por Escrito</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setImportTab('file');
                      setImportError(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                      importTab === 'file'
                        ? 'bg-white text-[#012499] shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Enviar Planilha (.xlsx / .csv)</span>
                  </button>
                </div>

                {pendingImport && (
                  <button
                    type="button"
                    onClick={() => {
                      setPendingImport(null);
                      setImportError(null);
                    }}
                    className="text-xs font-semibold text-[#0231cc] hover:underline cursor-pointer"
                  >
                    Limpar pré-visualização
                  </button>
                )}
              </div>

              {/* Nome do RN selector/input */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="motos-import-rn-input"
                    className="flex items-center gap-1.5 font-bold text-[#012499]"
                  >
                    <UserCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>Nome do RN</span>
                  </label>
                  <span className="text-[11px] text-slate-500">
                    Aplicado automaticamente às linhas importadas quando não houver coluna NOME DO RN
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    id="motos-import-rn-input"
                    type="text"
                    value={importRnName}
                    onChange={(e) => handleImportRnChange(e.target.value)}
                    placeholder="Digite o nome do RN (ex.: Jean Regis)"
                    className="sm:col-span-7 h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0231cc]/30"
                  />
                  <select
                    aria-label="Selecionar RN já cadastrado"
                    value={allDriverOptions.includes(importRnName) ? importRnName : ''}
                    onChange={(e) => {
                      if (e.target.value) handleImportRnChange(e.target.value);
                    }}
                    className="sm:col-span-5 h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0231cc]/30 cursor-pointer"
                  >
                    <option value="">Selecionar RN cadastrado...</option>
                    {allDriverOptions.map((rn) => (
                      <option key={rn} value={rn}>
                        {rn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {importTab === 'write' ? (
                <div className="space-y-3">
                  {/* Column model banner */}
                  <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#012499]">
                        Modelo das colunas da planilha:
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleCopyTextTemplate}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-[#012499] hover:bg-blue-50 font-bold text-[11px] cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{copiedTemplate ? 'Modelo copiado!' : 'Copiar Modelo'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setImportPasteText(MOTOS_TEXT_TEMPLATE);
                            setImportError(null);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0231cc] text-white hover:bg-[#012499] font-bold text-[11px] cursor-pointer"
                        >
                          <span>Preencher Exemplo</span>
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-[10.5px] bg-white rounded-lg overflow-hidden border border-blue-200/80">
                        <thead>
                          <tr className="bg-slate-600 text-white font-bold">
                            {MOTOS_IMPORT_HEADERS.map((col) => (
                              <th key={col} className="px-2.5 py-1.5 whitespace-nowrap border-r border-slate-500 last:border-r-0">
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="text-slate-600">
                            <td className="px-2.5 py-1 whitespace-nowrap border-r border-slate-200">
                              Troca de Óleo
                            </td>
                            <td className="px-2.5 py-1 whitespace-nowrap border-r border-slate-200 font-mono-tabular">
                              14000
                            </td>
                            <td className="px-2.5 py-1 whitespace-nowrap border-r border-slate-200 font-mono-tabular">
                              15000
                            </td>
                            <td className="px-2.5 py-1 whitespace-nowrap border-r border-slate-200 font-mono-tabular">
                              14500
                            </td>
                            <td className="px-2.5 py-1 whitespace-nowrap font-mono-tabular">
                              500
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    <p className="text-[11px] text-slate-600">
                      Cole diretamente do Excel (TAB) ou escreva separando por <strong>;</strong> ou <strong>|</strong>. Se preferir importar vários RNs de uma vez, inclua a coluna <strong>NOME DO RN</strong>.
                    </p>
                  </div>

                  <textarea
                    rows={6}
                    value={importPasteText}
                    onChange={(e) => setImportPasteText(e.target.value)}
                    placeholder={`Cole as linhas aqui seguindo o modelo:\nTIPO DE SERVIÇO\tKM DA TROCA\tKM DA PRÓXIMA REVISÃO\tKM ATUAL\tKM RESTANTE\nTroca de Óleo\t14000\t15000\t14500\t500`}
                    className="w-full rounded-xl border border-slate-300 p-3 font-mono-tabular text-[11px] text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0231cc]/30"
                  />

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleAnalyzeImportText()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white font-bold cursor-pointer"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5" />
                      <span>Processar Texto</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    const dropped = e.dataTransfer.files?.[0];
                    if (dropped) void processSpreadsheetFile(dropped);
                  }}
                  className={`rounded-xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${
                    dragActive
                      ? 'border-[#0231cc] bg-blue-50/70'
                      : 'border-slate-300 bg-slate-50/70 hover:border-[#0231cc]/60 hover:bg-blue-50/30'
                  }`}
                >
                  <Upload className="w-8 h-8 text-[#0231cc] mx-auto mb-2" />
                  <p className="text-sm font-bold text-[#012499]">
                    {importing
                      ? 'Lendo planilha...'
                      : 'Clique para selecionar ou arraste sua planilha (.xlsx, .xls, .csv)'}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Colunas reconhecidas: TIPO DE SERVIÇO, KM DA TROCA, KM DA PRÓXIMA REVISÃO, KM ATUAL, KM RESTANTE (e NOME DO RN, se houver).
                  </p>
                </div>
              )}

              {importError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-rose-800 font-semibold">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{importError}</span>
                </div>
              )}

              {pendingImport && (
                <div className="space-y-3 pt-1">
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-emerald-900 font-bold">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        {pendingImport.sourceLabel}:{' '}
                        <span className="font-mono-tabular">{pendingImport.records.length}</span>{' '}
                        registro(s) e{' '}
                        <span className="font-mono-tabular">{pendingImport.motoristas.length}</span>{' '}
                        RN(s)/motorista(s)
                      </span>
                    </div>
                    {pendingImport.skippedRows > 0 && (
                      <span className="text-[11px] font-semibold text-amber-800">
                        {pendingImport.skippedRows} linha(s) sem Nome do RN ignorada(s)
                      </span>
                    )}
                  </div>

                  {/* Preview Table */}
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <div className="bg-slate-50 px-3 py-1.5 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                      Pré-visualização ({Math.min(pendingImport.records.length, 8)} de{' '}
                      {pendingImport.records.length} linhas)
                    </div>
                    <div className="overflow-x-auto max-h-48">
                      <table className="w-full text-left border-collapse text-[11px]">
                        <thead>
                          <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-bold">
                            <th className="py-1.5 px-2.5 whitespace-nowrap">NOME DO RN</th>
                            <th className="py-1.5 px-2.5 whitespace-nowrap">TIPO DE SERVIÇO</th>
                            <th className="py-1.5 px-2.5 whitespace-nowrap text-right">KM DA TROCA</th>
                            <th className="py-1.5 px-2.5 whitespace-nowrap text-right">KM DA PRÓXIMA REVISÃO</th>
                            <th className="py-1.5 px-2.5 whitespace-nowrap text-right">KM ATUAL</th>
                            <th className="py-1.5 px-2.5 whitespace-nowrap text-right">KM RESTANTE</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {pendingImport.records.slice(0, 8).map((r) => {
                            const rem = computeKmRestante(r);
                            return (
                              <tr key={r.id} className="hover:bg-slate-50">
                                <td className="py-1.5 px-2.5 font-semibold text-slate-900 whitespace-nowrap">
                                  {r.motorista}
                                </td>
                                <td className="py-1.5 px-2.5 text-slate-700 whitespace-nowrap">
                                  {r.tipoServico}
                                </td>
                                <td className="py-1.5 px-2.5 text-right font-mono-tabular text-slate-700 whitespace-nowrap">
                                  {formatKm(r.kmTroca)}
                                </td>
                                <td className="py-1.5 px-2.5 text-right font-mono-tabular text-slate-700 whitespace-nowrap">
                                  {formatKm(r.kmProximaRevisao)}
                                </td>
                                <td className="py-1.5 px-2.5 text-right font-mono-tabular text-slate-700 whitespace-nowrap">
                                  {formatKm(r.kmAtual)}
                                </td>
                                <td className="py-1.5 px-2.5 text-right font-mono-tabular font-bold text-[#012499] whitespace-nowrap">
                                  {rem === null ? '---' : rem.toLocaleString('pt-BR')}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Mode selector */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label
                      className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                        importMode === 'replace'
                          ? 'border-[#0231cc] bg-blue-50/50'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="moto-import-mode"
                        checked={importMode === 'replace'}
                        onChange={() => setImportMode('replace')}
                        className="mt-0.5 accent-[#0231cc]"
                      />
                      <div>
                        <div className="font-bold text-slate-800">Substituir base atual</div>
                        <div className="text-slate-500">
                          Substitui os registros existentes pelos dados importados.
                        </div>
                      </div>
                    </label>

                    <label
                      className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                        importMode === 'merge'
                          ? 'border-[#0231cc] bg-blue-50/50'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="moto-import-mode"
                        checked={importMode === 'merge'}
                        onChange={() => setImportMode('merge')}
                        className="mt-0.5 accent-[#0231cc]"
                      />
                      <div>
                        <div className="font-bold text-slate-800">Adicionar aos registros atuais</div>
                        <div className="text-slate-500">
                          Mantém os registros já lançados e acrescenta os novos.
                        </div>
                      </div>
                    </label>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-100 bg-slate-50 shrink-0">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!pendingImport || pendingImport.records.length === 0}
                onClick={handleConfirmImport}
                className="px-5 py-2 rounded-xl bg-[#0231cc] hover:bg-[#012499] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer"
              >
                Confirmar Importação
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
