import {
  Acao5W2H,
  PlanoAcaoGenerated,
  StatusAcao5W2H,
  TipoManutencaoPlano,
} from '../types/fleet';

export interface GerarPlanoAcaoInput {
  veiculo: string;
  tipoManutencao: TipoManutencaoPlano;
  dataInicio: string; // AAAA-MM-DD
  dataTermino: string; // AAAA-MM-DD ou ''
  descricao: string;
}

const VALID_STATUSES = new Set<StatusAcao5W2H>([
  'Concluída',
  'Em andamento',
  'Planejada',
]);

function isNonEmptyString(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length > 0;
}

function validatePlanoAcaoJson(
  payload: unknown,
  input: GerarPlanoAcaoInput
): PlanoAcaoGenerated {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Resposta inválida recebida do serviço de IA.');
  }

  const obj = payload as Record<string, unknown>;
  if (
    !isNonEmptyString(obj.titulo) ||
    !isNonEmptyString(obj.problema) ||
    !isNonEmptyString(obj.causa_raiz) ||
    !Array.isArray(obj.acoes) ||
    obj.acoes.length === 0
  ) {
    throw new Error(
      'O JSON retornado pela IA não contém todos os campos obrigatórios do plano 5W2H.'
    );
  }

  const defaultIndicador = isNonEmptyString(obj.indicador_acompanhamento)
    ? obj.indicador_acompanhamento.trim()
    : 'Disponibilidade de Frota / MTTR';

  const acoes: Acao5W2H[] = obj.acoes.slice(0, 1).map((rawItem, idx) => {
    const item = (rawItem ?? {}) as Record<string, unknown>;
    const rawStatus = typeof item.status === 'string' ? item.status.trim() : '';
    const status: StatusAcao5W2H = VALID_STATUSES.has(rawStatus as StatusAcao5W2H)
      ? (rawStatus as StatusAcao5W2H)
      : idx === 0
        ? input.dataTermino
          ? 'Concluída'
          : 'Em andamento'
        : 'Planejada';

    const inicio =
      idx === 0
        ? input.dataInicio
        : typeof item.inicio === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.inicio.trim())
          ? item.inicio.trim()
          : input.dataTermino || input.dataInicio;

    const rawTermino =
      typeof item.termino === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.termino.trim())
        ? item.termino.trim()
        : input.dataTermino || input.dataInicio;

    return {
      o_que: isNonEmptyString(item.o_que) ? item.o_que.trim() : 'Ação corretiva/preventiva de frota',
      por_que: isNonEmptyString(item.por_que) ? item.por_que.trim() : defaultIndicador,
      como: isNonEmptyString(item.como)
        ? item.como.trim()
        : 'Acompanhar execução e registrar evidência na RPS Frota.',
      responsavel: isNonEmptyString(item.responsavel)
        ? item.responsavel.trim()
        : idx === 0
          ? 'Mecânico de Frota'
          : 'Coordenador de Frota',
      onde: 'GUARABIRA',
      inicio,
      termino: idx === 0 ? input.dataTermino : rawTermino >= inicio ? rawTermino : inicio,
      custo: isNonEmptyString(item.custo) ? item.custo.trim() : 'a definir',
      status:
        idx === 0
          ? input.dataTermino
            ? 'Concluída'
            : 'Em andamento'
          : status,
    };
  });

  return {
    titulo: obj.titulo.trim(),
    problema: obj.problema.trim(),
    causa_raiz: obj.causa_raiz.trim(),
    acoes,
    acao_preventiva: isNonEmptyString(obj.acao_preventiva)
      ? obj.acao_preventiva.trim()
      : 'a confirmar',
    indicador_acompanhamento: defaultIndicador,
    resultado_esperado: isNonEmptyString(obj.resultado_esperado)
      ? obj.resultado_esperado.trim()
      : 'a confirmar',
  };
}

/**
 * Chamada isolada ao serviço de geração de Plano de Ação 5W2H via IA.
 * Utiliza a rota de servidor (/api/plano-acao/gerar) para manter a GEMINI_API_KEY
 * protegida no backend; pode ser redirecionada facilmente para uma Cloud Function.
 */
function resolveApiEndpoint(apiPath: string): string {
  const rawBase =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_AI_API_URL === 'string'
      ? import.meta.env.VITE_AI_API_URL.trim()
      : '';
  const normalizedPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  if (!rawBase) return normalizedPath;
  return `${rawBase.replace(/\/+$/, '')}${normalizedPath}`;
}

function resolvePlanoAcaoEndpoint(): string {
  return resolveApiEndpoint('/api/plano-acao/gerar');
}

export interface ExtractedNotaPdfResult {
  documentoTipo: 'nota' | 'boleto' | 'ambos' | 'desconhecido';
  tipoNota: 'NFC' | 'NFS' | '';
  numero: string;
  emissao: string;
  fornecedor: string;
  valor: string;
  vencimento: string;
  observacao: string;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = res.indexOf(',');
      resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
    };
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo PDF selecionado.'));
    reader.readAsDataURL(file);
  });
}

export async function extrairNotaPdfComIA(
  file: File,
  extractedText?: string
): Promise<ExtractedNotaPdfResult> {
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('O PDF excede o limite de 10 MB para leitura automática.');
  }

  const pdfBase64 = await fileToBase64(file);
  if (!pdfBase64) {
    throw new Error('Arquivo PDF vazio ou ilegível.');
  }

  const endpoint = resolveApiEndpoint('/api/notas-postadas/extrair');
  const payload = JSON.stringify({
    fileName: file.name,
    pdfBase64,
    extractedText: extractedText ?? '',
  });

  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 95000);

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: payload,
        signal: controller.signal,
      });
    } catch (err) {
      window.clearTimeout(timeoutId);
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new Error('A leitura inteligente do PDF demorou mais que o esperado.');
      }
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 900));
        continue;
      }
      throw new Error('Não foi possível conectar ao servidor para leitura inteligente do PDF.');
    } finally {
      window.clearTimeout(timeoutId);
    }

    const rawBody = await response.text();
    let data: { extracted?: Record<string, unknown>; error?: string } | null = null;
    try {
      data = rawBody
        ? (JSON.parse(rawBody) as { extracted?: Record<string, unknown>; error?: string })
        : null;
    } catch {
      if (response.status === 405) {
        throw new Error('HTTP_405_STATIC_PREVIEW');
      }
      const isTransientGateway =
        response.status === 502 ||
        response.status === 503 ||
        rawBody.trim().startsWith('<');
      if (attempt < maxAttempts && isTransientGateway) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        continue;
      }
      throw new Error(`Erro HTTP ${response.status} ao ler PDF no servidor.`);
    }

    if (!response.ok) {
      if (response.status === 405) {
        throw new Error('HTTP_405_STATIC_PREVIEW');
      }
      const shouldRetry =
        attempt < maxAttempts &&
        (response.status === 502 || response.status === 503);
      if (shouldRetry) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        continue;
      }
      throw new Error(data?.error || `Falha na leitura inteligente do PDF (HTTP ${response.status}).`);
    }

    const ext = data?.extracted ?? {};
    const docTipoRaw = typeof ext.documentoTipo === 'string' ? ext.documentoTipo : '';
    const tipoNotaRaw = typeof ext.tipoNota === 'string' ? ext.tipoNota : '';

    return {
      documentoTipo:
        docTipoRaw === 'nota' || docTipoRaw === 'boleto' || docTipoRaw === 'ambos'
          ? docTipoRaw
          : 'desconhecido',
      tipoNota: tipoNotaRaw === 'NFC' || tipoNotaRaw === 'NFS' ? tipoNotaRaw : '',
      numero: typeof ext.numero === 'string' ? ext.numero : '',
      emissao: typeof ext.emissao === 'string' ? ext.emissao : '',
      fornecedor: typeof ext.fornecedor === 'string' ? ext.fornecedor : '',
      valor: typeof ext.valor === 'string' ? ext.valor : '',
      vencimento: typeof ext.vencimento === 'string' ? ext.vencimento : '',
      observacao: typeof ext.observacao === 'string' ? ext.observacao : '',
    };
  }

  throw new Error('Não foi possível concluir a leitura do PDF.');
}

export async function gerarPlanoAcaoComIA(
  input: GerarPlanoAcaoInput
): Promise<PlanoAcaoGenerated> {
  const endpoint = resolvePlanoAcaoEndpoint();
  const payload = JSON.stringify({
    veiculo: input.veiculo.trim(),
    tipoManutencao: input.tipoManutencao,
    dataInicio: input.dataInicio,
    dataTermino: input.dataTermino,
    descricao: input.descricao.trim(),
  });

  const maxAttempts = 2;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 45000);

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: payload,
        signal: controller.signal,
      });
    } catch (err) {
      window.clearTimeout(timeoutId);
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        continue;
      }
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new Error(
          'A geração do plano demorou mais que o esperado. Tente novamente em instantes.'
        );
      }
      throw new Error(
        'Falha de conexão ao tentar comunicar com o servidor de IA. Verifique sua rede e tente novamente.'
      );
    } finally {
      window.clearTimeout(timeoutId);
    }

    const rawBody = await response.text();
    let data: { plano?: unknown; error?: string } | null = null;
    try {
      data = rawBody ? (JSON.parse(rawBody) as { plano?: unknown; error?: string }) : null;
    } catch {
      if (response.status === 405) {
        throw new Error(
          'A geração automática com IA não está disponível neste endereço (erro HTTP 405 — prévia/hospedagem estática sem servidor de API). Use o link de desenvolvimento do aplicativo ou clique em "Preencher manualmente".'
        );
      }
      const isTransientGateway =
        response.status === 502 ||
        response.status === 503 ||
        response.status === 504 ||
        rawBody.trim().startsWith('<');
      if (attempt < maxAttempts && isTransientGateway) {
        await new Promise((resolve) => setTimeout(resolve, 1200));
        continue;
      }
      throw new Error(
        response.ok
          ? 'O servidor retornou uma resposta inesperada ao gerar o plano. Tente novamente.'
          : `O servidor de IA retornou erro HTTP ${response.status}. Aguarde alguns segundos e tente novamente.`
      );
    }

    if (!response.ok) {
      if (response.status === 405) {
        throw new Error(
          'A geração automática com IA não está disponível neste endereço (erro HTTP 405 — prévia/hospedagem estática sem servidor de API). Use o link de desenvolvimento do aplicativo ou clique em "Preencher manualmente".'
        );
      }
      const shouldRetry =
        attempt < maxAttempts &&
        (response.status === 502 || response.status === 503 || response.status === 504);
      if (shouldRetry) {
        await new Promise((resolve) => setTimeout(resolve, 1200));
        continue;
      }
      throw new Error(
        data?.error ||
          `Não foi possível gerar o plano de ação com a IA (HTTP ${response.status}). Verifique os dados e tente novamente.`
      );
    }

    return validatePlanoAcaoJson(data?.plano, input);
  }

  throw new Error('Não foi possível gerar o plano de ação. Tente novamente.');
}
