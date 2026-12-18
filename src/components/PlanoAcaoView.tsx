import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { gerarPlanoAcaoComIA } from '../services/ai';
import {
  PLANO_AREA_FIXA,
  PLANO_ONDE_FIXO,
  PLANO_REUNIAO_FIXA,
  computeAtrasoAcao,
  computeFarolAcao,
  computePlanoStatus,
  computePrazoAcao,
  deletePlanoAcaoInFirestore,
  formatIsoDateToBr,
  getTodayIsoDate,
  savePlanoAcaoInFirestore,
  updatePlanoAcaoInFirestore,
} from '../services/planosAcaoFirestore';
import {
  PlanoAcaoDraft,
  PlanoAcaoRecord,
  StatusPlanoGeral,
  TipoManutencaoPlano,
  Vehicle,
} from '../types/fleet';
import { Indicadores } from './planoAcao/Indicadores';
import { FormularioPlano } from './planoAcao/FormularioPlano';
import { CardPlano } from './planoAcao/CardPlano';
import { Filtros } from './planoAcao/Filtros';
import { TabelaPlanos } from './planoAcao/TabelaPlanos';

interface PlanoAcaoViewProps {
  planos: PlanoAcaoRecord[];
  vehicles: Vehicle[];
  firestoreError?: string | null;
  readOnly?: boolean;
  onReadOnlyBlocked?: () => void;
}

export const PlanoAcaoView: React.FC<PlanoAcaoViewProps> = ({
  planos,
  vehicles,
  firestoreError = null,
  readOnly = false,
  onReadOnlyBlocked,
}) => {
  // Estado do formulário
  const [veiculo, setVeiculo] = useState('');
  const [tipoManutencao, setTipoManutencao] =
    useState<TipoManutencaoPlano>('Corretiva');
  const [dataInicio, setDataInicio] = useState<string>(() => getTodayIsoDate());
  const [dataTermino, setDataTermino] = useState<string>('');
  const [descricao, setDescricao] = useState('');
  const [fotoEvidencia, setFotoEvidencia] = useState('');
  const [fotoNome, setFotoNome] = useState('');

  // Estado de geração IA & rascunho
  const [generating, setGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [draft, setDraft] = useState<PlanoAcaoDraft | null>(null);
  const [rowEvidences, setRowEvidences] = useState<
    Record<number, { dataUrl: string; fileName: string }>
  >({});
  const [savingDraft, setSavingDraft] = useState(false);

  // Estados de listagem e filtro de planos salvos
  const [veiculoSearch, setVeiculoSearch] = useState('');
  const [tipoFilter, setTipoFilter] = useState<'Todos' | TipoManutencaoPlano>('Todos');
  const [statusFilter, setStatusFilter] = useState<'Todos' | StatusPlanoGeral>('Todos');
  const [viewMode, setViewMode] = useState<'planos' | 'planilha'>('planilha');
  const [selectedPlanoRecord, setSelectedPlanoRecord] = useState<PlanoAcaoRecord | null>(null);
  const [updatingSaved, setUpdatingSaved] = useState(false);
  const [deletingSaved, setDeletingSaved] = useState(false);

  // Estado de feedback e erro de persistência
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Estado de impressão individual
  const [printingPlan, setPrintingPlan] = useState<PlanoAcaoDraft | null>(null);

  useEffect(() => {
    if (!feedbackMessage) return;
    const timer = window.setTimeout(() => setFeedbackMessage(null), 5000);
    return () => window.clearTimeout(timer);
  }, [feedbackMessage]);

  useEffect(() => {
    const handleAfterPrint = () => {
      setPrintingPlan(null);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  const triggerPrint = (plano: PlanoAcaoDraft) => {
    setPrintingPlan(plano);
    window.setTimeout(() => {
      window.print();
    }, 100);
  };

  const indicators = useMemo(() => {
    let emAndamento = 0;
    let concluidos = 0;
    let atrasados = 0;

    for (const plano of planos) {
      const st = computePlanoStatus(plano);
      if (st === 'Atrasado') atrasados += 1;
      else if (st === 'Concluído') concluidos += 1;
      else emAndamento += 1;
    }

    return {
      total: planos.length,
      emAndamento,
      concluidos,
      atrasados,
    };
  }, [planos]);

  const filteredPlanos = useMemo(() => {
    return planos.filter((p) => {
      const matchVeiculo =
        !veiculoSearch.trim() ||
        p.veiculo.toLowerCase().includes(veiculoSearch.toLowerCase()) ||
        p.titulo.toLowerCase().includes(veiculoSearch.toLowerCase());
      const matchTipo = tipoFilter === 'Todos' || p.tipoManutencao === tipoFilter;
      const st = computePlanoStatus(p);
      const matchStatus = statusFilter === 'Todos' || st === statusFilter;
      return matchVeiculo && matchTipo && matchStatus;
    });
  }, [planos, veiculoSearch, tipoFilter, statusFilter]);

  const handleUpdateSavedPlan = async () => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    if (!selectedPlanoRecord) return;
    setUpdatingSaved(true);
    setActionError(null);
    try {
      await updatePlanoAcaoInFirestore(selectedPlanoRecord.id, selectedPlanoRecord);
      setSelectedPlanoRecord(null);
      setFeedbackMessage('Plano de ação atualizado com sucesso.');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Erro ao atualizar plano de ação.'
      );
    } finally {
      setUpdatingSaved(false);
    }
  };

  const handleDeleteSavedPlan = async () => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    if (!selectedPlanoRecord) return;
    setDeletingSaved(true);
    setActionError(null);
    try {
      await deletePlanoAcaoInFirestore(selectedPlanoRecord.id);
      setSelectedPlanoRecord(null);
      setFeedbackMessage('Plano de ação excluído com sucesso.');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Erro ao excluir plano de ação.'
      );
    } finally {
      setDeletingSaved(false);
    }
  };

  const handleGenerateWithAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    setAiError(null);
    setActionError(null);
    setFeedbackMessage(null);

    if (!veiculo.trim()) {
      setAiError('Informe o veículo ou equipamento antes de gerar o plano.');
      return;
    }
    if (!dataInicio) {
      setAiError('Informe a data de início do serviço.');
      return;
    }
    if (dataTermino && dataTermino < dataInicio) {
      setAiError('A data de término não pode ser anterior à data de início.');
      return;
    }
    if (descricao.trim().length < 5) {
      setAiError('Descreva o serviço realizado com um pouco mais de detalhe.');
      return;
    }
    if (!fotoEvidencia || !fotoEvidencia.trim().startsWith('data:image/')) {
      setAiError('Anexe uma foto de evidência obrigatória para gerar o plano de ação.');
      return;
    }

    if (draft && draft.acoes.length >= 25) {
      setAiError(
        'Limite de 25 ações na lista atual atingido. Salve este plano antes de adicionar novas ações.'
      );
      return;
    }

    setGenerating(true);
    try {
      const generated = await gerarPlanoAcaoComIA({
        veiculo: veiculo.trim(),
        tipoManutencao,
        dataInicio,
        dataTermino,
        descricao: descricao.trim(),
      });

      const novaAcao = generated.acoes[0];
      if (draft && novaAcao) {
        const nextIdx = draft.acoes.length;
        setDraft({
          ...draft,
          acoes: [...draft.acoes, novaAcao],
          fotoEvidencia,
          fotoNome,
        });
        setRowEvidences((prev) => ({
          ...prev,
          [nextIdx]: { dataUrl: fotoEvidencia, fileName: fotoNome },
        }));
        setFeedbackMessage(
          `Nova ação adicionada abaixo da lista (${nextIdx + 1} ações no total).`
        );
      } else {
        setDraft({
          ...generated,
          veiculo: veiculo.trim(),
          tipoManutencao,
          dataInicio,
          dataTermino,
          descricaoServico: descricao.trim(),
          fotoEvidencia,
          fotoNome,
        });
        setRowEvidences({ 0: { dataUrl: fotoEvidencia, fileName: fotoNome } });
        setFeedbackMessage('Ação gerada na planilha RPS Frota.');
      }
      setDescricao('');
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'Não foi possível gerar o plano de ação com a IA.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleStartManualPlan = () => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    setAiError(null);
    setActionError(null);
    setFeedbackMessage(null);

    if (!veiculo.trim()) {
      setAiError('Informe o veículo ou equipamento antes de iniciar o plano.');
      return;
    }
    if (!dataInicio) {
      setAiError('Informe a data de início do serviço.');
      return;
    }
    if (dataTermino && dataTermino < dataInicio) {
      setAiError('A data de término não pode ser anterior à data de início.');
      return;
    }
    if (descricao.trim().length < 5) {
      setAiError('Descreva o serviço realizado com um pouco mais de detalhe.');
      return;
    }
    if (!fotoEvidencia || !fotoEvidencia.trim().startsWith('data:image/')) {
      setAiError('Anexe uma foto de evidência obrigatória para iniciar o plano de ação.');
      return;
    }

    if (draft && draft.acoes.length >= 25) {
      setAiError(
        'Limite de 25 ações na lista atual atingido. Salve este plano antes de adicionar novas ações.'
      );
      return;
    }

    const novaAcao = {
      o_que: `${descricao.trim()} (${veiculo.trim()})`,
      por_que: 'Disponibilidade de Frota / MTTR',
      como: 'Execução registrada na RPS FROTA em Guarabira.',
      responsavel: 'Mecânico de Frota',
      onde: PLANO_ONDE_FIXO,
      inicio: dataInicio,
      termino: dataTermino,
      custo: 'a definir',
      status: (dataTermino ? 'Concluída' : 'Em andamento') as 'Concluída' | 'Em andamento',
    };

    if (draft) {
      const nextIdx = draft.acoes.length;
      setDraft({
        ...draft,
        acoes: [...draft.acoes, novaAcao],
        fotoEvidencia,
        fotoNome,
      });
      setRowEvidences((prev) => ({
        ...prev,
        [nextIdx]: { dataUrl: fotoEvidencia, fileName: fotoNome },
      }));
      setFeedbackMessage(
        `Nova ação adicionada abaixo da lista (${nextIdx + 1} ações no total).`
      );
    } else {
      setDraft({
        veiculo: veiculo.trim(),
        tipoManutencao,
        dataInicio,
        dataTermino,
        descricaoServico: descricao.trim(),
        titulo: `Plano de Ação (${tipoManutencao}) - ${veiculo.trim()}`,
        problema: descricao.trim(),
        causa_raiz: 'A preencher',
        acoes: [novaAcao],
        acao_preventiva: 'A preencher',
        indicador_acompanhamento: 'Disponibilidade de Frota / MTTR',
        resultado_esperado: 'Garantir disponibilidade e confiabilidade do ativo.',
        fotoEvidencia,
        fotoNome,
      });
      setRowEvidences({ 0: { dataUrl: fotoEvidencia, fileName: fotoNome } });
      setFeedbackMessage('Ação adicionada à planilha RPS Frota.');
    }
    setDescricao('');
  };

  const handleSaveDraft = async () => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    if (!draft) return;
    if (!draft.fotoEvidencia || !draft.fotoEvidencia.trim().startsWith('data:image/')) {
      setActionError('A foto de evidência é obrigatória para salvar o plano de ação.');
      return;
    }
    setActionError(null);
    setSavingDraft(true);
    try {
      await savePlanoAcaoInFirestore(draft);
      setDraft(null);
      setRowEvidences({});
      setVeiculo('');
      setDataTermino('');
      setDescricao('');
      setFotoEvidencia('');
      setFotoNome('');
      setFeedbackMessage('Plano de ação salvo com sucesso no banco de dados.');
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Erro ao salvar o plano de ação no Firestore.'
      );
    } finally {
      setSavingDraft(false);
    }
  };

  return (
    <>
      <div className="space-y-4 pb-6 no-print">
        {/* Indicadores do topo */}
        <Indicadores
          total={indicators.total}
          emAndamento={indicators.emAndamento}
          concluidos={indicators.concluidos}
          atrasados={indicators.atrasados}
          activeStatusFilter="Todos"
          onSelectStatusFilter={() => {}}
        />

        {(firestoreError || actionError) && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{actionError || firestoreError}</span>
          </div>
        )}

        {feedbackMessage && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedbackMessage}</span>
          </div>
        )}

        {/* Formulário de geração */}
        <FormularioPlano
          veiculo={veiculo}
          tipoManutencao={tipoManutencao}
          dataInicio={dataInicio}
          dataTermino={dataTermino}
          descricao={descricao}
          fotoEvidencia={fotoEvidencia}
          fotoNome={fotoNome}
          vehicles={vehicles}
          generating={generating}
          errorMessage={aiError}
          onChangeVeiculo={setVeiculo}
          onChangeTipo={setTipoManutencao}
          onChangeDataInicio={setDataInicio}
          onChangeDataTermino={setDataTermino}
          onChangeDescricao={setDescricao}
          onChangeFoto={(dataUrl, name) => {
            setFotoEvidencia(dataUrl);
            setFotoNome(name);
            if (dataUrl) setAiError(null);
          }}
          onSubmit={handleGenerateWithAi}
          onManualCreate={handleStartManualPlan}
          readOnly={readOnly}
        />

        {/* Resultado editável antes de salvar */}
        {draft && (
          <CardPlano
            plano={draft}
            mode="draft"
            saving={savingDraft}
            readOnly={readOnly}
            rowEvidences={rowEvidences}
            onRowEvidenceChange={(idx, dataUrl, fileName) =>
              setRowEvidences((prev) => ({
                ...prev,
                [idx]: { dataUrl, fileName },
              }))
            }
            onRemoveActionRow={(removedIdx) => {
              setRowEvidences((prev) => {
                const next: Record<number, { dataUrl: string; fileName: string }> = {};
                Object.entries(prev).forEach(([key, val]) => {
                  const num = Number(key);
                  if (num < removedIdx) next[num] = val;
                  else if (num > removedIdx) next[num - 1] = val;
                });
                return next;
              });
            }}
            onChange={(next) => {
              setDraft(next);
              if (next.fotoEvidencia) setActionError(null);
            }}
            onSave={handleSaveDraft}
            onPrint={() => triggerPrint(draft)}
            onDiscardOrClose={() => {
              setDraft(null);
              setRowEvidences({});
              setActionError(null);
            }}
          />
        )}

        {/* Planos de Ação Salvos */}
        <div className="rounded-xl bg-white border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="font-display text-sm sm:text-base font-bold text-[#012499]">
                Planos de Ação Salvos ({filteredPlanos.length} de {planos.length})
              </h2>
              <p className="text-xs text-black">
                Clique em qualquer linha da tabela para visualizar, editar campos, concluir ações ou imprimir em PDF.
              </p>
            </div>

            <div className="flex items-center gap-1.5 self-start sm:self-auto bg-slate-100 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('planilha')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === 'planilha'
                    ? 'bg-white text-[#0231cc] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Visão Planilha
              </button>
              <button
                type="button"
                onClick={() => setViewMode('planos')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === 'planos'
                    ? 'bg-white text-[#0231cc] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Por Plano
              </button>
            </div>
          </div>

          <Filtros
            veiculoSearch={veiculoSearch}
            tipoFilter={tipoFilter}
            statusFilter={statusFilter}
            totalFiltered={filteredPlanos.length}
            hasAnyPlans={planos.length > 0}
            onChangeVeiculoSearch={setVeiculoSearch}
            onChangeTipoFilter={setTipoFilter}
            onChangeStatusFilter={setStatusFilter}
            onClearFilters={() => {
              setVeiculoSearch('');
              setTipoFilter('Todos');
              setStatusFilter('Todos');
            }}
            onExportExcel={() => {
              const header = [
                'Área',
                'Reunião',
                'Responsável',
                'Indicador',
                'O que fazer',
                'Onde',
                'Início',
                'Final',
                'Prazo',
                'Atraso',
                'Status',
                'Farol',
                'Obs do Responsável:',
              ].join('\t');
              const rows = filteredPlanos.flatMap((p) =>
                p.acoes.map((a) =>
                  [
                    PLANO_AREA_FIXA,
                    PLANO_REUNIAO_FIXA,
                    a.responsavel,
                    a.por_que,
                    a.o_que,
                    PLANO_ONDE_FIXO,
                    formatIsoDateToBr(a.inicio),
                    a.termino ? formatIsoDateToBr(a.termino) : 'Em aberto',
                    computePrazoAcao(a),
                    computeAtrasoAcao(a).label,
                    a.status,
                    computeFarolAcao(a).label,
                    a.como,
                  ].join('\t')
                )
              );
              void navigator.clipboard.writeText([header, ...rows].join('\n'));
              setFeedbackMessage('Tabela completa copiada para a área de transferência.');
            }}
          />

          <TabelaPlanos
            planos={filteredPlanos}
            selectedPlanoId={selectedPlanoRecord?.id}
            viewMode={viewMode}
            onSelectPlano={(plano) => {
              setSelectedPlanoRecord(plano);
            }}
          />
        </div>

        {/* Modal de Detalhes / Edição de Plano Salvo */}
        {selectedPlanoRecord && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 overflow-y-auto"
            onClick={() => setSelectedPlanoRecord(null)}
          >
            <div
              className="w-full max-w-5xl bg-white rounded-2xl shadow-2xl max-h-[92vh] overflow-y-auto p-2"
              onClick={(e) => e.stopPropagation()}
            >
              <CardPlano
                plano={selectedPlanoRecord}
                mode="detail"
                saving={updatingSaved}
                deleting={deletingSaved}
                readOnly={readOnly}
                onChange={(next) => {
                  if (readOnly) return;
                  setSelectedPlanoRecord({
                    ...selectedPlanoRecord,
                    ...next,
                  });
                }}
                onSave={handleUpdateSavedPlan}
                onPrint={() => triggerPrint(selectedPlanoRecord)}
                onDiscardOrClose={() => setSelectedPlanoRecord(null)}
                onDelete={handleDeleteSavedPlan}
              />
            </div>
          </div>
        )}

      </div>

      {/* Área dedicada para Impressão / PDF do plano individual */}
      {printingPlan && (
        <div className="hidden print:block p-6 bg-white text-slate-900">
          <div className="border-b-2 border-[#012499] pb-3 mb-4 flex items-start justify-between gap-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#0231cc]">
                Pau Brasil Distribuidora Ambev · DPO Pilar Frota
              </div>
              <h1 className="text-xl font-bold text-[#012499] mt-1">
                {printingPlan.titulo}
              </h1>
            </div>
            <div className="text-right text-xs text-slate-600 font-mono-tabular">
              <div>Emissão: {formatIsoDateToBr(getTodayIsoDate())}</div>
              <div>Status: {computePlanoStatus(printingPlan)}</div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-3 text-xs border border-slate-300 rounded-lg p-3 mb-4">
            <div>
              <span className="font-bold text-slate-500 block">Veículo / Equipamento</span>
              <span className="font-semibold text-slate-900">{printingPlan.veiculo}</span>
            </div>
            <div>
              <span className="font-bold text-slate-500 block">Tipo de Manutenção</span>
              <span className="font-semibold text-slate-900">{printingPlan.tipoManutencao}</span>
            </div>
            <div>
              <span className="font-bold text-slate-500 block">Data de Início</span>
              <span className="font-mono-tabular font-semibold text-slate-900">
                {formatIsoDateToBr(printingPlan.dataInicio)}
              </span>
            </div>
            <div>
              <span className="font-bold text-slate-500 block">Data de Término</span>
              <span className="font-mono-tabular font-semibold text-slate-900">
                {printingPlan.dataTermino
                  ? formatIsoDateToBr(printingPlan.dataTermino)
                  : 'Em andamento'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-4 text-xs">
            <div className="border border-slate-300 rounded-lg p-3">
              <div className="font-bold text-[#012499] mb-1">Problema</div>
              <p className="text-slate-800 whitespace-pre-wrap">{printingPlan.problema}</p>
            </div>
            <div className="border border-slate-300 rounded-lg p-3">
              <div className="font-bold text-[#012499] mb-1">Causa Raiz</div>
              <p className="text-slate-800 whitespace-pre-wrap">{printingPlan.causa_raiz}</p>
            </div>
          </div>

          <div className="mb-4">
            <div className="text-xs font-bold text-[#012499] mb-1.5 uppercase tracking-wider">
              Plano de Ação · Padrão RPS Frota
            </div>
            <table className="w-full border-collapse border border-slate-400 text-[9px]">
              <thead>
                <tr className="bg-[#595959] text-white">
                  <th className="border border-slate-400 p-1 text-center">Área</th>
                  <th className="border border-slate-400 p-1 text-center">Reunião</th>
                  <th className="border border-slate-400 p-1 text-center">Responsável</th>
                  <th className="border border-slate-400 p-1 text-center">Indicador</th>
                  <th className="border border-slate-400 p-1 text-center">O que fazer</th>
                  <th className="border border-slate-400 p-1 text-center">Onde</th>
                  <th className="border border-slate-400 p-1 text-center">Início</th>
                  <th className="border border-slate-400 p-1 text-center">Final</th>
                  <th className="border border-slate-400 p-1 text-center">Prazo</th>
                  <th className="border border-slate-400 p-1 text-center">Atraso</th>
                  <th className="border border-slate-400 p-1 text-center">Status</th>
                  <th className="border border-slate-400 p-1 text-center">Farol</th>
                  <th className="border border-slate-400 p-1 text-center">Obs do Responsável:</th>
                </tr>
              </thead>
              <tbody>
                {printingPlan.acoes.map((a, idx) => {
                  const prazo = computePrazoAcao(a);
                  const atraso = computeAtrasoAcao(a);
                  const farol = computeFarolAcao(a);
                  return (
                    <tr key={idx}>
                      <td className="border border-slate-300 p-1 align-middle text-center font-semibold">
                        {PLANO_AREA_FIXA}
                      </td>
                      <td className="border border-slate-300 p-1 align-middle text-center font-semibold">
                        {PLANO_REUNIAO_FIXA}
                      </td>
                      <td className="border border-slate-300 p-1 align-middle text-center">{a.responsavel}</td>
                      <td className="border border-slate-300 p-1 align-middle text-center">{a.por_que}</td>
                      <td className="border border-slate-300 p-1 align-middle">{a.o_que}</td>
                      <td className="border border-slate-300 p-1 align-middle text-center font-semibold">
                        {PLANO_ONDE_FIXO}
                      </td>
                      <td className="border border-slate-300 p-1 align-middle text-center font-mono-tabular whitespace-nowrap">
                        {formatIsoDateToBr(a.inicio)}
                      </td>
                      <td className="border border-slate-300 p-1 align-middle text-center font-mono-tabular whitespace-nowrap">
                        {a.termino ? formatIsoDateToBr(a.termino) : 'Em aberto'}
                      </td>
                      <td className="border border-slate-300 p-1 align-middle text-center font-mono-tabular font-bold whitespace-nowrap">
                        {prazo}
                      </td>
                      <td className="border border-slate-300 p-1 align-middle text-center font-mono-tabular font-bold whitespace-nowrap">
                        {atraso.label}
                      </td>
                      <td className="border border-slate-300 p-1 align-middle text-center font-semibold">
                        {a.status}
                      </td>
                      <td className="border border-slate-300 p-1 align-middle text-center font-semibold">
                        {farol.label}
                      </td>
                      <td className="border border-slate-300 p-1 align-middle bg-[#FEF9C3]">{a.como}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="border border-slate-300 rounded-lg p-3">
              <div className="font-bold text-[#012499] mb-1">Ação Preventiva</div>
              <p className="text-slate-800 whitespace-pre-wrap">{printingPlan.acao_preventiva}</p>
            </div>
            <div className="border border-slate-300 rounded-lg p-3">
              <div className="font-bold text-[#012499] mb-1">Indicador</div>
              <p className="text-slate-800 whitespace-pre-wrap">
                {printingPlan.indicador_acompanhamento}
              </p>
            </div>
            <div className="border border-slate-300 rounded-lg p-3">
              <div className="font-bold text-[#012499] mb-1">Resultado Esperado</div>
              <p className="text-slate-800 whitespace-pre-wrap">
                {printingPlan.resultado_esperado}
              </p>
            </div>
          </div>

          {printingPlan.fotoEvidencia && (
            <div className="mt-4 border border-slate-300 rounded-lg p-3 break-inside-avoid">
              <div className="text-xs font-bold text-[#012499] mb-2 uppercase tracking-wider">
                Evidência Fotográfica {printingPlan.fotoNome ? `· ${printingPlan.fotoNome}` : ''}
              </div>
              <img
                src={printingPlan.fotoEvidencia}
                alt={printingPlan.fotoNome || 'Evidência fotográfica'}
                className="max-h-72 w-auto object-contain rounded border border-slate-200"
              />
            </div>
          )}
        </div>
      )}
    </>
  );
};
