const SUPABASE_ESM_URL = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

let sdkPromise = null;
const clients = new Map();

export async function getSupabaseClient(supabaseUrl, supabaseAnonKey) {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Supabase URL and Anon Key are required.");
  }
  const cacheKey = `${supabaseUrl}::${supabaseAnonKey}`;
  if (clients.has(cacheKey)) return clients.get(cacheKey);

  if (!sdkPromise) {
    sdkPromise = import(SUPABASE_ESM_URL);
  }
  const { createClient } = await sdkPromise;
  const client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      detectSessionInUrl: true,
      persistSession: true,
      autoRefreshToken: true,
    },
  });
  clients.set(cacheKey, client);
  return client;
}

export function extractGithubUserFromSupabaseSession(session) {
  const meta = session?.user?.user_metadata || {};
  const login = meta.user_name || meta.preferred_username || meta.username || "";
  if (!login) return null;
  return {
    id: session?.user?.id || "",
    login,
    name: meta.full_name || meta.name || login,
    avatar_url: meta.avatar_url || "",
    html_url: `https://github.com/${login}`,
  };
}

export async function initSupabaseAuth({ supabaseUrl, supabaseAnonKey, onSession }) {
  if (!supabaseUrl || !supabaseAnonKey) return null;
  const supabase = await getSupabaseClient(supabaseUrl, supabaseAnonKey);

  supabase.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT") {
      onSession?.({ event, token: null, user: null, hasSupabaseSession: false });
      return;
    }
    if (session?.user) {
      onSession?.({
        event,
        token: session.provider_token || null,
        user: extractGithubUserFromSupabaseSession(session),
        hasSupabaseSession: true,
      });
    }
  });

  const { data } = await supabase.auth.getSession();
  const session = data?.session;
  if (session?.user) {
    return {
      token: session.provider_token || null,
      user: extractGithubUserFromSupabaseSession(session),
      hasSupabaseSession: true,
    };
  }
  return null;
}

export async function startSupabaseGithubOAuth({ supabaseUrl, supabaseAnonKey }) {
  const supabase = await getSupabaseClient(supabaseUrl, supabaseAnonKey);
  const redirectTo = `${window.location.origin}${window.location.pathname}`;
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "github",
    options: {
      redirectTo,
      scopes: "public_repo read:user",
    },
  });
  if (error) throw error;
}

export async function signOutSupabase({ supabaseUrl, supabaseAnonKey }) {
  if (!supabaseUrl || !supabaseAnonKey) return;
  try {
    const supabase = await getSupabaseClient(supabaseUrl, supabaseAnonKey);
    await supabase.auth.signOut();
  } catch {
    // Ignore sign-out errors if no active session
  }
}
