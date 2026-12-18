import {
  InventarioCategoria,
  InventarioItemDraft,
  InventarioItemRecord,
  InventarioUnidade,
} from '../types/fleet';

export const INVENTARIO_STORAGE_KEY = 'pb_inventario_itens_v1';

export const INVENTARIO_CATEGORIAS: InventarioCategoria[] = [
  'Peças Mecânicas',
  'Pneus e Rodas',
  'Elétrica e Iluminação',
  'Lubrificantes e Fluidos',
  'Ferramentas',
  'EPI e Segurança',
  'Carroceria e Baú',
  'Outros',
];

export const INVENTARIO_UNIDADES: { value: InventarioUnidade; label: string }[] = [
  { value: 'un', label: 'Unidade (un)' },
  { value: 'cx', label: 'Caixa (cx)' },
  { value: 'kit', label: 'Kit (kit)' },
  { value: 'par', label: 'Par (par)' },
  { value: 'L', label: 'Litro (L)' },
  { value: 'kg', label: 'Quilo (kg)' },
  { value: 'm', label: 'Metro (m)' },
];

const VALID_CATEGORIAS = new Set<InventarioCategoria>(INVENTARIO_CATEGORIAS);
const VALID_UNIDADES = new Set<InventarioUnidade>(['un', 'cx', 'kit', 'par', 'L', 'kg', 'm']);

export function sanitizeInventarioRecord(raw: unknown): InventarioItemRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = String(obj.id ?? '').trim();
  if (!id) return null;

  const fotoDataUrl =
    typeof obj.fotoDataUrl === 'string' && obj.fotoDataUrl.trim().startsWith('data:image/')
      ? obj.fotoDataUrl.trim()
      : '';
  const quantidade = Math.max(0, Math.round(Number(obj.quantidade) || 0));
  const estoqueMinimo = Math.max(0, Math.round(Number(obj.estoqueMinimo) || 0));

  return {
    id,
    ownerId: typeof obj.ownerId === 'string' ? obj.ownerId : undefined,
    fotoDataUrl,
    fotoFileName:
      typeof obj.fotoFileName === 'string' && obj.fotoFileName.trim()
        ? obj.fotoFileName.trim()
        : 'item-inventario.jpg',
    descricao: String(obj.descricao ?? '').trim() || 'Item sem descrição',
    categoria: VALID_CATEGORIAS.has(obj.categoria as InventarioCategoria)
      ? (obj.categoria as InventarioCategoria)
      : 'Outros',
    codigo: String(obj.codigo ?? '').trim().toUpperCase(),
    localizacao: String(obj.localizacao ?? '').trim(),
    quantidade,
    unidade: VALID_UNIDADES.has(obj.unidade as InventarioUnidade)
      ? (obj.unidade as InventarioUnidade)
      : 'un',
    estoqueMinimo,
    observacoes: String(obj.observacoes ?? '').trim(),
    createdAtIso: String(obj.createdAtIso ?? new Date().toISOString()),
    updatedAtIso: String(obj.updatedAtIso ?? new Date().toISOString()),
  };
}

export function loadLocalInventario(): InventarioItemRecord[] {
  try {
    const raw = window.localStorage.getItem(INVENTARIO_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(sanitizeInventarioRecord)
      .filter((item): item is InventarioItemRecord => Boolean(item));
  } catch {
    return [];
  }
}

export function saveLocalInventario(items: InventarioItemRecord[]): void {
  try {
    window.localStorage.setItem(INVENTARIO_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function createInventarioItemRecord(
  draft: InventarioItemDraft
): InventarioItemRecord {
  const nowIso = new Date().toISOString();
  const id = `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    fotoDataUrl: draft.fotoDataUrl.trim(),
    fotoFileName: draft.fotoFileName.trim() || 'item-inventario.jpg',
    descricao: draft.descricao.trim() || 'Item sem descrição',
    categoria: VALID_CATEGORIAS.has(draft.categoria) ? draft.categoria : 'Outros',
    codigo: draft.codigo.trim().toUpperCase(),
    localizacao: draft.localizacao.trim(),
    quantidade: Math.max(0, Math.round(Number(draft.quantidade) || 0)),
    unidade: VALID_UNIDADES.has(draft.unidade) ? draft.unidade : 'un',
    estoqueMinimo: Math.max(0, Math.round(Number(draft.estoqueMinimo) || 0)),
    observacoes: draft.observacoes.trim(),
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
}
