-- Volant3ranches VTC — si le remboursement automatique n'aboutit pas, Fabrice prend le relais.
-- À exécuter une fois dans Supabase (SQL Editor › New query › coller › Run), après la migration 24.
--
--  • Relance : un remboursement toujours bloqué chez SumUp 24 h après le premier refus déclenche une
--    seconde notification à Fabrice : rembourser le client autrement.
--  • « Remboursé autrement » : Fabrice indique qu'il a remboursé lui-même (virement, espèces, chèque
--    ou depuis l'appli SumUp). Le remboursement est compté, les essais automatiques s'arrêtent (pas de
--    double remboursement) et le client est prévenu.

alter table public.paiements add column if not exists remboursement_relance_le timestamptz;
alter table public.paiements add column if not exists remboursement_manuel text
  check (remboursement_manuel in ('virement', 'especes', 'cheque', 'sumup'));

-- ═══ Relance à 24 h (toutes les heures) ═══
create or replace function public.relancer_remboursements_bloques()
returns void
language plpgsql security definer set search_path = public
as $$
declare
  p public.paiements;
  c public.courses;
begin
  for p in
    update public.paiements set remboursement_relance_le = now()
     where statut = 'paye' and remboursement_du > rembourse and remboursement_relance_le is null
       and remboursement_bloque_le < now() - interval '24 hours'
    returning *
  loop
    select * into c from public.courses where id = p.course_id;
    perform public.notifier(public.chauffeurs(), 'Remboursement toujours bloqué · ' || c.nom,
      format('%s € à rendre depuis 24 h (course du %s). Remboursez le client autrement (virement, espèces, appli SumUp), puis appuyez sur « Remboursé autrement » dans la course.',
             replace(to_char(least(p.remboursement_du, p.montant) - p.rembourse, 'FM999990.00'), '.', ','), public.quand_fr(c.date_heure)),
      jsonb_build_object('url', '/mission/' || c.id));
  end loop;
end;
$$;
select cron.schedule('volant3ranches-remboursements-bloques', '23 * * * *', 'select public.relancer_remboursements_bloques()');

-- ═══ Remboursé autrement (Fabrice) ═══
create or replace function public.rembourse_autrement(p_course uuid, p_mode text)
returns numeric
language plpgsql security definer set search_path = public
as $$
declare
  c public.courses;
  p public.paiements;
  reste numeric;
  total numeric := 0;
begin
  if not public.est_chauffeur() then raise exception 'Réservé au chauffeur'; end if;
  if p_mode is null or p_mode not in ('virement', 'especes', 'cheque', 'sumup') then raise exception 'Mode de remboursement invalide'; end if;
  select * into c from public.courses where id = p_course;
  if not found then raise exception 'Course introuvable'; end if;

  for p in select * from public.paiements
            where course_id = p_course and statut = 'paye' and remboursement_du > rembourse
            for update
  loop
    -- Un essai automatique en cours chez SumUp : attendre son résultat, sinon double remboursement.
    if p.remboursement_reserve is not null and p.remboursement_reserve_le > now() - interval '10 minutes' then
      raise exception 'Un remboursement automatique est en cours : réessayez dans une minute.';
    end if;
    reste := least(p.remboursement_du, p.montant) - p.rembourse;
    update public.paiements
       set rembourse = rembourse + reste, rembourse_le = now(), remboursement_manuel = p_mode,
           statut = case when rembourse + reste >= montant then 'rembourse' else statut end
     where id = p.id;
    total := total + reste;
  end loop;
  if total = 0 then raise exception 'Rien à rembourser sur cette course'; end if;

  if c.client_id is not null then
    perform public.notifier(array[c.client_id],
      case when c.langue = 'en' then 'Deposit refunded' else 'Acompte remboursé' end,
      case when c.langue = 'en'
        then format('Fabrice has refunded your %s deposit (%s) for the ride on %s.', public.euros_en(total),
                    case p_mode when 'virement' then 'bank transfer' when 'especes' then 'cash' when 'cheque' then 'cheque' else 'to your card' end,
                    public.quand_en(c.date_heure))
        else format('Fabrice vous a remboursé l''acompte de %s € (%s) pour la course du %s.', replace(to_char(total, 'FM999990.00'), '.', ','),
                    case p_mode when 'virement' then 'par virement' when 'especes' then 'en espèces' when 'cheque' then 'par chèque' else 'sur votre carte' end,
                    public.quand_fr(c.date_heure)) end,
      jsonb_build_object('url', '/course/' || c.id));
  end if;
  return total;
end;
$$;

revoke execute on function public.relancer_remboursements_bloques() from public, anon, authenticated;
revoke execute on function public.rembourse_autrement(uuid, text) from public, anon;
grant execute on function public.rembourse_autrement(uuid, text) to authenticated;
