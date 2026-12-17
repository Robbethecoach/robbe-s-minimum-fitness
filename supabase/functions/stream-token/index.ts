// Signed playback token for one exercise video on Cloudflare Stream.
// Members with access (and the admin) get a token that expires after a few hours, so a copied
// link stops working. Only videos linked to a library card can be played here (LURE lessons cannot).
// Self-contained (no _shared import) so it can be deployed on its own.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const admin = () =>
  createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
const userFrom = async (req: Request) => {
  const token = req.headers.get('Authorization')?.replace('Bearer ', '');
  if (!token) return null;
  const { data } = await admin().auth.getUser(token);
  return data.user ?? null;
};

const ACCOUNT_ID = Deno.env.get('CLOUDFLARE_ACCOUNT_ID') ?? '1d46239cb386425f9f34c221fb2a92a7';
const TTL_SECONDS = 6 * 60 * 60;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const user = await userFrom(req);
    if (!user) return json({ error: 'Sign in first.' }, 401);
    const db = admin();

    const [{ data: isAdmin }, { data: hasAccess }] = await Promise.all([
      db.rpc('has_role', { _user_id: user.id, _role: 'admin' }),
      db.rpc('has_access', { _user_id: user.id }),
    ]);
    if (!isAdmin && !hasAccess) return json({ error: 'No active membership.' }, 403);

    const { uid } = await req.json();
    if (typeof uid !== 'string' || !/^[a-f0-9]{32}$/.test(uid)) return json({ error: 'Unknown video.' }, 400);
    const { data: card } = await db.from('exercise_library').select('id').eq('stream_uid', uid).limit(1).maybeSingle();
    if (!card) return json({ error: 'Unknown video.' }, 404);

    const key = Deno.env.get('CLOUDFLARE_STREAM_TOKEN');
    if (!key) return json({ error: 'Video service not configured.' }, 500);
    const exp = Math.floor(Date.now() / 1000) + TTL_SECONDS;
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/stream/${uid}/token`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ exp, downloadable: false }),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.result?.token) {
      console.error('stream token failed', res.status, JSON.stringify(body?.errors ?? body));
      return json({ error: 'Video not available right now.' }, 502);
    }
    return json({ token: body.result.token, expiresAt: exp });
  } catch (e) {
    console.error(e);
    return json({ error: 'Something went wrong.' }, 500);
  }
});
