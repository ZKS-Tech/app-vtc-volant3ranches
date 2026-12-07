import AsyncStorage from '@react-native-async-storage/async-storage';
import { activerNotifications, oublierTelephone } from './notifications';
import { evenement, oublierIdentifiant } from './stats';
import { langueClient, useLangue } from './i18n';
import { createContext, ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { OffreId, appliquerTarifs, dateParis, jourParis, lieu, trajet } from './data';
import {
  annulerCourse, chargerTarifs, lienAcompte, rembourserTout,
  Profil, reinitialiserMotDePasse as reinitialiserServeur, connecterClient as connecterClientServeur, creerCompte as creerCompteServeur, majProfil as majProfilServeur, monProfil, sessionActuelle, connexionInvite, creerDemande, deconnexion, supprimerCompte as supprimerCompteServeur, ecouterMesCourses,
  codeMfaRequis, envoyerLangue, repartirEnInvite, estChauffeur, mesCourses, supabase, validerCodeMfa,
} from './serveur';

export type Statut = 'envoyee' | 'acompte_attendu' | 'confirmee' | 'refusee' | 'expiree' | 'terminee' | 'annulee';

export type Course = {
  id: string;
  departId: string;
  arriveeId: string;
  date: Date; // instant de la prise en charge
  jour: Date; // jour du calendrier en France (pour l'affichage)
  heure: string; // heure de Paris, « 14:30 »
  allerRetour: boolean;
  passagers: number;
  bagages: number;
  numero?: string;
  offreId: OffreId;
  montant: number;
  km: number;
  minutes: number;
  nom: string;
  statut: Statut;
  envoyeeLe?: Date; // heure d'envoi de la demande : sert au délai de confirmation
  motifRefus?: string; // raison donnée par Fabrice quand il refuse
  acompteMontant?: number; // acompte demandé quand Fabrice accepte (10 % par défaut)
  acompteLimite?: Date; // à régler avant cette heure, sinon la demande expire
  acomptePaye?: boolean;
  fraisAnnulation?: number; // course annulée : frais retenus (0 = sans frais)
};

export type Brouillon = {
  departId?: string;
  arriveeId?: string;
  jour: Date;
  heure: string;
  allerRetour: boolean;
  passagers: number;
  bagages: number;
  numero: string;
  offreId: OffreId;
  nom: string;
  telephone: string;
  email: string;
  commentaire: string;
  cgv: boolean;
};

// Aujourd'hui en France (jour du calendrier) : les jours proposés à la réservation partent de là.
const aujourdhui = () => jourParis(new Date());
const dansJours = (n: number) => {
  const d = aujourdhui();
  d.setDate(d.getDate() + n);
  return d;
};
// Jour et heure choisis : toujours en heure de Paris, quel que soit le fuseau du téléphone.
const avecHeure = dateParis;

const brouillonVide = (): Brouillon => ({
  jour: dansJours(1),
  heure: '09:00',
  allerRetour: false,
  passagers: 1,
  bagages: 1,
  numero: '',
  offreId: 'tesla',
  nom: '',
  telephone: '',
  email: '',
  commentaire: '',
  cgv: false,
});

type Store = {
  brouillon: Brouillon;
  maj: (p: Partial<Brouillon>) => void;
  reinitialiser: () => void;
  courses: Course[];
  envoyer: () => Promise<Course>;
  /** Adresse de la page de paiement de l'acompte (null si déjà payé). */
  payerAcompte: (id: string) => Promise<string | null>;
  annuler: (id: string) => Promise<void>;
  serveur: EtatServeur;
  tarifsVersion: number;
  recalculerTarifs: () => void;
  // Espace chauffeur : rôle du compte connecté.
  role: 'client' | 'chauffeur';
  deconnecterChauffeur: () => Promise<void>;
  apparence: Apparence;
  setApparence: (a: Apparence) => void;
  // Compte client : null = invité (compte anonyme du téléphone).
  compte: (Profil & { email: string | null }) | null;
  creerCompte: (p: { nom: string; telephone: string; email: string; motDePasse: string }) => Promise<'ok' | 'confirmation'>;
  /** Nombre de courses rattachées, ou « mfa » : le code de double authentification est demandé. */
  connecterClient: (email: string, motDePasse: string) => Promise<number | 'mfa'>;
  /** Mot de passe oublié : code reçu par email + nouveau mot de passe ; connecte le compte. */
  reinitialiserMotDePasse: (email: string, code: string, motDePasse: string) => Promise<number | 'mfa'>;
  /** Termine une connexion protégée par la double authentification (code à 6 chiffres). */
  validerMfa: (code: string) => Promise<void>;
  deconnecterClient: () => Promise<void>;
  /** Supprime le compte (ou les données de l'invité) et repart en invité tout neuf. */
  supprimerCompte: () => Promise<number>;
  majProfil: (nom: string, telephone: string) => Promise<void>;
  /** Recharge les courses du client depuis le serveur. */
  rafraichir: () => Promise<void>;
  /** Change à chaque changement de compte (sert à réenregistrer le téléphone pour les notifications). */
  cleSession: string;
};

export type Apparence = 'auto' | 'clair' | 'sombre';
// non-configure : pas de clés Supabase (mobile/.env) : l'appli ne peut pas fonctionner.
export type EtatServeur = { etat: 'non-configure' | 'connexion' | 'connecte' | 'erreur'; message?: string };

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [brouillon, setBrouillon] = useState<Brouillon>(brouillonVide);
  const [courses, setCourses] = useState<Course[]>([]);
  const [apparence, setApparenceEtat] = useState<Apparence>('auto');
  // Apparence gardée d'un lancement à l'autre (réglage de confort, pas une donnée personnelle).
  useEffect(() => {
    AsyncStorage.getItem('apparence').then((a) => { if (a === 'clair' || a === 'sombre') setApparenceEtat(a); }).catch(() => {});
  }, []);
  const setApparence = (a: Apparence) => { setApparenceEtat(a); AsyncStorage.setItem('apparence', a).catch(() => {}); };
  const [serveur, setServeur] = useState<EtatServeur>({ etat: supabase ? 'connexion' : 'non-configure' });
  const [tarifsVersion, setTarifsVersion] = useState(0);
  const [role, setRole] = useState<'client' | 'chauffeur'>('client');
  const [compte, setCompte] = useState<Store['compte']>(null);
  const [cleSession, setCleSession] = useState('');
  const canal = useRef<ReturnType<typeof ecouterMesCourses>>(null);
  const motDePasseEnAttente = useRef<string | undefined>(undefined);

  // Côté client : les courses de ce téléphone, puis la confirmation de Fabrice en temps réel.
  const uidClient = useRef<string | null>(null);
  const coursesRef = useRef(courses);
  coursesRef.current = courses;
  const relance = useRef<ReturnType<typeof setTimeout> | null>(null);
  const demarrerClient = async (uid: string) => {
    uidClient.current = uid;
    canal.current?.unsubscribe();
    canal.current = null;
    const liste = await mesCourses();
    if (uidClient.current !== uid) return; // compte changé entre-temps
    setCourses(liste);
    canal.current = ecouterMesCourses(
      uid,
      (c) => {
        // Statistiques : réponse de Fabrice vue par le client.
        const avant = coursesRef.current.find((x) => x.id === c.id);
        if (avant && avant.statut !== c.statut) {
          if (c.statut === 'confirmee') evenement(avant.statut === 'acompte_attendu' ? 'acompte_paye' : 'demande_confirmee', { offre: c.offreId, prix: c.montant });
          else if (c.statut === 'refusee') evenement('demande_refusee');
        }
        setCourses((cs) => (cs.some((x) => x.id === c.id) ? cs.map((x) => (x.id === c.id ? c : x)) : [c, ...cs]));
      },
      // Connexion temps réel coupée : on recharge et on se réabonne quelques secondes plus tard.
      () => {
        if (relance.current) clearTimeout(relance.current);
        relance.current = setTimeout(() => { if (uidClient.current === uid) demarrerClient(uid).catch(() => {}); }, 3000);
      },
    );
  };
  // Recharge les courses (retour au premier plan, notification reçue, « tirer pour actualiser »).
  const rafraichirClient = async () => {
    if (!supabase || !uidClient.current) return;
    await demarrerClient(uidClient.current);
  };

  // L'appli en arrière-plan ou l'écran verrouillé coupent le temps réel : au retour, on recharge.
  // Langue du client transmise au serveur : notifications et emails dans sa langue.
  useLangue();
  const langue = langueClient();
  useEffect(() => {
    if (serveur.etat !== 'connecte' || role !== 'client' || !cleSession) return;
    envoyerLangue(langue).catch(() => {});
  }, [serveur.etat, role, cleSession, langue]);

  useEffect(() => {
    const abo = AppState.addEventListener('change', (etat) => {
      if (etat === 'active' && role === 'client') rafraichirClient().catch(() => {});
    });
    // Notification reçue appli ouverte (confirmation, refus…) : la course a changé, on recharge.
    const notif = Platform.OS === 'web' ? null : Notifications.addNotificationReceivedListener(() => {
      if (role === 'client') rafraichirClient().catch(() => {});
    });
    return () => { abo.remove(); notif?.remove(); };
  }, [role]);

  // Profil du compte (ou de l'invité) : préremplit les coordonnées de réservation.
  const chargerProfil = async () => {
    const [sess, p] = await Promise.all([sessionActuelle(), monProfil()]);
    setCleSession(sess?.uid ?? '');
    setCompte(sess && !sess.anonyme ? { nom: p?.nom ?? null, telephone: p?.telephone ?? null, email: sess.email ?? p?.email ?? null } : null);
    if (p) setBrouillon((b) => ({ ...b, nom: b.nom || p.nom || '', telephone: b.telephone || p.telephone || '', email: b.email || p.email || sess?.email || '' }));
  };

  // Connexion au démarrage : compte invité (ou session de Fabrice), tarifs à jour.
  useEffect(() => {
    if (!supabase) return;
    let actif = true;
    (async () => {
      try {
        let uid = await connexionInvite();
        // Session restée à mi-chemin (mot de passe saisi, code de double authentification jamais
        // validé) : elle ne donne aucun droit ; on repart en invité.
        if (await codeMfaRequis()) uid = await repartirEnInvite();
        appliquerTarifs(await chargerTarifs());
        const chauffeur = await estChauffeur();
        if (!actif) return;
        setTarifsVersion((v) => v + 1);
        if (chauffeur) setRole('chauffeur');
        else { await demarrerClient(uid); await chargerProfil().catch(() => {}); }
        setServeur({ etat: 'connecte' });
      } catch (e) {
        if (actif) setServeur({ etat: 'erreur', message: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => { actif = false; canal.current?.unsubscribe(); };
  }, []);

  const value = useMemo<Store>(
    () => ({
      brouillon,
      maj: (p) => setBrouillon((b) => ({ ...b, ...p })),
      reinitialiser: () => setBrouillon((b) => ({ ...brouillonVide(), nom: b.nom, telephone: b.telephone, email: b.email })),
      courses,
      envoyer: async () => {
        if (!supabase || serveur.etat !== 'connecte') throw new Error('reseau');
        const b = brouillon;
        const t = trajet(lieu(b.departId!), lieu(b.arriveeId!));
        const c = await creerDemande(b, avecHeure(b.jour, b.heure), t.km, t.minutes);
        setCourses((cs) => [c, ...cs.filter((x) => x.id !== c.id)]);
        activerNotifications(); // la demande d'autorisation arrive au moment où elle a un sens
        return c;
      },
      payerAcompte: async (id) => {
        const r = await lienAcompte(id);
        if (r.deja_paye) { await rafraichirClient().catch(() => {}); return null; } // payé entre-temps : affiche « confirmée »
        return r.url ?? null;
      },
      annuler: async (id) => {
        const c0 = courses.find((c) => c.id === id);
        if (c0) evenement('annulation', { delai_h: Math.round((c0.date.getTime() - Date.now()) / 3600000), statut: c0.statut });
        const c = await annulerCourse(id);
        setCourses((cs) => cs.map((x) => (x.id === id ? c : x)));
        // Acompte remboursé si les CGV le prévoient (le serveur décide, rien sinon).
        if (c.acomptePaye) rembourserTout(id).catch((e) => console.warn('Remboursement :', e instanceof Error ? e.message : e));
      },
      serveur,
      tarifsVersion,
      recalculerTarifs: () => setTarifsVersion((v) => v + 1),
      role,
      deconnecterChauffeur: async () => {
        await oublierTelephone().catch(() => {});
        const uid = await deconnexion();
        setRole('client');
        await demarrerClient(uid);
        await chargerProfil().catch(() => {});
      },
      compte,
      cleSession,
      rafraichir: rafraichirClient,
      creerCompte: async (p) => {
        const r = await creerCompteServeur(p);
        evenement('compte_cree');
        setBrouillon((b) => ({ ...b, nom: p.nom, telephone: p.telephone, email: p.email }));
        await chargerProfil();
        activerNotifications();
        return r;
      },
      reinitialiserMotDePasse: async (email, code, motDePasse) => {
        await oublierTelephone().catch(() => {});
        const r = await reinitialiserServeur(email, code, motDePasse);
        if (r.mfa) { motDePasseEnAttente.current = motDePasse; return 'mfa'; }
        if (r.chauffeur) { canal.current?.unsubscribe(); setCourses([]); setRole('chauffeur'); activerNotifications(); return 0; }
        setBrouillon((b) => ({ ...b, nom: '', telephone: '', email: '' }));
        await demarrerClient(r.uid);
        await chargerProfil();
        activerNotifications();
        return r.rattachees;
      },
      connecterClient: async (email, motDePasse) => {
        await oublierTelephone().catch(() => {});
        const r = await connecterClientServeur(email, motDePasse);
        if (r.mfa) { motDePasseEnAttente.current = undefined; return 'mfa'; }
        if (!r.chauffeur) evenement('connexion_compte');
        if (r.chauffeur) { canal.current?.unsubscribe(); setCourses([]); setRole('chauffeur'); activerNotifications(); return 0; }
        setBrouillon((b) => ({ ...b, nom: '', telephone: '', email: '' }));
        await demarrerClient(r.uid);
        await chargerProfil();
        activerNotifications();
        return r.rattachees;
      },
      validerMfa: async (code) => {
        const { chauffeur } = await validerCodeMfa(code, motDePasseEnAttente.current);
        motDePasseEnAttente.current = undefined;
        if (chauffeur) { canal.current?.unsubscribe(); setCourses([]); setRole('chauffeur'); activerNotifications(); return; }
        const s = await sessionActuelle();
        if (s) { await demarrerClient(s.uid); await chargerProfil(); activerNotifications(); }
      },
      deconnecterClient: async () => {
        await oublierTelephone().catch(() => {});
        const uid = await deconnexion();
        setCompte(null);
        setBrouillon((b) => ({ ...b, nom: '', telephone: '', email: '' }));
        await demarrerClient(uid);
        setCleSession(uid);
      },
      supprimerCompte: async () => {
        const { uid, courses: n } = await supprimerCompteServeur();
        await oublierIdentifiant();
        canal.current?.unsubscribe();
        setCompte(null);
        setCourses([]);
        setBrouillon(brouillonVide());
        await demarrerClient(uid);
        setCleSession(uid);
        return n;
      },
      majProfil: async (nom, telephone) => {
        await majProfilServeur(nom, telephone);
        setBrouillon((b) => ({ ...b, nom, telephone }));
        await chargerProfil();
      },
      apparence,
      setApparence,
    }),
    [brouillon, courses, apparence, serveur, tarifsVersion, role, compte, cleSession],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useStore = () => useContext(Ctx)!;
export { dansJours, aujourdhui };
