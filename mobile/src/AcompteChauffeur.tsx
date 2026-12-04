import { useEffect, useState } from 'react';
import { Linking, Share, Text, View } from 'react-native';
import { Mission, useChauffeur } from './chauffeur';
import { heureDe } from './chauffeurUi';
import { dateCourte, emailValide, euros } from './data';
import { ModeRemboursement, Paiement, paiementsDe, rembourseAutrement } from './serveur';
import { space } from './theme';
import { Bouton, Note } from './ui';
import { useTheme } from './useTheme';

// Acompte vu par Fabrice sur une course : en attente, réglé, à rembourser, ou lien à envoyer
// à un client qui a réservé par téléphone.
export function AcompteChauffeur({ m }: { m: Mission }) {
  const { type } = useTheme();
  const { lienAcompte, rembourser, annoncer } = useChauffeur();
  const [paiements, setPaiements] = useState<Paiement[]>([]);
  const [action, setAction] = useState<string | null>(null);
  const [erreur, setErreur] = useState('');
  const [autrement, setAutrement] = useState(false);
  const montant = Number(m.acompte_montant ?? 0);
  const paye = !!m.acompte_paye_le;

  useEffect(() => {
    paiementsDe(m.id).then(setPaiements).catch(() => {});
  }, [m.id, m.statut, m.acompte_paye_le]);

  const aRembourser = paiements.reduce((t, p) => t + (p.statut === 'paye' ? Math.max(0, Number(p.remboursement_du) - Number(p.rembourse)) : 0), 0);
  const rembourse = paiements.reduce((t, p) => t + Number(p.rembourse), 0);
  const bloque = paiements.find((p) => p.statut === 'paye' && Number(p.remboursement_du) > Number(p.rembourse) && p.remboursement_bloque_le);
  const manuel = paiements.find((p) => p.remboursement_manuel)?.remboursement_manuel;
  const modes: { id: ModeRemboursement; titre: string }[] = [
    { id: 'virement', titre: 'Virement' }, { id: 'especes', titre: 'Espèces' }, { id: 'sumup', titre: 'Fait dans SumUp' }, { id: 'cheque', titre: 'Chèque' },
  ];

  const faire = async (nom: string, fn: () => Promise<void>) => {
    setAction(nom); setErreur('');
    try { await fn(); } catch (e) { setErreur(e instanceof Error ? e.message : String(e)); } finally { setAction(null); }
  };
  const obtenirLien = async () => {
    const url = await lienAcompte(m.id);
    if (!url) throw new Error('Lien de paiement indisponible.');
    return url;
  };
  const message = (url: string) =>
    `Bonjour ${m.nom.split(' ')[0]}, pour confirmer votre course du ${dateCourte(m.date)} à ${heureDe(m.date)}, merci de régler l'acompte en ligne (paiement sécurisé SumUp) : ${url}\nFabrice, Volant3ranches VTC`;

  const avenir = m.date.getTime() > Date.now();
  const lienPossible = m.statut === 'confirmee' && !paye && avenir;

  return (
    <View style={{ gap: space.s }}>
      {m.statut === 'acompte_attendu' ? (
        <Note ton="alerte" icone="card-outline">
          Acompte de {euros(montant)} attendu{m.acompte_limite ? ` avant ${heureDe(new Date(m.acompte_limite))}` : ''}. La course sera confirmée à réception, sinon le créneau se libère.
        </Note>
      ) : null}
      {paye ? (
        <Note ton="feuille" icone="checkmark-circle-outline">
          Acompte de {euros(montant)} réglé le {dateCourte(new Date(m.acompte_paye_le!))}.
          {m.statut === 'annulee'
            ? rembourse > 0 ? ` ${euros(rembourse)} remboursé${rembourse > 1 ? 's' : ''}${manuel ? ` (${manuel === 'sumup' ? 'depuis SumUp' : modes.find((x) => x.id === manuel)?.titre.toLowerCase()})` : ''}.` : aRembourser > 0 ? ' Remboursement en attente.' : ' Conservé (annulation tardive, CGV).'
            : ` Reste à encaisser : ${euros(Math.max(0, m.montant - montant))}.`}
        </Note>
      ) : null}
      {aRembourser > 0 ? (
        <Bouton titre={`Rembourser ${euros(aRembourser)}`} variante="contour" icone="return-down-back-outline" chargement={action === 'rembourser'}
          onPress={() => faire('rembourser', async () => { const r = await rembourser(m.id); annoncer(`${euros(r)} remboursés à ${m.nom}.`); setPaiements(await paiementsDe(m.id)); })} />
      ) : null}
      {aRembourser > 0 && bloque ? (
        <Note ton="alerte" icone="time-outline">
          Bloqué chez SumUp depuis le {dateCourte(new Date(bloque.remboursement_bloque_le!))} à {heureDe(new Date(bloque.remboursement_bloque_le!))} (solde insuffisant ou refus). Nouvel essai automatique toutes les 15 minutes. Si le client attend trop, remboursez-le vous-même.
        </Note>
      ) : null}
      {aRembourser > 0 ? (
        autrement ? (
          <View style={{ gap: space.s }}>
            <Text style={type.small}>Remboursez d'abord {euros(aRembourser)} au client vous-même, puis indiquez comment. Ces boutons ne déplacent pas d'argent : ils notent le remboursement, arrêtent les essais automatiques et préviennent le client.</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              {modes.map((x) => (
                <Bouton key={x.id} titre={x.titre} variante="contour" chargement={action === x.id} style={{ flexGrow: 1, paddingHorizontal: space.s }}
                  onPress={() => faire(x.id, async () => {
                    const r = await rembourseAutrement(m.id, x.id);
                    annoncer(`${euros(r)} notés comme remboursés à ${m.nom}.`);
                    setAutrement(false);
                    setPaiements(await paiementsDe(m.id));
                  })} />
              ))}
            </View>
            <Bouton titre="Annuler" variante="texte" onPress={() => setAutrement(false)} />
          </View>
        ) : (
          <Bouton titre="Remboursé autrement" variante="texte" icone="hand-left-outline" onPress={() => setAutrement(true)} />
        )
      ) : null}
      {lienPossible ? (
        <>
          <Text style={type.small}>Le client a réservé hors de l'appli : envoyez-lui un lien pour régler l'acompte en ligne.</Text>
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Bouton titre="Partager le lien" icone="share-outline" variante="contour" chargement={action === 'partager'} style={{ flex: 1, paddingHorizontal: space.s }}
              onPress={() => faire('partager', async () => { await Share.share({ message: message(await obtenirLien()) }); })} />
            <Bouton titre="Par email" icone="mail-outline" variante="contour" desactive={!m.email || !emailValide(m.email)} chargement={action === 'email'} style={{ flex: 1, paddingHorizontal: space.s }}
              onPress={() => faire('email', async () => {
                const url = await obtenirLien();
                await Linking.openURL(`mailto:${m.email!.trim()}?subject=${encodeURIComponent('Acompte pour votre course Volant3ranches')}&body=${encodeURIComponent(message(url))}`);
              })} />
          </View>
        </>
      ) : null}
      {erreur ? <Note ton="erreur">{erreur}</Note> : null}
    </View>
  );
}
