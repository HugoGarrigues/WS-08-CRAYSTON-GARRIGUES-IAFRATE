# Audit de VAmPI - Groupe 8

## 1. Synthèse

Cette première étape, réalisée le 8 décembre 2026 pour S7, prépare l'audit de
VAmPI. La cible a été choisie par notre groupe parmi les cinq applications
du sujet ; ce choix ne constitue pas une confirmation d'attribution par
l'enseignant. Elle est distincte de notre projet de salle de sport connectée.

VAmPI tourne dans Docker sur `http://127.0.0.1:5000`, avec une publication du
port limitée à l'interface locale. Nous avons initialisé la base, créé deux
comptes ordinaires et vérifié pour chacun une connexion et une requête
authentifiée réussies. L'inventaire couvre les 14 opérations du contrat
OpenAPI exposé par cette instance, ainsi que ses deux accès techniques à la
documentation. Il repose sur la documentation et les échanges HTTP, sans
lecture du code source de la cible.

Les risques de l'inventaire sont des hypothèses. Aucune vulnérabilité n'a été
recherchée ni confirmée pendant cette phase S7 ; les nombres par criticité et
les trois vulnérabilités les plus graves seront établis après les investigations
des séances suivantes. Aucun correctif de la cible n'est réalisé en S7.

## 2. Périmètre et méthode

### Cible et version exacte

| Élément | Valeur relevée |
| --- | --- |
| Application | VAmPI, API Flask ; version déclarée dans OpenAPI : `0.1` |
| Dépôt de référence | https://github.com/erev0s/VAmPI |
| Tag téléchargé | `erev0s/vampi:latest`, le 8 décembre 2026 |
| Image exacte utilisée | `erev0s/vampi@sha256:0a5a224b6e14ae7da6a6ea265178ff71286ff903aec74adee98f660bb0e4ca12` |
| Traçabilité de version | Le digest fige l'image effectivement exécutée ; `latest` seul ne suffirait pas à reproduire cette version. L'image ne fournit pas de label de commit source, nous n'en déduisons donc aucun commit Git. |
| Conteneur local | `tp07-vampi` |
| Adresse et port | `http://127.0.0.1:5000`, liaison Docker `127.0.0.1:5000:5000` |
| Configuration | `vulnerable=1`, `tokentimetolive=300` (jetons de cinq minutes) |
| Outils utilisés | Docker Desktop 4.40.0, Docker Engine/CLI 28.0.4, Bruno CLI 4.3.0, curl et client HTTP Python standard pour les relevés |

Commandes de lancement depuis PowerShell, après démarrage de Docker Desktop :

```powershell
docker pull erev0s/vampi@sha256:0a5a224b6e14ae7da6a6ea265178ff71286ff903aec74adee98f660bb0e4ca12
docker run -d --name tp07-vampi -p 127.0.0.1:5000:5000 -e vulnerable=1 -e tokentimetolive=300 erev0s/vampi@sha256:0a5a224b6e14ae7da6a6ea265178ff71286ff903aec74adee98f660bb0e4ca12
```

Pour un conteneur déjà créé et arrêté, utiliser `docker start tp07-vampi`
au lieu de recréer le même nom. L'initialisation a été réalisée une fois,
avant la création des comptes :

```powershell
curl.exe --noproxy "*" -i http://127.0.0.1:5000/createdb
```

Réponse observée : `200`, `{"message":"Database populated."}`.
Cette route peut réinitialiser les données de test : elle ne fait pas partie
du rejeu courant des comptes. Il faut relancer la collection d'inscription
après une nouvelle initialisation.

### Méthode et sources de l'inventaire

1. Vérifier `GET /`, qui répond `200` et annonce `vulnerable: 1`.
2. Consulter Swagger sur `/ui/`, qui répond `200` et charge `/openapi.json`.
3. Relever les chemins, méthodes, champs et déclarations d'authentification
   de ce contrat local. La [copie du contrat](preuves/vampi-openapi.json)
   correspond à l'instance exécutée, pas à une version distante supposée identique.
4. Créer deux comptes distincts, se connecter, puis appeler `/me` avec chacun.
5. Associer à chaque opération des risques plausibles, à vérifier ultérieurement.

La copie d'OpenAPI porte l'empreinte SHA-256
`76b07b181769482b832158d8c90ea50aca0de27399beec0047d69caeb870f36b`.
Les [observations HTTP](preuves/vampi-s7-observations.json) conservent les
requêtes et réponses utiles, avec horodatage UTC et jetons masqués. Les réponses
d'inscription qui y figurent proviennent d'un rejeu : les comptes existaient
déjà. L'inscription initiale des deux comptes avait renvoyé `200` et
`status: success`.

Seuls des appels à `127.0.0.1` ont été utilisés pour tester la cible. Aucun
scan externe, proxy ZAP, fuzzing ou lecture du code source n'a été effectué.
L'accès au registre Docker a uniquement servi à télécharger l'image.

### Deux comptes ordinaires fonctionnels

Ces identités et mots de passe sont fictifs, destinés exclusivement à cette
instance locale ; ils sont fournis dans l'environnement Bruno pour le rejeu.

| Compte | Identifiant | Adresse de test | Résultat de connexion | Vérification authentifiée |
| --- | --- | --- | --- | --- |
| A | `tp07_g8_a` | `tp07_g8_a@example.test` | `POST /users/v1/login` : `200`, jeton reçu | `GET /me` : `200`, `username: tp07_g8_a`, `admin: false` |
| B | `tp07_g8_b` | `tp07_g8_b@example.test` | `POST /users/v1/login` : `200`, jeton reçu | `GET /me` : `200`, `username: tp07_g8_b`, `admin: false` |

La [collection Bruno](preuves/vampi-s7/bruno.json) exécute six requêtes :
inscription de A et B, connexion de A et B, puis profil authentifié de A et B.
Les jetons sont conservés dans les variables d'exécution de Bruno, sans être
enregistrés dans l'environnement. Les tests de profil vérifient l'identifiant
attendu et `admin: false`, pas seulement le statut HTTP. Une inscription répétée
est acceptée uniquement si le corps indique précisément que le compte existe
déjà ; les connexions et profils doivent ensuite réussir.

Depuis la racine du dépôt :

```powershell
cd preuves/vampi-s7
bru run --env local
```

Résultat constaté : **6 requêtes réussies, 6 tests réussis**. Pour une exécution
manuelle dans Bruno, rejouer les connexions si les jetons ont expiré.

## 3. Inventaire des endpoints

Les lignes 1 à 14 sont toutes les opérations de `/openapi.json` : elles ne
sont pas toutes exécutées en S7. Les lignes 15 et 16 sont des accès techniques
observés hors des chemins métier du contrat. Les fichiers statiques de Swagger
ne sont pas des opérations métier supplémentaires.

« JWT annoncé » signifie que le contrat déclare `bearerAuth`, et ne prouve pas
que chaque contrôle d'accès fonctionne. Seul l'accès nominal de chacun de nos
deux comptes à `/me` a été vérifié avec un jeton. Les restrictions de propriétaire
et les rôles indiqués comme attendus restent à tester. « Aucun annoncé » décrit
l'absence de mécanisme déclaré dans la documentation, sans conclure que tout
accès anonyme est effectivement accepté.

| # | Méthode | Chemin | Authentification | Rôle requis | Paramètres sensibles | Risques Top 10 2023 plausibles, à vérifier |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | GET | `/` | Aucune annoncée ; réponse anonyme observée | Public | Aucun ; réponse indiquant le mode de la cible | API8 si des informations de configuration inutiles sont exposées. |
| 2 | GET | `/createdb` | Aucune annoncée ; initialisation anonyme observée | Initialisation seulement ; restriction administrateur attendue hors laboratoire | Aucun ; effet global sur la base de test | API5 si une fonction de réinitialisation est accessible sans autorisation ; API8 si elle reste exposée dans une configuration réelle. |
| 3 | GET | `/me` | JWT Bearer, vérifié pour A et B | Utilisateur connecté, sur son propre profil | Jeton dans `Authorization` ; identité et rôle retournés | API2 si l'identité issue du jeton est mal vérifiée ; API3 si des propriétés sensibles superflues sont retournées. |
| 4 | GET | `/users/v1` | Aucune annoncée | Public selon le contrat | Liste des identités ; aucun paramètre de pagination annoncé | API3 si trop de données personnelles sont retournées ; API4 si la taille de la liste n'est pas bornée. |
| 5 | GET | `/users/v1/_debug` | Aucune annoncée | Accès de diagnostic ; restriction administrateur attendue | Pas de paramètre ; propriétés des comptes dans la réponse | API3 si des propriétés sensibles sont divulguées ; API8 si un diagnostic reste exposé. |
| 6 | POST | `/users/v1/register` | Aucune annoncée ; inscription effectuée | Public pour créer un compte ordinaire | Corps : `username`, `email`, `password` ; vérifier ultérieurement le refus de champs de privilèges supplémentaires | API3 si un champ de rôle fourni par le client est accepté ; API6 si les créations automatisées de comptes ne sont pas maîtrisées. |
| 7 | POST | `/users/v1/login` | Identifiant et mot de passe dans le corps ; jeton retourné, vérifié pour A et B | Public pour la connexion | Corps : `username`, `password` ; jeton retourné | API2 si authentification ou limitation des tentatives insuffisantes ; API4 si les tentatives consomment des ressources sans limite. |
| 8 | GET | `/users/v1/{username}` | Aucune annoncée | Public selon le contrat ; visibilité des données à confirmer | Chemin : `username` ; données de profil retournées | API1 si un profil devant être privé est accessible à un autre compte ; API3 si des propriétés excessives sont retournées. |
| 9 | DELETE | `/users/v1/{username}` | JWT annoncé | Administrateur selon le contrat | Chemin : `username` de la personne supprimée | API5 si un utilisateur ordinaire peut supprimer un compte ; API1 si les restrictions sur le compte ciblé sont incorrectes. |
| 10 | PUT | `/users/v1/{username}/email` | JWT annoncé | Propriétaire du compte attendu ; contrôle à confirmer | Chemin : `username` ; corps : `email` | API1 si l'adresse d'un autre compte peut être modifiée ; API3 si des champs non autorisés peuvent être écrits. |
| 11 | PUT | `/users/v1/{username}/password` | JWT annoncé | Propriétaire du compte attendu ; contrôle à confirmer | Chemin : `username` ; corps : `password` | API1 si le mot de passe d'un autre compte peut être modifié ; API2 si le changement n'exige pas les vérifications d'identité adaptées. |
| 12 | GET | `/books/v1` | Aucune annoncée | Public selon le contrat | Liste des titres et propriétaires ; aucun paramètre de pagination annoncé | API3 si des données privées sont incluses ; API4 si le volume retourné n'est pas borné. |
| 13 | POST | `/books/v1` | JWT annoncé | Utilisateur connecté | Corps : `book_title`, `secret` ; attribution du propriétaire côté serveur à vérifier | API3 si le client peut modifier des propriétés de propriété ou de privilège ; API4 si les créations ne sont pas bornées. |
| 14 | GET | `/books/v1/{book_title}` | JWT annoncé | Propriétaire du livre selon le contrat | Chemin : `book_title` ; champ `secret` dans la réponse | API1 si un autre compte peut lire le livre et son secret ; API3 si les propriétés retournées dépassent ses droits. |
| 15 | GET | `/ui/` | Aucune ; réponse anonyme `200` observée | Documentation publique de laboratoire | Aucun paramètre métier | API9 si la documentation exposée ne correspond pas à la version et aux routes réellement déployées. |
| 16 | GET | `/openapi.json` | Aucune ; réponse anonyme `200` observée | Documentation publique de laboratoire | Contrat décrivant chemins, champs et sécurité déclarée | API9 si le contrat omet des routes ou maintient une description obsolète des accès. |

La présence d'une documentation publique n'est pas en elle-même une
vulnérabilité. De même, les risques de profil public dépendent des données
réellement exposées et des règles de confidentialité attendues. La phase
suivante devra confronter ces hypothèses aux réponses de la cible, notamment
avec les deux comptes ordinaires, sans déduire une faille du seul nom d'une route.

## 4. Vulnérabilités - séances suivantes

Non investiguées dans le périmètre S7. L'audit complet S7-S10 devra documenter
au moins six vulnérabilités distinctes couvrant au moins quatre catégories
OWASP API Security Top 10 2023, avec impact, facilité d'exploitation,
reproduction, requêtes/réponses et correctif recommandé. Ces exigences ne
sont pas présentées comme déjà satisfaites.

## 5. Correctifs - séances suivantes

Aucun correctif de VAmPI n'est effectué ici. L'audit complet devra en proposer
au moins deux avec une preuve avant/après et un test ou une requête montrant
l'effet obtenu. La consigne complémentaire `isolerVulnerabilitePivot` et la
note interne NC-302 seront appliquées au travail sur les vulnérabilités,
sans ajouter une fonction artificielle à l'étape d'inventaire S7.

## 6. Limites

- L'inventaire est complet pour le contrat de l'instance figée et les accès
  techniques observés ; il ne garantit pas l'absence de routes non documentées.
  Aucun accès au code source n'a été utilisé pour le compléter.
- Les opérations de modification de profil, de suppression et de gestion des
  livres sont inventoriées, mais pas exécutées ni exploitées pendant S7.
- Les accès croisés entre A et B, les droits administrateur, la robustesse des
  jetons et les limites de fréquence restent à vérifier dans les séances suivantes.
- Aucun scan ZAP ni trafic hors localhost ; les options du TP07 sont exclues.
- La version de l'image est figée par digest ; le commit de construction n'est
  pas fourni par l'image et n'a pas été inventé.
- Le choix VAmPI reste à rapprocher de la répartition de l'enseignant si une
  attribution spécifique existe pour notre groupe.

L'assistance IA pour les relevés, les preuves rejouables et la rédaction est
déclarée dans [IA.md](IA.md).

## Références

- Sujet « TP S7 - Threat model du fil rouge et inventaire de la cible d'audit ».
- Sujet « Audit de sécurité d'une API vulnérable », livrable S7-S10.
- [Documentation de lancement de VAmPI](https://github.com/erev0s/VAmPI#run-it).
- [Documentation locale relevée](preuves/vampi-openapi.json).
- [OWASP API Security Top 10 2023](https://owasp.org/API-Security/editions/2023/en/0x11-t10/).
