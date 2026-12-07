-- Volant3ranches VTC — remboursement de l'acompte quand le CLIENT annule : moins 3 % de frais de paiement.
-- À exécuter une fois dans Supabase (SQL Editor › New query › coller › Run), après la migration 26.
--
-- SumUp rembourse depuis le solde du compte, qui contient le paiement MOINS ses frais : rendre 100 %
-- est refusé (« Not enough available balance ») tant qu'aucun autre argent n'est sur le solde
-- (essai du 7/12 : 1,00 € refusé, 0,97 € accepté). Désormais :
--  • le client annule (lui-même, ou Fabrice qui note « Le client annule ») : l'acompte est rendu
--    moins 3 % (arrondis au centime supérieur), conformément aux CGV (art. 6.4) ;
--  • Fabrice refuse ou annule : tout est rendu (obligation légale), comme avant.
-- Un paiement en double ou arrivé après le délai reste rendu en entier.

create or replace function public.retenue_frais_paiement(p_montant numeric)
returns numeric language sql immutable set search_path = public
as $$ select ceil(coalesce(p_montant, 0) * 3) / 100 $$; -- 3 %, centime supérieur

create or replace function public.marquer_remboursement(p_course uuid, p_par_chauffeur boolean)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  c public.courses;
begin
  select * into c from public.courses where id = p_course;
  update public.paiements
     set remboursement_du = case
       when remboursement_du >= montant then montant                           -- doublon ou paiement tardif
       when p_par_chauffeur then montant                                       -- Fabrice annule : tout est rendu
       when c.date_heure - coalesce(c.annulee_le, now()) > interval '24 hours'
         then montant - public.retenue_frais_paiement(montant)                 -- CGV : plus de 24 h avant, moins 3 %
       else 0 end                                                              -- moins de 24 h : acompte conservé
   where course_id = p_course and statut = 'paye';
  update public.paiements set statut = 'expire' where course_id = p_course and statut = 'en_attente';
end;
$$;
revoke execute on function public.marquer_remboursement(uuid, boolean) from public, anon, authenticated;

-- Annulation saisie par Fabrice : il indique si c'est le client qui annule (retenue de 3 %).
drop function if exists public.annuler_course_chauffeur(uuid, numeric);
create or replace function public.annuler_course_chauffeur(p_course uuid, p_frais numeric default 0, p_par_client boolean default false)
returns public.courses
language plpgsql security definer set search_path = public
as $$
declare
  c public.courses;
  p public.paiements;
  reste_frais numeric := greatest(0, coalesce(p_frais, 0));
  retenu numeric;
begin
  if not public.est_chauffeur() then raise exception 'Réservé au chauffeur'; end if;
  update public.courses
     set statut = 'annulee', annulee_le = now(), frais_annulation = greatest(0, coalesce(p_frais, 0))
   where id = p_course and statut in ('envoyee', 'acompte_attendu', 'confirmee')
  returning * into c;
  if not found then raise exception 'Course introuvable ou déjà terminée'; end if;

  for p in select * from public.paiements where course_id = p_course and statut = 'paye' order by paye_le for update loop
    if p.remboursement_du >= p.montant then continue; end if; -- doublon ou paiement tardif : rendu en entier
    retenu := least(p.montant, reste_frais);
    reste_frais := reste_frais - retenu;
    if p_par_client then retenu := greatest(retenu, public.retenue_frais_paiement(p.montant)); end if;
    update public.paiements set remboursement_du = p.montant - retenu where id = p.id;
  end loop;
  update public.paiements set statut = 'expire' where course_id = p_course and statut = 'en_attente';
  return c;
end;
$$;
revoke execute on function public.annuler_course_chauffeur(uuid, numeric, boolean) from public, anon;
grant execute on function public.annuler_course_chauffeur(uuid, numeric, boolean) to authenticated;
revoke execute on function public.retenue_frais_paiement(numeric) from public, anon, authenticated;
