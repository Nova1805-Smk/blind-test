# 🎩 Le Speakeasy — Blind Test Buzzer (Mafia Chic)

Site de blind test multijoueur avec thème **Mafia Chic** :
- **Connexion simple** : pseudo + choix du **design de buzzer** (5 thèmes) + choix du **son signature** (5 sons testables en direct)
- **Mode Solo ou Mode Équipes (Familles)** : jusqu'à 4 équipes personnalisables avec classement des Familles et classement individuel
- **Buzzer temps réel** : le premier qui clique voit son buzzer s'allumer pendant que les autres restent éteints (avec affichage de l'écart en ms)
- **Interface Admin (Le Parrain)** : validation **Vrai (+1 pt)** / **Faux (0 pt)**, mode **Rebond**, QR Code d'invitation, et **Écran TV / Projecteur**

---

## 🌐 Option 1 : Héberger sur GitHub Pages (`https://tonpseudo.github.io/ton-repo/`)

Tu n'as presque rien à configurer (une seule fois sur GitHub) :

1. Crée un dépôt GitHub et pousse ces fichiers sur la branche `main`.
2. Va dans **Settings → Pages → Build and deployment → Source** et choisis **GitHub Actions**.
3. Attends ~30 secondes : ton site est en ligne sur `https://<ton-pseudo>.github.io/<ton-repo>/`.
4. Le jour de la soirée, ouvre `https://<ton-pseudo>.github.io/<ton-repo>/admin.html` sur ton PC/tablette, choisis un code de salle (ex: `NANA`), et fais scanner le QR code aux joueurs.

> ⚠️ **Bon à savoir pour le mode `.github.io` sans serveur** :
> - L'onglet `admin.html` sert de cerveau à la partie : **garde-le ouvert** (évite la mise en veille).
> - La communication utilise WebRTC (PeerJS). Sur le même Wi-Fi ou la plupart des forfaits 4G/5G ça fonctionne directement ; toutefois certains réseaux 4G très restrictifs peuvent bloquer le peer-to-peer. Si un invité n'arrive pas à se connecter, utilise l'Option 2 (avec tunnel) tout en gardant ton lien `.github.io` !

---

## 🚀 Option 2 : Serveur Node.js local / Tunnel (Fiabilité 100 %)

Aucune installation `npm` nécessaire — Node.js suffit :

```bash
npm start
```

- **En Wi-Fi local** : les joueurs scannent le QR code affiché sur `admin.html`.
- **Avec ton site `.github.io` + tunnel** (si certains sont en 4G) :
  ```bash
  npx cloudflared tunnel --url http://localhost:3000
  ```
  Puis ouvre `https://<ton-pseudo>.github.io/<ton-repo>/admin.html?server=https://xxxx.trycloudflare.com` (tu gardes ton site `.github.io` tout en passant par un vrai serveur ultra-fiable !).

---

## 🧪 Tests

```bash
npm test
```
