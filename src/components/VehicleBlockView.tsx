import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Download,
  Eye,
  FileWarning,
  Lock,
  Paperclip,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import {
  DocumentBlockReason,
  LegalizedDocumentRecord,
  Vehicle,
  VehicleBlockRecord,
  VehicleBlockStatus,
  VehicleDocumentRecord,
} from '../types/fleet';
import {
  BLOCK_DOC_TYPES,
  ExpiredFleetAlert,
  detectExpiredFleetDocs,
  parseVehicleBlockRecords,
  serializeVehicleBlockNotes,
} from '../data/vehicleBlock';
import {
  BLOQUEIO_DOCUMENTAL_ID_PREFIX,
  MAX_LEGALIZED_FILE_BYTES,
} from '../services/fleetFirestore';
import { getDaysToExpiryInfo } from '../utils/expiryCountdown';

export interface LockVehiclePayload {
  record: LegalizedDocumentRecord;
  vehicle: Vehicle;
  reason: DocumentBlockReason;
  docType: string;
}

export interface UnlockVehiclePayload {
  block: VehicleBlockRecord;
  existingDoc: LegalizedDocumentRecord;
  regularizedNotes: string;
  regularizedAt: string;
  newExpiryDate?: string;
  fileName?: string;
  fileType?: string;
  fileSize?: number;
  fileDataUrl?: string;
}

interface VehicleBlockViewProps {
  vehicles: Vehicle[];
  documents: VehicleDocumentRecord[];
  blockDocs: LegalizedDocumentRecord[];
  onLockVehicle: (payload: LockVehiclePayload) => void;
  onUnlockVehicle: (payload: UnlockVehiclePayload) => void;
  onDeleteBlockRecord: (block: VehicleBlockRecord) => void;
  onMarkAlertRegular?: (alert: ExpiredFleetAlert) => void;
  readOnly?: boolean;
  onReadOnlyBlocked?: () => void;
}

function todayBr(): string {
  return new Date().toLocaleDateString('pt-BR');
}

function generateBlockId(plate: string): string {
  const cleanPlate = plate.replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || 'VEIC';
  const rand = Math.random().toString(36).slice(2, 6);
  return `${BLOQUEIO_DOCUMENTAL_ID_PREFIX}${cleanPlate}-${Date.now().toString(36)}-${rand}`.slice(
    0,
    110
  );
}

const REASON_STYLES: Record<
  DocumentBlockReason,
  { badge: string; dot: string; label: string }
> = {
  Vencido: {
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    label: 'Documento Vencido',
  },
  Perdido: {
    badge: 'bg-orange-50 text-orange-800 border-orange-200',
    dot: 'bg-orange-500',
    label: 'Documento Perdido',
  },
  Roubado: {
    badge: 'bg-red-50 text-red-800 border-red-200',
    dot: 'bg-red-600',
    label: 'Documento Roubado',
  },
};

export const VehicleBlockView: React.FC<VehicleBlockViewProps> = ({
  vehicles,
  documents,
  blockDocs,
  onLockVehicle,
  onUnlockVehicle,
  onDeleteBlockRecord,
  onMarkAlertRegular,
  readOnly = false,
  onReadOnlyBlocked,
}) => {
  const blockRecords = useMemo(() => parseVehicleBlockRecords(blockDocs), [blockDocs]);

  const docById = useMemo(
    () => new Map(blockDocs.map((d) => [d.id, d])),
    [blockDocs]
  );

  const vehicleById = useMemo(
    () => new Map(vehicles.map((v) => [v.id, v])),
    [vehicles]
  );

  const vehicleByPlate = useMemo(
    () => new Map(vehicles.map((v) => [v.plate.toUpperCase(), v])),
    [vehicles]
  );

  const expiredAlerts = useMemo(
    () => detectExpiredFleetDocs(vehicles, documents, blockRecords),
    [vehicles, documents, blockRecords]
  );

  const stats = useMemo(() => {
    const active = blockRecords.filter((r) => r.blockStatus === 'Bloqueado');
    const regularized = blockRecords.filter((r) => r.blockStatus === 'Regularizado');
    const uniqueBlockedPlates = new Set(active.map((r) => r.plate.toUpperCase())).size;
    return {
      activeCount: active.length,
      uniqueBlockedPlates,
      regularizedCount: regularized.length,
      vencidoCount: active.filter((r) => r.reason === 'Vencido').length,
      perdidoCount: active.filter((r) => r.reason === 'Perdido').length,
      roubadoCount: active.filter((r) => r.reason === 'Roubado').length,
      alertsCount: expiredAlerts.length,
    };
  }, [blockRecords, expiredAlerts.length]);

  const [statusFilter, setStatusFilter] = useState<'Todos' | VehicleBlockStatus>('Todos');
  const [reasonFilter, setReasonFilter] = useState<'Todos' | DocumentBlockReason>('Todos');
  const [search, setSearch] = useState('');

  // Create Lock Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [formVehicleId, setFormVehicleId] = useState('');
  const [formDocType, setFormDocType] = useState<string>('CRLV');
  const [formReason, setFormReason] = useState<DocumentBlockReason>('Vencido');
  const [formProtocol, setFormProtocol] = useState('');
  const [formResponsible, setFormResponsible] = useState('');
  const [formBlockedAt, setFormBlockedAt] = useState(() => todayBr());
  const [formObservation, setFormObservation] = useState('');
  const [formFileName, setFormFileName] = useState('');
  const [formFileType, setFormFileType] = useState('');
  const [formFileSize, setFormFileSize] = useState(0);
  const [formFileDataUrl, setFormFileDataUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const createFileInputRef = useRef<HTMLInputElement | null>(null);

  // Unlock Modal state
  const [unlockTarget, setUnlockTarget] = useState<VehicleBlockRecord | null>(null);
  const [unlockNotes, setUnlockNotes] = useState('');
  const [unlockDate, setUnlockDate] = useState(() => todayBr());
  const [unlockExpiryDate, setUnlockExpiryDate] = useState('');
  const [unlockFileName, setUnlockFileName] = useState('');
  const [unlockFileType, setUnlockFileType] = useState('');
  const [unlockFileSize, setUnlockFileSize] = useState(0);
  const [unlockFileDataUrl, setUnlockFileDataUrl] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const unlockFileInputRef = useRef<HTMLInputElement | null>(null);

  // Preview / Delete confirmation
  const [previewRecord, setPreviewRecord] = useState<VehicleBlockRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return blockRecords.filter((rec) => {
      if (statusFilter !== 'Todos' && rec.blockStatus !== statusFilter) return false;
      if (reasonFilter !== 'Todos' && rec.reason !== reasonFilter) return false;
      if (q) {
        return (
          rec.plate.toLowerCase().includes(q) ||
          rec.docType.toLowerCase().includes(q) ||
          rec.reason.toLowerCase().includes(q) ||
          rec.protocol.toLowerCase().includes(q) ||
          rec.responsible.toLowerCase().includes(q) ||
          rec.observation.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [blockRecords, statusFilter, reasonFilter, search]);

  const sortedVehicles = useMemo(
    () => [...vehicles].sort((a, b) => a.plate.localeCompare(b.plate)),
    [vehicles]
  );

  const handleOpenCreateModal = (prefillAlert?: ExpiredFleetAlert) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    setFormError(null);
    if (prefillAlert) {
      setFormVehicleId(prefillAlert.vehicleId);
      setFormDocType(prefillAlert.docType);
      setFormReason('Vencido');
      setFormProtocol('');
      setFormResponsible('');
      setFormBlockedAt(todayBr());
      setFormObservation(`Documento vencido em ${prefillAlert.expiryDate}`);
    } else {
      setFormVehicleId(sortedVehicles[0]?.id || '');
      setFormDocType('CRLV');
      setFormReason('Vencido');
      setFormProtocol('');
      setFormResponsible('');
      setFormBlockedAt(todayBr());
      setFormObservation('');
    }
    setFormFileName('');
    setFormFileType('');
    setFormFileSize(0);
    setFormFileDataUrl('');
    setCreateOpen(true);
  };

  const handleReadFile = (
    file: File,
    onLoaded: (meta: {
      name: string;
      type: string;
      size: number;
      dataUrl: string;
    }) => void,
    onErr: (msg: string) => void
  ) => {
    if (file.size > MAX_LEGALIZED_FILE_BYTES) {
      onErr('O arquivo excede o limite de 15 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        onErr('Não foi possível ler o arquivo selecionado.');
        return;
      }
      onLoaded({
        name: file.name,
        type: file.type || 'application/octet-stream',
        size: file.size,
        dataUrl,
      });
    };
    reader.onerror = () => onErr('Erro ao carregar o arquivo.');
    reader.readAsDataURL(file);
  };

  const handleSubmitCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    const veh = vehicleById.get(formVehicleId);
    if (!veh) {
      setFormError('Selecione um veículo válido da frota.');
      return;
    }
    if (!formDocType.trim()) {
      setFormError('Informe o documento afetado.');
      return;
    }

    const blockedDate = formBlockedAt.trim() || todayBr();
    const id = generateBlockId(veh.plate);
    const notes = serializeVehicleBlockNotes({
      blockStatus: 'Bloqueado',
      reason: formReason,
      docType: formDocType.trim(),
      protocol: formProtocol.trim(),
      responsible: formResponsible.trim(),
      observation: formObservation.trim(),
      vehicleId: veh.id,
    });

    const record: LegalizedDocumentRecord = {
      id,
      folder: 'BLOQUEIO DOCUMENTAL',
      subfolder: '',
      fileName:
        formFileName ||
        `BLOQUEIO_${veh.plate}_${formDocType.replace(/\s+/g, '_').toUpperCase()}.txt`,
      fileType: formFileType || 'text/plain',
      fileSize: formFileSize || 0,
      plate: veh.plate.toUpperCase(),
      expiryDate: '',
      referenceDate: blockedDate,
      notes,
      uploadedAt: blockedDate,
      fileDataUrl: formFileDataUrl || undefined,
    };

    onLockVehicle({
      record,
      vehicle: veh,
      reason: formReason,
      docType: formDocType.trim(),
    });
    setCreateOpen(false);
  };

  const handleOpenUnlockModal = (block: VehicleBlockRecord) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    setUnlockTarget(block);
    setUnlockNotes('');
    setUnlockDate(todayBr());
    setUnlockExpiryDate('');
    setUnlockFileName('');
    setUnlockFileType('');
    setUnlockFileSize(0);
    setUnlockFileDataUrl('');
    setUnlockError(null);
  };

  const handleSubmitUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    if (!unlockTarget) return;
    const existingDoc = docById.get(unlockTarget.id);
    if (!existingDoc) return;

    if (!unlockNotes.trim()) {
      setUnlockError(
        'Informe a comprovação ou protocolo da regularização do documento.'
      );
      return;
    }

    onUnlockVehicle({
      block: unlockTarget,
      existingDoc,
      regularizedNotes: unlockNotes.trim(),
      regularizedAt: unlockDate.trim() || todayBr(),
      newExpiryDate: unlockExpiryDate.trim() || undefined,
      fileName: unlockFileName || undefined,
      fileType: unlockFileType || undefined,
      fileSize: unlockFileSize || undefined,
      fileDataUrl: unlockFileDataUrl || undefined,
    });
    setUnlockTarget(null);
  };

  return (
    <div className="flex-1 flex flex-col gap-4">
      {/* Process Rule Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white px-5 py-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 text-blue-200 text-xs font-bold uppercase tracking-wider mb-1">
              <ShieldAlert className="w-4 h-4 text-amber-300" />
              <span>1.1 · Item 2 — Processo de Bloqueio Documental</span>
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-[0.01em]">
              Bloqueio de Veículos por Documento Vencido, Perdido ou Roubado
            </h2>
          </div>

          <button
            type="button"
            onClick={() => handleOpenCreateModal()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-[#022BB0] hover:bg-blue-50 text-xs font-bold shadow-sm transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4 text-[#2455F5]" />
            <span>Registrar Bloqueio</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>Veículos Bloqueados</span>
            <Lock className="w-4 h-4 text-red-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono-tabular text-2xl font-extrabold text-red-700">
              {stats.uniqueBlockedPlates}
            </span>
            <span className="text-xs text-slate-500 font-medium">
              ({stats.activeCount} ocorrências)
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>Motivos Ativos</span>
            <FileWarning className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
              Vencido: {stats.vencidoCount}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-orange-50 text-orange-800 border border-orange-200">
              Perdido: {stats.perdidoCount}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-red-50 text-red-800 border border-red-200">
              Roubado: {stats.roubadoCount}
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>Docs Vencidos p/ Bloquear</span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono-tabular text-2xl font-extrabold text-amber-700">
              {stats.alertsCount}
            </span>
            <span className="text-xs text-slate-500 font-medium">
              pendentes na frota
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>Regularizados</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono-tabular text-2xl font-extrabold text-emerald-700">
              {stats.regularizedCount}
            </span>
            <span className="text-xs text-slate-500 font-medium">
              veículos liberados
            </span>
          </div>
        </div>
      </div>

      {/* Automatic Alerts from Expired Documents */}
      {expiredAlerts.length > 0 && (
        <div className="rounded-2xl bg-amber-50/90 border border-amber-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <h3 className="text-xs sm:text-sm font-bold text-amber-950">
                Documentos Vencidos Detectados na Frota ({expiredAlerts.length})
              </h3>
            </div>
            <span className="text-[11px] font-semibold text-amber-800">
              Aplique o bloqueio documental até a renovação
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
            {expiredAlerts.map((alert) => (
              <div
                key={alert.key}
                className="flex items-center justify-between gap-3 rounded-xl bg-white border border-amber-200/80 px-3 py-2.5 shadow-2xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-xs font-extrabold text-[#012499]">
                      {alert.plate}
                    </span>
                    <span className="text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded">
                      {alert.docType}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5 flex items-center gap-1.5 flex-wrap">
                    <span className="truncate">{alert.model} · Venc.: {alert.expiryDate}</span>
                    {(() => {
                      const info = getDaysToExpiryInfo(alert.expiryDate);
                      if (!info) return null;
                      return (
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-bold font-mono-tabular ${info.badgeClass}`}
                        >
                          {info.label}
                        </span>
                      );
                    })()}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {onMarkAlertRegular && (
                    <button
                      type="button"
                      onClick={() => {
                        if (readOnly) {
                          onReadOnlyBlocked?.();
                          return;
                        }
                        onMarkAlertRegular(alert);
                      }}
                      title="Confirmar documento como Em Dia e remover alerta"
                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Em Dia</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleOpenCreateModal(alert)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    <Lock className="w-3 h-3" />
                    <span>Bloquear</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="rounded-2xl bg-white border border-slate-200/90 p-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['Todos', 'Bloqueado', 'Regularizado'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#022BB0] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st === 'Todos'
                ? `Todos (${blockRecords.length})`
                : st === 'Bloqueado'
                  ? `Bloqueados (${stats.activeCount})`
                  : `Regularizados (${stats.regularizedCount})`}
            </button>
          ))}

          <select
            value={reasonFilter}
            onChange={(e) =>
              setReasonFilter(e.target.value as 'Todos' | DocumentBlockReason)
            }
            aria-label="Filtrar por motivo do bloqueio"
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/40"
          >
            <option value="Todos">Todos os Motivos</option>
            <option value="Vencido">Vencido</option>
            <option value="Perdido">Perdido</option>
            <option value="Roubado">Roubado</option>
          </select>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar placa, documento, B.O. ou protocolo..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/40"
          />
        </div>
      </div>

      {/* Main Table */}
      <div className="rounded-2xl bg-white border border-slate-200/90 shadow-2xs overflow-hidden">
        {filteredRecords.length === 0 ? (
          <div className="p-10 text-center">
            <ShieldOff className="w-10 h-10 text-slate-300 mx-auto mb-2.5" />
            <p className="text-sm font-bold text-slate-700">
              Nenhum bloqueio documental registrado com os filtros atuais
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Use o botão &ldquo;Registrar Bloqueio&rdquo; sempre que um documento estiver
              vencido, perdido ou roubado para manter o veículo bloqueado até a
              regularização.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F4F8FD] border-b border-slate-200 text-[11px] font-extrabold text-[#012499] uppercase tracking-wider">
                  <th className="py-3 px-4">Placa</th>
                  <th className="py-3 px-3">Veículo / Setor</th>
                  <th className="py-3 px-3">Documento</th>
                  <th className="py-3 px-3">Motivo</th>
                  <th className="py-3 px-3">Data / Protocolo / Resp.</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredRecords.map((rec) => {
                  const veh =
                    (rec.vehicleId && vehicleById.get(rec.vehicleId)) ||
                    vehicleByPlate.get(rec.plate.toUpperCase());
                  const reasonStyle = REASON_STYLES[rec.reason];
                  const isBlocked = rec.blockStatus === 'Bloqueado';

                  return (
                    <tr
                      key={rec.id}
                      className={`transition-colors ${
                        isBlocked ? 'bg-red-50/20 hover:bg-red-50/40' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <div className="font-mono-tabular font-extrabold text-[#012499] text-sm">
                          {rec.plate}
                        </div>
                        {veh?.fleetNumber && (
                          <div className="text-[11px] text-slate-500">
                            Frota #{veh.fleetNumber}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 align-top min-w-[160px]">
                        <div className="font-semibold text-slate-800">
                          {veh?.manufacturerModel || veh?.model || 'Veículo da Frota'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {veh ? `${veh.category} · ${veh.sector}` : 'Cadastro geral'}
                        </div>
                      </td>

                      <td className="py-3 px-3 align-top whitespace-nowrap">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-bold">
                          {rec.docType}
                        </span>
                      </td>

                      <td className="py-3 px-3 align-top whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-bold ${reasonStyle.badge}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${reasonStyle.dot}`} />
                          {rec.reason}
                        </span>
                      </td>

                      <td className="py-3 px-3 align-top min-w-[200px]">
                        <div className="flex items-center gap-1 text-slate-700 font-semibold">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          <span>Bloqueio: {rec.blockedAt || '—'}</span>
                        </div>
                        {rec.protocol && (
                          <div className="text-[11px] text-slate-600 mt-0.5">
                            Protocolo / B.O.: <strong>{rec.protocol}</strong>
                          </div>
                        )}
                        {rec.responsible && (
                          <div className="text-[11px] text-slate-500">
                            Resp.: {rec.responsible}
                          </div>
                        )}
                        {rec.observation && (
                          <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                            {rec.observation}
                          </div>
                        )}
                        {!isBlocked && rec.regularizedNotes && (
                          <div className="text-[11px] text-emerald-700 mt-1 font-medium">
                            Regularizado ({rec.regularizedAt}): {rec.regularizedNotes}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 align-top whitespace-nowrap">
                        {isBlocked ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-100 border border-red-300 text-red-900 font-extrabold">
                            <Lock className="w-3.5 h-3.5" />
                            Bloqueado
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-100 border border-emerald-300 text-emerald-900 font-extrabold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Regularizado
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {rec.fileDataUrl && (
                            <button
                              type="button"
                              onClick={() => setPreviewRecord(rec)}
                              title="Ver anexo comprobatório"
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-[#022BB0] hover:bg-slate-100 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {isBlocked && (
                            <button
                              type="button"
                              onClick={() => handleOpenUnlockModal(rec)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors cursor-pointer"
                            >
                              <Unlock className="w-3.5 h-3.5" />
                              <span>Regularizar</span>
                            </button>
                          )}

                          {confirmDeleteId === rec.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  if (readOnly) {
                                    onReadOnlyBlocked?.();
                                    return;
                                  }
                                  onDeleteBlockRecord(rec);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-1 rounded bg-red-600 text-white text-[11px] font-bold cursor-pointer"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                              >
                                Não
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                if (readOnly) {
                                  onReadOnlyBlocked?.();
                                  return;
                                }
                                setConfirmDeleteId(rec.id);
                              }}
                              title="Excluir registro"
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-red-600 hover:border-red-200 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Registrar Bloqueio */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="block-modal-title"
        >
          <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 bg-gradient-to-r from-[#022BB0] to-[#2455F5] text-white">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-300" />
                <h3 id="block-modal-title" className="text-sm font-bold">
                  Registrar Bloqueio Documental de Veículo
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitCreate} className="p-5 space-y-4 overflow-y-auto">
              {formError && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Veículo (Placa) *
                </label>
                <select
                  value={formVehicleId}
                  onChange={(e) => setFormVehicleId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/40"
                  required
                >
                  <option value="">Selecione um veículo...</option>
                  {sortedVehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.plate} — {v.manufacturerModel || v.model} ({v.sector}) [{v.status}]
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Documento Afetado *
                  </label>
                  <select
                    value={formDocType}
                    onChange={(e) => setFormDocType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/40"
                  >
                    {BLOCK_DOC_TYPES.map((dt) => (
                      <option key={dt} value={dt}>
                        {dt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Data do Bloqueio
                  </label>
                  <input
                    type="text"
                    value={formBlockedAt}
                    onChange={(e) => setFormBlockedAt(e.target.value)}
                    placeholder="DD/MM/AAAA"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/40"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Motivo do Bloqueio *
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['Vencido', 'Perdido', 'Roubado'] as DocumentBlockReason[]).map(
                    (reason) => {
                      const active = formReason === reason;
                      return (
                        <button
                          key={reason}
                          type="button"
                          onClick={() => setFormReason(reason)}
                          className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                            active
                              ? 'bg-[#022BB0] text-white border-[#022BB0] shadow-xs'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {reason}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Protocolo / Nº B.O. (se aplicável)
                  </label>
                  <input
                    type="text"
                    value={formProtocol}
                    onChange={(e) => setFormProtocol(e.target.value)}
                    placeholder="Ex.: BO-2026-00412"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Responsável pelo Registro
                  </label>
                  <input
                    type="text"
                    value={formResponsible}
                    onChange={(e) => setFormResponsible(e.target.value)}
                    placeholder="Nome / Matrícula"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/40"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Observações
                </label>
                <textarea
                  rows={2}
                  value={formObservation}
                  onChange={(e) => setFormObservation(e.target.value)}
                  placeholder="Detalhes do vencimento, extravio ou furto/roubo..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/40"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Anexo / Evidência (B.O., foto ou PDF — opcional)
                </label>
                <input
                  ref={createFileInputRef}
                  type="file"
                  accept=".pdf,image/*,.doc,.docx"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    handleReadFile(
                      file,
                      (meta) => {
                        setFormFileName(meta.name);
                        setFormFileType(meta.type);
                        setFormFileSize(meta.size);
                        setFormFileDataUrl(meta.dataUrl);
                        setFormError(null);
                      },
                      (msg) => setFormError(msg)
                    );
                  }}
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => createFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{formFileName ? 'Trocar arquivo' : 'Anexar arquivo'}</span>
                  </button>
                  {formFileName && (
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-700 font-semibold truncate">
                      <Paperclip className="w-3.5 h-3.5 shrink-0" />
                      {formFileName}
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-[11px] text-red-900 font-medium">
                Ao confirmar, o veículo será marcado automaticamente como{' '}
                <strong>Parado (Bloqueado)</strong> até que este documento seja
                regularizado.
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Confirmar Bloqueio</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Regularizar e Desbloquear */}
      {unlockTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="unlock-modal-title"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 bg-gradient-to-r from-emerald-700 to-emerald-600 text-white">
              <div className="flex items-center gap-2">
                <Unlock className="w-4 h-4 text-emerald-100" />
                <h3 id="unlock-modal-title" className="text-sm font-bold">
                  Regularizar Documento e Desbloquear Veículo
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setUnlockTarget(null)}
                className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitUnlock} className="p-5 space-y-4 overflow-y-auto">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs">
                <div className="font-bold text-[#012499]">
                  Placa: {unlockTarget.plate} · {unlockTarget.docType}
                </div>
                <div className="text-slate-600 mt-0.5">
                  Motivo do bloqueio: <strong>{unlockTarget.reason}</strong> (desde{' '}
                  {unlockTarget.blockedAt || '—'})
                </div>
              </div>

              {unlockError && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">
                  {unlockError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Data da Regularização *
                  </label>
                  <input
                    type="text"
                    value={unlockDate}
                    onChange={(e) => setUnlockDate(e.target.value)}
                    placeholder="DD/MM/AAAA"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nova Validade do Doc. (opcional)
                  </label>
                  <input
                    type="text"
                    value={unlockExpiryDate}
                    onChange={(e) => setUnlockExpiryDate(e.target.value)}
                    placeholder="DD/MM/AAAA"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Comprovação / Nº Novo Documento ou Protocolo *
                </label>
                <textarea
                  rows={2}
                  value={unlockNotes}
                  onChange={(e) => setUnlockNotes(e.target.value)}
                  placeholder="Ex.: Nova via CRLV emitida nº 88219 / Documento renovado e validado..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Anexar Documento Regularizado (opcional)
                </label>
                <input
                  ref={unlockFileInputRef}
                  type="file"
                  accept=".pdf,image/*,.doc,.docx"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    handleReadFile(
                      file,
                      (meta) => {
                        setUnlockFileName(meta.name);
                        setUnlockFileType(meta.type);
                        setUnlockFileSize(meta.size);
                        setUnlockFileDataUrl(meta.dataUrl);
                        setUnlockError(null);
                      },
                      (msg) => setUnlockError(msg)
                    );
                  }}
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => unlockFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {unlockFileName ? 'Trocar documento' : 'Anexar documento'}
                    </span>
                  </button>
                  {unlockFileName && (
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-700 font-semibold truncate">
                      <Paperclip className="w-3.5 h-3.5 shrink-0" />
                      {unlockFileName}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setUnlockTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Confirmar Regularização e Desbloquear</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Attachment Preview */}
      {previewRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-3xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#022BB0] text-white">
              <div className="text-xs sm:text-sm font-bold truncate">
                Evidência — {previewRecord.plate} · {previewRecord.docType} (
                {previewRecord.fileName || 'anexo'})
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {previewRecord.fileDataUrl && (
                  <a
                    href={previewRecord.fileDataUrl}
                    download={previewRecord.fileName || `evidencia_${previewRecord.plate}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Baixar</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewRecord(null)}
                  className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 flex-1 overflow-auto bg-slate-100 flex items-center justify-center min-h-[320px]">
              {previewRecord.fileDataUrl?.startsWith('data:image/') ? (
                <img
                  src={previewRecord.fileDataUrl}
                  alt={previewRecord.fileName || 'Evidência'}
                  className="max-w-full max-h-[70vh] object-contain rounded-lg shadow"
                />
              ) : previewRecord.fileDataUrl?.startsWith('data:application/pdf') ? (
                <iframe
                  src={previewRecord.fileDataUrl}
                  title={previewRecord.fileName || 'Documento PDF'}
                  className="w-full h-[70vh] rounded-lg border border-slate-200 bg-white"
                />
              ) : (
                <div className="text-center p-8 bg-white rounded-xl border border-slate-200">
                  <Paperclip className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <p className="text-xs font-bold text-slate-700">
                    {previewRecord.fileName}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Clique em &ldquo;Baixar&rdquo; acima para abrir este arquivo.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
