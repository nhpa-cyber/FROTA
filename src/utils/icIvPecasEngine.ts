import * as XLSX from 'xlsx';
import {
  IC_IV_COTACOES_SEED,
  IC_IV_SEED_ROWS,
  IcIvPartRow,
  IcIvQuote,
  IcIvQuoteSupplier,
} from '../data/icIvPecasSeed';

export type IcIvClassification = 'PRODUTO' | 'SERVIÇO' | 'ENCARGO/TAXA' | 'INDEFINIDO';
export type IcIvConfidence = 'alta' | 'media' | 'baixa';

export interface IcIvLogEntry {
  ts: string;
  msg: string;
}

export interface IcIvState {
  version: number;
  rows: IcIvPartRow[];
  cotacoes: IcIvQuote[];
  overrides: Record<string, IcIvClassification>;
  logs: IcIvLogEntry[];
}

export interface IcIvSupplierStats {
  fornecedor: string;
  ocorrencias: number;
  preco_medio: number;
  preco_mediana: number;
  preco_min: number;
  preco_max: number;
  desvio_padrao: number;
  preco_recente: number;
  ultima_data: string;
  confianca: IcIvConfidence;
}

export interface IcIvAggregatedProduct {
  descricao_norm: string;
  descricao: string;
  qtd_fornecedores_historico: number;
  melhor_fornecedor_historico: string | null;
  melhor_preco_mediano: number | null;
  confianca_melhor_fornecedor: IcIvConfidence | null;
  total_ocorrencias: number;
  valor_total_gasto_historico: number;
  alerta_fornecedor_unico: boolean;
  fornecedores: IcIvSupplierStats[];
}

export interface IcIvImportSummary {
  error?: string;
  novosProduto?: number;
  novosServico?: number;
  novosEncargo?: number;
  novosIndefinido?: number;
  duplicadas?: number;
  semValor?: number;
  novosIndefinidoDescs?: string[];
}

export const IC_IV_STORAGE_KEY = 'frotacerto_ic_iv_v1';

export function stripAccents(s: unknown): string {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function normDesc(s: unknown): string {
  return stripAccents(s).toUpperCase().trim().replace(/\s+/g, ' ');
}

const TAX_EXACT = new Set(['ICMS', 'VALOR DO FRETE', 'VALOR DO IPI', 'PEDAGIO']);

const SERVICE_PATTERNS: RegExp[] = [
  /^SERVICO/,
  /^SERVICOS/,
  /MAO DE OBRA/,
  /^M\. OBRA/,
  /^M OBRA/,
  /^REVISAO/,
  /^MANUTENCAO/,
  /^REPARO/,
  /^CONSERTO/,
  /^CONSERTOS/,
  /^INSTALACAO/,
  /^SUBSTITUI/,
  /^REMOVER\/INSTALAR/,
  /^DIAGNOSTICO/,
  /^CALIBRAGEM/,
  /^ALINHAMENTO/,
  /^BALANCEAMENTO/,
  /^LAVAGEM/,
  /^LIMPEZA/,
  /^VULCANIZACAO/,
  /^RECAPAGEM/,
  /^RODIZIO/,
  /^MONTAGEM/,
  /^DESATOLAR/,
  /^ALUGUEL/,
  /^DESLOCAMENTO/,
  /^SOCORRO/,
  /^REBOQUE/,
  /^REGULAGEM/,
  /^REGULAR /,
  /^AFERICAO/,
  /^PARAMETRIZACAO/,
  /TESTE DE SCANNER/,
  /OXI-SANITIZACAO/,
  /HIGIENIZACAO/,
  /^SOLDA/,
  /^SOLDAS/,
  /^PINTURA/,
  /FUNILARIA/,
  /^CHAVEIRO/,
  /EMBUCHAMENTO/,
  /DESEMPENAR/,
  /DESEMPENAMENTO/,
  /^TROCA D/,
  /^TROCA /,
  /^VERIFICAR/,
  /^VERIFICACAO/,
  /MARCACAO DE PNEUS/,
  /MILIMETRAGEM DE PNEUS/,
  /^RECUPERACAO/,
  /^REAPERTO/,
  /REVISAO ELETRICA/,
  /^DESCARREGO/,
  /^PLANO DE MANUTENCAO/,
  /CARGA NA BATERIA/,
  /^CONFECCAO/,
];

const PRODUCT_PATTERNS: RegExp[] = [
  /^FILTRO/,
  /FILTR/,
  /^OLEO/,
  /^BATERIA/,
  /^PASTILHA/,
  /^LONA/,
  /^DISCO/,
  /^TAMBOR/,
  /MANGUEIRA/,
  /^CORREIA/,
  /^JUNTA/,
  /RETENTOR/,
  /ROLAMENTO/,
  /^VELA/,
  /^ANEL/,
  /^ARRUELA/,
  /^PARAFUSO/,
  /^PARAF\./,
  /^PORCA/,
  /^REBITE/,
  /^MOLA/,
  /^COXIM/,
  /^BUCHA/,
  /^CUBO/,
  /^CRUZETA/,
  /^CATRACA/,
  /^LAMPADA/,
  /LANTERNA/,
  /^FAROL/,
  /FUSIVEL/,
  /^CHICOTE/,
  /^SENSOR/,
  /AMORTECEDOR/,
  /^RADIADOR/,
  /RESERVATORIO/,
  /^CILINDRO/,
  /VALVULA/,
  /^PNEU/,
  /CAMARA DE AR/,
  /^GRAXA/,
  /^FLUIDO/,
  /^ADITIVO/,
  /^TINTA/,
  /SILICONE/,
  /^COLA/,
  /^FITA/,
  /ABRACADEIRA/,
  /BRACADEIRA/,
  /^CHAPA/,
  /TIRANTE/,
  /FEIXE DE MOLA/,
  /^KIT /,
  /^TERMINAL/,
  /^CONECTOR/,
  /INTERRUPTOR/,
  /^CHAVE /,
  /^SOQUETE/,
  /^BROCA/,
  /^AGUA/,
  /^ARLA/,
  /DOSADOR/,
  /^ATUADOR/,
  /^ROLDANA/,
  /^CAIXA DE DIRECAO/,
  /^COMUTADOR/,
  /^DIAFRAGMA/,
  /^BOMBA/,
  /BORRACHA/,
  /^BUJAO/,
  /^BUZINA/,
  /CABO AC/,
  /^CADEADO/,
  /^CAME /,
  /^CAPA DE CRAVAR/,
  /^CARTAO/,
  /^CATALISADOR/,
  /^CJ /,
  /^CONTRAPINO/,
  /^CORDA/,
  /CORRENTE COMANDO/,
  /^CUICA/,
  /^DEFLETOR/,
  /DESCARBONIZANTE/,
  /DESENGRAXANTE/,
  /DESENGRIPANTE/,
  /^DIRECAO HIDRAULICA/,
  /DISCO DE EMBREAGEM/,
  /^DISPLAY/,
  /^DOBRADICA/,
  /^EIXO GUIA/,
  /^ENFORCA GATO/,
  /ESPAGUETE CORRUGADO/,
  /^ESPELHO/,
  /^ESTOPA/,
  /^ESTRIBO/,
  /FAIXA REFLETIVA/,
  /^GARFO/,
  /^GRAMPO/,
  /^GUARNICAO/,
  /^INDUZIDO/,
  /^INTERFACE/,
  /^JOGO/,
  /^LIGA PARA LONA/,
  /^LIMPA/,
  /^LIXA/,
  /^LUVA/,
  /MANIVELA/,
  /MAQ VIDRO/,
  /^MACANETA/,
  /MEMBRANA/,
  /^NIPLE/,
  /^PALHETA/,
  /^PARABARRO/,
  /^PARALAMA/,
  /^PATIM/,
  /^PILHA/,
  /^PINO/,
  /^PISTO/,
  /^PISTOLA/,
  /^PITO/,
  /^POLIA/,
  /^PONTEIRA/,
  /^PORTA LUVAS/,
  /^PRESILHA/,
  /^PROTETOR/,
  /^RABICHO/,
  /^REGULADOR ELETRONICO/,
  /^RELE/,
  /^RETROVISOR/,
  /^ROBERMAXX/,
  /^SIRENE/,
  /^SOLDAS EM/,
  /^SUPORTE/,
  /^SYSTEM AGENT/,
  /^TAMPA/,
  /^TBI$/,
  /^TEKBOND/,
  /^THOTTLER/,
  /^VEDA/,
  /^VEDADOR/,
  /^VIDRO/,
  /^CUBO DE RODA/,
  /^EIXO/,
  /^ADESIVO/,
  /^AROMATIZANTE/,
  /^ARROXO/,
  /^AR LISA/,
  /^ARANHA/,
  /^BARRA DE TRAVAMENTO/,
  /^TRAVA DIRECAO/,
  /^SUPER OLEO/,
  /^GT OIL/,
  /^IPIRANGA/,
  /^ADVANCE/,
  /^ENGINE OIL/,
  /^RIMULA/,
  /^VARETA/,
  /^TUBO ENCHIMENTO/,
  /^WHITE LUB/,
  /^FIO /,
  /^APARABARRO/,
  /^CHAPINHA APARABARRO/,
  /^CINTO DE SEGURANCA/,
  /^CONES DE SINALIZACAO/,
  /^CONJUNTO LUBRIFICANT/,
  /^ORINGS/,
  /^PECAS DO SIDER/,
  /^TRAPO DE LIMPEZA/,
  /^LENTE/,
];

const CLASSIFY_OVERRIDES_BASE: Record<string, IcIvClassification> = {
  '1 EXT FILTRO DE COMBUSTIVEL': 'PRODUTO',
  'KIT REVISAO': 'PRODUTO',
  'FIXADOR ROLETE': 'PRODUTO',
  'LCI LIMPEZA DE INJECAO': 'SERVIÇO',
  'LUBRIFICACAO DO VEICULO': 'SERVIÇO',
};

export function classifyItem(
  descNorm: string,
  overrides?: Record<string, IcIvClassification>
): IcIvClassification {
  if (overrides && overrides[descNorm]) return overrides[descNorm];
  if (CLASSIFY_OVERRIDES_BASE[descNorm]) return CLASSIFY_OVERRIDES_BASE[descNorm];
  if (TAX_EXACT.has(descNorm)) return 'ENCARGO/TAXA';
  for (const p of SERVICE_PATTERNS) {
    if (p.test(descNorm)) return 'SERVIÇO';
  }
  for (const p of PRODUCT_PATTERNS) {
    if (p.test(descNorm)) return 'PRODUTO';
  }
  return 'INDEFINIDO';
}

const FORNECEDOR_ALIASES: Record<string, string> = {
  'VIA DIESEL DISTRIBUIDORA DE VEICULOS MOTORES E PECAS LTDA': 'VIA DIESEL',
  'GOTEMBURGO VEICULOS LTDA': 'GOTEMBURGO VEICULOS LTDA',
  'STA CAMINHOES VEICULOS E SERVICOS LTDA': 'STA CAMINHOES',
  'STA CAMINHOES': 'STA CAMINHOES',
};

export function normFornecedor(raw: unknown): string {
  let key = stripAccents(raw ?? 'NAO INFORMADO')
    .toUpperCase()
    .trim()
    .replace(/\s+/g, ' ');
  if (key === '') key = 'NAO INFORMADO';
  return FORNECEDOR_ALIASES[key] || key;
}

export function buildDefaultIcIvState(): IcIvState {
  const nowIso = new Date().toISOString();
  return {
    version: 1,
    rows: IC_IV_SEED_ROWS.map((r) => ({ ...r })),
    cotacoes: IC_IV_COTACOES_SEED.map((c) => ({
      ...c,
      fornecedores: c.fornecedores.map((f) => ({ ...f })),
    })),
    overrides: {},
    logs: [
      {
        ts: nowIso,
        msg: `Base GESTRAN atualizada (acumulado jan–jul/2026) — ${IC_IV_SEED_ROWS.length} lançamentos de peças carregados.`,
      },
      {
        ts: nowIso,
        msg: `${IC_IV_COTACOES_SEED.length} cotações históricas reconstruídas a partir das compras efetivadas.`,
      },
    ],
  };
}

export function appendLog(logs: IcIvLogEntry[], msg: string): IcIvLogEntry[] {
  return [{ ts: new Date().toISOString(), msg }, ...logs].slice(0, 50);
}

function median(arr: number[]): number {
  const s = [...arr].sort((a, b) => a - b);
  const n = s.length;
  if (n === 0) return 0;
  const mid = Math.floor(n / 2);
  return n % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function stddev(arr: number[]): number {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  return Math.sqrt(arr.reduce((a, b) => a + (b - m) * (b - m), 0) / (arr.length - 1));
}

function calcConfianca(n: number): IcIvConfidence {
  if (n >= 6) return 'alta';
  if (n >= 3) return 'media';
  return 'baixa';
}

export function computeIcIvAggregates(
  rows: IcIvPartRow[],
  overrides: Record<string, IcIvClassification>
): IcIvAggregatedProduct[] {
  const byDesc = new Map<
    string,
    {
      descricao: string;
      byForn: Map<string, IcIvPartRow[]>;
      totalValor: number;
    }
  >();

  for (const r of rows) {
    if (!(r.valor_unitario > 0)) continue;
    const dn = r.descricao_norm || normDesc(r.descricao);
    if (classifyItem(dn, overrides) !== 'PRODUTO') continue;

    let entry = byDesc.get(dn);
    if (!entry) {
      entry = { descricao: r.descricao, byForn: new Map(), totalValor: 0 };
      byDesc.set(dn, entry);
    }
    entry.totalValor += r.valor_total || r.valor_unitario * (r.quantidade || 1) || 0;
    const forn = r.fornecedor || normFornecedor(r.fornecedor_raw);
    const list = entry.byForn.get(forn) ?? [];
    list.push(r);
    entry.byForn.set(forn, list);
  }

  const produtos: IcIvAggregatedProduct[] = [];
  for (const [dn, entry] of byDesc.entries()) {
    const fornecedores: IcIvSupplierStats[] = [];
    for (const [forn, fRows] of entry.byForn.entries()) {
      const precos = fRows.map((x) => x.valor_unitario);
      const datas = fRows.map((x) => x.data).sort();
      const sortedByDate = [...fRows].sort((a, b) => (a.data < b.data ? -1 : 1));
      fornecedores.push({
        fornecedor: forn,
        ocorrencias: precos.length,
        preco_medio: mean(precos),
        preco_mediana: median(precos),
        preco_min: Math.min(...precos),
        preco_max: Math.max(...precos),
        desvio_padrao: stddev(precos),
        preco_recente: sortedByDate[sortedByDate.length - 1].valor_unitario,
        ultima_data: datas[datas.length - 1] || '',
        confianca: calcConfianca(precos.length),
      });
    }

    fornecedores.sort((a, b) => a.preco_mediana - b.preco_mediana);
    const validos = fornecedores.filter((f) => f.fornecedor !== 'NAO INFORMADO');
    const best = validos[0] ?? null;

    produtos.push({
      descricao_norm: dn,
      descricao: entry.descricao,
      qtd_fornecedores_historico: validos.length,
      melhor_fornecedor_historico: best ? best.fornecedor : null,
      melhor_preco_mediano: best ? best.preco_mediana : null,
      confianca_melhor_fornecedor: best ? best.confianca : null,
      total_ocorrencias: fornecedores.reduce((acc, f) => acc + f.ocorrencias, 0),
      valor_total_gasto_historico: entry.totalValor,
      alerta_fornecedor_unico: validos.length < 2,
      fornecedores,
    });
  }

  return produtos;
}

export function getIndefinidos(
  rows: IcIvPartRow[],
  overrides: Record<string, IcIvClassification>
): Array<[string, string]> {
  const seen = new Map<string, string>();
  for (const r of rows) {
    const dn = r.descricao_norm || normDesc(r.descricao);
    const tipo = classifyItem(dn, overrides);
    if (tipo === 'INDEFINIDO' && !seen.has(dn)) {
      seen.set(dn, r.descricao);
    }
  }
  return Array.from(seen.entries());
}

export function fmtMoney(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return '—';
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function fmtDate(d: string | null | undefined): string {
  if (!d) return '—';
  const parts = d.split('-');
  if (parts.length !== 3) return d;
  const [y, m, dd] = parts;
  return `${dd}/${m}/${y}`;
}

export function rowKey(r: IcIvPartRow): string {
  return [
    r.numero_os,
    r.id_linha,
    r.descricao_norm,
    normFornecedor(r.fornecedor_raw || r.fornecedor),
    r.data,
    r.valor_unitario,
  ].join('|');
}

const REQUIRED_GESTRAN_COLS = [
  'Produto/Serviço',
  'Valor Total',
  'Valor Unitário',
  'Fornecedor',
  'Quantidade',
  'Emissão Despesa',
  'Número da OS',
  'Número Serviço',
  'Unidade de Negócio',
  'Número Doc. Despesa',
  'Placa',
];

export function importGestranArrayBuffer(
  buffer: ArrayBuffer,
  currentState: IcIvState
): { nextState?: IcIvState; summary: IcIvImportSummary } {
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(new Uint8Array(buffer), { type: 'array', cellDates: true });
  } catch (err) {
    return {
      summary: {
        error:
          'Não consegui ler este arquivo. Confirme que é um .xlsx válido exportado do GESTRAN. Detalhe: ' +
          (err instanceof Error ? err.message : String(err)),
      },
    };
  }

  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    return { summary: { error: 'A planilha não possui nenhuma aba válida.' } };
  }

  const ws = wb.Sheets[sheetName];
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    raw: true,
    defval: null,
  });

  // GESTRAN padrão traz o cabeçalho na 2ª linha (índice 1); faz fallback se estiver nas primeiras 5 linhas
  let headerIdx = 1;
  if (
    !aoa[headerIdx] ||
    !aoa[headerIdx].some((cell) => String(cell ?? '').trim() === 'Produto/Serviço')
  ) {
    const foundIdx = aoa
      .slice(0, 6)
      .findIndex(
        (row) => Array.isArray(row) && row.some((c) => String(c ?? '').trim() === 'Produto/Serviço')
      );
    if (foundIdx !== -1) {
      headerIdx = foundIdx;
    }
  }

  const header = aoa[headerIdx];
  if (!Array.isArray(header)) {
    return {
      summary: {
        error:
          'Não encontrei a linha de cabeçalho esperada (2ª linha da planilha). Verifique se é uma exportação padrão do GESTRAN.',
      },
    };
  }

  const normalizedHeader = header.map((h) => String(h ?? '').trim());
  const idx = (name: string) => normalizedHeader.indexOf(name);
  const faltando = REQUIRED_GESTRAN_COLS.filter((c) => idx(c) === -1);
  if (faltando.length > 0) {
    return {
      summary: {
        error: `Esta planilha não tem o mesmo layout do GESTRAN esperado. Colunas não encontradas: ${faltando.join(', ')}. A importação foi cancelada para não corromper a base — nada foi alterado.`,
      },
    };
  }

  const iValorTotal = idx('Valor Total');
  const iValorUnit = idx('Valor Unitário');
  const iDesc = idx('Produto/Serviço');
  const iFornecedor = idx('Fornecedor');
  const iQtd = idx('Quantidade');
  const iPlaca = idx('Placa');
  const iData = idx('Emissão Despesa');
  const iOS = idx('Número da OS');
  const iNumServico = idx('Número Serviço');
  const iUnidade = idx('Unidade de Negócio');
  const iDoc = idx('Número Doc. Despesa');

  let novosProduto = 0;
  let novosServico = 0;
  let novosEncargo = 0;
  let novosIndefinido = 0;
  let duplicadas = 0;
  let semValor = 0;

  const existingKeys = new Set(currentState.rows.map(rowKey));
  const novosIndefinidoDescs = new Set<string>();
  const addedRows: IcIvPartRow[] = [];

  for (let i = headerIdx + 1; i < aoa.length; i++) {
    const row = aoa[i];
    if (!Array.isArray(row)) continue;

    const valorTotal = parseFloat(String(row[iValorTotal] ?? '')) || 0;
    if (!valorTotal) {
      semValor++;
      continue;
    }

    const descRaw = String(row[iDesc] ?? '').trim();
    const dn = normDesc(descRaw);
    if (!dn || dn === 'NAN') continue;

    const tipo = classifyItem(dn, currentState.overrides);
    if (tipo === 'SERVIÇO') {
      novosServico++;
      continue;
    }
    if (tipo === 'ENCARGO/TAXA') {
      novosEncargo++;
      continue;
    }

    const rawDate = row[iData];
    let dataStr = '';
    if (rawDate instanceof Date && !Number.isNaN(rawDate.getTime())) {
      dataStr = rawDate.toISOString().slice(0, 10);
    } else if (typeof rawDate === 'number') {
      const parsed = XLSX.SSF.parse_date_code(rawDate);
      dataStr = parsed
        ? `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`
        : '';
    } else if (typeof rawDate === 'string') {
      dataStr = rawDate.length > 10 ? rawDate.slice(0, 10) : rawDate;
    }

    const fornRaw = String(row[iFornecedor] ?? '').trim() || 'NAO INFORMADO';
    const rec: IcIvPartRow = {
      id_linha: row[iNumServico] != null ? String(row[iNumServico]) : `imp-${Date.now()}-${i}`,
      data: dataStr,
      placa: String(row[iPlaca] ?? '').trim(),
      fornecedor: normFornecedor(fornRaw),
      fornecedor_raw: fornRaw,
      descricao: descRaw,
      descricao_norm: dn,
      quantidade: parseFloat(String(row[iQtd] ?? '')) || 0,
      valor_unitario: parseFloat(String(row[iValorUnit] ?? '')) || 0,
      valor_total: valorTotal,
      unidade_negocio: String(row[iUnidade] ?? '').trim(),
      numero_os: row[iOS] != null ? String(row[iOS]) : '',
      doc_despesa: row[iDoc] != null ? String(row[iDoc]) : '',
    };

    if (!(rec.valor_unitario > 0)) continue;

    const key = rowKey(rec);
    if (existingKeys.has(key)) {
      duplicadas++;
      continue;
    }
    existingKeys.add(key);

    if (tipo === 'INDEFINIDO') {
      novosIndefinido++;
      novosIndefinidoDescs.add(dn);
    }
    addedRows.push(rec);
    novosProduto++;
  }

  const nextState: IcIvState = {
    ...currentState,
    rows: [...currentState.rows, ...addedRows],
    logs: appendLog(
      currentState.logs,
      `Importação GESTRAN: +${novosProduto} peça(s) nova(s), ${duplicadas} já existente(s) ignorada(s), ${novosServico} serviço(s) e ${novosEncargo} encargo(s) descartados, ${novosIndefinido} item(ns) para revisão manual.`
    ),
  };

  return {
    nextState,
    summary: {
      novosProduto,
      novosServico,
      novosEncargo,
      novosIndefinido,
      duplicadas,
      semValor,
      novosIndefinidoDescs: Array.from(novosIndefinidoDescs),
    },
  };
}

export function isValidIcIvBackup(data: unknown): string | null {
  if (!data || typeof data !== 'object') return 'arquivo não é um JSON válido';
  const obj = data as Partial<IcIvState>;
  if (!Array.isArray(obj.rows)) return "campo 'rows' ausente ou inválido";
  if (!Array.isArray(obj.cotacoes)) return "campo 'cotacoes' ausente ou inválido";
  if (typeof obj.overrides !== 'object' || obj.overrides === null) {
    return "campo 'overrides' ausente ou inválido";
  }
  const bad = obj.rows.find(
    (r) => !r || typeof r.descricao !== 'string' || typeof r.valor_unitario !== 'number'
  );
  if (bad) return "há linhas em 'rows' sem descrição/preço válidos";
  return null;
}

export function parseIcIvStateSafe(raw: string | null | undefined): IcIvState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (isValidIcIvBackup(parsed) !== null) return null;
    const st = parsed as IcIvState;
    return {
      version: typeof st.version === 'number' ? st.version : 1,
      rows: st.rows,
      cotacoes: st.cotacoes,
      overrides: st.overrides ?? {},
      logs: Array.isArray(st.logs) ? st.logs : [],
    };
  } catch {
    return null;
  }
}

export interface IcIvDraftSupplierRow {
  uid: string;
  fornecedor: string;
  preco: string;
  qtd: string;
  frete: string;
  prazo: string;
  pagamento: string;
}

export function createEmptySupplierRow(uid: string): IcIvDraftSupplierRow {
  return {
    uid,
    fornecedor: '',
    preco: '',
    qtd: '1',
    frete: '0',
    prazo: '',
    pagamento: '',
  };
}

export function calcDraftSupplierTotal(row: IcIvDraftSupplierRow): number {
  const preco = parseFloat(row.preco) || 0;
  const qtd = parseFloat(row.qtd) || 0;
  const frete = parseFloat(row.frete) || 0;
  return preco * qtd + frete;
}

export function buildQuoteFromDraft(params: {
  desc: string;
  placa: string;
  justificativa: string;
  draftRows: IcIvDraftSupplierRow[];
}):
  | { error: string; focusJustificativa?: boolean }
  | { quote: IcIvQuote; addedRows: IcIvPartRow[]; vencedor: IcIvQuoteSupplier } {
  const desc = params.desc.trim();
  const placa = params.placa.trim().toUpperCase();
  const justificativa = params.justificativa.trim();

  if (!desc) {
    return { error: 'Informe a peça cotada.' };
  }

  const valid = params.draftRows
    .map((r) => ({
      fornecedor: r.fornecedor.trim(),
      preco: parseFloat(r.preco) || 0,
      qtd: parseFloat(r.qtd) || 0,
      frete: parseFloat(r.frete) || 0,
      prazo: r.prazo.trim(),
      pagamento: r.pagamento.trim(),
    }))
    .filter((r) => r.fornecedor && r.preco > 0);

  if (valid.length < 2) {
    return { error: 'Cadastre ao menos 2 fornecedores (idealmente 3) antes de salvar.' };
  }

  if (valid.length < 3 && !justificativa) {
    return {
      error: `Política da empresa: mínimo de 3 cotações antes de comprar. Você cadastrou ${valid.length}. Preencha o campo Justificativa para explicar por que não foi possível cotar 3 fornecedores.`,
      focusJustificativa: true,
    };
  }

  const withTotal: IcIvQuoteSupplier[] = valid.map((r) => ({
    ...r,
    total: r.preco * r.qtd + r.frete,
  }));
  const vencedor = withTotal.reduce((a, b) => (b.total < a.total ? b : a));

  const today = new Date().toISOString().slice(0, 10);
  const dn = normDesc(desc);
  const stamp = Date.now();

  const addedRows: IcIvPartRow[] = withTotal.map((r, i) => ({
    id_linha: `manual-${stamp}-${i}`,
    data: today,
    placa,
    fornecedor: normFornecedor(r.fornecedor),
    fornecedor_raw: r.fornecedor,
    descricao: desc,
    descricao_norm: dn,
    quantidade: r.qtd,
    valor_unitario: r.preco,
    valor_total: r.total,
    unidade_negocio: '',
    numero_os: '',
    doc_despesa: '',
    fonte: 'cotacao_manual',
  }));

  const quote: IcIvQuote = {
    data: today,
    descricao: desc,
    placa,
    fornecedores: withTotal,
    vencedor: normFornecedor(vencedor.fornecedor),
    total_vencedor: vencedor.total,
    justificativa,
  };

  return { quote, addedRows, vencedor };
}
