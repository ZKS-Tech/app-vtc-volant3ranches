# Pub de l'application Volant3ranches

Vidéo verticale **1080 × 1920, 29 s, 30 images/s**, pour Reels Instagram et Facebook, TikTok,
YouTube Shorts et stories. Sans son : ajoutez une musique depuis la bibliothèque de la plateforme au
moment de publier (elles y sont utilisables librement).

| Fichier | Quand l'utiliser |
|---|---|
| `export/pub-volant3ranches-play.mp4` | **La version principale**, dès que l'appli est publiée : badge officiel « Disponible sur Google Play » et « Bientôt sur iPhone » |
| `export/pub-volant3ranches-nouvelle.mp4` | Avant la publication, pour annoncer l'appli : la fin dit « Nouvelle appli · Android » |
| `export/story-prix.png`, `export/story-fin.png` | Images fixes pour une story ou un statut WhatsApp |

## Le déroulé

1. **0–4 s, l'accroche** : « 23h40. Toulouse-Blagnac, hall des arrivées. Qui vous attend ? »
2. **4–7 s, la réponse** : « Fabrice. » avec sa photo, « Votre chauffeur privé dans le Tarn, 24h/24. »
3. **7–10 s, les véhicules** : les vraies photos de la Tesla Model 3 puis du Van 9 places.
4. **10–22 s, l'appli** : un téléphone montre quatre vrais écrans de l'appli, avec un toucher simulé :
   trajet en raccourci, prix avant de réserver, confirmation par Fabrice (l'encre qui monte),
   panneau à votre nom.
5. **22–24 s, les engagements** : vol ou train suivi, 30 min d'attente offertes à l'aéroport,
   aucun frais caché, Albi, Castres, Toulouse et partout en France.
6. **24–29 s, la signature** : l'encre se retire, logo, « Volant3ranches », appel à l'action,
   06 16 53 14 91, volant3ranches-vtc.fr.

Tous les chiffres viennent de l'appli et des CGV (tarifs, 30 min d'attente, confirmation par
Fabrice). Les écrans sont les captures de l'appli avec la cliente d'exemple « Claire Dupont ».
Le badge Google Play est le badge officiel en français (`badges/google-play-fr.svg`, repris de
Wikimedia Commons) : ne pas le déformer ni le recolorer. Quand l'appli arrivera sur l'App Store,
remplacer « Bientôt sur iPhone » par le badge officiel d'Apple.

## Vidéo de présentation Google Play (horizontale, avec musique)

`export/presentation-google-play-*.mp4` : 1920 × 1080, environ 37,5 s, même déroulé sans badge (le
bouton « Installer » est à côté de la vidéo sur la fiche). Les scènes sont calées sur
« Fading Voices » (audiohub, 115 BPM) par `carte-musique.json` : l'accroche sur l'intro calme, Fabrice
quand le rythme entre, chaque écran de l'appli sur une mesure, la signature sur la montée du morceau.

⚠️ Le fichier fourni est une **version de test avec filigrane audio** (« zum Ausprobieren im Schnitt.
Zum Veröffentlichen brauchst du eine Lizenz ») : la vidéo `BROUILLON` ne doit pas être publiée.
Une fois la licence achetée, déposer le MP3 sans filigrane et refaire seulement le mixage :
les temps restent les mêmes.

```bash
ffmpeg -ss 4.306 -t 37.565 -i musique-licence.mp3 -i pub/export/presentation-google-play-sans-son-calee.mp4 -map 1:v -map 0:a -c:v copy -af "afade=t=in:st=0:d=0.3,afade=t=out:st=34.965:d=2.6,loudnorm=I=-16:TP=-1.5:LRA=11" -c:a aac -b:a 192k -shortest pub/export/presentation-google-play.mp4
```

Pour la fiche : mettre la vidéo sur YouTube (publique ou non répertoriée, sans publicité, sans
restriction d'âge) et coller son lien dans la console Google Play.

## Texte à publier avec la vidéo

> 23h40, Toulouse-Blagnac. Quelqu'un vous attend : Fabrice. 🚘
>
> Avec la nouvelle appli Volant3ranches, réservez votre chauffeur privé dans le Tarn :
> ✅ aéroport et gares en raccourci
> ✅ le prix affiché avant de réserver
> ✅ Fabrice confirme lui-même votre course
> ✅ votre nom sur le panneau à l'arrivée
>
> Tesla Model 3 ou Van 9 places, 24h/24. 📞 06 16 53 14 91
>
> #VTC #Tarn #Albi #Castres #Toulouse #Carcassonne #ToulouseBlagnac #ChauffeurPrivé #Occitanie

## Modifier et refaire la vidéo

La vidéo est une page web (`pub.html` + `pub.js`) pilotée image par image : changez un texte ou un
horaire, puis refaites le rendu. Depuis la racine du dépôt :

```bash
python3 -m http.server 4190
```

Ouvrir http://localhost:4190/pub/pub.html joue la pub en boucle dans le navigateur. Pour l'exporter
(Node, Playwright et ffmpeg ; une dizaine de minutes) :

```bash
node pub/rendu.mjs pub/export/pub.mp4 0 29 fin=play
```

Images fixes à un instant donné (en secondes) :

```bash
node pub/rendu.mjs --images pub/export 15 27.8
```
