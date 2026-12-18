import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Download,
  Edit3,
  Eye,
  FileText,
  Gauge,
  Maximize2,
  MoreHorizontal,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Truck,
  Video,
  VideoOff,
  Wrench,
  X,
} from 'lucide-react';
import {
  ChecklistKey,
  DashboardFilters,
  NavSection,
  Sector,
  Vehicle,
  VehicleCategory,
  VehicleDocumentRecord,
  VehicleEvidenceRecord,
  VehicleStatus,
} from '../types/fleet';
import {
  CATEGORY_META,
  SECTOR_META,
  getChecklistItemsForCategory,
  resolveVehiclePhoto,
} from '../data/fleetSeed';
import { formatKmOrHours } from '../utils/formatters';
import { VehicleStatusBadge } from './StatusBadges';
import { OverviewCharts } from './OverviewCharts';
import { getDaysToExpiryInfo } from '../utils/expiryCountdown';
import { CameraTriCheckState, OkNokStatus } from '../services/workspaceCloudSync';

const CAMERA_BASELINE_BY_PLATE: Record<
  string,
  { qtd: number; foto: OkNokStatus; video: OkNokStatus; aoVivo: OkNokStatus }
> = {
  NPR2601: { qtd: 5, foto: 'OK', video: 'OK', aoVivo: 'OK' },
  OXO0532: { qtd: 4, foto: 'OK', video: 'OK', aoVivo: 'NOK' },
  OXO0542: { qtd: 4, foto: 'OK', video: 'OK', aoVivo: 'NOK' },
  OXO0552: { qtd: 4, foto: 'OK', video: 'OK', aoVivo: 'NOK' },
  QSK6I01: { qtd: 2, foto: 'OK', video: 'OK', aoVivo: 'NOK' },
  QSK7D92: { qtd: 2, foto: 'OK', video: 'NOK', aoVivo: 'NOK' },
  RLR8G79: { qtd: 4, foto: 'OK', video: 'OK', aoVivo: 'NOK' },
  RLU4H49: { qtd: 4, foto: 'NOK', video: 'OK', aoVivo: 'NOK' },
  RLW0C17: { qtd: 4, foto: 'OK', video: 'OK', aoVivo: 'NOK' },
  SLB4A26: { qtd: 2, foto: 'OK', video: 'NOK', aoVivo: 'NOK' },
  SLB4A56: { qtd: 2, foto: 'OK', video: 'OK', aoVivo: 'NOK' },
  SLC4B62: { qtd: 2, foto: 'OK', video: 'OK', aoVivo: 'NOK' },
  TOU7F39: { qtd: 5, foto: 'OK', video: 'OK', aoVivo: 'OK' },
  TOZ8B20: { qtd: 5, foto: 'OK', video: 'OK', aoVivo: 'OK' },
  TOZ8B50: { qtd: 5, foto: 'OK', video: 'OK', aoVivo: 'OK' },
};

interface OverviewViewProps {
  vehicles: Vehicle[];
  documents: VehicleDocumentRecord[];
  evidences: VehicleEvidenceRecord[];
  filters: DashboardFilters;
  selectedVehicleId: string;
  onFiltersChange: (next: DashboardFilters) => void;
  onSelectVehicle: (vehicleId: string) => void;
  onToggleChecklistItem: (vehicleId: string, key: ChecklistKey) => void;
  onNavigate: (section: NavSection) => void;
  onEditVehicle: (vehicle: Vehicle) => void;
  onUpdateVehiclePhoto?: (vehicleId: string, photoUrl: string) => void;
  onAddVehicle: () => void;
  onOpenImportModal?: () => void;
  onLoadDefaultFleet?: () => void;
  cameraStatusByVehicle?: Record<string, 'online' | 'offline'>;
  cameraCountByVehicle?: Record<string, number>;
  cameraTriCheckByVehicle?: Record<string, CameraTriCheckState>;
  onChangeCameraStatus?: (vehicleId: string, nextStatus: 'online' | 'offline') => void;
  onChangeCameraCount?: (vehicleId: string, nextCount: number) => void;
  onChangeCameraTriCheck?: (vehicleId: string, nextCheck: CameraTriCheckState) => void;
  onToggleDocStatus?: (vehicle: Vehicle, nextEmDia: boolean) => void;
  readOnly?: boolean;
  onReadOnlyBlocked?: () => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  vehicles,
  documents,
  evidences,
  filters,
  selectedVehicleId,
  onFiltersChange,
  onSelectVehicle,
  onEditVehicle,
  onUpdateVehiclePhoto,
  onAddVehicle,
  cameraStatusByVehicle: remoteCameraStatus,
  cameraCountByVehicle: remoteCameraCount,
  cameraTriCheckByVehicle: remoteCameraTriCheck,
  onChangeCameraStatus: onRemoteCameraStatus,
  onChangeCameraCount: onRemoteCameraCount,
  onChangeCameraTriCheck: onRemoteCameraTriCheck,
  onToggleDocStatus,
  readOnly = false,
  onReadOnlyBlocked,
}) => {
  const [photoPreviewOpen, setPhotoPreviewOpen] = useState(false);
  const [photoUploadError, setPhotoUploadError] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>('Todos');
  const [selectedManufacturerFilter, setSelectedManufacturerFilter] = useState<string>('Todos');
  const [selectedLocationFilter, setSelectedLocationFilter] = useState<string>('Todas');
  const [selectedCameraFilter, setSelectedCameraFilter] = useState<'Todos' | 'online' | 'offline'>('Todos');
  const [selectedDocStatusFilter, setSelectedDocStatusFilter] = useState<string>('Todos');
  const [localCameraStatusByVehicle, setLocalCameraStatusByVehicle] = useState<
    Record<string, 'online' | 'offline'>
  >(() => {
    try {
      const raw = window.localStorage.getItem('pb_camera_system_status_v1');
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, 'online' | 'offline'>) : {};
    } catch {
      return {};
    }
  });
  const [localCameraCountByVehicle, setLocalCameraCountByVehicle] = useState<Record<string, number>>(() => {
    try {
      const raw = window.localStorage.getItem('pb_camera_quantity_by_vehicle_v1');
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
    } catch {
      return {};
    }
  });
  const [localCameraTriCheckByVehicle, setLocalCameraTriCheckByVehicle] = useState<
    Record<string, CameraTriCheckState>
  >(() => {
    try {
      const raw = window.localStorage.getItem('pb_camera_tricheck_v1');
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, CameraTriCheckState>) : {};
    } catch {
      return {};
    }
  });
  const cameraStatusByVehicle = remoteCameraStatus ?? localCameraStatusByVehicle;
  const cameraCountByVehicle = remoteCameraCount ?? localCameraCountByVehicle;
  const cameraTriCheckByVehicle = remoteCameraTriCheck ?? localCameraTriCheckByVehicle;
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const getCameraStatus = (vehicle: Vehicle): 'online' | 'offline' => {
    const saved = cameraStatusByVehicle[vehicle.id] ?? cameraStatusByVehicle[vehicle.plate];
    if (saved === 'online' || saved === 'offline') return saved;
    return vehicle.status === 'Parado' ? 'offline' : 'online';
  };

  const getDefaultCameraCount = (vehicle: Vehicle): number => {
    const baseline = CAMERA_BASELINE_BY_PLATE[vehicle.plate.trim().toUpperCase()];
    if (baseline) return baseline.qtd;
    if (vehicle.category === 'Caminhão') return 4;
    if (vehicle.category === 'Tração Caminhão Trator') return 3;
    if (vehicle.category === 'Empilhadeira') return 0;
    if (vehicle.category === 'Carga Semi-Reboque') return 0;
    if (vehicle.category === 'Frota Leve') return 2;
    return 2;
  };

  const getCameraCount = (vehicle: Vehicle): number => {
    const saved = cameraCountByVehicle[vehicle.id] ?? cameraCountByVehicle[vehicle.plate];
    if (typeof saved === 'number' && Number.isFinite(saved) && saved >= 0) {
      return Math.min(16, Math.round(saved));
    }
    return getDefaultCameraCount(vehicle);
  };

  const handleToggleCameraStatus = (vehicle: Vehicle) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    const current = getCameraStatus(vehicle);
    const nextStatus: 'online' | 'offline' = current === 'online' ? 'offline' : 'online';
    if (onRemoteCameraStatus) {
      onRemoteCameraStatus(vehicle.id, nextStatus);
      return;
    }
    setLocalCameraStatusByVehicle((prev) => {
      const updated = { ...prev, [vehicle.id]: nextStatus };
      try {
        window.localStorage.setItem('pb_camera_system_status_v1', JSON.stringify(updated));
      } catch {
        // Ignore storage error
      }
      return updated;
    });
  };

  const handleChangeCameraCount = (vehicle: Vehicle, nextCount: number) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    const clamped = Math.max(0, Math.min(16, Math.round(nextCount)));
    if (onRemoteCameraCount) {
      onRemoteCameraCount(vehicle.id, clamped);
      return;
    }
    setLocalCameraCountByVehicle((prev) => {
      const updated = { ...prev, [vehicle.id]: clamped };
      try {
        window.localStorage.setItem('pb_camera_quantity_by_vehicle_v1', JSON.stringify(updated));
      } catch {
        // Ignore storage error
      }
      return updated;
    });
  };

  const getCameraTriCheck = (vehicle: Vehicle): CameraTriCheckState => {
    const plateKey = vehicle.plate.trim().toUpperCase();
    const saved = cameraTriCheckByVehicle[vehicle.id] ?? cameraTriCheckByVehicle[plateKey];
    if (
      saved &&
      (saved.foto === 'OK' || saved.foto === 'NOK') &&
      (saved.video === 'OK' || saved.video === 'NOK') &&
      (saved.aoVivo === 'OK' || saved.aoVivo === 'NOK')
    ) {
      return saved;
    }
    const baseline = CAMERA_BASELINE_BY_PLATE[plateKey];
    if (baseline) {
      return { foto: baseline.foto, video: baseline.video, aoVivo: baseline.aoVivo };
    }
    const active = getCameraStatus(vehicle) === 'online' && getCameraCount(vehicle) > 0;
    return active
      ? { foto: 'OK', video: 'OK', aoVivo: 'OK' }
      : { foto: 'NOK', video: 'NOK', aoVivo: 'NOK' };
  };

  const handleToggleCameraTriCheck = (vehicle: Vehicle, field: keyof CameraTriCheckState) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    const current = getCameraTriCheck(vehicle);
    const nextCheck: CameraTriCheckState = {
      ...current,
      [field]: current[field] === 'OK' ? 'NOK' : 'OK',
    };
    if (onRemoteCameraTriCheck) {
      onRemoteCameraTriCheck(vehicle.id, nextCheck);
      return;
    }
    setLocalCameraTriCheckByVehicle((prev) => {
      const updated = { ...prev, [vehicle.id]: nextCheck };
      try {
        window.localStorage.setItem('pb_camera_tricheck_v1', JSON.stringify(updated));
      } catch {
        // Ignore storage error
      }
      return updated;
    });
  };

  const handlePhotoUpload = (file: File, vehicleId: string) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    if (!onUpdateVehiclePhoto) return;
    setPhotoUploadError(null);
    const reader = new FileReader();
    reader.onerror = () => {
      setPhotoUploadError('Não foi possível ler este arquivo de imagem. Tente JPG ou PNG.');
    };
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        setPhotoUploadError('Arquivo de imagem vazio ou inválido.');
        return;
      }
      const img = new Image();
      img.onerror = () => {
        setPhotoUploadError('Não foi possível processar esta imagem. Tente JPG ou PNG.');
      };
      img.onload = () => {
        const maxW = 900;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          if (result.length <= 420000) {
            onUpdateVehiclePhoto(vehicleId, result);
          } else {
            setPhotoUploadError('Não foi possível comprimir esta imagem para o limite do banco.');
          }
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        let compressed = canvas.toDataURL('image/jpeg', 0.82);
        for (const q of [0.7, 0.56, 0.42]) {
          if (compressed.length <= 420000) break;
          compressed = canvas.toDataURL('image/jpeg', q);
        }
        if (compressed.length > 420000) {
          setPhotoUploadError('Imagem muito grande mesmo após compressão. Tente outra foto.');
          return;
        }
        onUpdateVehiclePhoto(vehicleId, compressed);
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  };

  const filteredVehicles = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (filters.sector !== 'Todos' && v.sector !== filters.sector) return false;
      if (filters.category !== 'Todos' && v.category !== filters.category) return false;
      if (filters.status !== 'Todos' && v.status !== filters.status) return false;
      if (selectedTypeFilter !== 'Todos' && v.category !== selectedTypeFilter) return false;
      if (selectedManufacturerFilter !== 'Todos' && v.manufacturer !== selectedManufacturerFilter) return false;
      if (selectedLocationFilter !== 'Todas' && selectedLocationFilter !== 'Guarabira') return false;
      if (selectedCameraFilter !== 'Todos' && getCameraStatus(v) !== selectedCameraFilter) {
        return false;
      }
      if (selectedDocStatusFilter !== 'Todos') {
        const isVencido = documents.some(
          (d) =>
            (d.vehicleId === v.id || d.plate === v.plate) &&
            d.status === 'Vencido'
        );
        if (selectedDocStatusFilter === 'Em Dia' && isVencido) return false;
        if (selectedDocStatusFilter === 'Vencido' && !isVencido) return false;
      }
      if (q) {
        return (
          v.plate.toLowerCase().includes(q) ||
          v.manufacturerModel.toLowerCase().includes(q) ||
          v.fleetNumber.toLowerCase().includes(q) ||
          v.chassi.toLowerCase().includes(q) ||
          v.manufacturer.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [vehicles, filters, selectedTypeFilter, selectedManufacturerFilter, selectedLocationFilter, selectedCameraFilter, selectedDocStatusFilter, documents, cameraStatusByVehicle]);

  const totalFilteredCameras = useMemo(
    () => filteredVehicles.reduce((sum, v) => sum + getCameraCount(v), 0),
    [filteredVehicles, cameraCountByVehicle]
  );

  const operationalCount = useMemo(
    () =>
      vehicles.filter(
        (v) =>
          v.status === 'Ativo' &&
          !v.finalStatus?.toLowerCase().includes('manutenção')
      ).length,
    [vehicles]
  );

  const maintenanceCount = useMemo(
    () => Math.max(0, vehicles.length - operationalCount),
    [vehicles.length, operationalCount]
  );

  const operationalPct = useMemo(
    () =>
      vehicles.length > 0
        ? Math.round((operationalCount / vehicles.length) * 100)
        : 0,
    [vehicles.length, operationalCount]
  );

  const maintenancePct = useMemo(
    () =>
      vehicles.length > 0
        ? Math.round((maintenanceCount / vehicles.length) * 100)
        : 0,
    [vehicles.length, maintenanceCount]
  );

  const docRegularCount = useMemo(
    () => documents.filter((d) => d.status === 'Regular').length,
    [documents]
  );

  const docExpiredCount = useMemo(
    () => documents.filter((d) => d.status === 'Vencido').length,
    [documents]
  );

  const docExpiringCount = useMemo(
    () => documents.filter((d) => d.status === 'A vencer').length,
    [documents]
  );

  const docAlertsCount = docExpiredCount + docExpiringCount;

  const docCompliancePct = useMemo(
    () =>
      documents.length > 0
        ? Math.round((docRegularCount / documents.length) * 100)
        : 100,
    [documents.length, docRegularCount]
  );

  const docAlertsPct = useMemo(
    () =>
      documents.length > 0
        ? Math.round((docAlertsCount / documents.length) * 100)
        : 0,
    [documents.length, docAlertsCount]
  );

  const selectedVehicle = useMemo(() => {
    return (
      filteredVehicles.find((v) => v.id === selectedVehicleId) ??
      filteredVehicles[0] ??
      vehicles[0]
    );
  }, [filteredVehicles, selectedVehicleId, vehicles]);

  const selectedIndex = useMemo(() => {
    if (!selectedVehicle || filteredVehicles.length === 0) return -1;
    return filteredVehicles.findIndex((v) => v.id === selectedVehicle.id);
  }, [filteredVehicles, selectedVehicle]);

  const handleCycleVehicle = (delta: number) => {
    if (filteredVehicles.length === 0) return;
    const base = selectedIndex >= 0 ? selectedIndex : 0;
    const nextIdx = (base + delta + filteredVehicles.length) % filteredVehicles.length;
    onSelectVehicle(filteredVehicles[nextIdx].id);
  };

  const selectedVehicleChecklistStats = useMemo(() => {
    if (!selectedVehicle) return { done: 0, total: 0, pct: 0 };
    const items = getChecklistItemsForCategory(selectedVehicle.category);
    const done = items.filter((item) => selectedVehicle.checklist[item.key]).length;
    const total = items.length;
    return {
      done,
      total,
      pct: total > 0 ? Math.round((done / total) * 100) : 0,
    };
  }, [selectedVehicle]);

  const selectedVehicleEvidence = useMemo(() => {
    if (!selectedVehicle) return undefined;
    return evidences.find((e) => e.vehicleId === selectedVehicle.id);
  }, [evidences, selectedVehicle]);

  const hasActiveFilters =
    filters.sector !== 'Todos' ||
    filters.category !== 'Todos' ||
    filters.status !== 'Todos' ||
    filters.search.trim() !== '' ||
    selectedTypeFilter !== 'Todos' ||
    selectedManufacturerFilter !== 'Todos' ||
    selectedLocationFilter !== 'Todas' ||
    selectedCameraFilter !== 'Todos' ||
    selectedDocStatusFilter !== 'Todos';

  const resetFilters = () => {
    setSelectedTypeFilter('Todos');
    setSelectedManufacturerFilter('Todos');
    setSelectedLocationFilter('Todas');
    setSelectedCameraFilter('Todos');
    setSelectedDocStatusFilter('Todos');
    onFiltersChange({
      period: '12m',
      company: 'Todas',
      sector: 'Todos',
      category: 'Todos',
      status: 'Todos',
      search: '',
    });
  };

  const handleExportReport = () => {
    const header = ['Placa', 'Tipo', 'Nº do Bem', 'Fabricante', 'Modelo', 'Ano/Mod', 'Km/Horas', 'Setor', 'Sistema de Câmeras', 'Qtd. Câmeras', 'Foto', 'Vídeo', 'Ao Vivo', 'Status'].join(';');
    const rows = filteredVehicles.map((v) => {
      const tri = getCameraTriCheck(v);
      return [
        v.plate,
        v.category,
        v.fleetNumber || '',
        v.manufacturer || '',
        v.manufacturerModel || '',
        `${v.yearFab}/${v.yearMod}`,
        formatKmOrHours(v.kmOrHours, v.unit),
        v.sector,
        getCameraStatus(v) === 'online' ? 'Online' : 'Offline',
        getCameraCount(v),
        tri.foto,
        tri.video,
        tri.aoVivo,
        v.status,
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(';');
    });
    const csv = '\uFEFF' + [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'relatorio-frota.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setExportNotice('Relatório CSV exportado com sucesso.');
    window.setTimeout(() => setExportNotice(null), 3500);
  };

  return (
    <div className="flex-1 flex flex-col gap-4">
      {/* 4 Top Summary KPI Cards with real metrics & progress bars */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl bg-gradient-to-br from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white p-4 shadow-[0_6px_22px_rgba(2,49,204,0.22)] hover:shadow-[0_10px_28px_rgba(2,49,204,0.3)] transition-all duration-200 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-blue-100 uppercase tracking-wider">
              Total de Equipamentos
            </span>
            <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center text-sky-200 backdrop-blur-xs">
              <Truck className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-display text-3xl font-black text-white tabular-nums">
              {vehicles.length}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-white bg-white/15 border border-white/25 px-2.5 py-0.5 rounded-lg">
              {operationalCount} ativos
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/20 overflow-hidden">
            <div
              className="h-full rounded-full bg-sky-300 transition-all duration-300"
              style={{ width: `${operationalPct}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white p-4 shadow-[0_6px_22px_rgba(2,49,204,0.22)] hover:shadow-[0_10px_28px_rgba(2,49,204,0.3)] transition-all duration-200 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-blue-100 uppercase tracking-wider">
              Documentação em Dia
            </span>
            <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center text-sky-200 backdrop-blur-xs">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-display text-3xl font-black text-white tabular-nums">
              {docRegularCount}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-white bg-white/15 border border-white/25 px-2.5 py-0.5 rounded-lg font-mono-tabular">
              {docCompliancePct}% regular
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/20 overflow-hidden">
            <div
              className="h-full rounded-full bg-sky-300 transition-all duration-300"
              style={{ width: `${docCompliancePct}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white p-4 shadow-[0_6px_22px_rgba(2,49,204,0.22)] hover:shadow-[0_10px_28px_rgba(2,49,204,0.3)] transition-all duration-200 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-blue-100 uppercase tracking-wider">
              Pendências Documentais
            </span>
            <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center text-sky-200 backdrop-blur-xs">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-display text-3xl font-black text-white tabular-nums">
              {docAlertsCount}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-white bg-white/15 border border-white/25 px-2.5 py-0.5 rounded-lg font-mono-tabular">
              {docExpiredCount} venc. · {docExpiringCount} a vencer
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/20 overflow-hidden">
            <div
              className="h-full rounded-full bg-sky-300 transition-all duration-300"
              style={{ width: `${docAlertsPct}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white p-4 shadow-[0_6px_22px_rgba(2,49,204,0.22)] hover:shadow-[0_10px_28px_rgba(2,49,204,0.3)] transition-all duration-200 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-blue-100 uppercase tracking-wider">
              Em Manutenção
            </span>
            <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center text-sky-200 backdrop-blur-xs">
              <Wrench className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-display text-3xl font-black text-white tabular-nums">
              {maintenanceCount}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-white bg-white/15 border border-white/25 px-2.5 py-0.5 rounded-lg font-mono-tabular">
              {maintenanceCount === 0
                ? '100% disponível'
                : `${maintenancePct}% indisponível`}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/20 overflow-hidden">
            <div
              className="h-full rounded-full bg-sky-300 transition-all duration-300"
              style={{ width: `${maintenancePct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Interactive SVG Analytics Charts */}
      <OverviewCharts
        vehicles={vehicles}
        documents={documents}
        selectedTypeFilter={selectedTypeFilter}
        onSelectTypeFilter={(category) => {
          setSelectedTypeFilter(category);
        }}
        statusFilter={filters.status}
        onSelectStatusFilter={(status) => {
          onFiltersChange({ ...filters, status });
        }}
      />

      {/* Main Section: Full-Width Equipment Table + Selected Vehicle Card */}
      <section className="flex flex-col gap-4">
        {/* Equipment Table (Full Width so all columns are visible) */}
        <div className="w-full rounded-2xl bg-white border border-slate-200/90 shadow-[0_4px_20px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col">
          <div className="px-4 py-3.5 bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white flex flex-wrap items-center justify-between gap-2 shadow-sm">
            <div className="flex items-center gap-2 flex-wrap">
              <Truck className="w-4 h-4 text-blue-200" />
              <h2 className="font-display text-sm font-extrabold tracking-wide">
                Lista de Equipamentos ({filteredVehicles.length})
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/15 border border-white/20 text-[11px] font-bold text-blue-100 font-mono-tabular">
                <Video className="w-3 h-3" />
                {totalFilteredCameras} câmeras
              </span>
            </div>
            <div className="flex items-center gap-2">
              {exportNotice && (
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-300/40 text-emerald-100 text-[11px] font-semibold">
                  {exportNotice}
                </span>
              )}
              <button
                type="button"
                onClick={handleExportReport}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold text-white cursor-pointer transition-colors shadow-2xs"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Exportar Relatório</span>
              </button>
              {!readOnly && (
                <button
                  type="button"
                  onClick={onAddVehicle}
                  className="px-3 py-1.5 rounded-lg bg-white text-[#012499] text-xs font-bold hover:bg-blue-50 cursor-pointer shadow-xs transition-colors"
                >
                  + Novo Veículo
                </button>
              )}
            </div>
          </div>

          {/* Filter Bar */}
          <div className="px-4 py-3 bg-slate-50/90 border-b border-slate-200 flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => {
                  onFiltersChange({ ...filters, search: e.target.value });
                }}
                placeholder="Buscar por nº do bem, placa, VIN ou fabricante..."
                className="w-full h-9 rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-xs text-slate-800 focus:outline-none focus:border-[#2455F5] shadow-2xs"
              />
            </div>

            <select
              value={selectedTypeFilter}
              onChange={(e) => {
                setSelectedTypeFilter(e.target.value);
              }}
              className="h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 cursor-pointer shadow-2xs"
            >
              <option value="Todos">Tipo</option>
              <option value="Caminhão">Caminhão</option>
              <option value="Carga Semi-Reboque">Carreta</option>
              <option value="Empilhadeira">Empilhadeira</option>
              <option value="Van">Van</option>
              <option value="Frota Leve">Frota Leve</option>
            </select>

            <select
              value={selectedManufacturerFilter}
              onChange={(e) => {
                setSelectedManufacturerFilter(e.target.value);
              }}
              className="h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 cursor-pointer shadow-2xs"
            >
              <option value="Todos">Fabricante</option>
              <option value="Volvo">Volvo</option>
              <option value="Scania">Scania</option>
              <option value="Toyota">Toyota</option>
              <option value="Mercedes-Benz">Mercedes-Benz</option>
              <option value="Ford">Ford</option>
              <option value="Yale">Yale</option>
            </select>

            <select
              value={selectedLocationFilter}
              onChange={(e) => {
                setSelectedLocationFilter(e.target.value);
              }}
              className="h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 cursor-pointer shadow-2xs"
            >
              <option value="Todas">Localização</option>
              <option value="Guarabira">Guarabira</option>
            </select>

            <select
              value={selectedCameraFilter}
              onChange={(e) => {
                setSelectedCameraFilter(e.target.value as 'Todos' | 'online' | 'offline');
              }}
              className="h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 cursor-pointer shadow-2xs"
            >
              <option value="Todos">Câmeras</option>
              <option value="online">Câmeras Online</option>
              <option value="offline">Câmeras Offline</option>
            </select>

            <select
              value={selectedDocStatusFilter}
              onChange={(e) => {
                setSelectedDocStatusFilter(e.target.value);
              }}
              className="h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 cursor-pointer shadow-2xs"
            >
              <option value="Todos">Status Documentos</option>
              <option value="Em Dia">Em Dia</option>
              <option value="Vencido">Vencido</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="h-9 px-3 rounded-xl border border-blue-200 bg-blue-50 text-[#2455F5] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Limpar</span>
              </button>
            )}
          </div>

          {/* Table */}
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse text-[10.5px]">
              <thead>
                <tr className="bg-slate-100/90 border-b border-slate-200 text-slate-700 font-extrabold uppercase tracking-tight text-[9px]">
                  <th className="py-2 pl-2 pr-1 whitespace-nowrap">Placa</th>
                  <th className="py-2 px-1 whitespace-nowrap">Tipo</th>
                  <th className="py-2 px-1 whitespace-nowrap" title="Telemetria">Telem.</th>
                  <th className="py-2 px-1 whitespace-nowrap" title="Sistema de Câmeras">Sist. Câm.</th>
                  <th className="py-2 px-1 text-center whitespace-nowrap" title="Quantidade de Câmeras">Qtd. Câm.</th>
                  <th className="py-2 px-0.5 text-center whitespace-nowrap">Foto</th>
                  <th className="py-2 px-0.5 text-center whitespace-nowrap">Vídeo</th>
                  <th className="py-2 px-0.5 text-center whitespace-nowrap">Ao Vivo</th>
                  <th className="py-2 px-1 whitespace-nowrap" title="Status dos Documentos">Docs</th>
                  <th className="py-2 pl-1 pr-2 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {filteredVehicles.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-500 text-xs">
                      Nenhum equipamento encontrado com os filtros atuais.
                    </td>
                  </tr>
                ) : (
                  filteredVehicles.map((v) => {
                    const isSelected = selectedVehicle?.id === v.id;
                    const isVencido = documents.some(
                      (d) =>
                        (d.vehicleId === v.id || d.plate === v.plate) &&
                        d.status === 'Vencido'
                    );
                    const isPendente = documents.some(
                      (d) =>
                        (d.vehicleId === v.id || d.plate === v.plate) &&
                        d.status === 'A vencer'
                    );
                    const triCheck = getCameraTriCheck(v);
                    const renderOkNokCell = (
                      field: keyof CameraTriCheckState,
                      label: string,
                      value: OkNokStatus
                    ) => {
                      const isOk = value === 'OK';
                      return (
                        <td
                          className="py-2 px-0.5 text-center whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleCameraTriCheck(v, field)}
                            title={
                              readOnly
                                ? `${label}: ${value}`
                                : `${label}: clique para alternar entre OK e NOK`
                            }
                            className={`inline-flex items-center justify-center min-w-[34px] text-[9.5px] font-extrabold px-1.5 py-0.5 rounded border transition-colors ${
                              readOnly ? 'cursor-default' : 'cursor-pointer'
                            } ${
                              isOk
                                ? 'text-emerald-800 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                                : 'text-rose-800 bg-rose-50 border-rose-200 hover:bg-rose-100'
                            }`}
                          >
                            {value}
                          </button>
                        </td>
                      );
                    };
                    return (
                      <tr
                        key={v.id}
                        onClick={() => onSelectVehicle(v.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-blue-50/90 font-bold ring-1 ring-inset ring-blue-200'
                            : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="py-2 pl-2 pr-1 font-mono-tabular font-extrabold text-[#012499] whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            <Truck className="w-3 h-3 text-[#2455F5] shrink-0" />
                            <span>{v.plate}</span>
                          </div>
                        </td>
                        <td className="py-2 px-1 text-slate-900 font-bold leading-tight max-w-[78px]">
                          {v.category}
                        </td>
                        <td className="py-2 px-1 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 text-[9px] font-extrabold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-full border border-emerald-200/50">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                            Online
                          </span>
                        </td>
                        <td className="py-2 px-1 whitespace-nowrap">
                          {(() => {
                            const camOnline = getCameraStatus(v) === 'online';
                            return (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleCameraStatus(v);
                                }}
                                title={
                                  readOnly
                                    ? `Sistema de Câmeras: ${camOnline ? 'Online' : 'Offline'}`
                                    : 'Clique para alternar entre Online e Offline'
                                }
                                className={`inline-flex items-center gap-1 text-[9px] font-extrabold px-1.5 py-0.5 rounded-md border transition-colors ${
                                  readOnly ? 'cursor-default' : 'cursor-pointer'
                                } ${
                                  camOnline
                                    ? 'text-emerald-700 bg-emerald-50 border-emerald-200/80 hover:bg-emerald-100'
                                    : 'text-rose-700 bg-rose-50 border-rose-200/80 hover:bg-rose-100'
                                }`}
                              >
                                {camOnline ? (
                                  <Video className="w-2.5 h-2.5 shrink-0 text-emerald-600" />
                                ) : (
                                  <VideoOff className="w-2.5 h-2.5 shrink-0 text-rose-600" />
                                )}
                                <span>{camOnline ? 'Online' : 'Offline'}</span>
                              </button>
                            );
                          })()}
                        </td>
                        <td
                          className="py-2 px-1 text-center whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {(() => {
                            const camCount = getCameraCount(v);
                            if (readOnly) {
                              return (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-[9.5px] font-mono-tabular font-extrabold text-[#012499]">
                                  <Camera className="w-2.5 h-2.5 text-[#2455F5]" />
                                  {camCount}
                                </span>
                              );
                            }
                            return (
                              <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50/90 overflow-hidden">
                                <button
                                  type="button"
                                  disabled={camCount <= 0}
                                  onClick={() => handleChangeCameraCount(v, camCount - 1)}
                                  aria-label={`Diminuir quantidade de câmeras de ${v.plate}`}
                                  className="px-1 py-0.5 text-[10px] font-extrabold text-slate-600 hover:bg-slate-200/70 disabled:opacity-35 cursor-pointer transition-colors"
                                >
                                  −
                                </button>
                                <span
                                  title={`${camCount} ${camCount === 1 ? 'câmera' : 'câmeras'}`}
                                  className={`px-1 py-0.5 inline-flex items-center gap-0.5 text-[9.5px] font-mono-tabular font-extrabold bg-white border-x border-slate-200 ${
                                    camCount === 0 ? 'text-slate-400' : 'text-[#012499]'
                                  }`}
                                >
                                  <Camera className="w-2.5 h-2.5 text-[#2455F5] shrink-0" />
                                  <span>{camCount}</span>
                                </span>
                                <button
                                  type="button"
                                  disabled={camCount >= 16}
                                  onClick={() => handleChangeCameraCount(v, camCount + 1)}
                                  aria-label={`Aumentar quantidade de câmeras de ${v.plate}`}
                                  className="px-1 py-0.5 text-[10px] font-extrabold text-slate-600 hover:bg-slate-200/70 disabled:opacity-35 cursor-pointer transition-colors"
                                >
                                  +
                                </button>
                              </div>
                            );
                          })()}
                        </td>
                        {renderOkNokCell('foto', 'Foto', triCheck.foto)}
                        {renderOkNokCell('video', 'Vídeo', triCheck.video)}
                        {renderOkNokCell('aoVivo', 'Ao Vivo', triCheck.aoVivo)}
                        <td
                          className="py-2 px-1 whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {(() => {
                            const isEmDia = !isVencido && !isPendente;
                            const nextEmDia = !isEmDia;
                            if (!onToggleDocStatus) {
                              return (
                                <span
                                  className={`inline-flex items-center text-[9px] font-extrabold px-1.5 py-0.5 rounded-md border ${
                                    isEmDia
                                      ? 'text-emerald-800 bg-emerald-100/80 border-emerald-200'
                                      : isPendente
                                        ? 'text-amber-900 bg-amber-100 border-amber-200'
                                        : 'text-rose-800 bg-rose-100 border-rose-200'
                                  }`}
                                >
                                  {isEmDia ? 'Em Dia' : isPendente ? 'Pendente' : 'Vencido'}
                                </span>
                              );
                            }
                            return (
                              <button
                                type="button"
                                onClick={() => {
                                  if (readOnly) {
                                    onReadOnlyBlocked?.();
                                    return;
                                  }
                                  onToggleDocStatus(v, nextEmDia);
                                }}
                                title={
                                  readOnly
                                    ? `Documentos: ${isEmDia ? 'Em Dia' : isPendente ? 'Pendente' : 'Vencido'}`
                                    : isEmDia
                                      ? 'Clique para marcar como Vencido'
                                      : 'Clique para colocar Em Dia'
                                }
                                className={`inline-flex items-center text-[9px] font-extrabold px-1.5 py-0.5 rounded-md border transition-colors ${
                                  readOnly ? 'cursor-default' : 'cursor-pointer'
                                } ${
                                  isEmDia
                                    ? 'text-emerald-800 bg-emerald-100/80 border-emerald-200 hover:bg-emerald-200/80'
                                    : isPendente
                                      ? 'text-amber-900 bg-amber-100 border-amber-200 hover:bg-amber-200/80'
                                      : 'text-rose-800 bg-rose-100 border-rose-200 hover:bg-rose-200/80'
                                }`}
                              >
                                {isEmDia ? 'Em Dia' : isPendente ? 'Pendente' : 'Vencido'}
                              </button>
                            );
                          })()}
                        </td>
                        <td className="py-2 pl-1 pr-2 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectVehicle(v.id);
                                setPhotoPreviewOpen(true);
                              }}
                              className="p-1 rounded-md bg-blue-50 text-[#2455F5] hover:bg-blue-100 cursor-pointer transition-colors shadow-2xs"
                              title="Visualizar Foto"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {!readOnly && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onEditVehicle(v);
                                }}
                                className="p-1 rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer transition-colors shadow-2xs"
                                title="Mais Opções"
                              >
                                <MoreHorizontal className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Fleet Table Footer */}
          <div className="px-4 py-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs bg-white font-semibold">
            <span className="text-slate-600">
              {hasActiveFilters
                ? `Exibindo ${filteredVehicles.length} de ${vehicles.length} equipamentos da frota`
                : `Exibindo toda a frota (${filteredVehicles.length} equipamentos)`}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-3 py-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[#0231cc] font-bold cursor-pointer transition-colors"
              >
                Mostrar toda a frota ({vehicles.length})
              </button>
            )}
          </div>
        </div>

        {/* Selected Vehicle Summary & Photo Card */}
        <div>
          {selectedVehicle ? (
            <div className="rounded-2xl bg-white border border-slate-200/90 shadow-[0_4px_20px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col">
              <div className="px-4 py-3.5 bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white flex items-center justify-between gap-2 shadow-sm">
                <div className="min-w-0 flex items-center gap-2">
                  <span className="font-mono-tabular font-black text-sm">
                    {selectedVehicle.plate}
                  </span>
                  <span className="text-xs text-blue-100 truncate font-medium">
                    {selectedVehicle.manufacturerModel}
                  </span>
                </div>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => onEditVehicle(selectedVehicle)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-xs font-bold text-white cursor-pointer shrink-0 transition-colors shadow-2xs"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Editar</span>
                  </button>
                )}
              </div>

              <div className="p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                {/* Vehicle Photo with resolveVehiclePhoto */}
                <div className="md:col-span-5">
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handlePhotoUpload(file, selectedVehicle.id);
                      e.target.value = '';
                    }}
                  />
                  {(() => {
                    const displayPhoto = resolveVehiclePhoto(
                      selectedVehicle.plate,
                      selectedVehicle.category,
                      selectedVehicle.photoUrl
                    );
                    return (
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleCycleVehicle(-1)}
                          aria-label="Veículo anterior"
                          className="p-2 rounded-xl border border-slate-200 text-[#0231cc] hover:bg-blue-50 cursor-pointer shrink-0 shadow-xs transition-colors"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>

                        <div className="relative flex-1 h-48 rounded-xl overflow-hidden border-2 border-blue-200 bg-slate-950/10 shadow-inner flex items-center justify-center p-1">
                          <button
                            type="button"
                            onClick={() => setPhotoPreviewOpen(true)}
                            className="w-full h-full block cursor-pointer group"
                            title="Ampliar foto do equipamento"
                          >
                            <img
                              src={displayPhoto}
                              alt={`${selectedVehicle.manufacturerModel} (${selectedVehicle.plate})`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                            />
                          </button>
                          <div className="absolute right-2.5 bottom-2.5 flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPhotoPreviewOpen(true)}
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-900/85 px-2.5 py-1 text-[11px] font-extrabold text-white cursor-pointer shadow-md hover:bg-slate-900"
                            >
                              <Maximize2 className="w-3 h-3" />
                              Ampliar
                            </button>
                            {onUpdateVehiclePhoto && !readOnly && (
                              <button
                                type="button"
                                onClick={() => photoInputRef.current?.click()}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#2455F5] px-2.5 py-1 text-[11px] font-extrabold text-white cursor-pointer shadow-md hover:bg-blue-700"
                              >
                                <Camera className="w-3 h-3" />
                                Alterar Foto
                              </button>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleCycleVehicle(1)}
                          aria-label="Próximo veículo"
                          className="p-2 rounded-xl border border-slate-200 text-[#0231cc] hover:bg-blue-50 cursor-pointer shrink-0 shadow-xs transition-colors"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })()}
                  {photoUploadError && (
                    <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 flex items-center justify-between gap-2">
                      <span>{photoUploadError}</span>
                      <button
                        type="button"
                        onClick={() => setPhotoUploadError(null)}
                        className="text-red-500 hover:text-red-700 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Details Grid & Checklist Progress */}
                <div className="md:col-span-7 flex flex-col gap-3">
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-xl bg-slate-50 border border-slate-200/90 px-3.5 py-2.5 shadow-2xs">
                      <div className="text-[11px] text-slate-500 font-semibold">Categoria / Setor</div>
                      <div className="font-extrabold text-[#012499] truncate mt-0.5">
                        {selectedVehicle.category} · {selectedVehicle.sector}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200/90 px-3.5 py-2.5 shadow-2xs">
                      <div className="text-[11px] text-slate-500 font-semibold">Km / Horímetro</div>
                      <div className="font-mono-tabular font-extrabold text-[#012499] mt-0.5">
                        {formatKmOrHours(selectedVehicle.kmOrHours, selectedVehicle.unit)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200/90 px-3.5 py-2.5 shadow-2xs">
                      <div className="text-[11px] text-slate-500 font-semibold">CRLV Vencimento</div>
                      <div className="font-mono-tabular font-extrabold text-[#012499] mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <span>{selectedVehicle.expiryDates.crlv || 'Não informado'}</span>
                        {(() => {
                          const info = getDaysToExpiryInfo(selectedVehicle.expiryDates.crlv);
                          if (!info) return null;
                          return (
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-bold ${info.badgeClass}`}
                            >
                              {info.label}
                            </span>
                          );
                        })()}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200/90 px-3.5 py-2.5 shadow-2xs">
                      <div className="text-[11px] text-slate-500 font-semibold">ANTT / Tacógrafo</div>
                      <div className="font-mono-tabular font-extrabold text-[#012499] mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <span>
                          {selectedVehicle.expiryDates.antt || '—'} ·{' '}
                          {selectedVehicle.expiryDates.cronotacografo || '—'}
                        </span>
                        {(() => {
                          const anttInfo = getDaysToExpiryInfo(selectedVehicle.expiryDates.antt);
                          const tacoInfo = getDaysToExpiryInfo(selectedVehicle.expiryDates.cronotacografo);
                          const urgent =
                            anttInfo && tacoInfo
                              ? anttInfo.diffDays <= tacoInfo.diffDays
                                ? anttInfo
                                : tacoInfo
                              : anttInfo || tacoInfo;
                          if (!urgent) return null;
                          return (
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-bold ${urgent.badgeClass}`}
                            >
                              {urgent.label}
                            </span>
                          );
                        })()}
                      </div>
                    </div>
                  </div>

                  {/* Checklist & Evidences Progress */}
                  <div className="rounded-xl border border-blue-200/80 p-3.5 bg-blue-50/30 space-y-2.5 shadow-2xs">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-[#012499]">
                        Checklist 15 Itens ({selectedVehicleChecklistStats.done}/{selectedVehicleChecklistStats.total})
                      </span>
                      <span className="font-mono-tabular font-black text-[#2455F5]">
                        {selectedVehicleChecklistStats.pct}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-200/80 overflow-hidden shadow-inner">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-blue-600 to-[#2455F5] transition-all"
                        style={{ width: `${selectedVehicleChecklistStats.pct}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-slate-700 font-bold">
                        <CheckCircle2
                          className={`w-4 h-4 ${
                            selectedVehicleEvidence?.crlv &&
                            selectedVehicleEvidence?.cnt &&
                            selectedVehicleEvidence?.antt
                              ? 'text-emerald-600'
                              : 'text-amber-500'
                          }`}
                        />
                        Evidências: {selectedVehicleEvidence ? 'Anexadas' : 'Pendentes'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-slate-200/90 p-8 text-center text-xs text-slate-500 flex flex-col items-center justify-center gap-2">
              <Truck className="w-8 h-8 text-slate-300" />
              <p>Nenhum veículo selecionado.</p>
            </div>
          )}
        </div>
      </section>

      {/* Photo Preview Modal */}
      {photoPreviewOpen && selectedVehicle && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-[3px]"
          onClick={() => setPhotoPreviewOpen(false)}
        >
          <div
            className="relative max-w-4xl w-full rounded-2xl bg-white shadow-2xl overflow-hidden border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white">
              <span className="font-display text-sm font-bold">
                {selectedVehicle.plate} · {selectedVehicle.manufacturerModel} ({selectedVehicle.category})
              </span>
              <button
                type="button"
                onClick={() => setPhotoPreviewOpen(false)}
                aria-label="Fechar visualização"
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-slate-950 flex items-center justify-center p-4 max-h-[82vh]">
              <img
                src={resolveVehiclePhoto(
                  selectedVehicle.plate,
                  selectedVehicle.category,
                  selectedVehicle.photoUrl
                )}
                alt={`${selectedVehicle.manufacturerModel} (${selectedVehicle.plate})`}
                className="max-h-[75vh] w-auto object-contain rounded-xl shadow-2xl"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
