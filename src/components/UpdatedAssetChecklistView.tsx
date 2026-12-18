import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit3,
  Eye,
  Lightbulb,
  Play,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  AssetChecklistCategory,
  AssetChecklistModalType,
  BlitzItemStatus,
  ComplianceMonth,
  LegalizedDocumentRecord,
  UpdatedAssetChecklistItemDef,
  UpdatedAssetInspectionEntry,
  Vehicle,
} from '../types/fleet';
import { BLITZ_MONTHS, getCurrentComplianceMonth } from '../data/blitzEntregaSeed';
import {
  ASSET_CHECKLIST_CATEGORIES,
  ASSET_CHECKLIST_MODALS,
  buildUpdatedAssetInspectionRecord,
  buildUpdatedAssetItemRecord,
  computeUpdatedAssetInspectionStats,
  inferAssetChecklistModal,
  parseUpdatedAssetCatalog,
  parseUpdatedAssetInspections,
} from '../data/updatedAssetChecklist';

interface UpdatedAssetChecklistViewProps {
  vehicles: Vehicle[];
  checklistDocs: LegalizedDocumentRecord[];
  onAddRecords: (items: LegalizedDocumentRecord[]) => void;
  onUpdateRecord: (id: string, patch: Partial<LegalizedDocumentRecord>) => void;
  onDeleteRecord: (id: string) => void;
  readOnly?: boolean;
  onReadOnlyBlocked?: () => void;
}

type SubTab = 'process' | 'inspections' | 'catalog' | 'fleet';

const CATEGORY_COLORS: Record<AssetChecklistCategory, string> = {
  'Lasers & Luzes de Segregação': 'bg-rose-50 text-rose-800 border-rose-200',
  'Câmeras, Sensores & Telemetria': 'bg-blue-50 text-[#0231cc] border-blue-200',
  'Segurança Ativa & Bloqueios': 'bg-amber-50 text-amber-900 border-amber-200',
  'Iluminação LED & Energia': 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

const SEVERITY_BADGES: Record<UpdatedAssetChecklistItemDef['severity'], string> = {
  'Bloqueio Imediato': 'bg-rose-100 text-rose-800 border-rose-200',
  Grave: 'bg-amber-100 text-amber-900 border-amber-200',
  'Leve/Médio': 'bg-sky-100 text-sky-900 border-sky-200',
};

function todayBr(): string {
  return new Date().toLocaleDateString('pt-BR');
}

function normalizePlate(plate: string): string {
  return plate.replace(/[^A-Z0-9]/gi, '').toUpperCase();
}

function getKeyTechnologyBadge(
  inspection: UpdatedAssetInspectionEntry,
  keywordGroups: { label: string; ids: string[] }[]
): { label: string; status: 'OK' | 'NOK' | 'N/A' }[] {
  return keywordGroups.map((g) => {
    const statuses = g.ids.map((id) => inspection.items[id]).filter(Boolean);
    if (statuses.includes('NOK')) return { label: g.label, status: 'NOK' };
    if (statuses.includes('OK')) return { label: g.label, status: 'OK' };
    return { label: g.label, status: 'N/A' };
  });
}

const KEY_TECH_GROUPS = [
  {
    label: 'Lasers / Luz Segregação',
    ids: ['ua_las_01', 'ua_las_02', 'ua_las_03', 'ua_las_04'],
  },
  {
    label: 'Câmera de Ré / Sensores',
    ids: ['ua_cam_01', 'ua_cam_02', 'ua_cam_03'],
  },
  {
    label: 'Telemetria / Bloqueios',
    ids: ['ua_cam_04', 'ua_seg_01', 'ua_seg_02', 'ua_seg_04'],
  },
];

export const UpdatedAssetChecklistView: React.FC<
  UpdatedAssetChecklistViewProps
> = ({
  vehicles,
  checklistDocs,
  onAddRecords,
  onUpdateRecord,
  onDeleteRecord,
  readOnly = false,
  onReadOnlyBlocked,
}) => {
  const [activeTab, setActiveTab] = useState<SubTab>('inspections');
  const [search, setSearch] = useState('');
  const [modalFilter, setModalFilter] = useState<AssetChecklistModalType | 'ALL'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<AssetChecklistCategory | 'ALL'>('ALL');
  const [notice, setNotice] = useState<string | null>(null);

  // Guided inspection process state ("Iniciar Processo")
  const [processStage, setProcessStage] = useState<'idle' | 'running'>('idle');
  const [editingInspection, setEditingInspection] =
    useState<UpdatedAssetInspectionEntry | null>(null);
  const [manualPlateMode, setManualPlateMode] = useState(false);
  const [draftPlate, setDraftPlate] = useState('');
  const [draftModal, setDraftModal] =
    useState<AssetChecklistModalType>('Entrega (Caminhão)');
  const [draftMonth, setDraftMonth] = useState<ComplianceMonth>(() =>
    getCurrentComplianceMonth()
  );
  const [draftDate, setDraftDate] = useState(() => todayBr());
  const [draftInspector, setDraftInspector] = useState('Liderança / Manutenção');
  const [draftGeneralNotes, setDraftGeneralNotes] = useState('');
  const [draftItems, setDraftItems] = useState<Record<string, BlitzItemStatus>>({});
  const [draftItemNotes, setDraftItemNotes] = useState<Record<string, string>>({});
  const [activeStageCategory, setActiveStageCategory] =
    useState<AssetChecklistCategory | null>(null);
  const [completedCategories, setCompletedCategories] = useState<
    Partial<Record<AssetChecklistCategory, boolean>>
  >({});
  const [showNokOnly, setShowNokOnly] = useState(false);

  // View details modal
  const [detailInspection, setDetailInspection] =
    useState<UpdatedAssetInspectionEntry | null>(null);

  // Custom item modal
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingCustomItem, setEditingCustomItem] =
    useState<UpdatedAssetChecklistItemDef | null>(null);
  const [newItemName, setNewItemName] = useState('');
  const [newItemDesc, setNewItemDesc] = useState('');
  const [newItemCat, setNewItemCat] = useState<AssetChecklistCategory>(
    'Lasers & Luzes de Segregação'
  );
  const [newItemSeverity, setNewItemSeverity] =
    useState<UpdatedAssetChecklistItemDef['severity']>('Bloqueio Imediato');
  const [newItemModals, setNewItemModals] = useState<AssetChecklistModalType[]>([
    'Entrega (Caminhão)',
    'Puxada (Carreta/Cavalo)',
    'Armazém (Empilhadeira)',
  ]);

  const showToast = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  const catalogItems = useMemo(
    () => parseUpdatedAssetCatalog(checklistDocs),
    [checklistDocs]
  );

  const inspections = useMemo(
    () => parseUpdatedAssetInspections(checklistDocs, catalogItems),
    [checklistDocs, catalogItems]
  );

  const activeCatalogItems = useMemo(
    () => catalogItems.filter((i) => i.active !== false),
    [catalogItems]
  );

  const kpis = useMemo(() => {
    const activeCount = activeCatalogItems.length;
    const laserCamCount = activeCatalogItems.filter(
      (i) =>
        i.category === 'Lasers & Luzes de Segregação' ||
        i.category === 'Câmeras, Sensores & Telemetria'
    ).length;

    const totalInsp = inspections.length;
    const avgConformity =
      totalInsp > 0
        ? Math.round(
            inspections.reduce((acc, i) => acc + i.percentual, 0) / totalInsp
          )
        : 100;

    const totalNoks = inspections.reduce((acc, i) => acc + i.nokCount, 0);

    return {
      activeCount,
      laserCamCount,
      totalInsp,
      avgConformity,
      totalNoks,
    };
  }, [activeCatalogItems, inspections]);

  const filteredInspections = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inspections.filter((ins) => {
      if (modalFilter !== 'ALL' && ins.modal !== modalFilter) return false;
      if (!q) return true;
      return (
        ins.plate.toLowerCase().includes(q) ||
        ins.modal.toLowerCase().includes(q) ||
        ins.inspector.toLowerCase().includes(q) ||
        ins.month.toLowerCase().includes(q)
      );
    });
  }, [inspections, modalFilter, search]);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalogItems.filter((item) => {
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (modalFilter !== 'ALL' && !item.modals.includes(modalFilter)) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q)
      );
    });
  }, [catalogItems, categoryFilter, modalFilter, search]);

  const latestInspectionByPlate = useMemo(() => {
    const map = new Map<string, UpdatedAssetInspectionEntry>();
    for (const ins of inspections) {
      map.set(ins.plate.toUpperCase(), ins);
    }
    return map;
  }, [inspections]);

  const filteredVehicles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vehicles
      .filter((v) => {
        const inferred = inferAssetChecklistModal(v);
        if (modalFilter !== 'ALL' && inferred !== modalFilter) return false;
        if (!q) return true;
        return (
          v.plate.toLowerCase().includes(q) ||
          v.model.toLowerCase().includes(q) ||
          v.sector.toLowerCase().includes(q) ||
          v.category.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.plate.localeCompare(b.plate));
  }, [vehicles, modalFilter, search]);

  const allFleetPlates = useMemo(
    () =>
      Array.from(
        new Set(vehicles.map((v) => v.plate.toUpperCase().trim()).filter(Boolean))
      ).sort((a, b) => a.localeCompare(b)),
    [vehicles]
  );

  const inspectedInMonthMap = useMemo(() => {
    const map = new Map<string, UpdatedAssetInspectionEntry>();
    for (const ins of inspections) {
      if (ins.month !== draftMonth) continue;
      map.set(normalizePlate(ins.plate), ins);
    }
    return map;
  }, [inspections, draftMonth]);

  const pendingPlates = useMemo(
    () =>
      allFleetPlates.filter((p) => !inspectedInMonthMap.has(normalizePlate(p))),
    [allFleetPlates, inspectedInMonthMap]
  );

  const completedPlates = useMemo(
    () =>
      allFleetPlates.filter((p) => inspectedInMonthMap.has(normalizePlate(p))),
    [allFleetPlates, inspectedInMonthMap]
  );

  const applicableItemsForDraftModal = useMemo(
    () => activeCatalogItems.filter((item) => item.modals.includes(draftModal)),
    [activeCatalogItems, draftModal]
  );

  const stageCategories = useMemo(
    () =>
      ASSET_CHECKLIST_CATEGORIES.filter((cat) =>
        applicableItemsForDraftModal.some((item) => item.category === cat)
      ),
    [applicableItemsForDraftModal]
  );

  const modalLiveStats = useMemo(
    () =>
      computeUpdatedAssetInspectionStats(applicableItemsForDraftModal, draftItems),
    [applicableItemsForDraftModal, draftItems]
  );

  const completedStagesCount = useMemo(
    () => stageCategories.filter((cat) => completedCategories[cat]).length,
    [stageCategories, completedCategories]
  );

  const initializeDraftAnswers = (
    modal: AssetChecklistModalType,
    existing?: UpdatedAssetInspectionEntry
  ) => {
    const nextItems: Record<string, BlitzItemStatus> = {};
    for (const item of activeCatalogItems) {
      if (existing?.items[item.id]) {
        nextItems[item.id] = existing.items[item.id];
      } else if (item.modals.includes(modal)) {
        nextItems[item.id] = 'OK';
      } else {
        nextItems[item.id] = 'NA';
      }
    }
    setDraftItems(nextItems);
    setDraftItemNotes(existing?.itemNotes ? { ...existing.itemNotes } : {});
  };

  const resetProcessForm = (keepPlate?: string) => {
    const cleanPlate = (keepPlate || '').toUpperCase().trim();
    const matchedVeh = vehicles.find(
      (v) => v.plate.toUpperCase() === cleanPlate
    );
    const modal = inferAssetChecklistModal(matchedVeh);

    setEditingInspection(null);
    setManualPlateMode(cleanPlate ? !matchedVeh : false);
    setDraftPlate(cleanPlate);
    setDraftModal(modal);
    setDraftMonth(getCurrentComplianceMonth());
    setDraftDate(todayBr());
    setDraftInspector('Liderança / Manutenção');
    setDraftGeneralNotes('');
    setCompletedCategories({});
    setActiveStageCategory(null);
    setShowNokOnly(false);
    initializeDraftAnswers(modal);
  };

  const openStartProcess = (prefillPlate?: string) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }

    if (prefillPlate) {
      resetProcessForm(prefillPlate);
      setProcessStage('running');
      setActiveTab('process');
      return;
    }

    if (processStage === 'running' && activeTab !== 'process') {
      setActiveTab('process');
      return;
    }

    const defaultPlate = draftPlate || pendingPlates[0] || allFleetPlates[0] || '';
    resetProcessForm(defaultPlate);
    setProcessStage('idle');
    setActiveTab('process');
  };

  const handleBeginRunningStage = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    if (!draftPlate.trim()) {
      showToast('Selecione ou informe a placa/código do ativo para iniciar o processo.');
      return;
    }
    setProcessStage('running');
    setActiveStageCategory(null);
    setShowNokOnly(false);
  };

  const openEditInspection = (ins: UpdatedAssetInspectionEntry) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    const matchedVeh = vehicles.find(
      (v) => normalizePlate(v.plate) === normalizePlate(ins.plate)
    );
    setEditingInspection(ins);
    setManualPlateMode(!matchedVeh);
    setDraftPlate(ins.plate);
    setDraftModal(ins.modal);
    setDraftMonth(ins.month);
    setDraftDate(ins.inspectionDate);
    setDraftInspector(ins.inspector);
    setDraftGeneralNotes(ins.generalNotes);
    initializeDraftAnswers(ins.modal, ins);
    const doneMap: Partial<Record<AssetChecklistCategory, boolean>> = {};
    for (const cat of ASSET_CHECKLIST_CATEGORIES) {
      doneMap[cat] = true;
    }
    setCompletedCategories(doneMap);
    setActiveStageCategory(ASSET_CHECKLIST_CATEGORIES[0]);
    setShowNokOnly(false);
    setProcessStage('running');
    setActiveTab('process');
  };

  const handlePlateChange = (val: string) => {
    const upper = val.toUpperCase();
    setDraftPlate(upper);
    if (!editingInspection) {
      const match = vehicles.find(
        (v) => normalizePlate(v.plate) === normalizePlate(upper)
      );
      if (match) {
        const inferred = inferAssetChecklistModal(match);
        setDraftModal(inferred);
        initializeDraftAnswers(inferred);
      }
    }
  };

  const handleSelectNextPending = () => {
    if (allFleetPlates.length === 0) return;
    const pool = pendingPlates.length > 0 ? pendingPlates : allFleetPlates;
    const idx = pool.findIndex(
      (p) => normalizePlate(p) === normalizePlate(draftPlate)
    );
    const nextPlate = pool[(idx + 1) % pool.length];
    setManualPlateMode(false);
    handlePlateChange(nextPlate);
  };

  const handleModalTypeChange = (nextModal: AssetChecklistModalType) => {
    setDraftModal(nextModal);
    setDraftItems((prev) => {
      const next = { ...prev };
      for (const item of activeCatalogItems) {
        if (!item.modals.includes(nextModal)) {
          next[item.id] = 'NA';
        } else if (!next[item.id] || next[item.id] === 'NA') {
          next[item.id] = 'OK';
        }
      }
      return next;
    });
    setActiveStageCategory(null);
  };

  const handleStartStage = (cat: AssetChecklistCategory) => {
    setShowNokOnly(false);
    setActiveStageCategory(cat);
  };

  const handleCompleteStageAndAdvance = (cat: AssetChecklistCategory) => {
    setCompletedCategories((prev) => ({ ...prev, [cat]: true }));
    const idx = stageCategories.indexOf(cat);
    const nextCat = idx >= 0 ? stageCategories[idx + 1] : undefined;
    if (nextCat) {
      setActiveStageCategory(nextCat);
    } else {
      setActiveStageCategory(cat);
      showToast('Todas as etapas concluídas. Clique em "Finalizar e Salvar Checklist".');
    }
  };

  const handleMarkAllOk = () => {
    const next = { ...draftItems };
    for (const item of applicableItemsForDraftModal) {
      next[item.id] = 'OK';
    }
    setDraftItems(next);
    const doneMap: Partial<Record<AssetChecklistCategory, boolean>> = {};
    for (const cat of stageCategories) {
      doneMap[cat] = true;
    }
    setCompletedCategories(doneMap);
    showToast(`Todos os ${applicableItemsForDraftModal.length} itens marcados como OK.`);
  };

  const handleSaveInspection = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    if (!draftPlate.trim()) {
      showToast('Informe a placa ou código do ativo.');
      return;
    }

    const stats = computeUpdatedAssetInspectionStats(
      applicableItemsForDraftModal,
      draftItems
    );

    const entry: UpdatedAssetInspectionEntry = {
      id: editingInspection?.id || '',
      plate: draftPlate.trim().toUpperCase(),
      modal: draftModal,
      month: draftMonth,
      inspectionDate: draftDate.trim() || todayBr(),
      inspector: draftInspector.trim() || 'Liderança / Manutenção',
      generalNotes: draftGeneralNotes.trim(),
      items: draftItems,
      itemNotes: draftItemNotes,
      ...stats,
    };

    const record = buildUpdatedAssetInspectionRecord(entry, todayBr());
    if (editingInspection) {
      onUpdateRecord(editingInspection.id, {
        plate: record.plate,
        expiryDate: record.expiryDate,
        referenceDate: record.referenceDate,
        notes: record.notes,
        fileName: record.fileName,
        fileSize: record.fileSize,
        fileDataUrl: record.fileDataUrl,
      });
      showToast(`Checklist atualizado de ${entry.plate} salvo (${entry.percentual}%).`);
    } else {
      onAddRecords([record]);
      showToast(`Inspeção de ${entry.plate} registrada (${entry.percentual}% OK).`);
    }

    setProcessStage('idle');
    setEditingInspection(null);
    setActiveTab('inspections');
  };

  const handleDeleteInspection = (ins: UpdatedAssetInspectionEntry) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    onDeleteRecord(ins.id);
    showToast(`Inspeção de ${ins.plate} removida.`);
  };

  const openNewCustomItemModal = (existing?: UpdatedAssetChecklistItemDef) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    setEditingCustomItem(existing ?? null);
    setNewItemName(existing?.name || '');
    setNewItemDesc(existing?.description || '');
    setNewItemCat(existing?.category || 'Lasers & Luzes de Segregação');
    setNewItemSeverity(existing?.severity || 'Bloqueio Imediato');
    setNewItemModals(
      existing?.modals || [
        'Entrega (Caminhão)',
        'Puxada (Carreta/Cavalo)',
        'Armazém (Empilhadeira)',
      ]
    );
    setItemModalOpen(true);
  };

  const handleSaveCustomItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    if (!newItemName.trim()) {
      showToast('Informe o nome do item do checklist.');
      return;
    }
    const chosenModals: AssetChecklistModalType[] =
      newItemModals.length > 0 ? newItemModals : ['Entrega (Caminhão)'];

    const def: UpdatedAssetChecklistItemDef = {
      id: editingCustomItem?.id || '',
      code:
        editingCustomItem?.code ||
        `N.${catalogItems.filter((i) => i.isCustom).length + 1}`,
      category: newItemCat,
      name: newItemName.trim(),
      description: newItemDesc.trim(),
      modals: chosenModals,
      severity: newItemSeverity,
      isCustom: true,
      active: true,
    };

    const record = buildUpdatedAssetItemRecord(def, todayBr());
    if (editingCustomItem) {
      onUpdateRecord(editingCustomItem.id, {
        fileName: record.fileName,
        plate: record.plate,
        expiryDate: record.expiryDate,
        referenceDate: record.referenceDate,
        notes: record.notes,
        fileSize: record.fileSize,
        fileDataUrl: record.fileDataUrl,
      });
      showToast(`Item "${def.name}" atualizado no checklist.`);
    } else {
      onAddRecords([record]);
      showToast(`Novo item "${def.name}" adicionado ao checklist.`);
    }
    setItemModalOpen(false);
  };

  const handleToggleDefaultItemActive = (item: UpdatedAssetChecklistItemDef) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    if (item.isCustom) {
      const nextActive = item.active === false;
      onUpdateRecord(item.id, {
        expiryDate: nextActive ? 'ATIVO' : 'INATIVO',
      });
      showToast(`Item "${item.name}" ${nextActive ? 'ativado' : 'desativado'}.`);
      return;
    }

    const togId = `caa-tog-${item.id.replace(/[^a-zA-Z0-9-]/g, '').toLowerCase()}`;
    const existing = checklistDocs.find((d) => d.id === togId);
    const nextActive = item.active === false;
    if (existing) {
      onUpdateRecord(existing.id, {
        expiryDate: nextActive ? 'ATIVO' : 'INATIVO',
      });
    } else {
      onAddRecords([
        {
          id: togId,
          folder: 'CHECKLIST ATIVOS',
          subfolder: '',
          fileName: `TOGGLE_${item.id}`,
          fileType: 'text/plain',
          fileSize: 0,
          plate: item.id,
          expiryDate: nextActive ? 'ATIVO' : 'INATIVO',
          referenceDate: todayBr(),
          notes: `${item.name} (${nextActive ? 'ATIVO' : 'INATIVO'})`.slice(0, 500),
          uploadedAt: todayBr(),
        },
      ]);
    }
    showToast(`Item "${item.name}" ${nextActive ? 'ativado' : 'desativado'}.`);
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const inspRows = inspections.map((ins) => {
      const row: Record<string, string | number> = {
        Placa: ins.plate,
        Modal: ins.modal,
        Mês: ins.month,
        Data: ins.inspectionDate,
        Inspetor: ins.inspector,
        'Conformidade (%)': ins.percentual,
        'Itens OK': ins.okCount,
        'Itens NOK': ins.nokCount,
        'Itens N/A': ins.naCount,
      };
      for (const item of activeCatalogItems) {
        row[item.name] = ins.items[item.id] ?? 'N/A';
      }
      return row;
    });
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        inspRows.length > 0
          ? inspRows
          : [{ Mensagem: 'Nenhuma inspeção registrada ainda.' }]
      ),
      'Inspecoes_Ativos'
    );

    const catRows = catalogItems.map((c) => ({
      Código: c.code,
      Categoria: c.category,
      'Item Atualizado': c.name,
      Critério: c.description,
      Modais: c.modals.join(', '),
      Criticidade: c.severity,
      Status: c.active !== false ? 'Ativo' : 'Inativo',
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(catRows),
      'Catalogo_Novos_Itens'
    );

    XLSX.writeFile(
      wb,
      `1_3_Item5_Checklist_Atualizado_Ativos_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  const renderChecklistItemCard = (item: UpdatedAssetChecklistItemDef) => {
    const status = draftItems[item.id] ?? 'OK';
    return (
      <div
        key={item.id}
        className={`p-3 rounded-xl border transition-colors ${
          status === 'NOK'
            ? 'bg-rose-50/60 border-rose-200'
            : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono-tabular font-bold text-[#0231cc]">
                {item.code}
              </span>
              <span className="font-bold text-[#012499]">{item.name}</span>
              <span
                className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${SEVERITY_BADGES[item.severity]}`}
              >
                {item.severity}
              </span>
            </div>
            {item.description && (
              <p className="text-[11px] text-slate-500 mt-0.5">
                {item.description}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {(['OK', 'NOK', 'NA'] as BlitzItemStatus[]).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() =>
                  setDraftItems((prev) => ({
                    ...prev,
                    [item.id]: opt,
                  }))
                }
                className={`px-3 py-1 rounded-lg text-xs font-extrabold border transition-all cursor-pointer ${
                  status === opt
                    ? opt === 'OK'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : opt === 'NOK'
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-slate-600 text-white border-slate-600'
                    : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {opt === 'NA' ? 'N/A' : opt}
              </button>
            ))}
          </div>
        </div>

        {status === 'NOK' && (
          <input
            type="text"
            value={draftItemNotes[item.id] ?? ''}
            onChange={(e) =>
              setDraftItemNotes((prev) => ({
                ...prev,
                [item.id]: e.target.value,
              }))
            }
            placeholder="Descreva a anomalia encontrada (ex.: laser desalinhado, monitor sem sinal, luz queimada)..."
            className="mt-2 w-full h-8 px-2.5 rounded-lg bg-white border border-rose-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-400"
          />
        )}
      </div>
    );
  };

  const activeCategoryItems = activeStageCategory
    ? applicableItemsForDraftModal.filter(
        (item) => item.category === activeStageCategory
      )
    : [];

  const nextCategoryInFlow = activeStageCategory
    ? stageCategories[stageCategories.indexOf(activeStageCategory) + 1] ?? null
    : stageCategories[0] ?? null;

  return (
    <div className="flex-1 flex flex-col gap-3.5 py-0.5">
      {notice && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-[70] flex items-center gap-2 rounded-xl bg-[#022BB0] text-white px-4 py-2.5 text-xs font-semibold shadow-xl border border-blue-400/30"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Hero Header */}
      <section className="rounded-xl bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#1445EB] text-white px-5 py-4 shadow-[0_6px_18px_rgba(2,49,204,0.18)] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[0.68rem] font-bold uppercase tracking-wider text-blue-200/90">
            BLOCO 1 · PARTE 1.3 · ITEM 5 — CHECK LIST DA FROTA
          </div>
          <h2 className="font-display text-base sm:text-lg font-bold tracking-[0.015em] [word-spacing:0.12em]">
            1.3 · Item 5 — CHECKLIST ATUALIZADO DOS ATIVOS
          </h2>
          <p className="text-xs text-blue-100/85 mt-0.5 max-w-2xl">
            Checklist atualizado com novos itens de segurança e tecnologia dos ativos: lasers, luzes de segregação (Red Zone / Blue Spot), câmera de ré, telemetria e bloqueios ativos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar Excel</span>
          </button>

          <button
            type="button"
            onClick={() => openNewCustomItemModal()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Novo Item no Catálogo</span>
          </button>

          <button
            type="button"
            onClick={() => openStartProcess()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white hover:bg-blue-50 text-[#012499] text-xs font-bold shadow-sm transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>
              {processStage === 'running' ? 'Continuar Processo' : 'Iniciar Processo'}
            </span>
          </button>
        </div>
      </section>

      {/* KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-white border border-slate-200/90 p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <span>Itens no Checklist</span>
            <Lightbulb className="w-4 h-4 text-[#1445EB]" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-display text-2xl font-extrabold text-[#012499] font-mono-tabular">
              {kpis.activeCount}
            </span>
            <span className="text-xs font-semibold text-slate-500">
              {kpis.laserCamCount} lasers, luzes e câmeras
            </span>
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200/90 p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <span>Inspeções Realizadas</span>
            <ClipboardCheck className="w-4 h-4 text-[#2455F5]" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-display text-2xl font-extrabold text-[#012499] font-mono-tabular">
              {kpis.totalInsp}
            </span>
            <span className="text-xs font-semibold text-slate-500">
              checklists salvos
            </span>
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200/90 p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <span>Conformidade Média</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-display text-2xl font-extrabold text-emerald-700 font-mono-tabular">
              {kpis.avgConformity}%
            </span>
            <span className="text-xs font-semibold text-slate-500">
              aderência nos ativos
            </span>
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200/90 p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <span>Itens NOK Detectados</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span
              className={`font-display text-2xl font-extrabold font-mono-tabular ${
                kpis.totalNoks > 0 ? 'text-rose-600' : 'text-[#012499]'
              }`}
            >
              {kpis.totalNoks}
            </span>
            <span className="text-xs font-semibold text-slate-500">
              pendências apontadas
            </span>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <section className="flex-1 flex flex-col rounded-xl bg-white border border-slate-200/90 shadow-[0_3px_14px_rgba(15,23,42,0.05)] overflow-hidden">
        {/* Sub-tabs, Filter Bar & Iniciar Processo CTA */}
        <div className="px-4 py-2.5 bg-[#F4F8FD] border-b border-slate-200/90 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('inspections')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'inspections'
                  ? 'bg-[#0231cc] text-white shadow-[0_2px_6px_rgba(2,49,204,0.28)]'
                  : 'text-slate-600 hover:bg-white hover:text-[#012499]'
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Inspeções Aplicadas ({inspections.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('process')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'process'
                  ? 'bg-[#0231cc] text-white shadow-[0_2px_6px_rgba(2,49,204,0.28)]'
                  : 'text-slate-600 hover:bg-white hover:text-[#012499]'
              }`}
            >
              <Play className="w-3.5 h-3.5" />
              <span>
                {processStage === 'running'
                  ? `Em Processo (${draftPlate || 'Ativo'})`
                  : 'Realizar Checklist'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'catalog'
                  ? 'bg-[#0231cc] text-white shadow-[0_2px_6px_rgba(2,49,204,0.28)]'
                  : 'text-slate-600 hover:bg-white hover:text-[#012499]'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Itens do Checklist ({activeCatalogItems.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('fleet')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'fleet'
                  ? 'bg-[#0231cc] text-white shadow-[0_2px_6px_rgba(2,49,204,0.28)]'
                  : 'text-slate-600 hover:bg-white hover:text-[#012499]'
              }`}
            >
              <Truck className="w-3.5 h-3.5" />
              <span>Cobertura por Ativo ({vehicles.length})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeTab !== 'process' && (
              <>
                <div className="relative w-48 sm:w-56">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar placa, item ou modal..."
                    className="w-full h-8 pl-8 pr-7 rounded-lg bg-white border border-slate-200 text-xs font-medium text-[#012499] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/40"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <select
                  value={modalFilter}
                  onChange={(e) =>
                    setModalFilter(e.target.value as AssetChecklistModalType | 'ALL')
                  }
                  aria-label="Filtrar por modal"
                  className="h-8 px-2.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#012499] focus:outline-none focus:ring-2 focus:ring-[#2455F5]/40"
                >
                  <option value="ALL">Todos Modais</option>
                  {ASSET_CHECKLIST_MODALS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>

                {activeTab === 'catalog' && (
                  <select
                    value={categoryFilter}
                    onChange={(e) =>
                      setCategoryFilter(
                        e.target.value as AssetChecklistCategory | 'ALL'
                      )
                    }
                    aria-label="Filtrar por tecnologia"
                    className="h-8 px-2.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#012499] focus:outline-none focus:ring-2 focus:ring-[#2455F5]/40"
                  >
                    <option value="ALL">Todas Categorias</option>
                    {ASSET_CHECKLIST_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                )}
              </>
            )}

            <button
              type="button"
              onClick={() => openStartProcess()}
              className="h-8 px-3.5 rounded-lg bg-[#0231cc] hover:bg-[#1445EB] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>
                {processStage === 'running' ? 'Continuar Processo' : 'Iniciar Processo'}
              </span>
            </button>
          </div>
        </div>

        {/* Tab 0: Guided Process Workspace (Iniciar Processo -> Etapas -> Finalizar) */}
        {activeTab === 'process' && (
          <div className="flex-1 flex flex-col bg-[#F6F9FE]">
            {/* Guided Stepper Header */}
            <div className="bg-white border-b border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 sm:gap-4 text-xs">
                <div
                  className={`inline-flex items-center gap-2 font-bold ${
                    processStage === 'idle' ? 'text-[#2455F5]' : 'text-[#012499]'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-[11px] font-mono-tabular ${
                      processStage === 'idle'
                        ? 'bg-[#2455F5] text-white'
                        : 'bg-blue-100 text-[#2455F5]'
                    }`}
                  >
                    {processStage === 'running' ? '✓' : '1'}
                  </span>
                  <span>1. Abertura &amp; Iniciar Processo</span>
                </div>

                <span className="text-slate-300">→</span>

                <div
                  className={`inline-flex items-center gap-2 font-bold ${
                    processStage === 'running' ? 'text-[#2455F5]' : 'text-slate-400'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-[11px] font-mono-tabular ${
                      processStage === 'running'
                        ? 'bg-[#2455F5] text-white'
                        : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    2
                  </span>
                  <span>2. Execução por Etapa (Lasers, Luzes, Câmera)</span>
                </div>

                <span className="text-slate-300">→</span>

                <div className="inline-flex items-center gap-2 font-bold text-slate-400">
                  <span className="w-6 h-6 rounded-full inline-flex items-center justify-center text-[11px] font-mono-tabular bg-slate-100 text-slate-400">
                    3
                  </span>
                  <span>3. Finalizar &amp; Salvar</span>
                </div>
              </div>

              {processStage === 'running' && (
                <div className="flex items-center gap-2 font-mono-tabular text-xs">
                  <span className="text-emerald-700 font-bold">
                    {modalLiveStats.okCount} OK
                  </span>
                  <span className="text-rose-600 font-bold">
                    {modalLiveStats.nokCount} NOK
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-[#0231cc] text-white font-extrabold">
                    {modalLiveStats.percentual}%
                  </span>
                </div>
              )}
            </div>

            {processStage === 'idle' ? (
              <form
                onSubmit={handleBeginRunningStage}
                className="p-5 sm:p-6 max-w-4xl w-full mx-auto"
              >
                <div className="rounded-2xl bg-white border border-slate-200/90 shadow-sm overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200 bg-[#F8FAFD] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-extrabold text-[#012499]">
                        1.3 · ITEM 5 · Abertura do Processo de Inspeção
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Selecione a placa/ativo, confirme o modal e clique em &ldquo;Iniciar Processo&rdquo; para abrir o checklist por etapas.
                      </p>
                    </div>
                    <span className="text-[11px] font-bold tracking-wider uppercase text-[#2455F5]">
                      DPO · Ativos Atualizados
                    </span>
                  </div>

                  <div className="p-6 space-y-4 text-xs">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                      <div className="md:col-span-5">
                        <div className="flex items-center justify-between mb-1">
                          <label className="font-bold uppercase tracking-wide text-[#012499] text-[11px]">
                            Placa / Código do Ativo *
                          </label>
                          {allFleetPlates.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setManualPlateMode((prev) => !prev)}
                              className="text-[11px] font-bold text-[#1445EB] hover:underline cursor-pointer"
                            >
                              {manualPlateMode
                                ? 'Selecionar da Frota'
                                : 'Digitar manualmente'}
                            </button>
                          )}
                        </div>
                        {manualPlateMode || allFleetPlates.length === 0 ? (
                          <input
                            type="text"
                            required
                            value={draftPlate}
                            onChange={(e) => handlePlateChange(e.target.value)}
                            placeholder="Ex.: OXO0532 / EMP0008"
                            className="w-full h-10 px-3 rounded-xl bg-white border border-slate-300 font-mono-tabular font-bold uppercase text-[#012499]"
                          />
                        ) : (
                          <select
                            required
                            value={draftPlate}
                            onChange={(e) => handlePlateChange(e.target.value)}
                            className="w-full h-10 px-3 rounded-xl bg-white border border-slate-300 font-mono-tabular font-bold text-[#012499] cursor-pointer"
                          >
                            <option value="">
                              Selecione um ativo ({pendingPlates.length} pendentes)...
                            </option>
                            {pendingPlates.length > 0 && (
                              <optgroup
                                label={`Pendentes em ${draftMonth} (${pendingPlates.length})`}
                              >
                                {pendingPlates.map((p) => (
                                  <option key={p} value={p}>
                                    {p} — Pendente
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {completedPlates.length > 0 && (
                              <optgroup
                                label={`Já inspecionados em ${draftMonth} (${completedPlates.length})`}
                              >
                                {completedPlates.map((p) => {
                                  const done = inspectedInMonthMap.get(
                                    normalizePlate(p)
                                  );
                                  return (
                                    <option key={p} value={p}>
                                      {p} — ✓ {done?.percentual ?? 100}%
                                    </option>
                                  );
                                })}
                              </optgroup>
                            )}
                          </select>
                        )}
                      </div>

                      <div className="md:col-span-4">
                        <label className="block font-bold uppercase tracking-wide text-[#012499] text-[11px] mb-1">
                          Modal do Ativo
                        </label>
                        <select
                          value={draftModal}
                          onChange={(e) =>
                            handleModalTypeChange(
                              e.target.value as AssetChecklistModalType
                            )
                          }
                          className="w-full h-10 px-3 rounded-xl bg-white border border-slate-300 font-semibold text-[#012499]"
                        >
                          {ASSET_CHECKLIST_MODALS.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="md:col-span-3">
                        <button
                          type="button"
                          onClick={handleSelectNextPending}
                          className="w-full h-10 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-[#EEF4FC] hover:bg-[#DFEBFB] border border-[#CFE0F5] text-[#0231cc] font-bold transition-colors cursor-pointer"
                        >
                          <span>Próximo Pendente</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-bold text-[#012499] mb-1">
                          Mês de Referência
                        </label>
                        <select
                          value={draftMonth}
                          onChange={(e) =>
                            setDraftMonth(e.target.value as ComplianceMonth)
                          }
                          className="w-full h-9 px-3 rounded-lg bg-white border border-slate-300 font-semibold text-[#012499]"
                        >
                          {BLITZ_MONTHS.map((m) => (
                            <option key={m.month} value={m.month}>
                              {m.month}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block font-bold text-[#012499] mb-1">
                          Data da Inspeção
                        </label>
                        <input
                          type="text"
                          value={draftDate}
                          onChange={(e) => setDraftDate(e.target.value)}
                          className="w-full h-9 px-3 rounded-lg bg-white border border-slate-300 font-mono-tabular text-[#012499]"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-[#012499] mb-1">
                          Inspetor / Responsável
                        </label>
                        <input
                          type="text"
                          value={draftInspector}
                          onChange={(e) => setDraftInspector(e.target.value)}
                          className="w-full h-9 px-3 rounded-lg bg-white border border-slate-300 text-[#012499]"
                        />
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#F4F8FD] border border-blue-100 p-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-slate-600">
                        <span className="font-bold text-[#012499]">
                          {applicableItemsForDraftModal.length} itens aplicáveis
                        </span>{' '}
                        em {stageCategories.length} etapas para{' '}
                        <span className="font-bold text-[#0231cc]">{draftModal}</span>
                        .
                      </div>

                      <button
                        type="submit"
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0231cc] hover:bg-[#1445EB] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Iniciar Processo</span>
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            ) : (
              <div className="flex-1 flex flex-col">
                {/* Active Asset & Quick Controls Bar */}
                <div className="px-4 py-3 bg-[#F8FAFD] border-b border-slate-200 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-[#0231cc] text-white font-mono-tabular font-extrabold">
                        {draftPlate || 'ATIVO'}
                      </span>
                      <select
                        value={draftModal}
                        onChange={(e) =>
                          handleModalTypeChange(
                            e.target.value as AssetChecklistModalType
                          )
                        }
                        className="h-8 px-2.5 rounded-lg bg-white border border-slate-300 font-semibold text-[#012499]"
                      >
                        {ASSET_CHECKLIST_MODALS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                      <span className="text-slate-500 font-medium">
                        {draftMonth} · {draftDate} · {draftInspector}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowNokOnly((prev) => !prev)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                          showNokOnly
                            ? 'bg-rose-600 text-white'
                            : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                        }`}
                      >
                        <AlertTriangle className="w-3 h-3" />
                        <span>Só NOK ({modalLiveStats.nokCount})</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleMarkAllOk}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>
                          Marcar Tudo OK ({applicableItemsForDraftModal.length})
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setProcessStage('idle');
                          setEditingInspection(null);
                        }}
                        title="Voltar para Abertura do Processo"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Trocar Ativo</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Stage-by-Stage Guided Inspection (Left Stage Buttons + Right Active Items) */}
                <div className="flex-1 p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  <aside className="lg:col-span-4 rounded-xl bg-white border border-slate-200/90 shadow-[0_2px_8px_rgba(2,49,204,0.04)] overflow-hidden">
                    <div className="px-3.5 py-2.5 bg-[#012499] text-white flex items-center justify-between gap-2">
                      <span className="font-display text-xs font-bold uppercase tracking-wide">
                        Etapas do Checklist
                      </span>
                      <span className="font-mono-tabular text-[11px] font-bold text-blue-200">
                        {completedStagesCount}/{stageCategories.length}
                      </span>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {stageCategories.map((cat, idx) => {
                        const catItems = applicableItemsForDraftModal.filter(
                          (i) => i.category === cat
                        );
                        const nokCount = catItems.filter(
                          (i) => draftItems[i.id] === 'NOK'
                        ).length;
                        const isActive =
                          !showNokOnly && activeStageCategory === cat;
                        const isDone = Boolean(completedCategories[cat]);
                        const isFirstSuggested =
                          !activeStageCategory &&
                          !showNokOnly &&
                          !isDone &&
                          idx === 0;

                        return (
                          <div
                            key={cat}
                            className={`px-3.5 py-2.5 flex items-center justify-between gap-2.5 transition-colors ${
                              isActive
                                ? 'bg-[#EEF4FC] ring-1 ring-inset ring-[#2455F5]/40'
                                : isDone
                                  ? 'bg-emerald-50/40'
                                  : 'bg-white hover:bg-slate-50'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-extrabold text-[#012499] truncate">
                                {idx + 1}. {cat}
                              </div>
                              <div className="flex items-center gap-2 mt-0.5 text-[11px]">
                                <span className="font-mono-tabular text-slate-500 font-semibold">
                                  {catItems.length} itens
                                </span>
                                {nokCount > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold text-[10px]">
                                    {nokCount} NOK
                                  </span>
                                )}
                                {isDone && (
                                  <span className="inline-flex items-center gap-0.5 text-emerald-700 font-bold text-[10.5px]">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Concluída
                                  </span>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleStartStage(cat)}
                              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                                isActive
                                  ? 'bg-[#0231cc] text-white shadow-xs'
                                  : isDone
                                    ? 'bg-white border border-emerald-300 text-emerald-700 hover:bg-emerald-50'
                                    : isFirstSuggested
                                      ? 'bg-[#1445EB] hover:bg-[#0231cc] text-white shadow-xs'
                                      : 'bg-white border border-[#1445EB]/40 text-[#0231cc] hover:bg-blue-50'
                              }`}
                            >
                              <Play className="w-3 h-3 fill-current" />
                              <span>
                                {isActive
                                  ? 'Em check'
                                  : isDone
                                    ? 'Revisar'
                                    : 'Iniciar'}
                              </span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </aside>

                  <div className="lg:col-span-8 rounded-xl bg-white border border-slate-200/90 shadow-[0_2px_8px_rgba(2,49,204,0.04)] overflow-hidden">
                    {showNokOnly ? (
                      <div className="p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
                          <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-rose-700">
                            Itens Marcados como NOK ({modalLiveStats.nokCount})
                          </h3>
                          <button
                            type="button"
                            onClick={() => {
                              setShowNokOnly(false);
                              if (!activeStageCategory && stageCategories[0]) {
                                setActiveStageCategory(stageCategories[0]);
                              }
                            }}
                            className="text-xs font-bold text-[#1445EB] hover:underline cursor-pointer"
                          >
                            Voltar para etapas
                          </button>
                        </div>

                        {modalLiveStats.nokCount === 0 ? (
                          <div className="p-8 text-center border border-dashed border-emerald-200 rounded-xl bg-emerald-50/40">
                            <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-1.5" />
                            <p className="text-xs font-bold text-[#012499]">
                              Nenhum item com NOK neste checklist ({modalLiveStats.percentual}% OK).
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {applicableItemsForDraftModal
                              .filter((item) => draftItems[item.id] === 'NOK')
                              .map(renderChecklistItemCard)}
                          </div>
                        )}
                      </div>
                    ) : !activeStageCategory ? (
                      <div className="p-8 sm:p-10 text-center space-y-3">
                        <div className="w-12 h-12 rounded-2xl bg-[#EEF4FC] border border-[#CFE0F5] flex items-center justify-center mx-auto">
                          <Play className="w-5 h-5 text-[#1445EB] fill-current" />
                        </div>
                        <h3 className="font-display text-sm font-extrabold text-[#012499]">
                          {stageCategories[0]
                            ? `Primeiro passo: ${stageCategories[0]}`
                            : 'Iniciar Checklist Atualizado'}
                        </h3>
                        <p className="text-xs text-slate-500 max-w-md mx-auto">
                          Clique em &ldquo;Iniciar&rdquo; ao lado de cada etapa à esquerda para conferir lasers, luzes de segregação, câmera de ré, telemetria e bloqueios do ativo{' '}
                          <span className="font-mono-tabular font-bold text-[#012499]">
                            {draftPlate}
                          </span>
                          .
                        </p>
                        {stageCategories[0] && (
                          <button
                            type="button"
                            onClick={() => handleStartStage(stageCategories[0])}
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0231cc] hover:bg-[#1445EB] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span>Iniciar {stageCategories[0]}</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
                          <div>
                            <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                              Etapa em execução
                            </div>
                            <h3 className="font-display text-sm font-extrabold text-[#012499]">
                              {activeStageCategory}
                            </h3>
                          </div>
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${CATEGORY_COLORS[activeStageCategory]}`}
                          >
                            {activeCategoryItems.length} itens
                          </span>
                        </div>

                        <div className="space-y-2">
                          {activeCategoryItems.map(renderChecklistItemCard)}
                        </div>

                        <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-500 font-medium">
                            Etapa {stageCategories.indexOf(activeStageCategory) + 1}{' '}
                            de {stageCategories.length}
                          </span>

                          {nextCategoryInFlow ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleCompleteStageAndAdvance(activeStageCategory)
                              }
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0231cc] hover:bg-[#1445EB] text-white text-xs font-bold transition-colors cursor-pointer"
                            >
                              <span>
                                Concluir e Iniciar {nextCategoryInFlow}
                              </span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleSaveInspection()}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer"
                            >
                              <Save className="w-3.5 h-3.5" />
                              <span>Finalizar e Salvar Checklist</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* General Notes & Finalize Footer */}
                <div className="px-4 pb-4">
                  <div className="rounded-xl bg-white border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div className="flex-1">
                      <label className="block text-xs font-bold text-[#012499] mb-1">
                        Observações Gerais da Inspeção
                      </label>
                      <input
                        type="text"
                        value={draftGeneralNotes}
                        onChange={(e) => setDraftGeneralNotes(e.target.value)}
                        placeholder="Observações complementares sobre lasers, luzes, câmeras ou bloqueios..."
                        className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900"
                      />
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setProcessStage('idle');
                          setEditingInspection(null);
                          setActiveTab('inspections');
                        }}
                        className="h-9 px-4 rounded-xl border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveInspection()}
                        className="h-9 px-5 rounded-xl bg-[#0231cc] hover:bg-[#1445EB] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Finalizar e Salvar Checklist</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 1: Inspections */}
        {activeTab === 'inspections' &&
          (filteredInspections.length === 0 ? (
            <div className="p-10 text-center">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center mx-auto mb-3">
                <ClipboardCheck className="w-6 h-6 text-[#1445EB]" />
              </div>
              <p className="text-sm font-bold text-[#012499]">
                {inspections.length === 0
                  ? 'Nenhuma inspeção do Checklist Atualizado aplicada ainda.'
                  : 'Nenhuma inspeção encontrada para os filtros aplicados.'}
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                Inicie o processo por placa para verificar lasers, luzes de segregação, câmera de ré, telemetria e bloqueios ativos de cada veículo ou empilhadeira.
              </p>
              <div className="mt-4 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => openStartProcess()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0231cc] text-white text-xs font-bold hover:bg-[#1445EB] transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Iniciar Processo</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('catalog')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-50 border border-blue-200 text-[#0231cc] text-xs font-bold hover:bg-blue-100 transition-colors cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Ver {activeCatalogItems.length} Itens Atualizados</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[980px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="py-2.5 px-3">Placa / Ativo</th>
                    <th className="py-2.5 px-3">Modal</th>
                    <th className="py-2.5 px-3">Mês / Data</th>
                    <th className="py-2.5 px-3">Inspetor</th>
                    <th className="py-2.5 px-3">
                      Lasers · Luzes · Câmera de Ré · Telemetria
                    </th>
                    <th className="py-2.5 px-3">Resultado</th>
                    <th className="py-2.5 px-3 text-center">% OK</th>
                    <th className="py-2.5 px-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredInspections.map((ins) => {
                    const techBadges = getKeyTechnologyBadge(
                      ins,
                      KEY_TECH_GROUPS
                    );
                    return (
                      <tr
                        key={ins.id}
                        className="hover:bg-blue-50/35 transition-colors"
                      >
                        <td className="py-2.5 px-3 font-mono-tabular font-bold text-[#012499] whitespace-nowrap">
                          {ins.plate}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                          {ins.modal}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-semibold text-[#012499]">
                            {ins.month}
                          </div>
                          <div className="text-[11px] font-mono-tabular text-slate-500">
                            {ins.inspectionDate}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                          {ins.inspector}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap gap-1">
                            {techBadges.map((b) => (
                              <span
                                key={b.label}
                                className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10.5px] font-bold ${
                                  b.status === 'NOK'
                                    ? 'bg-rose-100 text-rose-800 border-rose-200'
                                    : b.status === 'OK'
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : 'bg-slate-100 text-slate-500 border-slate-200'
                                }`}
                              >
                                {b.label}: {b.status}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap font-mono-tabular">
                          <span className="text-emerald-700 font-bold">
                            {ins.okCount} OK
                          </span>
                          {' · '}
                          <span
                            className={`font-bold ${
                              ins.nokCount > 0
                                ? 'text-rose-600'
                                : 'text-slate-400'
                            }`}
                          >
                            {ins.nokCount} NOK
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-xs font-extrabold font-mono-tabular ${
                              ins.percentual === 100
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                : ins.percentual >= 80
                                  ? 'bg-amber-100 text-amber-900 border-amber-200'
                                  : 'bg-rose-100 text-rose-800 border-rose-200'
                            }`}
                          >
                            {ins.percentual}%
                          </span>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setDetailInspection(ins)}
                              title="Visualizar itens inspecionados"
                              className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-[#0231cc] hover:border-blue-300 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditInspection(ins)}
                              title="Editar inspeção"
                              className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-[#0231cc] hover:border-blue-300 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteInspection(ins)}
                              title="Excluir inspeção"
                              className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-rose-600 hover:border-rose-300 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}

        {/* Tab 2: Catalog of Updated Items */}
        {activeTab === 'catalog' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[960px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <th className="py-2.5 px-3">Cód.</th>
                  <th className="py-2.5 px-3">
                    Categoria de Tecnologia / Segurança
                  </th>
                  <th className="py-2.5 px-3">Item Atualizado do Ativo</th>
                  <th className="py-2.5 px-3">Modais Aplicáveis</th>
                  <th className="py-2.5 px-3">Criticidade</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Gerenciar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredCatalog.map((item) => (
                  <tr
                    key={item.id}
                    className={`hover:bg-blue-50/35 transition-colors align-top ${
                      item.active === false ? 'opacity-55 bg-slate-50/60' : ''
                    }`}
                  >
                    <td className="py-2.5 px-3 font-mono-tabular font-bold text-[#0231cc] whitespace-nowrap">
                      {item.code}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold ${CATEGORY_COLORS[item.category]}`}
                      >
                        {item.category}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 max-w-[330px]">
                      <div className="font-bold text-[#012499] flex items-center gap-1.5">
                        <span>{item.name}</span>
                        {item.isCustom && (
                          <span className="px-1.5 py-0.5 rounded bg-blue-100 text-[#0231cc] text-[10px] font-bold">
                            NOVO
                          </span>
                        )}
                      </div>
                      {item.description && (
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {item.description}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex flex-wrap gap-1 max-w-[240px]">
                        {item.modals.map((m) => (
                          <span
                            key={m}
                            className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10.5px] font-semibold"
                          >
                            {m}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold ${SEVERITY_BADGES[item.severity]}`}
                      >
                        {item.severity}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleToggleDefaultItemActive(item)}
                        className={`px-2 py-0.5 rounded-md border text-[11px] font-bold cursor-pointer ${
                          item.active !== false
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                        }`}
                      >
                        {item.active !== false ? 'Ativo' : 'Inativo'}
                      </button>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-right">
                      {item.isCustom ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openNewCustomItemModal(item)}
                            title="Editar item"
                            className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-[#0231cc] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (readOnly) {
                                onReadOnlyBlocked?.();
                                return;
                              }
                              onDeleteRecord(item.id);
                              showToast(`Item "${item.name}" removido.`);
                            }}
                            title="Excluir item"
                            className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          Padrão DPO
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 3: Fleet Coverage */}
        {activeTab === 'fleet' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[900px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <th className="py-2.5 px-3">Placa</th>
                  <th className="py-2.5 px-3">Modelo / Setor</th>
                  <th className="py-2.5 px-3">Modal Checklist</th>
                  <th className="py-2.5 px-3">Última Inspeção</th>
                  <th className="py-2.5 px-3">Lasers · Luzes · Câmera Ré</th>
                  <th className="py-2.5 px-3 text-center">Conformidade</th>
                  <th className="py-2.5 px-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredVehicles.map((v) => {
                  const modal = inferAssetChecklistModal(v);
                  const latest = latestInspectionByPlate.get(v.plate.toUpperCase());
                  const techBadges = latest
                    ? getKeyTechnologyBadge(latest, KEY_TECH_GROUPS)
                    : [];
                  return (
                    <tr
                      key={v.id}
                      className="hover:bg-blue-50/35 transition-colors"
                    >
                      <td className="py-2.5 px-3 font-mono-tabular font-bold text-[#012499] whitespace-nowrap">
                        {v.plate}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">
                          {v.manufacturerModel || v.model}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {v.category} · {v.sector}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                        {modal}
                      </td>
                      <td className="py-2.5 px-3 font-mono-tabular text-slate-600 whitespace-nowrap">
                        {latest ? latest.inspectionDate : 'Não inspecionado'}
                      </td>
                      <td className="py-2.5 px-3">
                        {latest ? (
                          <div className="flex flex-wrap gap-1">
                            {techBadges.map((b) => (
                              <span
                                key={b.label}
                                className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10.5px] font-bold ${
                                  b.status === 'NOK'
                                    ? 'bg-rose-100 text-rose-800 border-rose-200'
                                    : b.status === 'OK'
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : 'bg-slate-100 text-slate-500 border-slate-200'
                                }`}
                              >
                                {b.label}: {b.status}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-400">
                            Aguardando check
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        {latest ? (
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-xs font-extrabold font-mono-tabular ${
                              latest.percentual === 100
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                : latest.percentual >= 80
                                  ? 'bg-amber-100 text-amber-900 border-amber-200'
                                  : 'bg-rose-100 text-rose-800 border-rose-200'
                            }`}
                          >
                            {latest.percentual}%
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openStartProcess(v.plate)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0231cc] text-white text-xs font-bold hover:bg-[#1445EB] transition-colors cursor-pointer"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Iniciar</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Inspection Details Modal */}
      {detailInspection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4">
          <div className="w-full max-w-3xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
            <div className="px-5 py-3.5 bg-[#022BB0] text-white flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-blue-200">
                  {detailInspection.modal} · {detailInspection.inspectionDate}
                </div>
                <h3 className="font-display text-base font-bold">
                  Checklist {detailInspection.plate} —{' '}
                  {detailInspection.percentual}% Conformidade
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailInspection(null)}
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-2 text-xs">
              {catalogItems
                .filter((c) => detailInspection.items[c.id])
                .map((c) => {
                  const st = detailInspection.items[c.id];
                  const note = detailInspection.itemNotes?.[c.id];
                  return (
                    <div
                      key={c.id}
                      className={`p-2.5 rounded-xl border flex items-start justify-between gap-3 ${
                        st === 'NOK'
                          ? 'bg-rose-50 border-rose-200'
                          : 'bg-slate-50/70 border-slate-200'
                      }`}
                    >
                      <div>
                        <div className="font-bold text-[#012499]">
                          {c.code} · {c.name}
                        </div>
                        {note && (
                          <div className="text-[11px] text-rose-700 mt-0.5 font-medium">
                            Obs.: {note}
                          </div>
                        )}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold border shrink-0 ${
                          st === 'OK'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                            : st === 'NOK'
                              ? 'bg-rose-100 text-rose-800 border-rose-200'
                              : 'bg-slate-200 text-slate-600 border-slate-300'
                        }`}
                      >
                        {st === 'NA' ? 'N/A' : st}
                      </span>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* New / Edit Custom Item Modal */}
      {itemModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 bg-gradient-to-r from-[#022BB0] to-[#1445EB] text-white flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-blue-200">
                  1.3 · Item 5 — Catálogo Atualizado
                </div>
                <h3 className="font-display text-sm sm:text-base font-bold">
                  {editingCustomItem
                    ? 'Editar Item do Checklist'
                    : 'Adicionar Novo Item de Ativo'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomItem} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold text-[#012499] mb-1">
                  Nome do Novo Item *
                </label>
                <input
                  type="text"
                  required
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  placeholder="Ex.: Sensor de Proximidade Pedestre IA / Cortina Laser"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#012499] mb-1">
                    Categoria
                  </label>
                  <select
                    value={newItemCat}
                    onChange={(e) =>
                      setNewItemCat(e.target.value as AssetChecklistCategory)
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-semibold text-[#012499]"
                  >
                    {ASSET_CHECKLIST_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-[#012499] mb-1">
                    Criticidade
                  </label>
                  <select
                    value={newItemSeverity}
                    onChange={(e) =>
                      setNewItemSeverity(
                        e.target.value as UpdatedAssetChecklistItemDef['severity']
                      )
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-semibold text-[#012499]"
                  >
                    <option value="Bloqueio Imediato">Bloqueio Imediato</option>
                    <option value="Grave">Grave</option>
                    <option value="Leve/Médio">Leve/Médio</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#012499] mb-1">
                  Modais Aplicáveis *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {ASSET_CHECKLIST_MODALS.map((m) => {
                    const checked = newItemModals.includes(m);
                    return (
                      <label
                        key={m}
                        className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setNewItemModals((prev) =>
                              checked
                                ? prev.filter((x) => x !== m)
                                : [...prev, m]
                            )
                          }
                        />
                        <span className="font-medium text-slate-700">{m}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#012499] mb-1">
                  Critério de Inspeção
                </label>
                <textarea
                  rows={2}
                  value={newItemDesc}
                  onChange={(e) => setNewItemDesc(e.target.value)}
                  placeholder="Descreva o que deve ser validado e o critério de aprovação..."
                  className="w-full p-2.5 rounded-lg border border-slate-300 text-slate-900"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setItemModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#0231cc] text-white font-bold hover:bg-[#1445EB] cursor-pointer"
                >
                  Salvar Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
