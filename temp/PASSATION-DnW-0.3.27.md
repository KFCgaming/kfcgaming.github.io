# Passation technique — Drag’n Wash Together, base 0.3.27 alpha

## 0. À lire avant de développer

Ce document est un état de reprise consolidé. Il ne faut pas lire les anciens compteurs et paragraphes historiques de TODO.md comme l’état courant.

**Dernière archive livrée :** `DnW-Together-v0.3.27-alpha.zip`.

- 384 fichiers ; 3 129 273 octets.
- SHA-256 : `499d734e438dcf6820717d1fbd8720eb5b592c83e119ba4ddb22aacf97d2193c`.
- Launcher et plugin bridge : version d’assembly **0.3.27.0**.
- SHA-256 launcher DLL : `bce0e9e60acf1823a7c9ecfdf91e3550ac0f8279643a943228a00392152968ca`.
- SHA-256 bridge DLL : `163b3e0a0300eee336d1796f018ad0ca4910e86bd20f08e5320adc832a85b822`.
- Au moment de cette passation, **l’utilisateur n’a pas encore testé la 0.3.27**. Ne pas inventer un succès ou un échec de son installation.
- L’ancien ZIP 0.3.26 reste intact : SHA-256 `f0eb6d9e703633bdd9b032f177854aed4419477c2e018720af91d2f0c39263a0`.

Le projet est un launcher Windows x64 WPF + plugin BepInEx 6 Mono pour un jeu Unity, avec transport Steam. Le but est une vraie coopération, pas seulement des avatars ou des outils visibles.

### Attention aux preuves

Distinguer systématiquement :
1. règle de modèle implémentée ;
2. code raccordé au cycle de production ;
3. compilation avec les références Unity ;
4. véritable adaptateur exécuté avec doubles Unity/jeu ;
5. transport local named-pipe réellement exercé ;
6. transport Steam et rendu/interactions réellement essayés en jeu.

La 0.3.27 atteint les niveaux 1 à 5 selon le composant. **Aucun lancement réel Windows/WPF/Steam/Unity de cette version n’a été effectué par l’assistant.** Les tests de réseau interjoueurs utilisent un transport mémoire ; les tests de Steam utilisent des bindings factices. Les canaux locaux authentifiés sont réels mais les scénarios complets utilisent un même processus de test et des vues alternées d’un décor Unity synthétique.

Un compteur de tests n’est pas un pourcentage d’achèvement fonctionnel. Ne pas annoncer « tout est terminé » sur la base de compilations ou d’un modèle.

## 1. Exigences utilisateur — source de vérité

Voir aussi `Shared/COOP-USER-DECISIONS.md` dans l’archive.

### Coopération et interactions

- L’hôte ET les invités doivent pouvoir agir sur le même monde.
- Un contact de n’importe quel joueur avec les parties physiques mobiles du dragon doit produire une réaction commune visible chez tous.
- Une demande de baisser la tête doit modifier la pose commune du dragon.
- Ces exemples ne sont pas une liste exhaustive : inventorier les autres mécanismes comparables.
- Les outils ordinaires sont **personnels**, mais leurs effets sont communs.
- Les seaux sont de **vrais objets partagés** : position, rotation, possession, prise/dépôt et contenu. Arbitrage de concurrence et arrivée tardive inclus.
- Une simple copie graphique d’outil ou d’animation n’est pas une interaction partagée.

### Partie, progression et dialogues

- L’état de sauvegarde de l’hôte fait référence ; les invités doivent rejoindre cet état de partie.
- Les transitions importantes de niveau, de dragon et de progression exigent la **validation du groupe entier**. Une ancienne note « hôte seul pour toute progression » ne correspond plus à ce choix.
- Les dialogues sont communs, mais seule la caméra du joueur qui lance l’interaction est verrouillée sur le dragon. Les autres peuvent continuer à nettoyer.
- Les scènes sexuelles sont communes/synchronisées pour tous. Des fichiers existants nommés `S3X` correspondent à ces scènes ; ne pas les renommer automatiquement ni casser leurs références.
- Partager un état narratif ne signifie pas imposer une caméra et des contrôles de dialogue à tous.

### Traduction obligatoire

- La langue choisie dans le launcher doit piloter les textes du jeu sur cette installation.
- Objectif : tous les dialogues et textes textuels du jeu, menus, paramètres, objectifs, descriptions, tutoriels et sous-titres s’ils existent.
- **Textes dans les images exclus**, aucun doublage audio demandé.
- Dix langues actuelles : en, fr, es, pt, de, ru, zh-Hans, ja, ko, ar ; architecture extensible.
- Chaque joueur garde sa langue, sans changer l’autorité narrative.
- Préserver identifiants, variables, balises, choix et déclencheurs ; retour au texte source en cas de manque ou d’incompatibilité.

### Méthode de travail demandée

- Avancer de manière autonome avec les fichiers disponibles.
- Ne pas demander des séries d’essais aveugles ou de nouvelles parties répétées pour du code encore dormant.
- Livrer des étapes installables concrètes et des tests ciblés quand elles sont disponibles.
- Préserver les acquis nettoyage/eau, session, rendu, VR et traduction ; ne pas remplacer tout le projet par une réécriture non vérifiée.
- Décrire précisément ce qui marche dans le code, ce qui est simulé et ce qui reste à confirmer en jeu.

## 2. Décisions encore ouvertes

Ces questions n’ont PAS été tranchées par l’utilisateur :

1. Après départ de la partie, l’invité garde-t-il une copie distincte de la sauvegarde de l’hôte, aucune copie, ou cette progression devient-elle sa progression solo ? Le chargement du monde hôte n’autorise pas à écraser son emplacement personnel.
2. Un second dialogue commun doit-il attendre, être mis en file ou interrompre un dialogue déjà en cours ?
3. Détails des votes : timeout, arrivée/départ pendant une proposition, joueurs absents, annulation.
4. Migration automatique d’hôte : non implémentée, pas une exigence explicitement validée. Le comportement actuel est l’arrêt contrôlé.

On peut concevoir des interfaces/configurations et tester des variantes sans décider à la place de l’utilisateur. Pour un comportement provisoire nécessaire, choisir une option réversible et protectrice, l’annoncer comme **choix d’implémentation provisoire**, ne pas la présenter comme une réponse utilisateur. Pas d’accord implicite sur timeout, pas d’écrasement de sauvegarde.

## 3. État livré en 0.3.27

### 3.1 Nouveau pilote des poses de seaux posés : activé

Le bouton **« Poses des seaux posés — pilote »** est réellement raccordé à MainWindow.

Parcours :
1. consentement dans l’outil ;
2. l’hôte reçoit une lease d’observation et découvre son contexte natif ;
3. il annonce un contexte borné dans ses métadonnées de membre Steam ;
4. un invité vérifie le propriétaire courant du lobby et son opt-in, adopte l’époque hôte et observe son propre monde ;
5. le bootstrap vérifie monde/phase et crée le coordinateur ;
6. l’état natif de l’hôte alimente l’autorité et le canal 79 ;
7. l’invité reçoit une cible de position/rotation ;
8. avec une **seconde case** explicitement cochée, il peut écrire les transforms des seuls seaux déjà posés en LateUpdate ;
9. le plugin relit l’état et retourne `PoseAppliedRevision/Sample`, séparés de l’ACK réseau.

L’hôte est uniquement observateur et ne réapplique pas son état. Le mode invité par défaut observe sans écrire. Fermer la fenêtre, retirer le consentement, arrêter ou changer de contexte retire le pilote. Les anciennes sessions ne peuvent pas effacer les autorisations de nouvelles leases.

**Limites capitales :**
- Pas de prise/dépôt partagée, de propriétaire natif, de modèle tenu distant ou de transfert d’inventaire.
- Pas de remplissage écrit par ce chemin ; le contenu hôte peut circuler comme observation, mais `PoseApplied` ne le confirme pas.
- Une mutation locale invitée concurrente est un conflit/refus, pas une action distribuée.
- Une prise hôte peut suspendre les observations ; un changement peut imposer un redémarrage.
- Le pilote ne fournit aucune commande artificielle de déplacement du seau.
- Si les poses sont identiques, `PoseWrites=0` est normal ; une pose conforme peut être confirmée sans setter inutile.
- L’arrêt ne restaure pas une position précédente arbitraire.
- Un invité doit encore choisir manuellement le même monde/dragon/phase. La sauvegarde hôte n’est pas chargée.
- Aucun masquage global de la progression solo ou isolation de sauvegarde.

### 3.2 Fondations du monde interactif

`InteractionCore` contient : objets et contexte, arbitre hôte, ownership abstrait, intentions Take/MoveHeld/Place/RequestPose/Contact, portée et révisions, reçus dédupliqués, snapshots, replica, transport avec challenge/fraîcheur et coordinateur.

L’arbitre sait modéliser la possession et des actions de dragon, **mais ces actions ne disposent pas encore de leurs adaptateurs natifs complets**. Le contrôleur du pilote posé n’expose volontairement pas d’API de prise/contact. Ne pas lever les refus du pilote et annoncer que la possession est raccordée.

Un noyau plus ancien `Tools/BucketAuthority` prépare la pré-admission eau du seau + remplissage de l’éponge, avec réservations/résultats. Il est hors jeu et dormant. Examiner et réutiliser ses idées/tests si pertinents ; ne pas le confondre avec une consommation native distribuée terminée.

### 3.3 Acquis plus anciens à conserver

- Présence/positions, pseudonymes, captures et rendus graphiques de mains/pieds/outils distants.
- Nettoyage à l’éponge et impacts d’eau avec domaines/consentements séparés.
- Pilote ancien hôte→invités pour le niveau d’eau des seaux posés.
- Pilote session/portes : état courant et application limitée de booléens de portes, pas reprise complète de partie.
- Atelier de traduction, import/export XML/XLSX/packs, installation/réversion locale, plugin d’affichage communautaire.
- Certains anciens comportements visuels/nettoyage/FR ont eu des retours utilisateur positifs. Ne pas étendre ces retours à la 0.3.27 ou à tous les trajets réseau.

Les formes des doigts sont figées, le rendu distant est principalement cosmétique ; le jet distant n’est pas équivalent aux impacts répliqués. Des calibrations historiques de taille pieds/éponge existent : ne pas les refaire arbitrairement sans constat.

## 4. Carte des sources

### Chemin nouveau / priorité de lecture

- `Launcher/MainWindow.InteractionPoses.cs` : UI, consentements, démarrage, rapports, arrêt.
- `Launcher/MainWindow.xaml` + `.xaml.cs` : bouton, timer ~33 ms, événements et réception de télémétrie.
- `Launcher/MainWindow.NativeFault.cs` : abandon des transports en cas d’accès natif corrompu.
- `Launcher/InteractionPoseLobbySession.cs` : bootstrap host/guest à partir des sources natives.
- `Launcher/InteractionLobbyProtocol.cs` : annonce bornée contexte/session, marqueur opt-in.
- `Launcher/SteamLobbyService.Interactions.cs` : métadonnées et lecture de l’annonce du propriétaire Steam courant.
- `Launcher/InteractionPoseBridgeSession.cs` : propriétaire du cycle pipe local/natif/réseau.
- `Launcher/InteractionPoseCoordinator.cs` : native→autorité→canal, cibles invitées et confirmation native.
- `Launcher/InteractionNetwork.cs`, `InteractionSteamFactory.cs`, `SteamPoseTransport.cs` : transport/admission, canal 79.
- `Launcher/LocalBridgeServer.cs` : pipe authentifié, contrôles à portée/lease, sérialisation/budgets/ACK.
- `BridgePlugin/Plugin.cs` : hello/capacités, Update, télémétrie, LateUpdate, lifecycle.
- `BridgePlugin/InteractionRuntime.cs` : observation/applications natives à lease indépendante.
- `BridgePlugin/InteractionBuckets.cs` : découverte des seaux et écriture contrôlée de transforms posés.
- `Shared/InteractionIpc.cs`, `BridgeProtocol.cs`, `BridgeTelemetryBudget.cs` : schémas, validation, budget.
- `InteractionCore/{Model,Authority,Wire,Transit,Channel}.cs` : fondations autoritaires et protocole.

### Autres domaines

- `BridgePlugin/{CleaningRuntime,WaterSource,BucketRuntime,SessionRuntime}.cs`.
- `BridgePlugin/{NativeVisuals,NativeLimbs,RemoteCapsules}.cs`.
- `Launcher/{CleaningNetwork,BucketNetwork,SessionNetwork,LimbNetwork,PoseNetwork}.cs` et fichiers MainWindow associés.
- `Shared/{CleaningProtocol,CleaningTransit,WaterProtocol,BucketProtocol,SessionProtocol,LimbProtocol}.cs`.
- `SyncCore/`, `Tools/BucketAuthority/` : fondations distinctes ; vérifier les vrais call sites avant de déclarer leur utilisation.
- `Translation/`, `CommunityTextPlugin/`, `Launcher/TranslationWorkshop*`, `translation-assets/`.
- `GameTextPatch/`, `GameUiTextPatch/` : anciens patches FR et adaptateurs d’affichage/tests.
- `Tools/GameText/` : outillage et ancien noyau de résolution, pas le seul runtime livré.

### Documents

- `ESSAI-POSES-0.3.27.md` : guide utilisateur courant.
- `VALIDATION-0.3.27.json` : statut/compteurs de la release.
- `Shared/COOP-USER-DECISIONS.md` : décisions confirmées / questions ouvertes.
- `Shared/WORLD-INTERACTIONS-PLAN.md`, `InteractionCore/*.md` : historique des lots et limites.
- `TODO.md`, `PLAN-CONSOLIDATION.md`, `VALIDATION.md`, `LISEZ-MOI.md` sont cumulatifs. Certaines sections disent encore « pas de MainWindow », « 0.3.26 » ou « 850 entrées FR » : **ce sont des états historiques, dépassés pour ces points**. Une entrée de tête ne réécrit pas tout l’historique.

## 5. TODO priorisée — travaux à finir

### P0 — Établir une base vérifiable et protéger les utilisateurs

- [ ] Vérifier ZIP, versions, sources et manifeste ; créer une branche/copie de travail.
- [ ] Rejouer les tests de base avant modification ; relever les blocages d’environnement séparément des bugs.
- [ ] Consolider les documents pour distinguer clairement historique et état courant.
- [ ] Vérifier le pilote 0.3.27 réellement avec deux installations quand l’utilisateur pourra : UI, découverte des composants, métadonnées, transport Steam 79, poses, refus, arrêt/reconnexion et VR.
- [ ] Ne pas attendre ces tests pour analyser les autres domaines, mais conserver ce risque de base dans les rapports.
- [ ] Établir une stratégie de session/sauvegarde isolée avant d’activer plus largement les effets narratifs et autosaves.
- [ ] Séparer définitivement « reçu réseau », « accepté par le modèle », « exécuté nativement », « relu conforme », « observé visuellement ».

### P1 — Transformer le pilote de seaux en vrais objets partagés

- [ ] Auditer les chemins natifs de prise/dépôt/équipement/consommation et leurs effets secondaires.
- [ ] Identifier les instances stables d’objets et d’inventaire, pas seulement la visibilité d’un modèle ou son outil partagé.
- [ ] Relier intention de prise invitée à pré-admission hôte **avant les effets locaux irréversibles**.
- [ ] Arbitrer deux prises simultanées : une seule possession, refus explicite de l’autre, aucun clone exploitable.
- [ ] Raccorder observations de main et portée : une pose client déclarée n’est pas une preuve de proximité hôte.
- [ ] Relier possession validée à l’inventaire natif du propriétaire et aux présentations distantes allowlistées.
- [ ] Synchroniser position/rotation d’un seau tenu et dépôt effectif ; interpolation et conflits avec la physique native.
- [ ] Gérer les lâchers/déconnexions/timeout et les remplacements d’objets/scènes sans mauvais transfert.
- [ ] Réconcilier contenu du seau, remplissage de l’éponge et consommation/ajout : conservation des quantités, pas de duplication d’eau ni d’éponge pleine gratuite.
- [ ] Étendre les résultats natifs : résultat partiel/échec/réconciliation, pas d’ACK optimiste de transaction complète.
- [ ] Unifier proprement l’ancien pilote de niveaux et le pilote posé ; ne pas autoriser deux writers concurrents.
- [ ] Late join/reconnexion : propriétaire, poses, contenu et incarnations cohérents, sans rejouer tous les Interact passés.

Acceptation : hôte et invités peuvent chacun prendre, transporter, utiliser et reposer le même seau ; concurrence résolue ; tous voient le bon état ; pas de double possession, de quantité négative ou de faux succès.

### P2 — État commun de partie, rattrapage et sauvegardes

- [ ] Distinguer sauvegarde source hôte, état vivant courant, état persistant local invité et éventuels caches de session.
- [ ] Charger l’état de l’hôte chez un invité en environnement isolé, avec sauvegarde/réversion atomique et refus des formats incompatibles.
- [ ] Ne pas exposer un transfert de chemins/fichiers arbitraires via le réseau. Schémas bornés, versions et validateurs.
- [ ] Raccorder niveau, dragon, phase, spawn asynchrone, portes et progression sans dupliquer NextLevel/Flags.Save.
- [ ] Préparer/valider/appliquer une transition commune avec résultats natifs par participant.
- [ ] Capturer l’état actuel des masques de saleté/eau/rinçage GPU et le réinstaller proprement chez les retardataires.
- [ ] Examiner format/résolution/tailles, découpage, hash et budgets ; le réassembleur générique 64 Kio n’est PAS présumé suffisant pour les textures natives.
- [ ] Restaurer un état cohérent après rattrapage, sans rejouer tout l’historique des gestes, sons, événements ou récompenses.
- [ ] Reconnexion, joueur quittant pendant transfert, changement de scène, annulation et hôte perdu : arrêt ou reprise explicite, pas migration implicite.

Acceptation : un invité rejoint une partie déjà avancée et voit le bon dragon, niveau, phase, état de nettoyage et objets ; sa sauvegarde personnelle n’est pas corrompue ni écrasée sans choix explicite.

### P3 — Dragon : poses demandées et physique secondaire

- [ ] Identifier l’asset et les writers réellement actifs de la demande de tête baissée ; mapping par version, pas bool Animator deviné.
- [ ] Intentions hôte/invité, validation hôte, pose/durée/priorité communes, retour normal et résultat natif.
- [ ] Identifier le véritable solveur des parties physiques mobiles et les points de contact ; ne pas sélectionner des os simplement d’après leurs noms.
- [ ] Choisir une autorité physique cohérente, généralement simulation hôte + réplication/correction bornée, plutôt que prétendre à une simulation Unity déterministe entre PC.
- [ ] Enrichir au besoin le modèle de contact : le ContactEffect actuel ne contient qu’un point et une force scalaire, pas direction/collider/état du solveur.
- [ ] Capturer/valider contacts des joueurs, appliquer exactement une fois, synchroniser l’état visuel et corriger les dérives.
- [ ] Empêcher les writers Animator/IK/physique locaux de se contredire ; transitions de poses et scènes.
- [ ] Arrivée tardive, deux joueurs touchant simultanément, déconnexion et retour à l’état normal.

Acceptation : une action de l’hôte ou d’un invité produit une réaction commune cohérente chez tous ; pas une simple animation décorative locale.

### P4 — Progression commune et dialogues/caméras

- [ ] Votes unanimes pour transitions importantes, liés à une proposition et une incarnation/phase de session.
- [ ] Refus, retrait, annulation, timeout et mutation du groupe sans vote positif inventé.
- [ ] Choix/dialogues communs comme état courant ordonné, pas appel générique distant à n’importe quelle commande Yarn.
- [ ] Arbitrer les droits de choix de dialogue et les demandes concurrentes avec règles explicites ; détails encore à préciser avec l’utilisateur.
- [ ] Dissocier effets narratifs et caméra : verrouiller seulement l’initiateur pour dialogue ordinaire, garder les autres actifs au nettoyage.
- [ ] Synchroniser les scènes partagées prévues, leur entrée/sortie et leur progression, sans renommer les ressources existantes.
- [ ] Gérer un départ/rejoin pendant dialogue/scène, sans récompenser, autosauvegarder ou avancer l’histoire plusieurs fois.
- [ ] Ne pas coupler langue locale et choix narratif autoritaire.

### P5 — Nettoyage/eau et interactions restantes

- [ ] Vérifier les trajets hôte→invité, invité→hôte, invité A→invité B en jeu.
- [ ] Attribution des impacts/contacts à l’auteur et domaine outil correct, déduplication et absence de boucle d’écho.
- [ ] Harmoniser les effets continus avec le rattrapage des masques et les transitions de partie.
- [ ] Inventorier les mécanismes restants du pistolet, éponge, jouet, objets et déclencheurs ; prioriser les actions effectivement présentes.
- [ ] Séparer représentation graphique de jet/outil, état gameplay et effet natif. Aucun de ces trois ne prouve les deux autres.
- [ ] Tests de conflit, perte réseau, plusieurs joueurs, outil changé/détruit, scène différente.

### P6 — Traduction intégrale et atelier

État exact : catalogue **2 197 entrées** = 1 839 dialogues Yarn + 74 UI + 35 paramètres + 249 launcher/atelier. Pack FR en brouillon, **reviewed:false**. Cela ne prouve ni la couverture de tout le jeu, ni la revue humaine. Sept nouveaux libellés du pilote ont été ajoutés au catalogue intégré du launcher dans dix langues ; le catalogue communautaire de 2 197 entrées et le pack historique ont été préservés, pas automatiquement enrichis ou validés.

- [ ] Recenser les textes non encore couverts, avec preuves de source ; ne pas déduire « tout le jeu » d’une seule table Yarn.
- [ ] Réconcilier les nouvelles clés du launcher et le catalogue de contribution via un upgrade explicite et conservateur.
- [ ] Compléter les traductions réelles des autres langues ; langues réservées dans l’atelier ≠ packs traduits.
- [ ] Réviser le FR en contexte, préserver les traductions approuvées et distinguer brouillon/revu ; ne pas auto-cocher reviewed à partir de tests.
- [ ] Contrôler chaînes dynamiques, choix, HUD, objectifs, tutoriels, menus et textes nouvellement ouverts.
- [ ] Validation polices/glyphes, accents, CJK, arabe shaping/bidi/RTL et mise en page ; ne pas inverser naïvement l’arabe.
- [ ] Préserver le fallback source/empreintes, variables, balises et numéros/UUID de packs.
- [ ] Rejouer import/export XLSX, migration de catalogue, restauration d’anciens plugins et installation unifiée sans toucher au bridge/VR/saves.
- [ ] Prendre en compte redémarrage du cache runtime/catalogue lorsque nécessaire ; un import de XML n’est pas un scan automatique du jeu.

### P7 — Robustesse, UX et livraison finale

- [ ] Passer de multiples fenêtres pilotes à une expérience coop cohérente, sans retirer les consentements avant la sécurité native.
- [ ] Matrice de non-régression Windows/Unity/BepInEx/Steam/VR et variantes natives connues.
- [ ] Test multi-invités, late join, départ brutal, longues sessions, spam, paquets malformés, hôte changé et version incompatible.
- [ ] Mettre à jour uniquement les binaires nécessaires, en gardant sauvegardes, loader et mods tiers intacts.
- [ ] Versions launcher/plugin coordonnées, capabilities compatibles, manifestes SHA256 et vérification après extraction.
- [ ] Livraison avec sources publiques, guide court de changements/tests, limites explicites et rollback sûr.
- [ ] Évaluer séparément les idées historiques (modèle personnalisé, site, mises à jour signées). Leur présence dans d’anciens documents ne remplace pas une priorisation confirmée et ne doit pas retarder la coopération de base.

## 6. Pièges et garde-fous à ne pas supprimer

### Jeu natif / autorité

- `InteractableToolEquip.Interact` a des effets multiples : modèles visibles/cachés, copie de quantité, équipement/déséquipement, performance et flags. **Ne pas le rejouer aveuglément sur chaque PC.**
- `HeldOriginCandidate` est un candidat d’origine, PAS une preuve de possession. Un même asset Tool peut servir à plusieurs emplacements.
- `SetDragonState` peut conduire à NextLevel/Flags.Save. Un bool de porte ou un reçu réseau n’autorise pas une progression globale.
- `DragonBarkAnimationToggleBool`, `DragonBarker`, `PlapperHand`, `PlapResponseDispatcher`, `MassSpringController` ont été inspectés comme pistes ; ils ne démontrent pas l’identité du solveur secondaire ni de l’asset exact « tête baissée ». MassSpringController observé concerne la locomotion.
- Les écritures Unity restent sur le thread principal, après validation et nouvelle vérification en LateUpdate.
- Un échec partiel de lot peut avoir déjà déplacé un premier objet : ne pas annoncer réussite, ne pas faire un rollback aveugle qui écrase une nouvelle action locale.

### Protocole et sécurité

- Identité émetteur issue du transport authentifié, pas du champ actor envoyé par le pair.
- Vérifier lobby, sessions, epoch, monde, phase, génération et roster ; nouvelle session pour nouveau contexte.
- Jamais de méthode/type/chemin natif arbitraire donné par le réseau.
- Respecter les limites : frame IPC 16 Kio, scalaire posé 2 048 caractères, jusqu’à 8 seaux ; noyau général max 64 objets/16 membres. Une extension nécessite schéma/version/tests, pas une suppression des bornes.
- Canal 79 pour interactions ; 73–78 sont déjà occupés par d’autres domaines. Lire les constantes avant réutilisation.
- La fraîcheur traverse capture native, file dispatcher, transport et IPC. Relire un échantillon ne le rajeunit pas. Ne pas remplacer une durée restante par 500 ms à chaque tick.
- Horloges monotones locales pour réseau ; UTC seulement pour échéance locale pipe, pas comparaison UTC entre machines.
- Préserver challenge destinataire, anti-rejeu, déduplication, timeout « résultat inconnu », validation binaire et budgets de travail.
- Le sérialiseur omet les champs interaction chez les anciens clients : cela préserve le budget de quinze acteurs. Ne pas retirer ce mécanisme.
- Conserver les ACK de nettoyage requis même si des sources/rapports optionnels sont différés pour rentrer dans la frame.
- `SetScopedInteractions` / `ClearScopedInteractions` protègent portée et lease ; un ancien Stop ne doit pas effacer la nouvelle session.
- Après accès natif corrompu, `Abandon` avant cleanup et redémarrage requis ; ne pas rappeler Steam pour « tester si ça marche encore ».
- Jamais partager `bridge-session.json` ou les jetons. Aucun binaire privé Unity/jeu/Steam natif ne doit entrer dans la distribution.

## 7. Environnement, fichiers disponibles et fichiers absents

### Dans le ZIP de release

Sources publiques, launcher précompilé, plugin précompilé, cœur InteractionCore, tests, wrappers Steamworks.NET gérés, ressources de traduction et scripts Windows. L’assembly `DnW.InteractionCore.dll` est requis côté launcher et inclus dans `app/`. Le bridge lie les modèles/codecs dans sa propre DLL : pas de dépendance externe InteractionCore à installer dans BepInEx pour cette release.

Les sources Steamworks.NET 2025.162.0 sont sous licence MIT ; elles attendent notamment SteamFriends018 / SteamUtils010. Des exports correspondants sont nécessaires mais pas une preuve générale de compatibilité/provenance. Ne pas recopier au hasard une DLL Steam native trouvée dans un autre jeu.

### Absents volontairement

- Assemblies privées du jeu et de Unity ; bibliothèques BepInEx/Harmony privées de l’environnement précédent.
- Exports/décompilations/analyses des assets du jeu et des types natifs.
- Sauvegardes personnelles et données de session.
- SDK .NET et caches de compilation.
- Le dossier externe `maintenance/` utilisé pour l’audit/les contre-tests n’est pas dans le ZIP de release ; le kit de passation joint en fournit les scripts publics et des résultats.

**Conséquence :** le prochain assistant peut compiler les tests purs et le launcher avec un SDK/réseau de restauration adaptés, mais il ne pourra pas nécessairement reconstruire le bridge ou identifier les assets de dragon avec le ZIP seul. Ne pas inventer les API manquantes. Demander uniquement les références/exports strictement nécessaires si une inspection native devient bloquante, pas le jeu complet. Une installation locale utilisateur peut fournir les références pour les builds Windows, sans redistribution.

Dans l’ancien espace, des analyses privées existaient sous `.cache/dnw-actions-analysis/`, `.cache/dnw-analysis/` et `.cache/dnw-references`. **Ces chemins ne sont pas des fichiers accessibles au prochain assistant** si seul le ZIP lui est envoyé.

## 8. Builds et tests de reprise

À exécuter depuis le dossier racine extrait. SDK .NET **10** ; launcher Windows x64 WPF, plugin netstandard2.1. Runtime utilisateur : **.NET 10 Desktop Runtime x64**.

```sh
# Suite générale indépendante de WPF/Steam natif
dotnet build Tests/Tests.csproj -c Release -warnaserror
dotnet run --project Tests/Tests.csproj -c Release --no-build

# Vrais adaptateurs sur doubles Unity, incluant bootstrap + deux vrais pipes
dotnet build Tests/NativeBucket/NativeBucket.csproj -c Release -warnaserror
dotnet run --project Tests/NativeBucket/NativeBucket.csproj -c Release --no-build

# Fondations autoritaires / codecs / transport mémoire
dotnet build InteractionCore/Tests/Tests.csproj -c Release -warnaserror
dotnet run --project InteractionCore/Tests/Tests.csproj -c Release --no-build

# Publication Windows, pas exécution WPF
dotnet publish Launcher/Launcher.csproj -c Release -r win-x64 --self-contained false -warnaserror -o app

# Bridge avec références LOCALES valides ; adapter le chemin
dotnet build BridgePlugin/DnWTogether.Bridge.csproj -c Release -p:ReferenceRoot="CHEMIN_REFERENCES_LOCALES" -warnaserror -o plugin
```

Autres suites : `Tests/NativeSession`, `Tests/NativeWater`, `Tests/NativeVisuals`, `Tests/InteractionPose`, `Tests/InteractionBridge`. Variantes de NativeWater : `--legacy-field`, `--direct-field` après `--` dans `dotnet run`.

Tests traduction : `Translation/Tests` demande des arguments : dossier assets, dossier sortie, puis éventuellement DLL unifiée et références/fixtures d’anciens plugins. Ne pas lancer sans arguments et prendre l’IndexOutOfRange pour une régression produit. Voir `scripts/Traduction.ps1` et `Translation/Tests/Program.cs`. `GameUiTextPatch/Tests` n’a pas ce besoin. `Tools/GameText/verify.py --dotnet dotnet` génère ses fixtures synthétiques et exécute sa batterie ; ne pas réutiliser un cache arbitraire de fixtures d’un autre lot.

Des détours Harmony/BepInEx historiques ont crashé sous .NET 10 dans le banc de test ; les tests de détours synthétiques étaient séparés sous Mono. Ne pas charger/exécuter les DLL natives du jeu dans un test console pour contourner un problème de références.

### Résultats de base de la 0.3.27

| Suite | Résultat | Portée |
|---|---:|---|
| Tests généraux launcher | 3 414 | Inclut 33 contrôles bootstrap/lobby, 34 coordinateur, 22 session live, 19 IPC ; ne pas les compter deux fois |
| NativeBucket | 77 | Adaptateurs réels, Unity synthétique, deux vrais pipes, bootstrap et réseau mémoire |
| InteractionCore | 17 248 | Modèle, codecs, replica et réseau mémoire ; pas 17 248 tests en jeu |
| NativeSession / NativeWater / NativeVisuals | 26 / 37 / 39 | Doubles gérés |
| Atelier traduction | 8 929 | Corpus existant, formats/imports/migration synthétique |
| UI preview | 454 | Scanner/résolveur/adaptateurs sur doubles |
| Ancien résolveur texte géré | 53 | Fixtures synthétiques Python/C# |
| Câblage UI statique | 13 | Analyse des sources/XAML, pas rendu WPF |
| Mutations ciblées relancées | 6 lobby + 6 runtime | Garde-fous volontairement retirés et erreurs attendues détectées |

Les suites générales, NativeBucket et InteractionCore ont également été recompilées et exécutées depuis une extraction du ZIP final. Versions PE, dépendances, CRC et manifeste SHA256 vérifiés. Traduction communautaire et assets existants préservés byte pour byte depuis la 0.3.26. Aucun binaire privé du jeu distribué.

## 9. Plan de travail conseillé au repreneur

1. Dézipper, vérifier, lire ce dossier puis le guide 0.3.27 et le code des points d’entrée.
2. Reproduire les suites disponibles et dresser une table fonctions/état réel/tests natifs manquants.
3. Établir des lots verticaux complets. Priorité : vraie identité/prise/dépôt et contenu des seaux, en parallèle de l’analyse sauvegardes/late join et dragon si les fichiers nécessaires sont disponibles.
4. Pour chaque lot : règles explicites → API native démontrée → hook/validation → transport → application native/résultat → tests de concurrence et cycle de vie → UI minimale → archive cohérente.
5. Ne pas ajouter seulement des bibliothèques et compteurs sans brancher les fonctionnalités, mais ne pas activer des écritures dangereuses pour donner une impression d’avancement.
6. Ne réclamer un essai utilisateur que pour une fonctionnalité installable, avec trois à cinq scénarios précis et diagnostics sans secrets.
7. Mettre à jour l’état de reprise à chaque livraison : ce qui a changé, binaires, hash, limites, travaux suivants et dépendances manquantes.

**Définition de terminé :** la fonction demandée est raccordée nativement, essayable par l’utilisateur, supporte conflits/late join/arrêt, ne régresse pas les acquis, et ses limites sont décrites honnêtement. Un simple « build succeeded » ne remplit pas cette définition.
