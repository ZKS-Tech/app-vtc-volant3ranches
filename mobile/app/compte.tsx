import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { EcranAvecClavier } from '../src/Clavier';
import { emailValide, telephoneValide } from '../src/data';
import { envoyerCodeConnexion } from '../src/serveur';
import { useStore } from '../src/store';
import { space } from '../src/theme';
import { Bouton, Champ, Note, Segment } from '../src/ui';
import { useTheme } from '../src/useTheme';
import { t, traduireErreur } from '../src/i18n';

// Créer un compte (le compte invité du téléphone devient permanent : rien n'est perdu) ou se
// connecter (les courses réservées en invité sur ce téléphone suivent le compte).
// Fabrice se connecte ici aussi, avec ses identifiants : il arrive directement dans son espace.
export default function Compte() {
  const { c, type } = useTheme();
  const params = useLocalSearchParams<{ mode?: string }>();
  const { brouillon, creerCompte, connecterClient, reinitialiserMotDePasse, validerMfa, serveur } = useStore();
  const [mode, setMode] = useState<'creer' | 'connexion'>(params.mode === 'connexion' ? 'connexion' : 'creer');
  // Mot de passe oublié : null, puis « code » (email envoyé), le formulaire passe à code + nouveau mot de passe.
  const [oubli, setOubli] = useState<'email' | 'code' | null>(null);
  const [code, setCode] = useState('');
  const [f, setF] = useState({ nom: brouillon.nom, telephone: brouillon.telephone, email: brouillon.email, motDePasse: '' });
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState('');
  const [fait, setFait] = useState<string | null>(null);
  // Double authentification (compte de Fabrice) : code à 6 chiffres demandé après le mot de passe.
  const [mfa, setMfa] = useState<'connexion' | 'reinit' | null>(null);
  const [codeMfa, setCodeMfa] = useState('');
  const maj = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const emailOk = emailValide(f.email);
  const telOk = telephoneValide(f.telephone);
  const valide = emailOk && f.motDePasse.length >= 8 && (mode === 'connexion' || (f.nom.trim().length > 1 && telOk));

  const valider = async () => {
    setEnvoi(true); setErreur('');
    try {
      if (mode === 'creer') {
        const r = await creerCompte(f);
        if (r === 'confirmation') { setFait(t('Un email de confirmation vous a été envoyé. Ouvrez le lien qu’il contient, puis revenez ici et touchez à nouveau « Créer mon compte » avec le même email pour choisir votre mot de passe.')); return; }
        router.back();
      } else {
        const n = await connecterClient(f.email, f.motDePasse);
        if (n === 'mfa') { setMfa('connexion'); return; }
        if (n > 0) setFait(n > 1 ? t('Connecté. {n} courses réservées sur ce téléphone ont été ajoutées à votre compte.', { n }) : t('Connecté. 1 course réservée sur ce téléphone a été ajoutée à votre compte.'));
        else router.back();
      }
    } catch (e) { setErreur(traduireErreur(e instanceof Error ? e.message : String(e))); } finally { setEnvoi(false); }
  };

  if (serveur.etat !== 'connecte') {
    if (serveur.etat === 'connexion') return <View style={{ padding: space.l }}><Text style={type.small}>{t('Connexion…')}</Text></View>;
    return (
      <View style={{ padding: space.l, gap: space.m }}>
        <Note ton="alerte">{t('Connexion au serveur impossible pour le moment. Vérifiez votre connexion internet et réessayez.')}</Note>
        {serveur.message ? <Text style={type.small} selectable>{t('Détail : {message}', { message: serveur.message })}</Text> : null}
      </View>
    );
  }
  if (fait) {
    return (
      <View style={{ flex: 1, backgroundColor: c.sol, padding: space.l, gap: space.l }}>
        <Note ton="feuille" icone="checkmark-circle-outline">{fait}</Note>
        <Bouton titre={t('Continuer')} onPress={() => router.back()} />
      </View>
    );
  }

  if (mfa) {
    const validerCode = async () => {
      setEnvoi(true); setErreur('');
      try {
        await validerMfa(codeMfa);
        if (mfa === 'reinit') setFait(t('Mot de passe changé, vous êtes connecté.'));
        else router.back();
      } catch (e) { setErreur(traduireErreur(e instanceof Error ? e.message : String(e))); } finally { setEnvoi(false); }
    };
    return (
      <EcranAvecClavier style={{ backgroundColor: c.sol }}>
        <ScrollView contentContainerStyle={{ padding: space.l, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
          <Text style={[type.h2, { marginBottom: space.s }]}>Code de sécurité</Text>
          <Text style={[type.small, { marginBottom: space.l }]}>
            Ce compte est protégé par la double authentification. Ouvrez votre application d’authentification
            (Google Authenticator, Microsoft Authenticator…) et saisissez le code à 6 chiffres de « Volant3ranches ».
          </Text>
          <Champ libelle="Code à 6 chiffres" value={codeMfa} onChangeText={(v) => setCodeMfa(v.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" placeholder="123456" autoFocus />
          {erreur ? <View style={{ marginBottom: space.l }}><Note ton="erreur">{erreur}</Note></View> : null}
          <Bouton titre="Valider" desactive={codeMfa.length !== 6} chargement={envoi} onPress={validerCode} />
          <Text style={[type.small, { marginTop: space.l }]}>
            Téléphone perdu ? La double authentification se retire depuis le tableau de bord Supabase (voir le guide).
          </Text>
        </ScrollView>
      </EcranAvecClavier>
    );
  }

  if (oubli) {
    const envoyerCode = async () => {
      setEnvoi(true); setErreur('');
      try { await envoyerCodeConnexion(f.email); setOubli('code'); } catch (e) { setErreur(traduireErreur(e instanceof Error ? e.message : String(e))); } finally { setEnvoi(false); }
    };
    const changer = async () => {
      setEnvoi(true); setErreur('');
      try {
        const n = await reinitialiserMotDePasse(f.email, code, f.motDePasse);
        if (n === 'mfa') { setMfa('reinit'); return; }
        setFait(`${t('Mot de passe changé, vous êtes connecté.')}${n > 0 ? ` ${t('{n} course(s) de ce téléphone ajoutée(s) à votre compte.', { n })}` : ''}`);
      } catch (e) { setErreur(traduireErreur(e instanceof Error ? e.message : String(e))); } finally { setEnvoi(false); }
    };
    return (
      <EcranAvecClavier style={{ backgroundColor: c.sol }}>
        <ScrollView contentContainerStyle={{ padding: space.l, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
          <Text style={[type.h2, { marginBottom: space.s }]}>{t('Mot de passe oublié')}</Text>
          <Text style={[type.small, { marginBottom: space.l }]}>
            {oubli === 'email' ? t('Indiquez l’email de votre compte : vous allez recevoir un code par email.') : t('Si un compte existe avec {email}, un code vient d’y être envoyé. Il est valable 15 minutes ; pensez à regarder dans les spams.', { email: f.email.trim() })}
          </Text>
          <Champ libelle={t('Email')} maxLength={254} value={f.email} onChangeText={(v) => maj({ email: v })} keyboardType="email-address" autoCapitalize="none" autoComplete="email" editable={oubli === 'email'} />
          {oubli === 'code' ? (
            <>
              <Champ libelle={t('Code reçu par email')} value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 8))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" placeholder="12345678" />
              <Champ libelle={t('Nouveau mot de passe')} value={f.motDePasse} onChangeText={(v) => maj({ motDePasse: v })} secureTextEntry autoComplete="new-password" textContentType="newPassword" placeholder={t('8 caractères au moins')} />
            </>
          ) : null}
          {erreur ? <View style={{ marginBottom: space.l }}><Note ton="erreur">{erreur}</Note></View> : null}
          {oubli === 'email'
            ? <Bouton titre={t('Recevoir un code')} desactive={!emailOk} chargement={envoi} onPress={envoyerCode} />
            : <Bouton titre={t('Changer le mot de passe')} desactive={code.length < 6 || f.motDePasse.length < 8} chargement={envoi} onPress={changer} />}
          {oubli === 'code' ? <Bouton titre={t('Renvoyer un code')} variante="texte" onPress={envoyerCode} style={{ marginTop: space.s, alignSelf: 'center' }} /> : null}
          <Bouton titre={t('Retour à la connexion')} variante="texte" onPress={() => { setOubli(null); setErreur(''); }} style={{ marginTop: space.s, alignSelf: 'center' }} />
        </ScrollView>
      </EcranAvecClavier>
    );
  }

  return (
    <EcranAvecClavier style={{ backgroundColor: c.sol }}>
      <ScrollView contentContainerStyle={{ padding: space.l, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        <Segment options={[{ id: 'creer', titre: t('Créer un compte') }, { id: 'connexion', titre: t('Se connecter') }]} valeur={mode} onChange={(m) => { setMode(m); setErreur(''); }} />
        <Text style={[type.small, { marginVertical: space.l }]}>
          {mode === 'creer'
            ? t('Vos coordonnées seront préremplies à chaque réservation, et vous retrouverez vos courses sur tous vos appareils. Les courses déjà réservées sur ce téléphone sont conservées.')
            : t('Les courses réservées sur ce téléphone sans compte seront ajoutées à votre compte.')}
        </Text>
        {mode === 'creer' ? (
          <>
            <Champ libelle={t('Nom et prénom')} maxLength={100} value={f.nom} onChangeText={(v) => maj({ nom: v })} placeholder="Claire Martin" autoComplete="name" textContentType="name" />
            <Champ libelle={t('Téléphone')} maxLength={30} value={f.telephone} onChangeText={(v) => maj({ telephone: v })} placeholder="06 12 34 56 78" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
          </>
        ) : null}
        <Champ libelle={t('Email')} maxLength={254} value={f.email} onChangeText={(v) => maj({ email: v })} placeholder="claire.martin@email.fr" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
        <Champ libelle={t('Mot de passe')} value={f.motDePasse} onChangeText={(v) => maj({ motDePasse: v })} placeholder={mode === 'creer' ? t('8 caractères au moins') : ''} secureTextEntry
          autoComplete={mode === 'creer' ? 'new-password' : 'current-password'} textContentType={mode === 'creer' ? 'newPassword' : 'password'} />
        {erreur ? <View style={{ marginBottom: space.l }}><Note ton="erreur">{erreur}</Note></View> : null}
        <Bouton titre={mode === 'creer' ? t('Créer mon compte') : t('Se connecter')} desactive={!valide} chargement={envoi} onPress={valider} />
        {mode === 'connexion' ? (
          <Bouton titre={t('Mot de passe oublié ?')} variante="texte" onPress={() => { setOubli('email'); setErreur(''); }} style={{ marginTop: space.m, alignSelf: 'center' }} />
        ) : null}
      </ScrollView>
    </EcranAvecClavier>
  );
}
