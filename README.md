# 🎩 Le Speakeasy — Blind Test Buzzer (Anniv)

Site de blind test multijoueur avec thème **Mafia Chic** :
- **Connexion simple** : pseudo + choix du **design de buzzer** (5 thèmes) avec un son de buzzer unifié
- **Mode Solo ou Mode Équipes (Familles)** : jusqu'à 4 équipes personnalisables, répartition **Au choix des joueurs** ou **Au hasard**
- **Playlist Deezer en direct** : colle un lien de playlist publique (ou lien court `link.deezer.com/s/...`)
- **Déroulement synchronisé** : décompte `5-4-3-2-1-GO`, 30s max pour buzzer avec barre pistolet/balle, pause auto si personne ne buzze, validation **Vrai (+1 pt)** / **Faux (0 pt)**, puis 20s d'extrait avec fondu de 2s

---

## 🌐 Liens GitHub Pages

- **Joueurs** : `https://nova1805-smk.github.io/blind-test/`
- **Admin** : `https://nova1805-smk.github.io/blind-test/admin.html`
- **Écran TV / Projecteur** : `https://nova1805-smk.github.io/blind-test/display.html`

> 💡 **Config recommandée** : ouvre l'**Écran TV** (`display.html?room=ANNIV`) sur ton PC/TV relié aux enceintes (clique une fois sur la page pour autoriser l'audio), et pilote la partie depuis **Admin** (`admin.html`) sur ton téléphone en mode muet (`🔇`), en gardant ton téléphone déverrouillé.

---

## 🚀 Option Serveur Local / Tunnel (si un opérateur 4G bloque le P2P)

```bash
npm start
```

Pour exposer en 4G via Cloudflare Tunnel tout en gardant ton lien GitHub Pages :
```bash
npx cloudflared tunnel --url http://localhost:3000
```
Puis ouvre `admin.html?server=https://xxxx.trycloudflare.com`.

---

## 🧪 Tests

```bash
npm test
```
