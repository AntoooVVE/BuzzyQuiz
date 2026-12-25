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

Par défaut : 5 manches de 15 questions où tous les thèmes se mélangent (voir plus bas). Le tirage change à chaque partie et aucune question ne revient dans une même partie. Chaque manche cache une question en or, aux points doublés, et la dernière se termine par trois questions de finale avec mise. Le classement s'affiche toutes les 5 questions.

Pour une soirée plus courte, réduire le nombre de manches ou de questions dans `/admin`. Les thèmes se décochent au même endroit.

Les joueurs peuvent réagir en direct (😂 👏 🔥) et, entre les questions, lancer des boules de neige sur le grand écran.

Par défaut, le jeu enchaîne seul après chaque réponse. La case « Enchaîner automatiquement » de `/admin` permet de reprendre la main.

## Les jeux

| Jeu | Principe |
| --- | --- |
| 🎤 Coupez le son ! | La salle chante, la musique se coupe, un joueur continue seul et la salle le note. La chanson reprend ensuite pour entendre la vraie suite. |
| 👀 Qui de nous ? | Tout le monde vote pour un joueur. |
| 🐑 Tous pareils ? | Il faut choisir comme la majorité. |
| 🛷 Traîneau turbo | Taper le plus vite possible pendant 10 secondes. |
| 🤹 Mime mystère | Un joueur mime le mot reçu sur son téléphone, les autres choisissent parmi quatre réponses. |
| 🎧 C'est quoi, ce tube ? | Reconnaître une chanson, qui démarre parfois au ralenti ou en accéléré puis glisse vers la vitesse normale. |
| 🎵 Blindtest, 🔎 Zoom mystère | Au buzzer, réponse à voix haute. |
| 🕵️ Emojis, 📸 Célébrité floue, 🧠 Question insolite | Quatre choix. |

Culture générale, vrai ou faux et estimation sont décochés au départ ; ils se remettent dans `/admin`. Un joueur appelé sur scène peut toucher « Passer mon tour ».

## Points

| Manche | Barème |
| --- | --- |
| Quatre choix, vrai ou faux | Juste : 1000 à 500 selon la rapidité. Faux : −400 à −100, plus sévère si la réponse est précipitée. |
| Finale | Barème QCM doublé, plus ou moins la mise. Sans réponse, la mise est perdue. |
| Blindtest | 800 pour la bonne réponse. |
| Zoom mystère | 1000 à 300 selon la rapidité. |
| Coupez le son ! | Moyenne des notes, jusqu'à 1000. Chaque juré gagne 100. |
| Qui de nous ?, Tous pareils ? | 600 avec la majorité, 400 pour la star élue. |
| Mime mystère | Barème à quatre choix. Le mime gagne jusqu'à 1000, selon le nombre de joueurs qui trouvent. |
| Traîneau turbo, le plus proche | 1000, 800, 650, 500, 400… et au moins 100 pour toute réponse. |

Les points d'une question en or sont doublés. Trois bonnes réponses d'affilée donnent un bonus de 100, puis 200, puis 300.

Un score ne descend jamais sous zéro. En équipes, le score est la moyenne des membres ; un retardataire arrive à la moyenne de son équipe.

## Modifier les questions

Tout est dans `data/questions.json`. Après une modification :

```powershell
npm run verifier
```

Une musique peut n'avoir que `titre` et `artiste` : l'extrait est alors cherché automatiquement. `clipId` est le numéro du clip sur iTunes : il s'ouvre à la révélation, lu en direct par le grand écran, qui a donc besoin d'Internet. Sans clip, la pochette s'anime à sa place. Une célébrité ou une image à zoomer peut n'avoir que `nom` : la photo est cherchée sur Wikipédia. `chantable: false` écarte une musique de « Coupez le son ! ». Pour un zoom, `centre` indique le point de départ. Les remplacements faits dans l'admin durent jusqu'au redémarrage du serveur sur Render.

## Organisation

```
server/   index (HTTP), sockets (réseau), game (moteur), rounds (barème), views (ce que voit chaque page), content, media, auth
public/   les trois pages, css/ et js/
data/     questions et photos sous licence libre
test/     simulation de 20 joueurs : npm test
```
