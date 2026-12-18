import {
  ManutencaoFotoItem,
  ManutencaoSolicitacaoDraft,
  ManutencaoSolicitacaoPrioridade,
  ManutencaoSolicitacaoRecord,
  ManutencaoSolicitacaoStatus,
  ManutencaoSolicitacaoTipo,
} from '../types/fleet';

export const MANUTENCOES_STORAGE_KEY = 'pb_manutencoes_solicitacoes_v1';

export const MANUTENCAO_TIPOS: ManutencaoSolicitacaoTipo[] = [
  'Corretiva',
  'Preventiva',
  'Preditiva',
  'Elétrica',
  'Pneumática / Freios',
  'Pneus',
  'Baú / Carroceria',
  'Outros',
];

export const MANUTENCAO_PRIORIDADES: ManutencaoSolicitacaoPrioridade[] = [
  'Urgente',
  'Alta',
  'Normal',
];

const VALID_TIPOS = new Set<ManutencaoSolicitacaoTipo>(MANUTENCAO_TIPOS);
const VALID_PRIORIDADES = new Set<ManutencaoSolicitacaoPrioridade>(MANUTENCAO_PRIORIDADES);
const VALID_STATUS = new Set<ManutencaoSolicitacaoStatus>([
  'Pendente',
  'Em Execução',
  'Concluída',
]);

function sanitizeFotosList(rawFotos: unknown): ManutencaoFotoItem[] {
  if (!Array.isArray(rawFotos)) return [];
  const valid: ManutencaoFotoItem[] = [];
  for (const item of rawFotos) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const dataUrl = typeof obj.dataUrl === 'string' ? obj.dataUrl.trim() : '';
    if (!dataUrl.startsWith('data:image/')) continue;
    valid.push({
      id:
        typeof obj.id === 'string' && obj.id
          ? obj.id
          : `foto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      dataUrl,
      fileName:
        typeof obj.fileName === 'string' && obj.fileName.trim()
          ? obj.fileName.trim()
          : 'foto-manutencao.jpg',
      addedAtIso:
        typeof obj.addedAtIso === 'string' && obj.addedAtIso
          ? obj.addedAtIso
          : new Date().toISOString(),
    });
  }
  return valid;
}

export function loadLocalManutencoes(): ManutencaoSolicitacaoRecord[] {
  try {
    const raw = window.localStorage.getItem(MANUTENCOES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((rawItem): ManutencaoSolicitacaoRecord | null => {
        if (!rawItem || typeof rawItem !== 'object') return null;
        const item = rawItem as Record<string, unknown>;
        const fotos = sanitizeFotosList(item.fotos);
        return {
          id: String(item.id ?? ''),
          vehicleId: String(item.vehicleId ?? ''),
          plate: String(item.plate ?? '').toUpperCase(),
          fleetNumber: String(item.fleetNumber ?? ''),
          vehicleModel: String(item.vehicleModel ?? ''),
          vehicleCategory: String(item.vehicleCategory ?? ''),
          vehicleSector: String(item.vehicleSector ?? ''),
          titulo: String(item.titulo ?? 'Manutenção solicitada'),
          descricao: String(item.descricao ?? ''),
          tipo: VALID_TIPOS.has(item.tipo as ManutencaoSolicitacaoTipo)
            ? (item.tipo as ManutencaoSolicitacaoTipo)
            : 'Corretiva',
          prioridade: VALID_PRIORIDADES.has(item.prioridade as ManutencaoSolicitacaoPrioridade)
            ? (item.prioridade as ManutencaoSolicitacaoPrioridade)
            : 'Normal',
          dataPrevista:
            typeof item.dataPrevista === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.dataPrevista)
              ? item.dataPrevista
              : '',
          responsavel: String(item.responsavel ?? ''),
          fotos,
          status: VALID_STATUS.has(item.status as ManutencaoSolicitacaoStatus)
            ? (item.status as ManutencaoSolicitacaoStatus)
            : 'Pendente',
          createdAtIso: String(item.createdAtIso ?? new Date().toISOString()),
          updatedAtIso: String(item.updatedAtIso ?? new Date().toISOString()),
          completedAtIso:
            typeof item.completedAtIso === 'string' ? item.completedAtIso : undefined,
        };
      })
      .filter((r): r is ManutencaoSolicitacaoRecord => Boolean(r && r.id));
  } catch {
    return [];
  }
}

export function saveLocalManutencoes(list: ManutencaoSolicitacaoRecord[]): void {
  try {
    window.localStorage.setItem(MANUTENCOES_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

export function createManutencaoRecord(
  draft: ManutencaoSolicitacaoDraft
): ManutencaoSolicitacaoRecord {
  const nowIso = new Date().toISOString();
  const id = `mnt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    vehicleId: draft.vehicleId,
    plate: draft.plate.trim().toUpperCase(),
    fleetNumber: draft.fleetNumber.trim(),
    vehicleModel: draft.vehicleModel.trim(),
    vehicleCategory: draft.vehicleCategory.trim(),
    vehicleSector: draft.vehicleSector.trim(),
    titulo: draft.titulo.trim() || 'Manutenção solicitada',
    descricao: draft.descricao.trim(),
    tipo: VALID_TIPOS.has(draft.tipo) ? draft.tipo : 'Corretiva',
    prioridade: VALID_PRIORIDADES.has(draft.prioridade) ? draft.prioridade : 'Normal',
    dataPrevista: /^\d{4}-\d{2}-\d{2}$/.test(draft.dataPrevista.trim())
      ? draft.dataPrevista.trim()
      : '',
    responsavel: draft.responsavel.trim(),
    fotos: sanitizeFotosList(draft.fotos),
    status: VALID_STATUS.has(draft.status) ? draft.status : 'Pendente',
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
    completedAtIso: draft.status === 'Concluída' ? nowIso : undefined,
  };
}

function compressDataUrlToPhotoItem(
  rawDataUrl: string,
  fileName: string
): Promise<ManutencaoFotoItem> {
  return new Promise((resolve, reject) => {
    if (!rawDataUrl.startsWith('data:image/')) {
      reject(new Error('Formato de imagem inválido.'));
      return;
    }

    const img = new Image();
    img.onerror = () => {
      reject(new Error('Formato de imagem não suportado pelo navegador.'));
    };
    img.onload = () => {
      const maxDim = 960;
      const largest = Math.max(img.width, img.height);
      const scale = largest > maxDim ? maxDim / largest : 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({
          id: `foto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          dataUrl: rawDataUrl,
          fileName,
          addedAtIso: new Date().toISOString(),
        });
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      let compressed = canvas.toDataURL('image/jpeg', 0.8);
      for (const q of [0.68, 0.54, 0.4]) {
        if (compressed.length <= 260000) break;
        compressed = canvas.toDataURL('image/jpeg', q);
      }
      resolve({
        id: `foto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        dataUrl: compressed,
        fileName,
        addedAtIso: new Date().toISOString(),
      });
    };
    img.src = rawDataUrl;
  });
}

export function compressMaintenancePhotoFile(
  file: File,
  fallbackName = 'foto-colada.jpg'
): Promise<ManutencaoFotoItem> {
  return new Promise((resolve, reject) => {
    if (file.type && !file.type.startsWith('image/')) {
      reject(new Error('Selecione ou cole uma imagem válida (JPG, PNG ou WEBP).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      reject(new Error('Não foi possível ler a imagem selecionada ou colada.'));
    };
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Imagem vazia.'));
        return;
      }
      const resolvedName =
        file.name && file.name !== 'image.png'
          ? file.name
          : `foto-colada-${new Date().toLocaleTimeString('pt-BR').replace(/:/g, '-')}.jpg`;

      compressDataUrlToPhotoItem(result, resolvedName || fallbackName)
        .then(resolve)
        .catch(reject);
    };
    reader.readAsDataURL(file);
  });
}

export function compressMaintenancePhotoBlob(
  blob: Blob,
  fileName = 'foto-colada.jpg'
): Promise<ManutencaoFotoItem> {
  const file = new File([blob], fileName, {
    type: blob.type || 'image/png',
  });
  return compressMaintenancePhotoFile(file, fileName);
}

export function compressMaintenancePhotoDataUrl(
  dataUrl: string,
  fileName = 'foto-colada.jpg'
): Promise<ManutencaoFotoItem> {
  return compressDataUrlToPhotoItem(dataUrl, fileName);
}

export function extractImagesFromClipboardData(clipboardData: DataTransfer | null): {
  files: File[];
  dataUrls: string[];
} {
  const files: File[] = [];
  const dataUrls: string[] = [];
  if (!clipboardData) return { files, dataUrls };

  if (clipboardData.items && clipboardData.items.length > 0) {
    for (let i = 0; i < clipboardData.items.length; i += 1) {
      const item = clipboardData.items[i];
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
  }

  if (files.length === 0 && clipboardData.files && clipboardData.files.length > 0) {
    for (let i = 0; i < clipboardData.files.length; i += 1) {
      const file = clipboardData.files[i];
      if (!file.type || file.type.startsWith('image/')) {
        files.push(file);
      }
    }
  }

  if (files.length === 0) {
    const html = clipboardData.getData('text/html');
    if (html) {
      const match = /src=["'](data:image\/[^"']+)["']/i.exec(html);
      if (match?.[1]) {
        dataUrls.push(match[1]);
      }
    }
  }

  if (files.length === 0 && dataUrls.length === 0) {
    const plain = clipboardData.getData('text/plain')?.trim();
    if (plain && plain.startsWith('data:image/')) {
      dataUrls.push(plain);
    }
  }

  return { files, dataUrls };
}
