# Pub de l'application Volant3ranches

Vidéo verticale **1080 × 1920, 29 s, 30 images/s**, pour Reels Instagram et Facebook, TikTok,
YouTube Shorts et stories. Sans son : ajoutez une musique depuis la bibliothèque de la plateforme au
moment de publier (elles y sont utilisables librement).

| Fichier | Quand l'utiliser |
|---|---|
| `export/pub-volant3ranches-nouvelle.mp4` | Dès maintenant : la fin dit « Nouvelle appli · Android » |
| `export/pub-volant3ranches-play.mp4` | Seulement une fois l'appli publiée : la fin dit « Disponible sur Google Play » |
| `export/story-prix.png`, `export/story-fin.png` | Images fixes pour une story ou un statut WhatsApp |

## Le déroulé

1. **0–4 s, l'accroche** : « 23h40. Toulouse-Blagnac, hall des arrivées. Qui vous attend ? »
2. **4–7 s, la réponse** : « Fabrice. » avec sa photo, « Votre chauffeur privé dans le Tarn, 24h/24. »
3. **7–10 s, la voiture** : la Tesla Model 3 noire en 3D, phares allumés, « ou en Van 9 places ».
4. **10–22 s, l'appli** : un téléphone montre quatre vrais écrans de l'appli, avec un toucher simulé :
   trajet en raccourci, prix avant de réserver, confirmation par Fabrice (l'encre qui monte),
   panneau à votre nom.
5. **22–24 s, les engagements** : vol ou train suivi, 30 min d'attente offertes à l'aéroport,
   aucun frais caché, Albi, Castres, Toulouse et partout en France.
6. **24–29 s, la signature** : l'encre se retire, logo, « Volant3ranches », appel à l'action,
   06 16 53 14 91, volant3ranches-vtc.fr.

Tous les chiffres viennent de l'appli et des CGV (tarifs, 30 min d'attente, confirmation par
Fabrice). Les écrans sont les captures de l'appli avec la cliente d'exemple « Claire Dupont ».
Le modèle 3D de la Tesla est crédité à l'écran (CC-BY 4.0, obligatoire).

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
(Node, Playwright et ffmpeg ; une vingtaine de minutes) :

```bash
node pub/rendu.mjs pub/export/pub.mp4 0 29 fin=nouvelle
```

Images fixes à un instant donné (en secondes) :

```bash
node pub/rendu.mjs --images pub/export 15 27.8
```
