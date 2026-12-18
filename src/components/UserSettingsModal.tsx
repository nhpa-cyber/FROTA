import React, { useState } from 'react';
import {
  Eye,
  Lock,
  LogOut,
  Shield,
  Trash2,
  User,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';

export interface RegisteredUser {
  matricula: string;
  senha: string;
  role: 'usuario' | 'visita';
  name: string;
  isSystemDefault?: boolean;
}

interface UserSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  users: RegisteredUser[];
  onAddUser: (user: RegisteredUser) => void;
  onDeleteUser: (matricula: string) => void;
  currentRole: 'usuario' | 'visita';
  sessionBaseRole: 'usuario' | 'visita';
  currentUserName: string;
  currentUserMatricula: string;
  onSwitchRole: (role: 'usuario' | 'visita', name?: string, matricula?: string) => void;
  onLogout: () => void;
}

export const UserSettingsModal: React.FC<UserSettingsModalProps> = ({
  isOpen,
  onClose,
  users,
  onAddUser,
  onDeleteUser,
  currentRole,
  sessionBaseRole,
  currentUserName,
  currentUserMatricula,
  onSwitchRole,
  onLogout,
}) => {
  const [matricula, setMatricula] = useState('');
  const [senha, setSenha] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<'usuario' | 'visita'>('usuario');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  if (!isOpen) return null;

  const canManageUsers = currentRole === 'usuario';
  const canReturnToUserPreview = sessionBaseRole === 'usuario' && currentRole === 'visita';

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageUsers) {
      setError('Modo Visita: apenas usuários com permissão podem cadastrar acessos.');
      return;
    }

    setError('');
    setSuccess('');

    const cleanMatricula = matricula.trim().toUpperCase();
    const cleanSenha = senha.trim();
    const cleanName =
      name.trim() || `${role === 'usuario' ? 'Usuário' : 'Visita'} ${cleanMatricula}`;

    if (!cleanMatricula || !cleanSenha) {
      setError('Preencha a matrícula e a senha para cadastrar.');
      return;
    }

    if (users.some((u) => u.matricula.toUpperCase() === cleanMatricula)) {
      setError('Esta matrícula já está cadastrada.');
      return;
    }

    onAddUser({
      matricula: cleanMatricula,
      senha: cleanSenha,
      name: cleanName,
      role,
    });

    setSuccess(
      `Acesso ${cleanMatricula} (${role === 'usuario' ? 'Usuário' : 'Visita'}) cadastrado com sucesso!`
    );
    setMatricula('');
    setSenha('');
    setName('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="relative max-w-lg w-full rounded-2xl bg-white shadow-2xl overflow-hidden border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white">
          <div className="flex items-center gap-2.5">
            <Shield className="w-4 h-4 text-blue-200" />
            <div>
              <h3 className="font-display text-sm font-bold leading-tight">
                Mini Configurações · Acessos
              </h3>
              <p className="text-[11px] text-blue-100/80">
                Cadastro de Usuário e Módulo Visita (somente leitura)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar configurações"
            className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Active Session Card */}
          <div
            className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
              currentRole === 'usuario'
                ? 'bg-blue-50/80 border-blue-200'
                : 'bg-amber-50/90 border-amber-200'
            }`}
          >
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Sessão Atual · Mat. {currentUserMatricula}
              </div>
              <div className="text-xs font-bold text-[#012499] mt-0.5 flex items-center gap-1.5">
                {currentRole === 'usuario' ? (
                  <UserCheck className="w-4 h-4 text-[#2455F5] shrink-0" />
                ) : (
                  <Eye className="w-4 h-4 text-amber-700 shrink-0" />
                )}
                <span className="truncate">
                  {currentUserName} —{' '}
                  {currentRole === 'usuario'
                    ? 'Módulo Usuário (Alterações liberadas)'
                    : 'Módulo Visita (Somente leitura)'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {sessionBaseRole === 'usuario' && (
                <div className="flex items-center gap-1 rounded-lg bg-white/80 p-0.5 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => onSwitchRole('usuario')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                      currentRole === 'usuario'
                        ? 'bg-[#0231cc] text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Usuário
                  </button>
                  <button
                    type="button"
                    onClick={() => onSwitchRole('visita')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                      currentRole === 'visita'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Visita
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLogout();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold cursor-pointer transition-colors"
                title="Sair da conta atual"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sair</span>
              </button>
            </div>
          </div>

          {!canManageUsers ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-2">
              <div className="flex items-center gap-2 font-bold">
                <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Modo Visita Ativo (Somente Visualização)</span>
              </div>
              <p className="text-amber-800/90 leading-relaxed">
                No módulo <strong>Visita</strong>, nenhuma alteração pode ser feita na plataforma,
                incluindo cadastro ou exclusão de usuários.
              </p>
              {canReturnToUserPreview && (
                <button
                  type="button"
                  onClick={() => onSwitchRole('usuario')}
                  className="px-3 py-1.5 rounded-lg bg-[#0231cc] text-white text-xs font-bold hover:bg-[#2455F5] cursor-pointer"
                >
                  Voltar ao Modo Usuário
                </button>
              )}
            </div>
          ) : (
            <form
              onSubmit={handleRegister}
              className="space-y-3.5 rounded-xl border border-slate-200 p-4 bg-slate-50/70"
            >
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#2455F5]" />
                <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#012499]">
                  Cadastrar Novo Acesso
                </h4>
              </div>

              {error && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 font-semibold">
                  {error}
                </div>
              )}
              {success && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-700 font-semibold">
                  {success}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Matrícula *
                  </label>
                  <input
                    type="text"
                    value={matricula}
                    onChange={(e) => setMatricula(e.target.value)}
                    placeholder="Ex: G1010"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono-tabular uppercase focus:outline-none focus:border-[#2455F5]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Senha *
                  </label>
                  <input
                    type="password"
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
                    placeholder="Digite a senha"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#2455F5]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Nome (opcional)
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: João Silva / Auditoria Ambev"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#2455F5]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1.5">
                  Módulo de Acesso *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRole('usuario')}
                    className={`rounded-xl border-2 p-2.5 text-left transition-all cursor-pointer ${
                      role === 'usuario'
                        ? 'border-[#2455F5] bg-blue-50/70'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#012499]">
                      <UserCheck className="w-3.5 h-3.5 text-[#2455F5]" />
                      <span>Usuário</span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Usa a plataforma normalmente (pode criar e editar).
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRole('visita')}
                    className={`rounded-xl border-2 p-2.5 text-left transition-all cursor-pointer ${
                      role === 'visita'
                        ? 'border-amber-500 bg-amber-50/80'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                      <Eye className="w-3.5 h-3.5 text-amber-700" />
                      <span>Visita</span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Somente visualização (sem nenhuma alteração).
                    </p>
                  </button>
                </div>
              </div>

              <div className="pt-1 flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#0231cc] text-white text-xs font-bold hover:bg-[#2455F5] cursor-pointer shadow-sm transition-colors"
                >
                  Salvar Cadastro
                </button>
              </div>
            </form>
          )}

          {/* Registered Users List */}
          <div>
            <h4 className="font-display text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
              Acessos Cadastrados ({users.length})
            </h4>
            <div className="rounded-xl border border-slate-200 overflow-hidden divide-y divide-slate-100 max-h-48 overflow-y-auto">
              {users.map((u) => (
                <div
                  key={u.matricula}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs bg-white hover:bg-slate-50"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`p-1.5 rounded-lg shrink-0 ${
                        u.role === 'usuario'
                          ? 'bg-blue-50 text-[#2455F5]'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {u.role === 'usuario' ? (
                        <User className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{u.name}</div>
                      <div className="font-mono-tabular text-slate-500 text-[11px]">
                        Matrícula: {u.matricula}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-md font-bold text-[10px] uppercase ${
                        u.role === 'usuario'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {u.role === 'usuario' ? 'Usuário' : 'Visita'}
                    </span>

                    {canManageUsers && (
                      <button
                        type="button"
                        onClick={() => onSwitchRole(u.role, u.name, u.matricula)}
                        className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px] cursor-pointer"
                      >
                        Testar
                      </button>
                    )}

                    {canManageUsers && !u.isSystemDefault && (
                      <button
                        type="button"
                        onClick={() => onDeleteUser(u.matricula)}
                        title="Remover acesso"
                        aria-label={`Remover ${u.matricula}`}
                        className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
