import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  ClipboardEdit,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  TIPOS_MANUTENCAO_PLANO,
  compressEvidenceImageFile,
} from '../../services/planosAcaoFirestore';
import { TipoManutencaoPlano, Vehicle } from '../../types/fleet';

interface FormularioPlanoProps {
  veiculo: string;
  tipoManutencao: TipoManutencaoPlano;
  dataInicio: string;
  dataTermino: string;
  descricao: string;
  fotoEvidencia: string;
  fotoNome: string;
  vehicles: Vehicle[];
  generating: boolean;
  errorMessage: string | null;
  onChangeVeiculo: (val: string) => void;
  onChangeTipo: (val: TipoManutencaoPlano) => void;
  onChangeDataInicio: (val: string) => void;
  onChangeDataTermino: (val: string) => void;
  onChangeDescricao: (val: string) => void;
  onChangeFoto: (dataUrl: string, fileName: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onManualCreate?: () => void;
  readOnly?: boolean;
}

export const FormularioPlano: React.FC<FormularioPlanoProps> = ({
  veiculo,
  tipoManutencao,
  dataInicio,
  dataTermino,
  descricao,
  fotoEvidencia,
  fotoNome,
  vehicles,
  generating,
  errorMessage,
  onChangeVeiculo,
  onChangeTipo,
  onChangeDataInicio,
  onChangeDataTermino,
  onChangeDescricao,
  onChangeFoto,
  onSubmit,
  onManualCreate,
  readOnly = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const handleSelectedFile = async (file: File | undefined | null) => {
    if (!file) return;
    setPhotoError(null);
    setPhotoLoading(true);
    try {
      const { dataUrl, fileName } = await compressEvidenceImageFile(file);
      onChangeFoto(dataUrl, fileName);
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Erro ao processar a foto selecionada.'
      );
    } finally {
      setPhotoLoading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <section
      aria-labelledby="form-plano-acao-heading"
      className="rounded-xl bg-white border border-slate-200 shadow-xs p-4 sm:p-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3.5 border-b border-slate-100">
        <div>
          <h2
            id="form-plano-acao-heading"
            className="font-display text-[1.02rem] font-bold text-[#012499]"
          >
            Novo Plano de Ação · Padrão RPS Frota
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Gera <strong>1 ação por vez</strong> listada uma abaixo da outra na planilha (Área: <strong>FROTA</strong> · Reunião: <strong>RPS FROTA</strong> · Onde: <strong>GUARABIRA</strong>).
          </p>
        </div>
        <span className="text-[11px] font-semibold text-[#0231cc] bg-[#EEF4FC] border border-[#CFE0F5] rounded-md px-2.5 py-1 whitespace-nowrap">
          Fixo: FROTA · RPS FROTA · GUARABIRA
        </span>
      </div>

      {readOnly && (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
          Modo Visita: criação e edição de planos de ação desabilitadas (somente visualização).
        </div>
      )}

      <form onSubmit={onSubmit} className="mt-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label
              htmlFor="pa-veiculo"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Veículo / Equipamento <span className="text-rose-600">*</span>
            </label>
            <input
              id="pa-veiculo"
              type="text"
              list="pa-veiculos-sugestoes"
              value={veiculo}
              onChange={(e) => onChangeVeiculo(e.target.value)}
              placeholder="Ex.: Carro 2601"
              required
              disabled={generating}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5] disabled:bg-slate-50"
            />
            <datalist id="pa-veiculos-sugestoes">
              {vehicles.map((v) => (
                <option
                  key={v.id}
                  value={v.fleetNumber ? `${v.plate} (Frota ${v.fleetNumber})` : v.plate}
                >
                  {v.manufacturerModel}
                </option>
              ))}
            </datalist>
          </div>

          <div>
            <label
              htmlFor="pa-tipo"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Tipo de manutenção <span className="text-rose-600">*</span>
            </label>
            <select
              id="pa-tipo"
              value={tipoManutencao}
              onChange={(e) => onChangeTipo(e.target.value as TipoManutencaoPlano)}
              disabled={generating}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5] disabled:bg-slate-50"
            >
              {TIPOS_MANUTENCAO_PLANO.map((tipo) => (
                <option key={tipo} value={tipo}>
                  {tipo}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="pa-inicio"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Data de início <span className="text-rose-600">*</span>
            </label>
            <input
              id="pa-inicio"
              type="date"
              value={dataInicio}
              onChange={(e) => onChangeDataInicio(e.target.value)}
              required
              disabled={generating}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5] disabled:bg-slate-50"
            />
          </div>

          <div>
            <label
              htmlFor="pa-termino"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Data de término <span className="text-slate-400 font-normal">(opcional)</span>
            </label>
            <input
              id="pa-termino"
              type="date"
              value={dataTermino}
              min={dataInicio || undefined}
              onChange={(e) => onChangeDataTermino(e.target.value)}
              disabled={generating}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5] disabled:bg-slate-50"
            />
            {!dataTermino && (
              <p className="mt-1 text-[11px] text-slate-500">
                Sem término informado, o status inicial será &ldquo;Em andamento&rdquo;.
              </p>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor="pa-descricao"
            className="block text-xs font-semibold text-slate-700 mb-1"
          >
            Descrição do que foi feito <span className="text-rose-600">*</span>
          </label>
          <textarea
            id="pa-descricao"
            rows={3}
            value={descricao}
            onChange={(e) => onChangeDescricao(e.target.value)}
            placeholder='Ex.: Substituição da bomba d’água e correia do motor do carro 2601 após superaquecimento identificado no retorno de rota.'
            required
            disabled={generating}
            className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5] disabled:bg-slate-50 resize-y"
          />
        </div>

        {/* Anexo de Foto de Evidência */}
        <div>
          <span className="block text-xs font-semibold text-slate-700 mb-1">
            Foto de evidência <span className="text-rose-600">*</span>{' '}
            <span className="text-slate-500 font-normal">
              (obrigatória · comprova o serviço realizado)
            </span>
          </span>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleSelectedFile(e.target.files?.[0])}
            className="hidden"
            disabled={generating || photoLoading}
          />

          {fotoEvidencia ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={fotoEvidencia}
                  alt={fotoNome || 'Foto de evidência do serviço'}
                  className="h-20 w-28 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#012499] truncate">
                    {fotoNome || 'evidencia.jpg'}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Foto anexada como evidência visual do plano de ação (incluída ao salvar e no PDF).
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={generating || photoLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Trocar foto</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPhotoError(null);
                    onChangeFoto('', '');
                  }}
                  disabled={generating || photoLoading}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-700 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remover</span>
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                void handleSelectedFile(e.dataTransfer.files?.[0]);
              }}
              disabled={generating || photoLoading}
              className={`w-full flex flex-col sm:flex-row items-center justify-center gap-2.5 rounded-xl border border-dashed px-4 py-3.5 text-center transition-colors cursor-pointer disabled:opacity-60 ${
                dragActive
                  ? 'border-[#2455F5] bg-[#EEF4FC]'
                  : 'border-slate-300 bg-slate-50/60 hover:border-[#2455F5] hover:bg-[#F5F9FF]'
              }`}
            >
              {photoLoading ? (
                <>
                  <Loader2 className="w-4 h-4 text-[#2455F5] animate-spin shrink-0" />
                  <span className="text-xs font-semibold text-[#0231cc]">
                    Processando e otimizando foto...
                  </span>
                </>
              ) : (
                <>
                  <Camera className="w-4 h-4 text-[#1445EB] shrink-0" />
                  <span className="text-xs font-semibold text-[#012499]">
                    Clique para anexar uma foto ou arraste aqui
                  </span>
                  <span className="text-[11px] text-slate-500">
                    (JPG, PNG ou câmera do celular · sai no plano salvo e no PDF)
                  </span>
                </>
              )}
            </button>
          )}

          {photoError && (
            <p className="mt-1.5 text-xs text-rose-600 font-medium">{photoError}</p>
          )}
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
          {onManualCreate && (
            <button
              type="button"
              onClick={onManualCreate}
              disabled={generating || photoLoading || readOnly}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#012499] text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
            >
              <ClipboardEdit className="w-4 h-4 shrink-0 text-[#0231cc]" />
              <span>Preencher manualmente</span>
            </button>
          )}
          <button
            type="submit"
            disabled={generating || photoLoading || readOnly}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[40px] rounded-xl bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#2455F5] hover:brightness-110 text-white text-sm font-semibold shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer whitespace-nowrap"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>Gerando plano 5W2H...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>Gerar plano de ação com IA</span>
              </>
            )}
          </button>
        </div>
      </form>
    </section>
  );
};
