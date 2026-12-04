========================================================================
  LE SPEAKEASY — BLIND TEST BUZZER (ANNIV)
========================================================================

Site de blind test multijoueur temps reel avec theme Mafia Chic :
- Page Joueurs : pseudo + choix du style de buzzer (5 designs),
  meme son de buzzer pour tout le monde.
- Mode Solo ou Mode Equipes (Familles) : jusqu'a 4 equipes,
  repartition "Au choix des joueurs" ou "Au hasard" (+ bouton Repartir).
- Playlist Deezer en direct : colle le lien de ta playlist publique
  (deezer.com/playlist/... ou lien court link.deezer.com/s/...).
- Deroulement d'une manche :
    1) Compte a rebours synchronise 5 - 4 - 3 - 2 - 1 - GO !
    2) Musique en direct sur Admin + Ecran TV (pas sur les joueurs),
       30 secondes max pour buzzer avec barre + pistolet/balle.
    3) Premier qui clique : son buzzer s'allume, les autres s'eteignent
       et la musique se met en pause.
    4) Si personne ne buzze au bout de 30s : musique en pause auto.
    5) Admin coche Vrai (+1 pt) ou Faux (0 pt + option Rebond).
    6) Si Vrai : pochette + titre reveles et 20 secondes du meilleur
       moment jouees avec fondu audio de 2 secondes a la fin.

------------------------------------------------------------------------
  LIENS DU SITE EN LIGNE (GITHUB PAGES)
------------------------------------------------------------------------
- Joueurs          : https://nova1805-smk.github.io/blind-test/
- Admin (animateur): https://nova1805-smk.github.io/blind-test/admin.html
- Ecran TV / Proj  : https://nova1805-smk.github.io/blind-test/display.html

------------------------------------------------------------------------
  COMMENT JOUER LE JOUR J (CONFIG RECOMMANDEE : TEL ADMIN + PC TV)
------------------------------------------------------------------------
1. Sur ton TELEPHONE (Admin) :
   - Ouvre https://nova1805-smk.github.io/blind-test/admin.html
   - Entre le code de salle (par defaut : ANNIV) et clique sur "Ouvrir".
   - Colle ton lien de playlist Deezer publique et clique sur "Charger".
   - Clique sur le bouton haut-parleur en haut a droite pour passer
     en mode muet si le son doit sortir uniquement du PC/Tele.
   - Garde l'ecran du telephone allume (desactive la mise en veille).

2. Sur ton PC / TELE (Ecran TV branche aux enceintes) :
   - Ouvre https://nova1805-smk.github.io/blind-test/display.html?room=ANNIV
   - Clique une fois n'importe ou sur la page (ou sur "Activer le son")
     pour autoriser le navigateur a jouer la musique, puis mets en plein
     ecran (F11).

3. Pour les JOUEURS :
   - Ils scannent le QR code affiche sur l'Ecran TV ou l'Admin
     (ou ouvrent le lien partage via AirDrop / Snap / WhatsApp).
   - Ils entrent leur pseudo, choisissent leur style de buzzer et
     attendent le lancement !

------------------------------------------------------------------------
  OPTION SERVEUR LOCAL / TUNNEL (SI LA 4G BLOQUE LE P2P)
------------------------------------------------------------------------
Si certains invites en 4G n'arrivent pas a se connecter en P2P :
1. Sur ton PC, dans ce dossier, lance :
     npm start
2. Pour le Wi-Fi local, utilise l'adresse IP affichee dans le terminal.
3. Pour jouer aussi en 4G, ouvre un second terminal et lance :
     npx cloudflared tunnel --url http://localhost:3000
   Puis ouvre ton site GitHub Pages avec ?server=https://XXXX.trycloudflare.com

------------------------------------------------------------------------
  TESTS
------------------------------------------------------------------------
  npm test
========================================================================
