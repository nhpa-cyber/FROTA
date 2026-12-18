import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, Share2, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    if (!showGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showGuide]);

  if (isInstalled) {
    return null;
  }

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 3000);
    } catch {
      setCopiedUrl(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (isInstallable) {
            void install();
          } else {
            setShowGuide(true);
          }
        }}
        title="Instalar atalho do sistema no celular ou computador"
        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-xl bg-[#EEF4FC] hover:bg-[#DFEBFB] border border-[#CFE0F5] text-[#0231cc] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        {isInstallable ? (
          <Download className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>{isInstallable ? 'Instalar App' : 'Baixar no Celular'}</span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Como instalar o aplicativo no celular"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#F8FAFD] border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#0231cc]" />
                <h3 className="font-display text-sm font-bold text-[#012499]">
                  {isIOS ? 'Instalar no iPhone / iPad' : 'Deixar o App Baixado no Celular'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Fechar instruções"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-slate-700">
              <p className="text-slate-600 leading-relaxed">
                O sistema já está preparado como aplicativo web (PWA) com cache offline e ícone na tela inicial do celular, sem precisar baixar APK.
              </p>

              {isIOS ? (
                <div className="rounded-xl bg-[#F4F8FD] border border-blue-100 p-3.5 space-y-2">
                  <div className="font-bold text-[#012499] flex items-center gap-1.5">
                    <Share2 className="w-3.5 h-3.5" />
                    <span>No Safari (iPhone / iPad):</span>
                  </div>
                  <ol className="list-decimal list-inside space-y-1.5 text-slate-700">
                    <li>
                      Abra o link do sistema diretamente no navegador <strong>Safari</strong>.
                    </li>
                    <li>
                      Toque no botão <strong>Compartilhar</strong> na barra inferior.
                    </li>
                    <li>
                      Role para baixo e toque em <strong>Adicionar à Tela de Início</strong>.
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-xl bg-[#F4F8FD] border border-blue-100 p-3.5 space-y-2">
                    <div className="font-bold text-[#012499]">
                      No Chrome (Android):
                    </div>
                    <ol className="list-decimal list-inside space-y-1.5 text-slate-700">
                      <li>
                        Abra o link direto do sistema em uma aba normal do <strong>Google Chrome</strong> no celular.
                      </li>
                      <li>
                        Toque no menu <strong>⋮</strong> (canto superior direito).
                      </li>
                      <li>
                        Toque em <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong>.
                      </li>
                    </ol>
                  </div>

                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5">
                    <div className="font-bold text-slate-800">
                      No Safari (iPhone / iPad):
                    </div>
                    <p className="text-slate-600">
                      Toque em <strong>Compartilhar</strong> e depois em <strong>Adicionar à Tela de Início</strong>.
                    </p>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#012499] cursor-pointer"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Link copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar link para abrir no celular</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="px-4 py-2 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-semibold cursor-pointer"
                >
                  Entendi
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
