# Le grand quiz de Noël

Quiz façon buzzer : chaque joueur répond sur son téléphone, le vidéoprojecteur affiche le jeu, un animateur pilote.

| Page | Pour qui |
| --- | --- |
| `/ecran` | PC du vidéoprojecteur. Cliquer sur « Démarrer » pour activer le son. |
| `/` | Téléphones des joueurs (QR code affiché sur l'écran). |
| `/admin` | Animateur, avec le code `ADMIN_CODE`. |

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

Par défaut : 5 manches de 15 questions où tous les thèmes se mélangent (blindtest, célébrité floue, zoom, emojis, QCM, vrai ou faux, estimation). Le tirage change à chaque partie et aucune question ne revient dans une même partie. Chaque manche cache une question en or, aux points doublés, et la dernière se termine par trois questions de finale avec mise. Le classement s'affiche toutes les 5 questions.

Pour une soirée plus courte, réduire le nombre de manches ou de questions dans `/admin`. Les thèmes se décochent au même endroit.

Entre les questions, les joueurs peuvent lancer des boules de neige sur le grand écran depuis leur téléphone.

## Points

| Manche | Barème |
| --- | --- |
| QCM, vrai ou faux | Juste : 1000 à 500 selon la rapidité. Faux : −400 à −100, plus sévère si la réponse est précipitée. |
| Finale | Barème QCM doublé, plus ou moins la mise. Sans réponse, la mise est perdue. |
| Blindtest, emojis | 800 pour la bonne réponse. |
| Célébrité floue, zoom mystère | 1000 à 300 selon la rapidité. |
| Le plus proche | 1000, 800, 650, 500, 400… et au moins 100 pour toute réponse. |

Les points d'une question en or sont doublés.

Un score ne descend jamais sous zéro. En équipes, le score est la moyenne des membres ; un retardataire arrive à la moyenne de son équipe.

## Modifier les questions

Tout est dans `data/questions.json`. Après une modification :

```powershell
npm run verifier
```

Une musique peut n'avoir que `titre` et `artiste` : l'extrait est alors cherché automatiquement. `clipId` est le numéro du clip sur iTunes : il s'ouvre à la révélation, lu en direct par le grand écran, qui a donc besoin d'Internet. Sans clip, la pochette s'anime à sa place. Une célébrité ou une image à zoomer peut n'avoir que `nom` : la photo est cherchée sur Wikipédia. Pour un zoom, `centre` indique le point de départ. Les remplacements faits dans l'admin durent jusqu'au redémarrage du serveur sur Render.

## Organisation

```
server/   index (HTTP), sockets (réseau), game (moteur), rounds (barème), views (ce que voit chaque page), content, media, auth
public/   les trois pages, css/ et js/
data/     questions et photos sous licence libre
test/     simulation de 20 joueurs : npm test
```
