import { createClient } from '@supabase/supabase-js';
import { createTabAuthStorage } from './tabAuthStorage';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

const projectKey = supabaseUrl ? `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token` : 'smart-cria-auth';
const tabAuth = createTabAuthStorage(projectKey);

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('Supabase credentials missing. Ensure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are set.');
}

export const supabase = createClient(supabaseUrl || '', supabaseAnonKey || '', {
  auth: {
    storage: tabAuth.storage,
    storageKey: tabAuth.storageKey,
    // Keep the existing Google callback compatible with browser redirects.
    flowType: 'implicit',
    persistSession: true,
    autoRefreshToken: true,
  },
});

export async function signOutCurrentTab() {
  try {
    await supabase.auth.signOut({ scope: 'local' });
  } catch {
    // The tab must lose access even when the logout request fails offline.
  } finally {
    await tabAuth.clear();
    await supabase.realtime.setAuth();
  }
}
