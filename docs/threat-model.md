# TP7 / S7 - Modèle de menaces de la salle de sport connectée

## Périmètre et état du projet

Analyse du 8 décembre 2026, sur la base du TP6 (`15c5d93`). Le modèle porte
sur notre API de salle de sport connectée et les échanges nécessaires aux
réservations, à l'administration et aux équipements IoT.

Le serveur NestJS implémente le CRUD des salles et des machines, la remontée
du compteur machine, la création et la lecture d'une réservation, la lecture
et la modification du libellé d'un créneau et la sonde de disponibilité.
Les repositories utilisent des `Map` en mémoire : aucune base externe ni file
de messages n'est installée. Les réservations sont attribuées à un adhérent
de démonstration fixe. Les routes actuelles ne vérifient ni jeton, ni rôle,
ni propriété des objets. Les quotas et le rate limiting ne sont pas implémentés.

Les profils, abonnements, passages par badge et historiques sont décrits dans
le contrat mais ne sont pas encore exécutés. Les applications clientes et les
objets du diagramme représentent les acteurs du sujet, pas des logiciels
clients déjà livrés. Les protections indiquées « S8 » sont prévues, pas actives.
Le moyen d'authentification cible est un jeton Bearer, conformément au contrat ;
son émission et sa validation restent à définir en S8. Aucun serveur
d'autorisation séparé n'est actuellement défini. Aucun partenaire, webhook ou
consommateur tiers n'est prévu dans le périmètre actuel.

Sources du projet : [README](../README.md), [conception](design.md),
[contrat OpenAPI](../openapi.yaml), [application](../server/src/app.ts),
[réservations](../server/src/donnees/reservations.repository.ts) et
[compteur machine](../server/src/machines/machines.service.ts).

## Diagramme de flux et frontières de confiance

Chaque `subgraph` représente une zone de confiance. Les appareils d'une salle
restent des entrées non fiables pour l'API : leur présence sur place ne leur
donne aucun droit implicite. Chaque flèche est numérotée, y compris les flux
internes, pour permettre son utilisation dans le tableau des menaces.

```mermaid
flowchart LR
    subgraph Z1["Zone adhérent - appareil personnel non fiable"]
        Mobile["Application mobile de l'adhérent"]
    end

    subgraph Z2["Zone exploitation - poste client non fiable"]
        Admin["Client de l'exploitant / administrateur"]
    end

    subgraph Z3["Zone salle - équipements exposés physiquement"]
        Badge["Badge NFC de l'adhérent"]
        Borne["Borne d'entrée - prévue"]
        Machine["Machine connectée"]
    end

    subgraph Z4["Zone serveur - processus NestJS"]
        API["API REST - validation et règles métier"]
        Memoire[("Map : salles, machines, créneaux, réservations")]
        Journal["Sortie de logs NestJS - pas de journal d'audit métier"]
    end

    Mobile <-->|"F1 : HTTP/JSON local, sans authentification ; HTTPS + jeton adhérent S8"| API
    Admin <-->|"F2 : HTTP/JSON local, sans authentification ; HTTPS + jeton admin S8"| API
    Borne <-->|"F3 : HTTPS/JSON + jeton borne S8 ; passages prévus"| API
    Machine <-->|"F4 : HTTP/JSON local, sans authentification ; HTTPS + jeton équipement S8"| API
    Badge -->|"F5 : NFC ; identifiant de badge, sans preuve cryptographique définie ; prévu"| Borne
    API <-->|"F6 : appels TypeScript en mémoire ; accès interne au processus, sans jeton"| Memoire
    API -->|"F7 : logger NestJS vers stdout/stderr ; accès interne, sans jeton"| Journal
```

F1 couvre notamment `POST /reservations`, `GET /reservations/{reservationId}`
et les consultations prévues du profil, du quota et de l'historique. F2 couvre
les écritures sur salles, machines et créneaux ; le rôle administrateur est
une autorisation à mettre en place, pas une garantie actuelle. F3 et F5
concernent le passage par badge, encore prévu. F4 correspond à
`PUT /machines/{machineId}/compteur`, déjà implémenté côté serveur. Les réponses
font partie des flux bidirectionnels ; HTTPS devra aussi authentifier le
serveur par son certificat. HTTP est actuellement utilisé pour le développement
local, sans transport chiffré configuré dans l'application.

F6 ne représente pas une connexion à une base : lecture et écriture restent
dans le processus. F7 contient les logs techniques, notamment les erreurs
inattendues ; il n'existe pas encore de traçabilité métier persistante.

## Menaces STRIDE et risques OWASP API Security Top 10 2023

STRIDE : **S** = usurpation d'identité (*Spoofing*), **T** = altération
(*Tampering*), **R** = répudiation (*Repudiation*), **I** = divulgation
(*Information disclosure*), **D** = déni de service (*Denial of service*),
**E** = élévation de privilèges (*Elevation of privilege*).

Impact et probabilité : **1** faible, **2** moyen, **3** élevé.
La priorité est le produit des deux notes, de 1 à 9. L'impact tient compte de
la confidentialité des adhérents, de l'intégrité de la gestion des salles et
de la disponibilité des réservations. La probabilité tient compte des routes
actuellement publiques et des prérequis d'accès physique ou réseau.
Ces scénarios sont une analyse de risques, sans exploitation réalisée en S7.

| # | Flux ou élément | STRIDE | Scénario d'attaque dans notre sujet | Risque Top 10 2023 | Impact | Probabilité | Priorité | Contre-mesure prévue | Statut |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| M1 | F1, identité de l'adhérent | S | Un visiteur crée des réservations sans s'authentifier ; elles sont toutes rattachées à l'adhérent de démonstration, qui ne les a pas demandées. | API2 - Broken Authentication | 3 | 2 | 6 | En S8, valider le jeton et déduire l'adhérent de l'identité authentifiée ; supprimer l'identité de démonstration pour les requêtes réelles. | à traiter |
| **M2 - prioritaire** | F1, lecture d'une réservation | I | Un adhérent qui obtient l'UUID d'une réservation d'un autre adhérent appelle `GET /reservations/{reservationId}` et lit son identifiant d'adhérent et son créneau, sans contrôle du propriétaire. | API1 - Broken Object Level Authorization | 3 | 3 | **9** | En S9, contrôler le propriétaire à chaque accès, après l'authentification S8 ; prévoir une exception explicite et contrôlée pour l'admin. | à traiter |
| **M3 - prioritaire** | F2, fonctions d'administration | E | Un adhérent appelle directement `DELETE /machines/{machineId}` ou `PATCH /salles/{salleId}` et modifie le parc ou la salle comme un exploitant. L'API ne vérifie aucun rôle. | API5 - Broken Function Level Authorization | 3 | 3 | **9** | En S9, réserver les écritures d'administration au rôle admin, avec refus par défaut ; ne pas se fier aux boutons visibles dans le client. | à traiter |
| M4 | F4, identité de l'équipement | S | Une personne se fait passer pour une machine et envoie un compteur au nom d'une autre machine, sans fournir d'identité d'équipement vérifiée. | API2 - Broken Authentication | 3 | 2 | 6 | En S8, authentifier chaque équipement avec un jeton distinct, révocable, et vérifier son association à la machine demandée. | à traiter |
| M5 | F4, valeur du compteur | T | Une borne autorisée pour une salle modifie le compteur d'une machine d'une autre salle en changeant `machineId`. Une valeur supérieure est acceptée même si elle provient du mauvais équipement. | API1 - Broken Object Level Authorization | 3 | 2 | 6 | Contrôler côté serveur les machines autorisées pour chaque équipement ; conserver le refus des régressions et vérifier la cohérence des mesures. | à traiter |
| M6 | F5 puis F3, passage par badge prévu | S | Une personne copie l'identifiant NFC d'un adhérent et le présente à la borne pour entrer sous son identité si le futur contrôle se limite à comparer cet identifiant. | API2 - Broken Authentication | 2 | 2 | 4 | Définir une preuve d'authenticité adaptée au badge ; authentifier la borne, vérifier l'abonnement côté serveur et empêcher le rejeu des messages de passage. | à traiter |
| M7 | F2, F6 et F7, traçabilité des écritures | R | Après suppression d'une machine, un exploitant nie l'opération. Les logs techniques ne permettent pas d'établir quel compte a effectué cette action métier. | hors Top 10 | 3 | 2 | 6 | Prévoir un journal d'audit protégé avec acteur authentifié, action, ressource, date et résultat, sans jeton ni secret. | à traiter |
| M8 | F1, F4 et F6, ressources serveur | D | Un script multiplie les créations de réservations ou les mises à jour de compteur et sature le processus NestJS ou la mémoire des `Map`. La pagination bornée ne limite pas la fréquence des requêtes. | API4 - Unrestricted Resource Consumption | 3 | 2 | 6 | Appliquer une limite de fréquence côté serveur par identité et par origine, avec `429`, `Retry-After` et les en-têtes `RateLimit-*` ; limiter aussi le volume stocké. | à traiter |
| **M9 - prioritaire** | F1 et F6, quotas de réservation | T | Un adhérent Basic contourne la limite de deux réservations par jour en appelant directement `POST /reservations`, sans passer par le client. Des requêtes simultanées pourraient aussi dépasser un futur contrôle non atomique ; la limite Premium est de cinq. | API6 - Unrestricted Access to Sensitive Business Flows | 3 | 3 | **9** | En S9, déduire l'abonnement de l'adhérent authentifié, vérifier le quota côté serveur et rendre le contrôle et la création atomiques ; refuser le dépassement avec `429`. | à traiter |
| M10 | F1 et F6, capacité des créneaux | D | Des adhérents automatisent les réservations d'un cours pour monopoliser ses places ; le service actuel vérifie seulement l'existence du créneau, sans sa capacité ni les doublons. | API6 - Unrestricted Access to Sensitive Business Flows | 3 | 2 | 6 | Contrôler la capacité et l'unicité adhérent/créneau côté serveur, atomiquement avec la réservation ; refuser un créneau complet ou une réservation en doublon. | à traiter |
| M11 | F1, F2 et F4, transport hors localhost | I | Si le serveur était exposé sur le réseau de la salle en HTTP, une personne placée sur ce réseau pourrait lire les réponses de réservation et, après ajout des jetons, intercepter ceux de l'adhérent ou de l'exploitant. | API8 - Security Misconfiguration | 3 | 2 | 6 | Avant toute exposition hors localhost, imposer HTTPS avec validation du certificat côté client ; ne pas transmettre de jeton dans l'URL. | à traiter |
| M12 | F6, stockage volatile | D | Une rafale de créations consomme la mémoire jusqu'à provoquer l'arrêt du serveur ; au redémarrage, les réservations disparaissent car les `Map` ne sont pas persistées. | API4 - Unrestricted Resource Consumption | 2 | 2 | 4 | Borner les créations et surveiller la mémoire ; prévoir un stockage persistant et une restauration adaptée avant un usage réel. | à traiter |

Les six lettres STRIDE sont représentées. Six catégories distinctes du Top 10
2023 sont couvertes : API1, API2, API4, API5, API6 et API8. M7 reste hors Top 10 :
la répudiation et l'absence de journal ne constituent pas une catégorie dédiée
de l'édition 2023. M8 et M9 couvrent la contrainte propre du sujet : limitation
technique des requêtes et quotas métier selon l'abonnement. M10 concerne la
monopolisation des places, tandis que M8 concerne la disponibilité technique.
M12 décrit l'effet supplémentaire du stockage volatile en cas d'arrêt.

## Trois priorités à corriger en S9

Les trois scores les plus élevés sont M2, M3 et M9, avec **9/9**. Leur mise en
œuvre suppose l'identification des adhérents et équipements en S8. Les tests
ci-dessous sont à réaliser avec les corrections S9 ; ils ne sont pas ajoutés
au serveur pendant ce TP7.

| Menace | Correction attendue | Test prévu en S9 |
| --- | --- | --- |
| M2 | Autorisation sur le propriétaire de chaque réservation | Avec deux adhérents A et B authentifiés, A crée une réservation et la relit avec succès ; B utilise son propre jeton et le même UUID : accès refusé, sans divulguer les données de A. |
| M3 | Autorisation par rôle sur les opérations d'administration | Un admin crée une machine de test ; un adhérent authentifié tente de la supprimer et reçoit `403` ; l'admin vérifie qu'elle existe toujours, puis peut la supprimer. Un appel sans jeton reçoit `401`. |
| M9 | Quota serveur selon l'abonnement, avec contrôle et création atomiques | Un Basic peut créer deux réservations sur des créneaux distincts le même jour ; la troisième reçoit `429`. Un Premium en obtient cinq, puis la sixième reçoit `429`. Ajouter un cas concurrent près de la limite et vérifier que le quota n'est jamais dépassé. |

Pour les quotas journaliers, utiliser la date de début du créneau en
`Europe/Paris`, comme le prévoit le contrat, et des créneaux non complets
afin de distinguer le quota d'un conflit de capacité. Les limites techniques
de fréquence et le quota métier doivent être distingués dans les erreurs.

## Références

- [OWASP API Security Top 10, édition 2023](https://owasp.org/API-Security/editions/2023/en/0x11-t10/).
- Pour préparer S8 : [API1 - Broken Object Level Authorization](https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/) et [API5 - Broken Function Level Authorization](https://owasp.org/API-Security/editions/2023/en/0xa5-broken-function-level-authorization/), à relire aussi dans le support de la séance 7.
