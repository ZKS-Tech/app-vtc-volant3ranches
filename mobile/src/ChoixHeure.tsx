import Ionicons from '@expo/vector-icons/Ionicons';
import { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { heureAffichee, jourParis, partiesParis, regles } from './data';
import { t } from './i18n';
import { Couleurs, f, radius, space } from './theme';
import { useTheme } from './useTheme';

// Choix de l'heure en deux appuis : l'heure dans une grille de 24, puis les minutes.
// Remplace les boutons − / + (18h depuis 9h = 36 appuis).
//  • pas : 15 min pour les clients, 5 min pour Fabrice (horaires de train précis).
//  • jour : si c'est aujourd'hui, les heures déjà passées sont grisées (sauf passeAutorise).
//  • Lune : heures au tarif de nuit.
const deux = (n: number) => String(n).padStart(2, '0');

// Lignes de largeur égale, quel que soit l'écran (heures : 4 lignes de 6 = nuit, matin, après-midi, soir).
function Lignes({ par, children }: { par: number; children: ReactNode[] }) {
  const lignes: ReactNode[][] = [];
  for (let i = 0; i < children.length; i += par) lignes.push(children.slice(i, i + par));
  return <>{lignes.map((l, i) => <View key={i} style={{ flexDirection: 'row', gap: 6, marginBottom: 6 }}>{l}</View>)}</>;
}

export function ChoixHeure({ heure, onChange, jour, pas = 15, passeAutorise = false }: {
  heure: string; onChange: (h: string) => void; jour?: Date; pas?: 5 | 15; passeAutorise?: boolean;
}) {
  const { c, type, s } = useTheme(creerStyles);
  const [h, m] = heure.split(':').map(Number);
  const maintenant = partiesParis(new Date()); // heure de Paris
  const aujourdhui = !passeAutorise && !!jour && jour.toDateString() === jourParis(new Date()).toDateString();
  const heurePassee = (x: number) => aujourdhui && x < maintenant.heures;
  const minutePassee = (x: number, mn: number) => aujourdhui && x * 60 + mn < maintenant.heures * 60 + maintenant.minutes;
  const nuit = (x: number) => x >= regles.nuitDebut || x < regles.nuitFin;
  const minutes = Array.from({ length: 60 / pas }, (_, i) => i * pas);

  const choisirHeure = (x: number) => {
    // Minutes gardées, sauf si elles tombent dans le passé : première minute encore possible.
    let mn = m - (m % pas);
    if (minutePassee(x, mn)) mn = minutes.find((v) => !minutePassee(x, v)) ?? mn;
    onChange(`${deux(x)}:${deux(mn)}`);
  };

  return (
    <View style={s.cadre}>
      <Text style={s.affichage} accessibilityLiveRegion="polite">{heureAffichee(heure)}</Text>

      <Text style={[type.label, s.sousTitre]}>{t('Heure')}</Text>
      <Lignes par={6}>
        {Array.from({ length: 24 }, (_, x) => {
          const actif = x === h;
          const ferme = heurePassee(x);
          return (
            <Pressable key={x} disabled={ferme} onPress={() => choisirHeure(x)}
              style={({ pressed }) => [s.case, actif && s.caseActive, pressed && !actif && { backgroundColor: c.bain2 }, ferme && { opacity: 0.3 }]}
              accessibilityRole="button" accessibilityState={{ selected: actif, disabled: ferme }}
              accessibilityLabel={`${x} h${nuit(x) ? t(', tarif de nuit') : ''}`}>
              <Text style={[s.caseTexte, actif && { color: c.blanc }]}>{deux(x)}</Text>
              {nuit(x) ? <Ionicons name="moon" size={9} color={actif ? c.surCuve2 : c.pierre} style={s.lune} /> : null}
            </Pressable>
          );
        })}
      </Lignes>

      <Text style={[type.label, s.sousTitre]}>{t('Minutes')}</Text>
      <Lignes par={pas === 15 ? 4 : 6}>
        {minutes.map((mn) => {
          const actif = mn === m;
          const ferme = minutePassee(h, mn);
          return (
            <Pressable key={mn} disabled={ferme} onPress={() => onChange(`${deux(h)}:${deux(mn)}`)}
              style={({ pressed }) => [s.case, actif && s.caseActive, pressed && !actif && { backgroundColor: c.bain2 }, ferme && { opacity: 0.3 }]}
              accessibilityRole="button" accessibilityState={{ selected: actif, disabled: ferme }} accessibilityLabel={`${mn} minutes`}>
              <Text style={[s.caseTexte, actif && { color: c.blanc }]}>:{deux(mn)}</Text>
            </Pressable>
          );
        })}
      </Lignes>

      <View style={s.legende}>
        <Ionicons name="moon" size={11} color={c.pierre} />
        <Text style={type.small}>{t('tarif de nuit ({debut}h–{fin}h)', { debut: regles.nuitDebut, fin: regles.nuitFin })}</Text>
      </View>
    </View>
  );
}

const creerStyles = (c: Couleurs) => StyleSheet.create({
  cadre: { backgroundColor: c.surface, borderRadius: radius.l, padding: space.m },
  affichage: { fontFamily: f.display, fontSize: 48, color: c.fort, textAlign: 'center', letterSpacing: -0.5 },
  sousTitre: { marginTop: space.m, marginBottom: space.s },
  case: {
    flex: 1, height: 44, borderRadius: radius.m, backgroundColor: c.bain1,
    alignItems: 'center', justifyContent: 'center',
  },
  caseActive: { backgroundColor: c.action },
  caseTexte: { fontFamily: f.display, fontSize: 18, color: c.encre },
  lune: { position: 'absolute', top: 4, right: 5 },
  legende: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.m, justifyContent: 'center' },
});
