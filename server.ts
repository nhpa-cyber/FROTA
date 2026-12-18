import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_MAINTENANCE_TYPES = new Set([
  'Corretiva',
  'Preventiva',
  'Preditiva',
  'Socorro em rota',
  'Pneus',
  'Checklist NOK',
  'Outros',
]);

const VALID_ACTION_STATUS = new Set(['Concluída', 'Em andamento', 'Planejada']);

interface GeneratePlanRequestBody {
  veiculo?: unknown;
  tipoManutencao?: unknown;
  dataInicio?: unknown;
  dataTermino?: unknown;
  descricao?: unknown;
}

interface ExtractNotaPdfRequestBody {
  fileName?: unknown;
  pdfBase64?: unknown;
  extractedText?: unknown;
}

interface RawExtractedNotaPdf {
  documentoTipo?: unknown;
  tipoNota?: unknown;
  numero?: unknown;
  emissao?: unknown;
  fornecedor?: unknown;
  valor?: unknown;
  vencimento?: unknown;
  observacao?: unknown;
}

interface RawAcao5W2H {
  o_que?: unknown;
  por_que?: unknown;
  como?: unknown;
  responsavel?: unknown;
  onde?: unknown;
  inicio?: unknown;
  termino?: unknown;
  custo?: unknown;
  status?: unknown;
}

interface RawPlanoAcaoResponse {
  titulo?: unknown;
  problema?: unknown;
  causa_raiz?: unknown;
  acoes?: unknown;
  acao_preventiva?: unknown;
  indicador_acompanhamento?: unknown;
  resultado_esperado?: unknown;
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function cleanText(val: unknown, fallback = 'a confirmar'): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function normalizeIsoDateString(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    const month = Number(m);
    const day = Number(d);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${y}-${m}-${d}`;
    }
  }
  const brMatch = trimmed.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (brMatch) {
    const [, d, m, y] = brMatch;
    const month = Number(m);
    const day = Number(d);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${y}-${m}-${d}`;
    }
  }
  return '';
}

function normalizeBrCurrency(val: unknown): string {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
    return val.toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  if (typeof val !== 'string') return '';
  let cleaned = val.replace(/[^\d,.]/g, '');
  if (!cleaned) return '';
  if (cleaned.includes(',')) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  }
  const parsed = Number.parseFloat(cleaned);
  if (!Number.isFinite(parsed) || parsed <= 0) return '';
  return parsed.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function normalizeNotaNumber(val: unknown): string {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return String(Math.trunc(val)).replace(/^0+/, '');
  }
  if (typeof val !== 'string') return '';
  const digits = val.replace(/\D/g, '').replace(/^0+/, '');
  return digits;
}

function sanitizeJsonText(raw: string): string {
  let cleaned = raw.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return cleaned.slice(firstBrace, lastBrace + 1);
  }
  return cleaned;
}

const PLANO_ONDE_FIXO = 'GUARABIRA';

function validateAndNormalizePlan(
  raw: RawPlanoAcaoResponse,
  input: {
    dataInicio: string;
    dataTermino: string;
  }
) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('A resposta da IA não veio no formato JSON esperado.');
  }

  const titulo = cleanText(raw.titulo, '');
  const problema = cleanText(raw.problema, '');
  const causa_raiz = cleanText(raw.causa_raiz, '');
  const acao_preventiva = cleanText(raw.acao_preventiva, '');
  const indicador_acompanhamento = cleanText(raw.indicador_acompanhamento, '');
  const resultado_esperado = cleanText(raw.resultado_esperado, '');

  if (!titulo || !problema || !causa_raiz || !Array.isArray(raw.acoes) || raw.acoes.length === 0) {
    throw new Error('O plano gerado pela IA está incompleto. Tente detalhar melhor o serviço.');
  }

  const defaultIndicador =
    indicador_acompanhamento || 'Disponibilidade de Frota / MTTR';

  const acoes = raw.acoes
    .slice(0, 1)
    .map((item, idx) => {
      const a = (item ?? {}) as RawAcao5W2H;
      const rawInicio = typeof a.inicio === 'string' ? a.inicio.trim() : '';
      const rawTermino = typeof a.termino === 'string' ? a.termino.trim() : '';
      const rawStatus = typeof a.status === 'string' ? a.status.trim() : '';

      if (idx === 0) {
        return {
          o_que: cleanText(a.o_que, 'Serviço executado conforme descrição'),
          por_que: cleanText(a.por_que, defaultIndicador),
          como: cleanText(
            a.como,
            'Execução técnica registrada no atendimento em Guarabira.'
          ),
          responsavel: cleanText(a.responsavel, 'Mecânico de Frota'),
          onde: PLANO_ONDE_FIXO,
          inicio: input.dataInicio,
          termino: input.dataTermino,
          custo: cleanText(a.custo, 'a definir'),
          status: input.dataTermino ? 'Concluída' : 'Em andamento',
        };
      }

      const fallbackDate = input.dataTermino || input.dataInicio;
      const inicio = isIsoDate(rawInicio) ? rawInicio : fallbackDate;
      const termino =
        isIsoDate(rawTermino) && rawTermino >= inicio ? rawTermino : inicio;
      const status = VALID_ACTION_STATUS.has(rawStatus) ? rawStatus : 'Planejada';

      return {
        o_que: cleanText(a.o_que, 'Ação preventiva e de acompanhamento'),
        por_que: cleanText(a.por_que, defaultIndicador),
        como: cleanText(
          a.como,
          'Acompanhar execução e registrar evidência na RPS Frota.'
        ),
        responsavel: cleanText(a.responsavel, 'Coordenador de Frota'),
        onde: PLANO_ONDE_FIXO,
        inicio,
        termino,
        custo: cleanText(a.custo, 'a definir'),
        status,
      };
    });

  return {
    titulo,
    problema,
    causa_raiz,
    acoes,
    acao_preventiva: acao_preventiva || 'a confirmar',
    indicador_acompanhamento: defaultIndicador,
    resultado_esperado: resultado_esperado || 'Garantir disponibilidade e confiabilidade do ativo no padrão DPO.',
  };
}

function extractErrorDetails(err: unknown): { code?: number; message: string } {
  if (err && typeof err === 'object') {
    const record = err as { status?: unknown; code?: unknown; message?: unknown };
    const code =
      typeof record.status === 'number'
        ? record.status
        : typeof record.code === 'number'
          ? record.code
          : undefined;
    const message =
      typeof record.message === 'string' ? record.message : String(err);
    return { code, message };
  }
  return { message: String(err) };
}

function mapGeminiErrorMessage(
  err: unknown,
  context: 'plano' | 'pdf' = 'plano'
): { status: number; message: string } {
  const { code, message } = extractErrorDetails(err);
  const lower = message.toLowerCase();

  if (
    code === 401 ||
    code === 403 ||
    lower.includes('api key') ||
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied')
  ) {
    return {
      status: 403,
      message:
        'Chave da API Gemini inválida ou sem permissão. Verifique a chave configurada em Settings > Secrets.',
    };
  }
  if (
    code === 429 ||
    lower.includes('429') ||
    lower.includes('quota') ||
    lower.includes('resource_exhausted')
  ) {
    return {
      status: 429,
      message:
        'Limite de requisições da API Gemini atingido no momento. Aguarde alguns instantes e tente novamente.',
    };
  }
  if (code === 404 || lower.includes('not_found')) {
    return {
      status: 502,
      message: `Modelo de IA indisponível (${code ?? 404}). Verifique a configuração do modelo Gemini no servidor.`,
    };
  }
  if (code === 400 || lower.includes('invalid_argument')) {
    return {
      status: 400,
      message: `Parâmetros inválidos na requisição para a IA: ${message.slice(0, 200)}`,
    };
  }
  if (lower.includes('json') || lower.includes('incompleto') || lower.includes('formato')) {
    return {
      status: 502,
      message:
        context === 'pdf'
          ? 'A IA retornou uma estrutura inválida ao ler o PDF. Tente importar novamente ou preencha manualmente.'
          : 'A IA retornou uma estrutura inválida ao montar o 5W2H. Tente gerar novamente.',
    };
  }
  if (code === 504 || lower.includes('timeout') || lower.includes('aborted')) {
    return {
      status: 504,
      message:
        context === 'pdf'
          ? 'A leitura inteligente do PDF demorou mais que o esperado (tempo esgotado). Os campos encontrados no texto foram mantidos; preencha o restante manualmente ou tente novamente.'
          : 'A geração com a IA demorou mais que o esperado (tempo esgotado). Tente novamente em instantes.',
    };
  }
  if (code === 503 || lower.includes('unavailable') || lower.includes('overloaded')) {
    return {
      status: 503,
      message:
        'O serviço de IA está temporariamente sobrecarregado no momento (503). Aguarde alguns segundos e clique novamente.',
    };
  }
  return {
    status: code && code >= 400 && code < 600 ? code : 500,
    message:
      context === 'pdf'
        ? `Não foi possível concluir a leitura inteligente do PDF agora (${code ? `código ${code}` : 'erro interno'}). Preencha manualmente ou tente novamente.`
        : `Não foi possível gerar o plano de ação com a IA agora (${code ? `código ${code}` : 'erro interno'}). Tente novamente em instantes.`,
  };
}

function isTransientGeminiError(err: unknown): boolean {
  const { code, message } = extractErrorDetails(err);
  const lower = message.toLowerCase();
  return (
    code === 503 ||
    code === 500 ||
    code === 504 ||
    code === 429 ||
    lower.includes('unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('resource_exhausted') ||
    lower.includes('econnreset') ||
    lower.includes('fetch failed') ||
    lower.includes('timeout') ||
    lower.includes('aborted')
  );
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`Timeout (${timeoutMs}ms) ao aguardar ${label}.`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use('/api/notas-postadas/extrair', express.json({ limit: '16mb' }));
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', (req: Request, res: Response, next: express.NextFunction) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Accept');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    return next();
  });

  app.post('/api/plano-acao/gerar', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as GeneratePlanRequestBody;
    const veiculo = typeof body.veiculo === 'string' ? body.veiculo.trim() : '';
    const tipoManutencao = typeof body.tipoManutencao === 'string' ? body.tipoManutencao.trim() : '';
    const dataInicio = typeof body.dataInicio === 'string' ? body.dataInicio.trim() : '';
    const dataTermino = typeof body.dataTermino === 'string' ? body.dataTermino.trim() : '';
    const descricao = typeof body.descricao === 'string' ? body.descricao.trim() : '';

    if (!veiculo) {
      return res.status(400).json({ error: 'Informe o veículo ou equipamento.' });
    }
    if (!VALID_MAINTENANCE_TYPES.has(tipoManutencao)) {
      return res.status(400).json({ error: 'Selecione um tipo de manutenção válido.' });
    }
    if (!isIsoDate(dataInicio)) {
      return res.status(400).json({ error: 'Informe uma data de início válida.' });
    }
    if (dataTermino && !isIsoDate(dataTermino)) {
      return res.status(400).json({ error: 'A data de término informada é inválida.' });
    }
    if (dataTermino && dataTermino < dataInicio) {
      return res.status(400).json({ error: 'A data de término não pode ser anterior à data de início.' });
    }
    if (!descricao || descricao.length < 5) {
      return res.status(400).json({ error: 'Descreva com mais detalhes o serviço realizado.' });
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return res.status(500).json({
        error: 'Chave da API Gemini não configurada no servidor (GEMINI_API_KEY).',
      });
    }

    const systemInstruction = `Você é um especialista em gestão de frota da Revenda Pau Brasil (Guarabira) no padrão DPO da Ambev (Pilar Frota · Reunião RPS FROTA). Com base no serviço descrito, gere um plano de ação completo pronto para preencher a planilha RPS FROTA. Responda SOMENTE em JSON válido, sem markdown, com esta estrutura:
{
  "titulo": string,
  "problema": string (o que aconteceu, em 1 ou 2 frases),
  "causa_raiz": string (provável causa; se não der para saber, sugerir investigação),
  "acoes": [
    {
      "o_que": string (coluna "O que fazer": descrição direta e clara da ação),
      "por_que": string (coluna "Indicador": KPI objetivo acompanhado nesta ação, ex.: "Disponibilidade de Frota / MTTR", "MTBF", "Conformidade Checklist (%)", "Custo Manutenção / KM"),
      "como": string (coluna "Obs do Responsável:": detalhe técnico da execução ou observação de acompanhamento do responsável),
      "responsavel": string (coluna "Responsável": cargo responsável, ex.: "Mecânico de Frota", "Coordenador de Frota", "Supervisor de Manutenção"),
      "onde": "GUARABIRA",
      "inicio": "AAAA-MM-DD",
      "termino": "AAAA-MM-DD",
      "custo": string (estimativa ou 'a definir'),
      "status": "Concluída" | "Em andamento" | "Planejada"
    }
  ],
  "acao_preventiva": string (o que fazer para não repetir),
  "indicador_acompanhamento": string (ex.: MTBF, MTTR, disponibilidade de frota, % de itens NOK),
  "resultado_esperado": string
}
Regras obrigatórias:
1. O campo "onde" deve ser SEMPRE "GUARABIRA" em todas as ações.
2. Gere EXATAMENTE 1 (uma) única ação no array "acoes" (somente 1 objeto dentro de "acoes") por solicitação, representando a ação/serviço principal informado, usando exatamente a data de início e a de término informadas, com status "Concluída" (ou "Em andamento" se não houver término — neste caso deixe termino como "").
3. Preencha "o_que" citando o veículo/equipamento informado para que a ação fique clara por si só na linha da planilha, preencha "por_que" com o nome objetivo do Indicador e "como" com uma observação prática para a coluna "Obs do Responsável:". Não invente fatos técnicos não informados.`;

    const userPrompt = `Dados do serviço informado (Área fixa: FROTA | Reunião fixa: RPS FROTA | Onde fixo: GUARABIRA):
- Veículo / Equipamento: ${veiculo}
- Tipo de manutenção: ${tipoManutencao}
- Data de início: ${dataInicio}
- Data de término: ${dataTermino || 'Não informada (serviço em andamento)'}
- Descrição do que foi feito: ${descricao}`;

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const sharedConfig = {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            titulo: { type: Type.STRING },
            problema: { type: Type.STRING },
            causa_raiz: { type: Type.STRING },
            acoes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  o_que: {
                    type: Type.STRING,
                    description: 'Coluna O que fazer: ação direta e objetiva',
                  },
                  por_que: {
                    type: Type.STRING,
                    description: 'Coluna Indicador: KPI monitorado na ação (ex.: MTTR / Disponibilidade de Frota)',
                  },
                  como: {
                    type: Type.STRING,
                    description: 'Coluna Obs do Responsável: observação técnica ou instrução de execução',
                  },
                  responsavel: {
                    type: Type.STRING,
                    description: 'Coluna Responsável: cargo ou função responsável pela ação',
                  },
                  onde: {
                    type: Type.STRING,
                    description: 'Valor fixo: GUARABIRA',
                  },
                  inicio: {
                    type: Type.STRING,
                    description: 'Data de início no formato AAAA-MM-DD',
                  },
                  termino: {
                    type: Type.STRING,
                    description: 'Data final no formato AAAA-MM-DD (vazio apenas se ação 1 estiver em andamento)',
                  },
                  custo: { type: Type.STRING },
                  status: {
                    type: Type.STRING,
                    description:
                      'Use exatamente um destes valores: Concluída, Em andamento ou Planejada',
                  },
                },
                required: [
                  'o_que',
                  'por_que',
                  'como',
                  'responsavel',
                  'onde',
                  'inicio',
                  'termino',
                  'custo',
                  'status',
                ],
              },
            },
            acao_preventiva: { type: Type.STRING },
            indicador_acompanhamento: { type: Type.STRING },
            resultado_esperado: { type: Type.STRING },
          },
          required: [
            'titulo',
            'problema',
            'causa_raiz',
            'acoes',
            'acao_preventiva',
            'indicador_acompanhamento',
            'resultado_esperado',
          ],
        },
      };

      const candidatePlans: Array<{
        model: string;
        thinkingLevel: ThinkingLevel;
        timeoutMs: number;
      }> = [
        { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, timeoutMs: 14000 },
        { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, timeoutMs: 16000 },
      ];

      let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
      let lastError: unknown = null;

      for (let i = 0; i < candidatePlans.length; i++) {
        const candidate = candidatePlans[i];
        try {
          response = await withTimeout(
            ai.models.generateContent({
              model: candidate.model,
              contents: userPrompt,
              config: {
                ...sharedConfig,
                thinkingConfig: { thinkingLevel: candidate.thinkingLevel },
              },
            }),
            candidate.timeoutMs,
            candidate.model
          );
          break;
        } catch (err) {
          lastError = err;
          if (i < candidatePlans.length - 1 && isTransientGeminiError(err)) {
            await sleep(500);
            continue;
          }
          throw err;
        }
      }

      if (!response) {
        throw lastError ?? new Error('Sem resposta do modelo de IA.');
      }

      const rawText = sanitizeJsonText(response.text ?? '');
      if (!rawText) {
        return res.status(502).json({
          error: 'A IA retornou uma resposta vazia. Tente gerar novamente.',
        });
      }

      const parsed = JSON.parse(rawText) as RawPlanoAcaoResponse;
      const plano = validateAndNormalizePlan(parsed, { dataInicio, dataTermino });

      return res.json({ plano });
    } catch (err) {
      console.error('Erro ao gerar plano de ação via Gemini:', err);
      const mapped = mapGeminiErrorMessage(err);
      return res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/notas-postadas/extrair', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as ExtractNotaPdfRequestBody;
    const fileName =
      typeof body.fileName === 'string' && body.fileName.trim()
        ? body.fileName.trim().slice(0, 180)
        : 'documento.pdf';
    const rawBase64 = typeof body.pdfBase64 === 'string' ? body.pdfBase64.trim() : '';
    const extractedText =
      typeof body.extractedText === 'string' ? body.extractedText.trim().slice(0, 12000) : '';

    if (!rawBase64) {
      return res.status(400).json({ error: 'Envie o conteúdo do PDF em base64 para leitura.' });
    }

    const cleanBase64 = rawBase64
      .replace(/^data:application\/pdf;base64,/i, '')
      .replace(/\s+/g, '');

    if (!cleanBase64 || cleanBase64.length > 15 * 1024 * 1024) {
      return res.status(413).json({
        error: 'O PDF é muito grande para análise automática (limite de 10 MB).',
      });
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return res.status(500).json({
        error: 'Chave da API Gemini não configurada no servidor (GEMINI_API_KEY).',
      });
    }

    const systemInstruction = `Você é um especialista contábil e financeiro brasileiro em leitura de DANFE (NF-e), NFS-e, NFC-e, Faturas e Boletos Bancários.
Leia o PDF anexado com máxima atenção e extraia os dados estruturados da nota/boleto em JSON.
Regras críticas:
1. PRIORIDADE MÁXIMA NA DATA DE VENCIMENTO ("vencimento"): procure cuidadosamente em todo o PDF — campo "Vencimento", "Dt. Venc.", "Vencto.", quadro "Fatura / Duplicata", "Parcelas", "Cobrança", "Dados Adicionais / Informações Complementares" e na linha digitável do boleto (fator de vencimento). Converta sempre para AAAA-MM-DD. Se o documento NÃO informar data de vencimento em nenhum lugar, retorne "" (string vazia). NUNCA invente uma data nem copie a data de emissão como vencimento a menos que esteja escrito explicitamente que o vencimento é naquela data.
2. FORNECEDOR ("fornecedor"): informe a Razão Social do EMITENTE da nota fiscal ou do BENEFICIÁRIO/CEDENTE do boleto. NUNCA retorne o destinatário/pagador/sacado (por exemplo, se o cliente/destinatário for Pau Brasil Distribuidora, esse NÃO é o fornecedor). Se não houver emitente/beneficiário legível, retorne "".
3. TIPO DA NOTA ("tipoNota"): use "NFS" para Nota Fiscal de Serviço (NFS-e) ou "NFC" para DANFE / NF-e / NFC-e (compra de mercadorias/peças). Se for apenas boleto sem indicação do tipo de nota, retorne "".
4. NÚMERO DA NOTA ("numero"): apenas dígitos sem zeros à esquerda (ex.: NF 000.012.345 -> "12345"). Para boleto, use o "Número do Documento" apenas se referenciar a nota fiscal. Se não houver, retorne "".
5. EMISSÃO ("emissao"): data de emissão no formato AAAA-MM-DD (ou "" se não houver).
6. VALOR ("valor"): valor total da nota ou valor do documento/cobrança no formato brasileiro com vírgula (ex.: "1.250,40", ou "" se não houver).
7. OBSERVAÇÃO ("observacao"): frase curta em português informando o que foi encontrado ou avisando caso o PDF não traga data de vencimento ou algum outro campo essencial (ex.: "PDF da NF-e sem quadro de duplicata/vencimento; informe o vencimento ou anexe o boleto.").`;

    const notaResponseFormat = {
      type: 'text' as const,
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          documentoTipo: {
            type: 'string',
            description: 'Use: nota, boleto, ambos ou desconhecido',
          },
          tipoNota: {
            type: 'string',
            description: 'Use NFC, NFS ou string vazia ""',
          },
          numero: {
            type: 'string',
            description: 'Número da nota apenas dígitos sem zeros à esquerda, ou ""',
          },
          emissao: {
            type: 'string',
            description: 'Data de emissão no formato AAAA-MM-DD ou ""',
          },
          fornecedor: {
            type: 'string',
            description: 'Razão social do fornecedor/emitente/beneficiário ou ""',
          },
          valor: {
            type: 'string',
            description: 'Valor total formatado em reais (ex: 1.250,40) ou ""',
          },
          vencimento: {
            type: 'string',
            description: 'Data de vencimento no formato AAAA-MM-DD ou "" se não constar no PDF',
          },
          observacao: {
            type: 'string',
            description: 'Resumo curto sobre campos encontrados ou ausentes no PDF',
          },
        },
        required: [
          'documentoTipo',
          'tipoNota',
          'numero',
          'emissao',
          'fornecedor',
          'valor',
          'vencimento',
          'observacao',
        ],
      },
    };

    const normalizeExtracted = (rawText: string) => {
      const parsed = JSON.parse(rawText) as RawExtractedNotaPdf;
      const rawDocTipo =
        typeof parsed.documentoTipo === 'string' ? parsed.documentoTipo.trim().toLowerCase() : '';
      const documentoTipo =
        rawDocTipo === 'nota' || rawDocTipo === 'boleto' || rawDocTipo === 'ambos'
          ? rawDocTipo
          : 'desconhecido';

      const rawTipoNota =
        typeof parsed.tipoNota === 'string' ? parsed.tipoNota.trim().toUpperCase() : '';
      const tipoNota = rawTipoNota === 'NFC' || rawTipoNota === 'NFS' ? rawTipoNota : '';

      const rawFornecedor =
        typeof parsed.fornecedor === 'string' ? parsed.fornecedor.trim() : '';

      return {
        documentoTipo,
        tipoNota,
        numero: normalizeNotaNumber(parsed.numero),
        emissao: normalizeIsoDateString(parsed.emissao),
        fornecedor: rawFornecedor,
        valor: normalizeBrCurrency(parsed.valor),
        vencimento: normalizeIsoDateString(parsed.vencimento),
        observacao:
          typeof parsed.observacao === 'string' ? parsed.observacao.trim() : '',
      };
    };

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      let fastTextExtracted: ReturnType<typeof normalizeExtracted> | null = null;

      // Caminho rápido: quando o PDF já possui texto extraído, analisa o texto primeiro (1-3s)
      if (extractedText.length >= 80) {
        const textModels: Array<{
          model: string;
          thinkingLevel: 'minimal' | 'low';
          timeoutMs: number;
        }> = [
          { model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal', timeoutMs: 16000 },
          { model: 'gemini-4-hydrogen', thinkingLevel: 'low', timeoutMs: 24000 },
        ];

        for (let i = 0; i < textModels.length; i++) {
          const candidate = textModels[i];
          try {
            const textInteraction = await withTimeout(
              ai.interactions.create({
                model: candidate.model,
                system_instruction: systemInstruction,
                input: `Arquivo: ${fileName}\nTexto completo extraído do PDF:\n${extractedText}`,
                generation_config: {
                  thinking_level: candidate.thinkingLevel,
                },
                store: false,
                response_format: notaResponseFormat,
              }),
              candidate.timeoutMs,
              `${candidate.model} (texto PDF)`
            );
            const rawTextFast = sanitizeJsonText(textInteraction.output_text ?? '');
            if (rawTextFast) {
              fastTextExtracted = normalizeExtracted(rawTextFast);
              break;
            }
          } catch (err) {
            if (i < textModels.length - 1 && isTransientGeminiError(err)) {
              await sleep(350);
              continue;
            }
            console.warn('Falha no caminho rápido por texto do PDF, tentando leitura visual do PDF:', err);
          }
        }

        // Se o texto já trouxe todos os dados principais (especialmente vencimento), responde imediatamente
        if (
          fastTextExtracted &&
          fastTextExtracted.vencimento &&
          fastTextExtracted.fornecedor &&
          fastTextExtracted.valor &&
          fastTextExtracted.emissao
        ) {
          return res.json({ extracted: fastTextExtracted });
        }
      }

      // Caminho visual multimodal (PDF escaneado ou texto sem vencimento/campos completos)
      const textHint = extractedText
        ? `Arquivo: ${fileName}\nTexto preliminar extraído localmente (use o PDF visual anexo como fonte principal para conferir tabelas de duplicata/vencimento):\n${extractedText.slice(0, 4000)}`
        : `Arquivo: ${fileName}\nEste PDF pode ser escaneado ou conter tabelas visuais. Extraia todos os campos visíveis no documento.`;

      const pdfModels: Array<{
        model: string;
        thinkingLevel: 'minimal' | 'low';
        timeoutMs: number;
      }> = [
        { model: 'gemini-3.5-flash-lite', thinkingLevel: 'low', timeoutMs: 32000 },
        { model: 'gemini-4-hydrogen', thinkingLevel: 'low', timeoutMs: 50000 },
      ];

      let interaction: Awaited<ReturnType<typeof ai.interactions.create>> | null = null;
      let lastError: unknown = null;

      for (let i = 0; i < pdfModels.length; i++) {
        const candidate = pdfModels[i];
        try {
          interaction = await withTimeout(
            ai.interactions.create({
              model: candidate.model,
              system_instruction: systemInstruction,
              input: [
                {
                  type: 'document',
                  mime_type: 'application/pdf',
                  data: cleanBase64,
                },
                {
                  type: 'text',
                  text: textHint,
                },
              ],
              generation_config: {
                thinking_level: candidate.thinkingLevel,
              },
              store: false,
              response_format: notaResponseFormat,
            }),
            candidate.timeoutMs,
            `${candidate.model} (leitura PDF)`
          );
          break;
        } catch (err) {
          lastError = err;
          if (i < pdfModels.length - 1 && isTransientGeminiError(err)) {
            await sleep(400);
            continue;
          }
          // Se já temos resultado parcial do texto, devolve o parcial em vez de falhar com timeout
          if (fastTextExtracted) {
            return res.json({ extracted: fastTextExtracted });
          }
          throw err;
        }
      }

      if (!interaction) {
        if (fastTextExtracted) {
          return res.json({ extracted: fastTextExtracted });
        }
        throw lastError ?? new Error('Sem resposta da IA ao ler o PDF.');
      }

      const rawText = sanitizeJsonText(interaction.output_text ?? '');
      if (!rawText) {
        if (fastTextExtracted) {
          return res.json({ extracted: fastTextExtracted });
        }
        return res.status(502).json({
          error: 'A IA não retornou dados estruturados ao ler o PDF.',
        });
      }

      const visualExtracted = normalizeExtracted(rawText);
      const merged = fastTextExtracted
        ? {
            documentoTipo:
              visualExtracted.documentoTipo !== 'desconhecido'
                ? visualExtracted.documentoTipo
                : fastTextExtracted.documentoTipo,
            tipoNota: visualExtracted.tipoNota || fastTextExtracted.tipoNota,
            numero: visualExtracted.numero || fastTextExtracted.numero,
            emissao: visualExtracted.emissao || fastTextExtracted.emissao,
            fornecedor: visualExtracted.fornecedor || fastTextExtracted.fornecedor,
            valor: visualExtracted.valor || fastTextExtracted.valor,
            vencimento: visualExtracted.vencimento || fastTextExtracted.vencimento,
            observacao: visualExtracted.observacao || fastTextExtracted.observacao,
          }
        : visualExtracted;

      return res.json({ extracted: merged });
    } catch (err) {
      console.error('Erro ao ler PDF de nota via Gemini:', err);
      const mapped = mapGeminiErrorMessage(err, 'pdf');
      return res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.all('/api/*', (_req: Request, res: Response) => {
    return res.status(404).json({ error: 'Rota de API não encontrada.' });
  });

  app.use(
    (
      err: unknown,
      req: Request,
      res: Response,
      next: express.NextFunction
    ) => {
      if (req.path.startsWith('/api/')) {
        console.error('Erro na rota de API:', err);
        const status =
          err && typeof err === 'object' && 'status' in err && typeof (err as { status?: unknown }).status === 'number'
            ? ((err as { status: number }).status)
            : 400;
        return res.status(status).json({
          error: 'Requisição inválida ao servidor de IA. Verifique os dados e tente novamente.',
        });
      }
      return next(err);
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';

    app.get('/@vite-plugin-pwa/pwa-entry-point-loaded', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      return res.send('export default function registerDevSW() {}\n');
    });

    app.get(['/dev-sw.js', '/sw.js'], (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      return res.send(
        `self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.includes('workbox')).map((k) => caches.delete(k))))
      .then(() => self.registration.unregister())
  );
});
`
      );
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: !hmrDisabled,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build não encontrado. Execute npm run build.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Servidor rodando em http://0.0.0.0:${port}`);
  });
}

void startServer();
