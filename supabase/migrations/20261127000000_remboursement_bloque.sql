-- Volant3ranches VTC — remboursement bloqué chez SumUp : Fabrice et le client sont prévenus.
-- À exécuter une fois dans Supabase (SQL Editor › New query › coller › Run), puis redéployer
-- « acompte-rembourser », « sumup-webhook » et « paiements-rattrapage ».
--
-- SumUp rembourse à partir du solde du compte SumUp (pas du compte bancaire). Si ce solde est trop
-- faible (paiement tout juste encaissé, solde viré à la banque…), SumUp refuse : « Not enough
-- available balance ». Le remboursement reste dû et le rattrapage le retente toutes les 15 minutes,
-- tout seul. Désormais :
--  • au premier échec, Fabrice reçoit une notification (une seule par paiement) ; le client est
--    informé que son remboursement est en cours ;
--  • quand il finit par passer, Fabrice en est prévenu aussi (le client l'était déjà).

alter table public.paiements add column if not exists remboursement_bloque_le timestamptz;

create or replace function public.signaler_remboursement_bloque(p_paiement uuid, p_solde boolean, p_detail text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  p public.paiements;
  c public.courses;
  reste numeric;
begin
  update public.paiements set remboursement_bloque_le = now()
   where id = p_paiement and remboursement_bloque_le is null and remboursement_du > rembourse
  returning * into p;
  if not found then return; end if; -- déjà signalé (ou plus rien à rembourser)
  select * into c from public.courses where id = p.course_id;
  reste := least(p.remboursement_du, p.montant) - p.rembourse;

  perform public.notifier(public.chauffeurs(), 'Remboursement en attente · ' || c.nom,
    case when p_solde
      then format('%s € à rembourser (course du %s) : solde SumUp insuffisant pour l''instant. Nouvel essai automatique toutes les 15 minutes, rien à faire.',
                  replace(to_char(reste, 'FM999990.00'), '.', ','), public.quand_fr(c.date_heure))
      else format('%s € à rembourser (course du %s) : SumUp a refusé (%s). Nouvel essai automatique toutes les 15 minutes ; sinon, remboursez depuis SumUp.',
                  replace(to_char(reste, 'FM999990.00'), '.', ','), public.quand_fr(c.date_heure), left(coalesce(p_detail, 'raison inconnue'), 120)) end,
    jsonb_build_object('url', '/mission/' || c.id));

  if c.client_id is not null then
    perform public.notifier(array[c.client_id],
      case when c.langue = 'en' then 'Refund in progress' else 'Remboursement en cours' end,
      case when c.langue = 'en'
        then format('Your %s deposit (ride on %s) will be refunded to your card shortly.', public.euros_en(reste), public.quand_en(c.date_heure))
        else format('Votre acompte de %s € (course du %s) va être remboursé sur votre carte très prochainement.',
                    replace(to_char(reste, 'FM999990.00'), '.', ','), public.quand_fr(c.date_heure)) end,
      jsonb_build_object('url', '/course/' || c.id));
  end if;
end;
$$;

-- Remboursement compté : identique à la migration 21, plus un mot à Fabrice s'il avait été bloqué.
create or replace function public.remboursement_effectue(p_paiement uuid, p_montant numeric, p_reservation uuid)
returns public.paiements
language plpgsql security definer set search_path = public
as $$
declare
  p public.paiements;
  c public.courses;
begin
  update public.paiements
     set rembourse = least(montant, rembourse + p_montant), rembourse_le = now(),
         statut = case when rembourse + p_montant >= montant then 'rembourse' else statut end,
         remboursement_reserve = null, remboursement_reserve_le = null
   where id = p_paiement and remboursement_reserve = p_reservation
  returning * into p;
  if not found then return null; end if; -- déjà compté (ou réservation inconnue) : rien de plus
  select * into c from public.courses where id = p.course_id;
  if c.client_id is not null then
    perform public.notifier(array[c.client_id],
      case when c.langue = 'en' then 'Deposit refunded' else 'Acompte remboursé' end,
      case when c.langue = 'en'
        then format('%s refunded to your card (ride on %s). Timing depends on your bank.', public.euros_en(p_montant), public.quand_en(c.date_heure))
        else format('%s € remboursés sur votre carte (course du %s). Le délai dépend de votre banque.',
                    replace(to_char(p_montant, 'FM999990.00'), '.', ','), public.quand_fr(c.date_heure)) end,
      jsonb_build_object('url', '/course/' || c.id));
  end if;
  if p.remboursement_bloque_le is not null then
    perform public.notifier(public.chauffeurs(), 'Remboursement effectué · ' || c.nom,
      format('%s € remboursés au client (course du %s).', replace(to_char(p_montant, 'FM999990.00'), '.', ','), public.quand_fr(c.date_heure)),
      jsonb_build_object('url', '/mission/' || c.id));
  end if;
  return p;
end;
$$;

revoke execute on function public.signaler_remboursement_bloque(uuid, boolean, text),
  public.remboursement_effectue(uuid, numeric, uuid) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.signaler_remboursement_bloque(uuid, boolean, text),
      public.remboursement_effectue(uuid, numeric, uuid) to service_role;
  end if;
end $$;
