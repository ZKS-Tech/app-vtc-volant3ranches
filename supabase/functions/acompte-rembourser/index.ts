// Fonction serveur « acompte-rembourser » : rembourse l'acompte d'une course annulée, selon ce que la
// base a décidé (CGV : client à plus de 24 h ou annulation par Fabrice → remboursé ; sinon conservé).
// Appelée par l'application juste après une annulation, et par le bouton « Rembourser » de Fabrice
// si besoin. Sans effet s'il n'y a rien à rembourser.
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';

const SUMUP = 'https://api.sumup.com';
// Raison lisible d'un refus de SumUp (« detail » de sa réponse JSON), pour la notification à Fabrice.
const raisonSumup = (texte: string): string => {
  try { const j = JSON.parse(texte); const r = j.detail ?? j.message ?? j.title; if (r) return String(r).slice(0, 200); } catch { /* pas du JSON */ }
  return texte.slice(0, 200);
};
// Clés du projet fournies par Supabase : anciens noms (ANON / SERVICE_ROLE) ou nouveaux
// (SUPABASE_PUBLISHABLE_KEYS / SUPABASE_SECRET_KEYS, objets JSON { default: "sb_…" }).
function cleProjet(type: 'publique' | 'secrete'): string {
  const [liste, une, ancienne] = type === 'publique'
    ? ['SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ANON_KEY']
    : ['SUPABASE_SECRET_KEYS', 'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY'];
  const brut = Deno.env.get(liste);
  if (brut) {
    try {
      const o = JSON.parse(brut) as Record<string, string>;
      const v = o.default ?? Object.values(o)[0];
      if (v) return v;
    } catch { /* format inattendu : on essaie les autres noms */ }
  }
  const v = Deno.env.get(une) ?? Deno.env.get(ancienne);
  if (!v) throw new Error(`Clé ${type} du projet introuvable`);
  return v;
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const reponse = (corps: unknown, statut = 200) =>
  new Response(JSON.stringify(corps), { status: statut, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const cleSumup = Deno.env.get('SUMUP_API_KEY')?.trim();
    const marchand = Deno.env.get('SUMUP_MERCHANT_CODE')?.trim().toUpperCase();
    if (!cleSumup || !marchand) return reponse({ erreur: 'Paiement en ligne non configuré' }, 503);
    const jeton = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { course_id } = await req.json();
    if (!jeton || typeof course_id !== 'string') return reponse({ erreur: 'Requête invalide' }, 400);

    // Seuls le client de la course et Fabrice la voient (règles de la base).
    const utilisateur = createClient(url, cleProjet('publique'), { global: { headers: { Authorization: `Bearer ${jeton}` } } });
    const { data: course } = await utilisateur.from('courses').select('id').eq('id', course_id).maybeSingle();
    if (!course) return reponse({ erreur: 'Course introuvable' }, 404);

    const admin = createClient(url, cleProjet('secrete'));
    const { data: dus, error } = await admin.rpc('remboursements_dus', { p_course: course_id });
    if (error) throw new Error(error.message);
    let rembourse = 0;
    for (const p of dus ?? []) {
      // Réservation en base avant d'appeler SumUp : un second appel simultané ne trouve rien à rembourser.
      const { data: res } = await admin.rpc('reserver_remboursement', { p_paiement: p.id });
      const r0 = (res as { reservation: string; montant: number; transaction_id: string }[] | null)?.[0];
      if (!r0) continue;
      const montant = Math.round(Number(r0.montant) * 100) / 100;
      const r = await fetch(`${SUMUP}/v1.0/merchants/${marchand}/payments/${r0.transaction_id}/refunds`, {
        method: 'POST', headers: { Authorization: `Bearer ${cleSumup}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: Math.round(montant * 100) }), // en centimes (contrairement aux paiements, en euros)
      });
      if (!r.ok) {
        const detail = await r.text();
        console.error('SumUp remboursement', r.status, detail);
        // Fabrice (et le client) prévenus une seule fois ; le rattrapage retente toutes les 15 minutes.
        const solde = r.status === 409 && /balance/i.test(detail);
        await admin.rpc('signaler_remboursement_bloque', { p_paiement: p.id, p_solde: solde, p_detail: `${r.status} ${raisonSumup(detail)}` });
        await admin.rpc('liberer_remboursement', { p_paiement: p.id, p_reservation: r0.reservation });
        return reponse({ erreur: solde
          ? 'Solde SumUp insuffisant pour l’instant : le remboursement sera fait automatiquement dès que possible.'
          : 'SumUp a refusé le remboursement. Il sera retenté automatiquement ; sinon, remboursez depuis SumUp.', rembourse }, 502);
      }
      await admin.rpc('remboursement_effectue', { p_paiement: p.id, p_montant: montant, p_reservation: r0.reservation });
      rembourse += montant;
    }
    return reponse({ rembourse });
  } catch (e) {
    console.error('acompte-rembourser', e);
    return reponse({ erreur: 'Erreur du serveur de paiement' }, 500);
  }
});
