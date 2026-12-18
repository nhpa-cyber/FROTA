import React from 'react';
import { AlertTriangle, Camera, ClipboardList } from 'lucide-react';
import {
  PLANO_AREA_FIXA,
  PLANO_ONDE_FIXO,
  PLANO_REUNIAO_FIXA,
  computeAtrasoAcao,
  computeFarolAcao,
  computePlanoStatus,
  computePrazoAcao,
  formatIsoDateToBr,
  isAcaoAtrasada,
} from '../../services/planosAcaoFirestore';
import { PlanoAcaoRecord } from '../../types/fleet';

interface TabelaPlanosProps {
  planos: PlanoAcaoRecord[];
  selectedPlanoId?: string | null;
  viewMode?: 'planos' | 'planilha';
  onSelectPlano: (plano: PlanoAcaoRecord) => void;
}

export const TabelaPlanos: React.FC<TabelaPlanosProps> = ({
  planos,
  selectedPlanoId,
  viewMode = 'planilha',
  onSelectPlano,
}) => {
  if (planos.length === 0) {
    return (
      <div className="py-10 px-4 text-center">
        <ClipboardList className="w-8 h-8 text-slate-300 mx-auto mb-2.5" />
        <p className="text-sm font-semibold text-slate-700">
          Nenhum plano de ação encontrado
        </p>
        <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
          Preencha o formulário acima para gerar um novo plano RPS Frota com IA ou ajuste os filtros ativos.
        </p>
      </div>
    );
  }

  if (viewMode === 'planilha') {
    const flattened = planos.flatMap((plano) =>
      plano.acoes.map((acao, actionIndex) => ({
        plano,
        acao,
        actionIndex,
      }))
    );

    return (
      <div className="overflow-x-auto border border-slate-400 rounded-lg">
        <table className="w-full min-w-[1440px] text-left border-collapse text-xs">
          <thead>
            <tr className="bg-[#595959] text-white text-[11px] font-semibold tracking-wide">
              <th className="py-2.5 px-2.5 border-r border-slate-400 text-center whitespace-nowrap">Área</th>
              <th className="py-2.5 px-2.5 border-r border-slate-400 text-center whitespace-nowrap">Reunião</th>
              <th className="py-2.5 px-2.5 border-r border-slate-400 text-center min-w-[130px]">Responsável</th>
              <th className="py-2.5 px-2.5 border-r border-slate-400 text-center min-w-[150px]">Indicador</th>
              <th className="py-2.5 px-2.5 border-r border-slate-400 text-center min-w-[240px]">O que fazer</th>
              <th className="py-2.5 px-2.5 border-r border-slate-400 text-center whitespace-nowrap">Onde</th>
              <th className="py-2.5 px-2.5 border-r border-slate-400 text-center whitespace-nowrap">Início</th>
              <th className="py-2.5 px-2.5 border-r border-slate-400 text-center whitespace-nowrap">Final</th>
              <th className="py-2.5 px-2.5 border-r border-slate-400 text-center whitespace-nowrap">Prazo</th>
              <th className="py-2.5 px-2.5 border-r border-slate-400 text-center whitespace-nowrap">Atraso</th>
              <th className="py-2.5 px-2.5 border-r border-slate-400 text-center whitespace-nowrap">Status</th>
              <th className="py-2.5 px-2.5 border-r border-slate-400 text-center whitespace-nowrap">Farol</th>
              <th className="py-2.5 px-2.5 text-center min-w-[215px]">Obs do Responsável:</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-300">
            {flattened.map(({ plano, acao, actionIndex }) => {
              const prazoLabel = computePrazoAcao(acao);
              const atrasoInfo = computeAtrasoAcao(acao);
              const farolInfo = computeFarolAcao(acao);
              const isSelected = selectedPlanoId === plano.id;

              return (
                <tr
                  key={`${plano.id}-${actionIndex}`}
                  onClick={() => onSelectPlano(plano)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectPlano(plano);
                    }
                  }}
                  tabIndex={0}
                  role="button"
                  aria-label={`Abrir plano ${plano.titulo} (${plano.veiculo})`}
                  className={`transition-colors cursor-pointer focus-visible:outline-none focus-visible:bg-blue-50/70 ${
                    atrasoInfo.atrasado
                      ? 'bg-rose-50/70 hover:bg-rose-100/70'
                      : isSelected
                        ? 'bg-blue-50/70 hover:bg-blue-50'
                        : acao.status === 'Concluída'
                          ? 'bg-emerald-50/20 hover:bg-emerald-50/45'
                          : 'bg-white hover:bg-slate-50'
                  }`}
                >
                  <td className="py-2.5 px-2.5 border-r border-slate-300 align-middle text-center font-bold text-[#012499] whitespace-nowrap">
                    {PLANO_AREA_FIXA}
                  </td>
                  <td className="py-2.5 px-2.5 border-r border-slate-300 align-middle text-center font-bold text-[#012499] whitespace-nowrap">
                    {PLANO_REUNIAO_FIXA}
                  </td>
                  <td className="py-2.5 px-2.5 border-r border-slate-300 align-middle text-center font-medium text-slate-800">
                    {acao.responsavel}
                  </td>
                  <td className="py-2.5 px-2.5 border-r border-slate-300 align-middle text-center text-slate-700">
                    {acao.por_que}
                  </td>
                  <td className="py-2.5 px-2.5 border-r border-slate-300 align-middle text-slate-900">
                    <div className="font-medium leading-snug">{acao.o_que}</div>
                  </td>
                  <td className="py-2.5 px-2.5 border-r border-slate-300 align-middle text-center font-bold text-[#012499] whitespace-nowrap">
                    {PLANO_ONDE_FIXO}
                  </td>
                  <td className="py-2.5 px-2.5 border-r border-slate-300 align-middle text-center font-mono-tabular text-slate-700 whitespace-nowrap">
                    {formatIsoDateToBr(acao.inicio) || '—'}
                  </td>
                  <td className="py-2.5 px-2.5 border-r border-slate-300 align-middle text-center font-mono-tabular text-slate-700 whitespace-nowrap">
                    {acao.termino ? formatIsoDateToBr(acao.termino) : 'Em aberto'}
                  </td>
                  <td className="py-2.5 px-2.5 border-r border-slate-300 align-middle text-center font-mono-tabular font-bold text-slate-800 whitespace-nowrap">
                    {prazoLabel}
                  </td>
                  <td
                    className={`py-2.5 px-2.5 border-r border-slate-300 align-middle text-center font-mono-tabular font-bold whitespace-nowrap ${
                      atrasoInfo.atrasado ? 'bg-rose-100 text-rose-800' : 'text-slate-700'
                    }`}
                  >
                    {atrasoInfo.label}
                  </td>
                  <td className="py-2.5 px-2.5 border-r border-slate-300 align-middle text-center font-semibold whitespace-nowrap">
                    <span
                      className={
                        atrasoInfo.atrasado
                          ? 'text-rose-700'
                          : acao.status === 'Concluída'
                            ? 'text-emerald-700'
                            : 'text-[#0231cc]'
                      }
                    >
                      {acao.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-2.5 border-r border-slate-300 align-middle text-center whitespace-nowrap">
                    <span className="inline-flex items-center justify-center gap-1.5 font-semibold text-slate-800">
                      <span
                        aria-hidden="true"
                        className={`w-3 h-3 rounded-full shrink-0 ${
                          farolInfo.cor === 'Verde'
                            ? 'bg-emerald-500'
                            : farolInfo.cor === 'Amarelo'
                              ? 'bg-amber-400'
                              : 'bg-rose-600'
                        }`}
                      />
                      <span>{farolInfo.label}</span>
                    </span>
                  </td>
                  <td className="py-2.5 px-2.5 align-middle text-slate-800 bg-[#FEF9C3]">
                    {acao.como}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto -mx-4 sm:-mx-5 px-4 sm:px-5">
      <table className="w-full min-w-[720px] text-left border-collapse">
        <thead>
          <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            <th className="py-2.5 pr-3">Veículo</th>
            <th className="py-2.5 px-3">Tipo</th>
            <th className="py-2.5 px-3">Início</th>
            <th className="py-2.5 px-3">Término</th>
            <th className="py-2.5 px-3">Status</th>
            <th className="py-2.5 pl-3 text-right">Nº de ações</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 text-sm">
          {planos.map((plano) => {
            const statusGeral = computePlanoStatus(plano);
            const atrasadasCount = plano.acoes.filter((a) => isAcaoAtrasada(a)).length;
            const concluidasCount = plano.acoes.filter((a) => a.status === 'Concluída').length;
            const hasOverdue = atrasadasCount > 0;
            const isSelected = selectedPlanoId === plano.id;

            return (
              <tr
                key={plano.id}
                onClick={() => onSelectPlano(plano)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectPlano(plano);
                  }
                }}
                tabIndex={0}
                role="button"
                aria-label={`Abrir detalhes do plano ${plano.titulo} para ${plano.veiculo}`}
                className={`transition-colors cursor-pointer focus-visible:outline-none focus-visible:bg-blue-50/70 ${
                  hasOverdue
                    ? 'bg-rose-50/70 hover:bg-rose-100/70'
                    : isSelected
                      ? 'bg-blue-50/70 hover:bg-blue-50'
                      : 'hover:bg-slate-50'
                }`}
              >
                <td className="py-3 pr-3 align-middle">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#012499] leading-snug">
                      {plano.veiculo}
                    </span>
                    {plano.fotoEvidencia && (
                      <span
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500"
                        title="Plano com evidência fotográfica"
                      >
                        <Camera className="w-3 h-3 text-[#1445EB]" />
                        <span>Foto</span>
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 truncate max-w-[260px]">
                    {plano.titulo}
                  </div>
                </td>

                <td className="py-3 px-3 align-middle text-xs font-medium text-slate-700 whitespace-nowrap">
                  {plano.tipoManutencao}
                </td>

                <td className="py-3 px-3 align-middle text-xs font-mono-tabular text-slate-700 whitespace-nowrap">
                  {formatIsoDateToBr(plano.dataInicio) || '—'}
                </td>

                <td className="py-3 px-3 align-middle text-xs font-mono-tabular text-slate-700 whitespace-nowrap">
                  {plano.dataTermino ? formatIsoDateToBr(plano.dataTermino) : 'Em andamento'}
                </td>

                <td className="py-3 px-3 align-middle whitespace-nowrap">
                  {hasOverdue ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>
                        Atrasado ({atrasadasCount} {atrasadasCount === 1 ? 'ação vencida' : 'ações vencidas'})
                      </span>
                    </span>
                  ) : statusGeral === 'Concluído' ? (
                    <span className="text-xs font-bold text-emerald-700">Concluído</span>
                  ) : (
                    <span className="text-xs font-bold text-[#1445EB]">Em andamento</span>
                  )}
                </td>

                <td className="py-3 pl-3 align-middle text-right font-mono-tabular text-xs font-semibold text-slate-700 whitespace-nowrap">
                  {concluidasCount}/{plano.acoes.length}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
