// =====================================================================
//  FortDay "stripe" Edge Function: Stripe calls it (a webhook) when someone finishes paying for a FortBux pack.
//
//  It checks the request really came from Stripe (the Stripe-Signature header, signed with the webhook's signing
//  secret), works out the pack from the price paid, and calls credit_purchase in the database with the service role
//  key that Supabase gives it. credit_purchase records each checkout once and leaves the FortBux waiting for the
//  player, whose game collects them (claim_gifts). The game itself can never add bought FortBux.
//
//  The player's account id arrives as the checkout's client_reference_id: the game adds it to the Payment Link.
//
//  Secret (Supabase → Edge Functions → Secrets): STRIPE_WEBHOOK_SECRET (whsec_…). Deploy with Verify JWT OFF,
//  because Stripe does not sign in to Supabase. Setup steps: "Selling FortBux" in supabase/SETUP.md.
// =====================================================================

// the packs by what they cost, in US cents. Keep these the same as BUX_PACKS in src/89f_buxshop.js.
const PACKS: Record<number, number> = { 99: 1000, 249: 2800, 499: 5000, 999: 13500 };
const TOLERANCE = 300;   // seconds: an older signed request is refused, so a copied one can't be replayed later

const SECRET = Deno.env.get('STRIPE_WEBHOOK_SECRET') || '';
const SB_URL = Deno.env.get('SUPABASE_URL') || '';
const SB_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
function same(a: string, b: string) {   // compares in the same time whatever matches
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
// Stripe-Signature: t=<seconds>,v1=<hex HMAC-SHA256 of "<t>.<body>">[,v1=…]
async function fromStripe(header: string, body: string) {
  let t = '', sigs: string[] = [];
  for (const part of header.split(',')) {
    const [k, v] = part.split('=', 2);
    if (k === 't') t = v; else if (k === 'v1' && v) sigs.push(v);
  }
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - Number(t)) > TOLERANCE) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const want = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(t + '.' + body)));
  return sigs.some((s) => same(s, want));
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply(405, { error: 'POST only' });
  if (!SECRET || !SB_URL || !SB_KEY) return reply(500, { error: 'Not set up yet (STRIPE_WEBHOOK_SECRET is missing).' });
  const body = await req.text();
  if (!(await fromStripe(req.headers.get('stripe-signature') || '', body))) return reply(400, { error: 'Bad signature' });

  let ev: any; try { ev = JSON.parse(body); } catch { return reply(400, { error: 'Bad JSON' }); }
  // a card payment finishes as checkout.session.completed; slower ways to pay finish later, as ..._async_payment_succeeded
  const done = ev.type === 'checkout.session.completed' || ev.type === 'checkout.session.async_payment_succeeded';
  const s = ev.data && ev.data.object;
  if (!done || !s || s.object !== 'checkout.session') return reply(200, { ignored: ev.type });
  if (s.payment_status !== 'paid') return reply(200, { waiting: true });   // not paid yet: Stripe tells us again when it is

  const user = String(s.client_reference_id || ''), cents = Number(s.amount_subtotal), currency = String(s.currency || '');
  const bux = currency === 'usd' ? PACKS[cents] : undefined;
  if (!UUID.test(user) || !bux) {
    console.error('FortBux checkout not credited', { session: s.id, user, cents, currency });
    return reply(200, { credited: false });   // a 200, so Stripe doesn't keep resending something that can never work
  }

  const r = await fetch(SB_URL + '/rest/v1/rpc/credit_purchase', {
    method: 'POST',
    headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_session: String(s.id), p_user: user, p_bux: bux, p_amount: Number(s.amount_total) || cents, p_currency: currency }),
  });
  if (!r.ok) {
    console.error('credit_purchase failed', r.status, await r.text());
    return reply(500, { error: 'Could not credit' });   // Stripe tries again later
  }
  const out = await r.json();
  if (!out.ok) console.error('FortBux checkout for an unknown player', { session: s.id, user });
  return reply(200, out);
});
