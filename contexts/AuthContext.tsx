import React, { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { User as AppUser, UserRole } from '../types';
import { signOutCurrentTab, supabase } from '../src/lib/supabase';
import { normalizeProfileRoleFromDb, type DbProfileRole } from '../lib/profileRole';

type ProfileRole = DbProfileRole;

interface Profile {
  id: string;
  role: ProfileRole;
  shop_id: string | null;
  professional_id: string | null;
  full_name: string | null;
  avatar_url: string | null;
  cpf_cnpj: string | null;
  phone: string | null;
}

function mapRole(role: ProfileRole): UserRole {
  const r = normalizeProfileRoleFromDb(role);
  if (r === 'admin') return 'ADMIN';
  if (r === 'barbearia') return 'SHOP';
  if (r === 'profissional') return 'STAFF';
  return 'CLIENT';
}

function toAppUser(profile: Profile | null, email: string): AppUser | null {
  if (!profile) return null;
  const name = (profile.full_name && profile.full_name.trim()) || email?.split('@')[0] || 'Usuário';
  return {
    id: profile.id,
    name: name.charAt(0).toUpperCase() + name.slice(1),
    email,
    role: mapRole(profile.role),
    shopId: profile.shop_id || undefined,
    professionalId: profile.professional_id || undefined,
    avatar: profile.avatar_url || undefined,
    cpfCnpj: profile.cpf_cnpj || undefined,
    phone: profile.phone || undefined,
  };
}

/** Sessão ativa mas linha em profiles não retornou (RLS/erro) — nunca tratar como cliente. */
function pendingAppUser(id: string, email: string): AppUser {
  const base = (email?.split('@')[0] || 'Usuário').trim() || 'Usuário';
  return {
    id,
    email: email || '',
    name: base.charAt(0).toUpperCase() + base.slice(1),
    role: 'PENDING',
  };
}

interface AuthContextValue {
  user: AppUser | null;
  profile: Profile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string) => Promise<{ error: string | null }>;
  signInWithGoogle: () => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateProfile: (data: { full_name?: string; avatar_url?: string; cpf_cnpj?: string; phone?: string }) => Promise<{ error: string | null }>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = useCallback(async (userId: string) => {
    const full =
      'id, role, shop_id, professional_id, full_name, avatar_url, phone';
    const [initial, document] = await Promise.all([
      supabase.from('profiles').select(full).eq('id', userId).maybeSingle(),
      supabase.rpc('get_own_profile_document'),
    ]);
    let res = initial;
    const cpfCnpj = typeof document.data === 'string' ? document.data : null;

    if (res.error) {
      const msg = (res.error.message || '').toLowerCase();
      const code = String(res.error.code || '');
      const maybeMissingProfessionalId =
        msg.includes('professional_id') ||
        (msg.includes('column') && msg.includes('does not exist')) ||
        code === '42703' ||
        code === 'PGRST204';
      if (maybeMissingProfessionalId) {
        res = await supabase
          .from('profiles')
          .select('id, role, shop_id, full_name, avatar_url, phone')
          .eq('id', userId)
          .maybeSingle();
        if (!res.error && res.data) {
          return {
            ...res.data,
            role: normalizeProfileRoleFromDb((res.data as Profile).role),
            professional_id: null,
            cpf_cnpj: cpfCnpj,
          } as Profile;
        }
      }
    }

    if (res.error) {
      console.error('[AuthContext] fetchProfile', res.error);
      const minimal = await supabase
        .from('profiles')
        .select('id, role, shop_id')
        .eq('id', userId)
        .maybeSingle();
      if (minimal.error || !minimal.data) {
        return null;
      }
      return {
        id: minimal.data.id,
        role: normalizeProfileRoleFromDb(minimal.data.role),
        shop_id: minimal.data.shop_id,
        professional_id: null,
        full_name: null,
        avatar_url: null,
        cpf_cnpj: cpfCnpj,
        phone: null,
      };
    }

    if (!res.data) return null;

    const row = res.data as Profile & { professional_id?: string | null };
    return {
      ...row,
      cpf_cnpj: cpfCnpj,
      role: normalizeProfileRoleFromDb(row.role),
      professional_id: row.professional_id ?? null,
    } as Profile;
  }, []);

  const activeUserId = useRef<string | null>(null);
  const profileRequest = useRef(0);

  const applySession = useCallback(async (user: { id: string; email?: string } | null, reloadProfile = false) => {
    const nextId = user?.id ?? null;
    const changed = activeUserId.current !== nextId;
    activeUserId.current = nextId;
    setSessionUserId(nextId);
    setEmail(user?.email ?? null);
    if (changed || !user) setProfile(null);
    if (!user) {
      profileRequest.current += 1;
      setLoading(false);
      return;
    }
    if (!changed && !reloadProfile) return;

    const request = ++profileRequest.current;
    if (changed) setLoading(true);
    try {
      const nextProfile = await fetchProfile(user.id);
      if (profileRequest.current === request) setProfile(nextProfile);
    } catch (error) {
      console.error('[AuthContext] fetchProfile', error);
    } finally {
      if (profileRequest.current === request) setLoading(false);
    }
  }, [fetchProfile]);

  const refreshProfile = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user.id === activeUserId.current) await applySession(session.user, true);
  }, [applySession]);

  useEffect(() => {
    let eventVersion = 0;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      // Token renewal does not reload the profile or unmount authenticated routes.
      if (event === 'TOKEN_REFRESHED' && session?.user.id === activeUserId.current) return;
      const version = ++eventVersion;
      // Supabase callbacks must return before making requests with the client.
      window.setTimeout(() => {
        if (version === eventVersion) void applySession(session?.user ?? null, event === 'USER_UPDATED');
      }, 0);
    });
    return () => {
      eventVersion += 1;
      profileRequest.current += 1;
      activeUserId.current = null;
      subscription.unsubscribe();
    };
  }, [applySession]);

  const signIn = useCallback(async (emailInput: string, password: string) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: emailInput, password });
      if (error) return { error: error.message };
      if (!data.session) return { error: 'Erro ao entrar.' };
      await applySession(data.session.user);
      return { error: null };
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Erro ao conectar. Tente novamente.' };
    }
  }, [applySession]);

  const signUp = useCallback(async (emailInput: string, password: string) => {
    try {
      const { data, error } = await supabase.auth.signUp({ email: emailInput, password });
      if (error) return { error: error.message };
      if (!data.user) return { error: 'Erro ao criar conta.' };
      if (data.session) await applySession(data.session.user);
      return { error: null };
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Erro ao conectar. Tente novamente.' };
    }
  }, [applySession]);

  const signInWithGoogle = useCallback(async () => {
    try {
      const redirectTo = `${window.location.origin}${window.location.pathname}${window.location.search}`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo },
      });
      if (error) return { error: error.message };
      return { error: null };
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Erro ao conectar. Tente novamente.' };
    }
  }, []);

  const signOut = useCallback(async () => {
    try {
      await signOutCurrentTab();
    } finally {
      await applySession(null);
    }
  }, [applySession]);

  const updateProfile = useCallback(async (data: { full_name?: string; avatar_url?: string; cpf_cnpj?: string; phone?: string }) => {
    const uid = profile?.id;
    if (!uid) return { error: 'Não autenticado.' };
    const { error } = await supabase.from('profiles').update(data).eq('id', uid);
    if (error) return { error: error.message };
    await refreshProfile();
    return { error: null };
  }, [profile?.id, refreshProfile]);

  const user: AppUser | null = useMemo(() => {
    if (!sessionUserId) return null;
    if (profile?.id === sessionUserId) return toAppUser(profile, email || '');
    return pendingAppUser(sessionUserId, email || '');
  }, [sessionUserId, profile, email]);

  return (
    <AuthContext.Provider value={{ user, profile, loading, signIn, signUp, signInWithGoogle, signOut, refreshProfile, updateProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
