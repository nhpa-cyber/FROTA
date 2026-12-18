import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { PauBrasilTreeMark } from './Sidebar';
import fleetTruckImg from '../assets/images/fleet_delivery_truck_1795777643031.jpg';

import { RegisteredUser } from './UserSettingsModal';

interface LoginScreenProps {
  users: RegisteredUser[];
  onLogin: (user: RegisteredUser) => void;
}

const FALLBACK_MASTER_USER: RegisteredUser = {
  matricula: 'G1009',
  senha: 'Frota01',
  name: 'Gestor Frota',
  role: 'usuario',
  isSystemDefault: true,
};

export const LoginScreen: React.FC<LoginScreenProps> = ({ users, onLogin }) => {
  const [matricula, setMatricula] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [bgImgError, setBgImgError] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedMatricula = matricula.trim().toUpperCase();
    if (!normalizedMatricula || !password) {
      setNotice(null);
      setErrorMsg('Por favor, preencha a matrícula e a senha para acessar.');
      return;
    }
    const matchedUser =
      users.find(
        (u) =>
          u.matricula.trim().toUpperCase() === normalizedMatricula &&
          u.senha === password
      ) ??
      (normalizedMatricula === FALLBACK_MASTER_USER.matricula &&
      password === FALLBACK_MASTER_USER.senha
        ? FALLBACK_MASTER_USER
        : undefined);

    if (!matchedUser) {
      setNotice(null);
      setErrorMsg('Matrícula ou senha inválidas. Verifique seus dados e tente novamente.');
      return;
    }
    setErrorMsg(null);
    setNotice(null);
    onLogin(matchedUser);
  };

  const handleSupport = () => {
    setErrorMsg(null);
    setNotice('Atendimento ao suporte Pau Brasil disponível pelo canal interno da equipe.');
  };

  const handleForgot = () => {
    setErrorMsg(null);
    setNotice(
      matricula.trim()
        ? `Solicitação de recuperação registrada para a matrícula ${matricula.trim().toUpperCase()}.`
        : 'Informe sua matrícula acima ou procure a gestão de frota para redefinir a senha.'
    );
  };

  return (
    <div className="min-h-[100dvh] w-full bg-gradient-to-br from-[#D9E3F0] via-[#CEDAE9] to-[#C2D1E5] flex items-center justify-center p-4 sm:p-8">
      <div className="mx-auto my-auto w-full max-w-[880px] rounded-2xl bg-white border-2 border-[#B6C6DC] shadow-[0_22px_56px_rgba(2,49,204,0.20),0_6px_16px_rgba(15,23,42,0.08)] p-4 sm:p-5 lg:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch">
        {/* Left Form Section */}
        <div className="lg:col-span-5 px-1 sm:px-2 py-2 sm:py-3 flex flex-col items-center justify-center">
          <div className="w-full max-w-[320px] mx-auto">
            <div className="space-y-1 mb-4">
              <h1 className="font-display text-xl sm:text-[1.4rem] font-bold text-slate-900 tracking-tight">
                Entrar
              </h1>
              <p className="text-xs text-slate-600">
                Insira seus Dados para acessar a Plataforma.
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mb-3 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700"
              >
                {errorMsg}
              </div>
            )}

            {notice && (
              <div className="mb-3 px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 text-xs font-medium text-[#0231cc]">
                {notice}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label
                  htmlFor="login-matricula"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Matrícula*
                </label>
                <input
                  id="login-matricula"
                  type="text"
                  autoComplete="username"
                  value={matricula}
                  onChange={(e) => {
                    setMatricula(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                    if (notice) setNotice(null);
                  }}
                  placeholder="Digite sua Matrícula"
                  className="w-full h-10 px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0231cc] focus:ring-2 focus:ring-[#0231cc]/15 focus:outline-none transition-all"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Senha*
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                      if (notice) setNotice(null);
                    }}
                    placeholder="Digite a sua Senha"
                    className="w-full h-10 pl-3.5 pr-10 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0231cc] focus:ring-2 focus:ring-[#0231cc]/15 focus:outline-none transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-700 hover:text-[#0231cc] cursor-pointer"
                  >
                    {showPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="w-full h-10 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-sm font-semibold shadow-md shadow-[#0231cc]/20 transition-all cursor-pointer"
              >
                Acessar Conta
              </button>
            </form>

            <div className="my-3 border-t border-slate-200" />

            <div className="space-y-2.5 text-center">
              <button
                type="button"
                onClick={handleForgot}
                className="w-full h-9 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium transition-colors cursor-pointer"
              >
                Esqueci a Senha
              </button>
              <div>
                <button
                  type="button"
                  onClick={handleSupport}
                  className="text-xs font-semibold text-slate-800 hover:text-[#0231cc] hover:underline cursor-pointer"
                >
                  Conversar com o Suporte
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right Visual Brand Panel with Fleet Truck Photo */}
        <div className="lg:col-span-7 relative min-h-[280px] sm:min-h-[360px] lg:min-h-[410px] rounded-xl overflow-hidden bg-[#0231cc] p-5 sm:p-6 flex flex-col justify-between text-white">
          {!bgImgError && (
            <img
              src={fleetTruckImg}
              alt="Caminhão da frota Pau Brasil Distribuidora Ambev em operação logística"
              referrerPolicy="no-referrer"
              onError={() => setBgImgError(true)}
              className="absolute inset-0 w-full h-full object-cover object-[72%_center] pointer-events-none select-none"
            />
          )}

          {/* Measured directional contrast scrims keeping truck sharp on the right and text crisp on the left */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#0231cc]/92 via-[#0231cc]/68 to-[#0231cc]/20 pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#01208A]/85 via-transparent to-[#0231cc]/55 pointer-events-none"
          />

          {/* Top header bar */}
          <div className="relative z-10 flex items-center justify-between text-[10.5px] text-blue-100/90">
            <span className="font-semibold tracking-wider uppercase">
              Portal Operacional de Frota
            </span>
            <span className="font-mono tabular-nums">Brejo · PB</span>
          </div>

          {/* Center-left brand & fleet message */}
          <div className="relative z-10 my-4 flex flex-col items-start gap-4 max-w-sm">
            <div className="flex flex-col items-start">
              <PauBrasilTreeMark className="w-10 h-10 mb-1.5 drop-shadow-md" />
              <div className="text-lg tracking-[0.16em] text-white leading-none drop-shadow-sm">
                <span className="font-light">PAU</span>
                <span className="font-extrabold">BRASIL</span>
              </div>
              <span className="text-xs font-semibold text-blue-100 mt-1 tracking-wide">
                distribuidora ambev
              </span>
            </div>

            <div className="space-y-2">
              <div className="w-14 h-1 rounded-full bg-emerald-400" />
              <h2 className="font-display text-xl sm:text-[1.45rem] font-extrabold tracking-tight leading-[1.15] [text-wrap:balance] drop-shadow-sm">
                Disponibilidade de Frota Pau Brasil Brejo
              </h2>
            </div>
          </div>

          <div className="relative z-10 pt-3 border-t border-white/20 flex items-center justify-between text-[10.5px] text-blue-100/85">
            <span>Pau Brasil Distribuidora Ambev</span>
            <span>Padrão DPO · Gestão de Frota</span>
          </div>
        </div>
      </div>
    </div>
  );
};
