-- Volant3ranches VTC — annulation saisie par Fabrice : l'acompte suit les frais.
-- À exécuter une fois dans Supabase (SQL Editor › New query › coller › Run).
--
-- Avant : quand Fabrice annulait une course, l'acompte était toujours remboursé en entier, même
-- quand c'était le client qui prévenait tard (frais d'annulation facturés en plus de rendre
-- l'acompte : contraire aux CGV, article 6.4).
-- Désormais, l'acompte sert d'abord à payer les frais indiqués par Fabrice :
--  • frais à 0 (Fabrice annule lui-même, ou fait un geste) : acompte remboursé en entier ;
--  • frais inférieurs à l'acompte : la différence est remboursée ;
--  • frais égaux ou supérieurs : l'acompte est conservé (déduit de la facture des frais).
-- Un second paiement (doublon) ou un paiement arrivé trop tard reste remboursé en entier.

create or replace function public.annuler_course_chauffeur(p_course uuid, p_frais numeric default 0)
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
    if p.remboursement_du >= p.montant then continue; end if; -- doublon ou paiement tardif : déjà à rembourser en entier
    retenu := least(p.montant, reste_frais);
    update public.paiements set remboursement_du = p.montant - retenu where id = p.id;
    reste_frais := reste_frais - retenu;
  end loop;
  update public.paiements set statut = 'expire' where course_id = p_course and statut = 'en_attente';
  return c;
end;
$$;

revoke execute on function public.annuler_course_chauffeur(uuid, numeric) from public, anon;
grant execute on function public.annuler_course_chauffeur(uuid, numeric) to authenticated;
