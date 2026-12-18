import React from 'react';
import { BellRing, ChevronRight, ExternalLink } from 'lucide-react';

export const PLATFORM_CARD_GRID_CLASS =
  'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4';

export const PLATFORM_MAIN_CARD_GRID_CLASS =
  'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5 lg:gap-7';

export interface PlatformCardProps {
  kicker: string;
  countLabel: string;
  title: string;
  subtitle: string;
  statusLabel?: string;
  actionLabel?: string;
  selected?: boolean;
  size?: 'default' | 'lg';
  externalUrl?: string;
  alertCount?: number;
  alertTone?: 'amber' | 'rose';
  onClick?: () => void;
}

export const PlatformCard: React.FC<PlatformCardProps> = ({
  kicker,
  countLabel,
  title,
  subtitle,
  statusLabel = 'Módulo ativo',
  actionLabel = 'Abrir',
  selected = false,
  size = 'default',
  externalUrl,
  alertCount = 0,
  alertTone = 'amber',
  onClick,
}) => {
  const isLarge = size === 'lg';
  const hasAlert = alertCount > 0;

  const cardClassName = `group relative flex flex-col justify-between ${
    isLarge
      ? 'min-h-[205px] sm:min-h-[225px] p-5 sm:p-6'
      : 'min-h-[176px] sm:min-h-[192px] p-4 sm:p-[1.125rem]'
  } rounded-xl border ${
    hasAlert
      ? alertTone === 'rose'
        ? 'border-rose-300 ring-2 ring-rose-300/80'
        : 'border-amber-300 ring-2 ring-amber-300/80'
      : 'border-[#0231cc]'
  } bg-gradient-to-br from-[#022BB0] via-[#0231cc] to-[#2455F5] text-left text-white shadow-[0_6px_14px_rgba(2,49,204,0.2)] hover:brightness-110 hover:-translate-y-0.5 hover:shadow-[0_10px_22px_rgba(2,49,204,0.3)] active:scale-[0.995] transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] ${
    selected ? 'ring-2 ring-[#38BDF8] brightness-110' : ''
  }`;

  const content = (
    <>
      {hasAlert && (
        <span
          className={`absolute -top-2.5 right-3 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-extrabold font-mono-tabular uppercase tracking-wide shadow-md border ${
            alertTone === 'rose'
              ? 'bg-rose-500 text-white border-rose-200'
              : 'bg-amber-400 text-amber-950 border-amber-200'
          }`}
        >
          <BellRing className="w-3 h-3 shrink-0" />
          <span>
            {alertCount} {alertCount === 1 ? 'alerta' : 'alertas'}
          </span>
        </span>
      )}

      <div className="flex items-center justify-between gap-2 pb-1">
        <span
          className={`${
            isLarge ? 'text-[0.94rem] sm:text-[1.02rem]' : 'text-[0.92rem] sm:text-[0.98rem]'
          } font-extrabold uppercase tracking-wide text-blue-100 truncate`}
        >
          {kicker}
        </span>
        <span
          className={`font-mono-tabular ${
            isLarge ? 'text-[1rem] sm:text-[1.08rem]' : 'text-[0.92rem] sm:text-[0.96rem]'
          } font-extrabold text-white whitespace-nowrap shrink-0`}
        >
          {countLabel}
        </span>
      </div>

      <div className={isLarge ? 'my-3' : 'my-2.5'}>
        <h3
          className={`font-display ${
            isLarge ? 'text-[1.1rem]' : 'text-[0.94rem]'
          } font-bold leading-snug tracking-[0.02em] [word-spacing:0.18em] text-white`}
        >
          {title}
        </h3>
        <p
          className={`${
            isLarge ? 'text-[0.82rem] mt-2' : 'text-[0.75rem] mt-1.5'
          } leading-snug text-blue-100/85 line-clamp-3`}
        >
          {subtitle}
        </p>
      </div>

      <div
        className={`${
          isLarge ? 'pt-3' : 'pt-2.5'
        } border-t border-white/15 flex items-center justify-between gap-2`}
      >
        <span
          className={`${
            isLarge ? 'text-[0.76rem]' : 'text-[0.7rem]'
          } font-medium text-blue-100/80`}
        >
          {statusLabel}
        </span>
        <span
          className={`inline-flex items-center gap-1 ${
            isLarge ? 'text-[0.82rem]' : 'text-[0.75rem]'
          } font-bold text-white whitespace-nowrap shrink-0`}
        >
          <span>{actionLabel}</span>
          {externalUrl ? (
            <ExternalLink
              className={`${
                isLarge ? 'w-4 h-4' : 'w-3.5 h-3.5'
              } transition-transform duration-150 group-hover:translate-x-0.5`}
            />
          ) : (
            <ChevronRight
              className={`${
                isLarge ? 'w-4 h-4' : 'w-3.5 h-3.5'
              } transition-transform duration-150 group-hover:translate-x-0.5`}
            />
          )}
        </span>
      </div>
    </>
  );

  if (externalUrl) {
    return (
      <a
        href={externalUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={cardClassName}
      >
        {content}
      </a>
    );
  }

  return (
    <button type="button" onClick={onClick} className={cardClassName}>
      {content}
    </button>
  );
};
