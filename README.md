# Le grand quiz de Noël

Quiz façon buzzer : chaque joueur répond sur son téléphone, le vidéoprojecteur affiche le jeu, un animateur pilote.

| Page | Pour qui |
| --- | --- |
| `/ecran` | PC du vidéoprojecteur. Cliquer sur « Démarrer » pour activer le son. |
| `/` | Téléphones des joueurs (QR code affiché sur l'écran). |
| `/admin` | Animateur, avec le code `ADMIN_CODE`. |
| `/test` | Essayer chaque mini-jeu seul, contre des robots, et noter ses remarques. Partie séparée : la vraie n'est jamais touchée. Sans code sur le PC, avec `ADMIN_CODE` en ligne. |

## Mettre en ligne sur Render (gratuit)

1. Sur [dashboard.render.com](https://dashboard.render.com), choisir **New > Blueprint**.
2. Connecter GitHub et autoriser ce dépôt privé.
3. Saisir un code pour `ADMIN_CODE`, puis lancer le déploiement.

L'offre gratuite s'endort après 15 minutes sans visite et met environ une minute à se réveiller. Ouvrir `/ecran` un peu avant la soirée : tant que cette page reste ouverte, le serveur reste éveillé.

**Pendant la soirée, ne rien envoyer sur GitHub** : un nouveau déploiement redémarre le serveur. Si cela arrive, les téléphones se reconnectent seuls et l'admin propose de retrouver les scores.

## Plan B : jouer sans Internet public

Sur le PC du vidéoprojecteur, avec [Node.js](https://nodejs.org) 20 ou plus, dans PowerShell :

```powershell
npm install
$env:ADMIN_CODE="mon-code"; npm start
```

Ouvrir `http://localhost:3000/ecran`. Le QR code donne l'adresse du PC : les téléphones doivent être sur le même Wi-Fi, et Windows doit autoriser Node.js sur le réseau. Dans ce mode, les téléphones peuvent se mettre en veille (le navigateur exige HTTPS pour l'empêcher), mais ils se reconnectent seuls.

## Déroulement

1. Ouvrir `/ecran` et cliquer sur « Démarrer ».
2. Dans `/admin`, contrôler l'onglet « Vérifier les médias », puis choisir le mode et les manches.
3. Cliquer sur « Lancer la partie ». Ensuite, le gros bouton doré passe toujours à l'étape suivante.
4. Aux manches à buzzer, écouter la réponse puis toucher « Valider » ou « Refuser ».

Par défaut : une seule manche de 50 questions où tous les thèmes se mélangent (voir plus bas). Le tirage change à chaque partie et aucune question ne revient dans une même partie. Environ six questions difficiles, annoncées et aux points doublés, sont réparties dans la partie, qui se termine par trois questions de finale avec mise. La réponse reste 6 secondes à l'écran (9 en musique) et le classement 5 secondes. La carte « Résultats » couronne le gagnant avec son temps, puis liste les autres. Le résultat puis le classement s'affichent après chaque question, sauf la dernière, qui mène directement au podium.

Pour une soirée plus courte, réduire le nombre de questions dans `/admin`. Les thèmes se décochent au même endroit. On y règle aussi le rythme (tranquille, normal, rapide) et le volume de la musique, de l'ambiance et des effets.

Une page de 15 secondes explique d'abord le jeu et les points, sur l'écran et les téléphones. Ensuite, avant la première question, les règles de toutes les épreuves de la partie s'enchaînent, 8 secondes chacune, sur l'écran et les téléphones en même temps. Elles ne reviennent plus ensuite. Dans `/admin`, « Règle suivante » en passe une et « Passer toutes les règles » lance le jeu.

Chaque question laisse 20 secondes pour répondre (réglable dans `/admin`), sauf le Traîneau turbo : 10 secondes de course.

Les joueurs peuvent réagir en direct (😂 👏 🔥) et, entre les questions, lancer des boules de neige sur le grand écran.

Par défaut, le jeu enchaîne seul après chaque réponse. La case « Enchaîner automatiquement » de `/admin` permet de reprendre la main.

## Les jeux

| Jeu | Principe |
| --- | --- |
| 🎧 C'est quoi, ce tube ? | Reconnaître une chanson, qui démarre parfois au ralenti ou en accéléré puis glisse vers la vitesse normale. |
| 🎤 N'oubliez pas les paroles | Karaoké : la vraie chanson joue, les paroles se colorent syllabe par syllabe, puis il faut choisir la suite. |
| 🔥 Question difficile | Une question corsée à quatre réponses, points doublés. |
| 🥤 Le jeu des gobelets | Suivre des yeux le gobelet qui cache le cadeau. |
| ⚖️ Plus ou moins | La vraie réponse est-elle au-dessus ou au-dessous du nombre affiché ? |
| 💬 Expression mystère | Une expression se dévoile lettre par lettre. Au buzzer. |
| 🎵 Blindtest, 🔎 Zoom mystère | Au buzzer, réponse à voix haute. |
| 🛷 Traîneau turbo | Taper le plus vite possible pendant 10 secondes. |
| 📸 Célébrité floue, 🧠 Question insolite | Quatre choix. |
| 🤔 Vrai ou faux, 🎯 Le plus proche | Affirmations étonnantes et estimations. |

Tous les jeux sont cochés au départ ; ils se décochent dans `/admin`.

## Points

| Jeu | Barème |
| --- | --- |
| Choix et buzzer | Juste : de 1000 à 200, de moins en moins avec le temps. Faux : de −300 (tout de suite) à −100 (à la fin). |
| Finale | Points gagnés doublés, plus ou moins la mise. Faux : de −300 à −100, et la mise en plus. Sans réponse, la mise est perdue. |
| Traîneau turbo, le plus proche | 1000, 800, 650, 500, 400… et au moins 100 pour toute réponse. |

Ne pas répondre ne coûte rien, sauf en finale. Les points gagnés à une question difficile ou en finale sont doublés, jamais la perte. À partir de trois bonnes réponses d'affilée, un bonus de 100, puis 200, puis 300 s'ajoute.

Un score ne descend jamais sous zéro. En équipes, le score est la moyenne des membres ; un retardataire arrive à la moyenne de son équipe.

## Modifier les questions

Tout est dans `data/questions.json`. Après une modification :

```powershell
npm run verifier
```

Une musique peut n'avoir que `titre` et `artiste` : l'extrait est alors cherché automatiquement. `clipId` est le numéro du clip sur iTunes : il s'ouvre à la révélation, lu en direct par le grand écran, qui a donc besoin d'Internet. Sans clip, la pochette s'anime à sa place. Une célébrité ou une image à zoomer peut n'avoir que `nom` : la photo est cherchée sur Wikipédia. Pour un zoom, `centre` indique le point de départ. Les remplacements faits dans l'admin durent jusqu'au redémarrage du serveur sur Render.

Les nouveaux jeux :

- `paroles` : `titre`, `chant` (le début, avec `|` pour couper les mots en syllabes), `bonne` et trois `mauvaises`. La musique est un vrai enregistrement (`artiste`, et `deezerId` ou `itunesId` pour l'extrait de 30 secondes), sans remplaçant possible : `notes` donne la seconde où commence chaque syllabe dans cet extrait, `coupe` celle du blanc, `bout` la fin de la réponse.
- `expressions` : `reponse` et `sens`, qui sert d'indice.
- `plusmoins` : `question`, `reponse` (la vraie valeur) et `repere` (le nombre affiché).
- `gobelets` : `question` et `icone`, l'objet caché.

## Organisation

```
server/   index (HTTP), sockets (réseau), game (moteur), rounds (barème), views (ce que voit chaque page), content, media, auth
public/   les trois pages, css/ et js/
data/     questions et photos sous licence libre
test/     simulation de 20 joueurs : npm test
```
