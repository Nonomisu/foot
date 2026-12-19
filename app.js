'use strict';
/* Appli fantasy foot – version test 0.1
   Données : dossiers donnees/ et images/ du dépôt (collectés par le VPS).
   Sauvegarde : dans le navigateur (localStorage), pour toi seul. */

const VERSION = '0.2';
const CLE_SAUVEGARDE = 'foot-test-v1';
const RANGS = ['commun', 'rare', 'epique', 'legendaire', 'mythique'];
const NOMS_RANGS = { commun: 'Commun', rare: 'Rare', epique: 'Épique', legendaire: 'Légendaire', mythique: 'Mythique' };
const TAUX = { commun: 0.60, rare: 0.28, epique: 0.095, legendaire: 0.02, mythique: 0.005 };
const VALEUR_DOUBLON = { commun: 5, rare: 15, epique: 50, legendaire: 150, mythique: 500 };
const PITIE_LEGENDAIRE = 60, PITIE_MYTHIQUE = 250;
const PRIX_CLASSIQUE = 100, PIECES_DEPART = 500, MAX_QUOTIDIEN = 3;
const LIGUES = {
  'Ligue 1': { court: 'L1', logo: 'images/ligues/61.png', couleur: '#13306B' },
  'Premier League': { court: 'PL', logo: 'images/ligues/39.png', couleur: '#3D0F4F' }
};
const POSTES = { Goalkeeper: 'G', Defender: 'D', Midfielder: 'M', Attacker: 'A' };
// Liste validée des mythiques présents en Ligue 1 et Premier League (identifiants API-Football)
const MYTHIQUES = [153, 128384, 9, 483, 263482, 335051, 1100, 2937, 22090, 19465, 1485];
// Niveau provisoire des clubs (0 à 1), en attendant les notes de la saison passée
const NIVEAU_CLUB = {
  85: 1, 81: .8, 91: .78, 79: .76, 80: .72, 116: .74, 84: .62, 94: .62, 95: .6, 114: .55, 96: .52, 106: .5, 97: .45, 108: .42, 77: .4, 111: .4, 1298: .34, 110: .34,
  42: 1, 50: .97, 40: .96, 49: .86, 33: .8, 34: .8, 47: .78, 66: .8, 51: .7, 52: .68, 65: .66, 35: .66, 55: .64, 36: .62, 45: .6, 63: .55, 746: .55, 1346: .48, 57: .48, 64: .45
};

let vivier = [];            // tous les joueurs
let parId = new Map();
let clubs = {};             // id → { nom, comp }
let sansPhoto = new Set();
let etat = null;
let ongletActif = 'accueil';
let filtres = { ligue: 'Toutes', poste: 'Tous', rang: 'Tous' };

/* ---------- Outils ---------- */
const $ = s => document.querySelector(s);
const hasard = () => Math.random();
function bruit(n) { let x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); }
function melanger(t) { for (let i = t.length - 1; i > 0; i--) { const j = Math.floor(hasard() * (i + 1)); [t[i], t[j]] = [t[j], t[i]]; } return t; }
function jourParis(d = new Date()) { return new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(d); }
function joursEntre(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000); }
function echapper(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

/* ---------- Chargement du vivier ---------- */
async function chargerVivier() {
  const listeClubs = await (await fetch('donnees/clubs.json')).json();
  try { sansPhoto = new Set(await (await fetch('donnees/sans-photo.json')).json()); } catch (e) {}
  const entrees = Object.values(listeClubs).filter(c => c.comp.some(x => LIGUES[x]));
  await Promise.all(entrees.map(async c => {
    clubs[c.id] = c;
    const joueurs = await (await fetch(`donnees/effectifs/${c.id}.json`)).json();
    for (const j of joueurs) {
      if (parId.has(j.id) || !POSTES[j.position]) continue;
      const p = { id: j.id, nom: j.name, age: j.age, num: j.number, poste: POSTES[j.position], club: c.id, ligue: c.comp.find(x => LIGUES[x]) };
      vivier.push(p); parId.set(p.id, p);
    }
  }));
  calculerRaretes();
}

function calculerRaretes() {
  for (const p of vivier) {
    const club = NIVEAU_CLUB[p.club] ?? .5;
    const age = p.age ? (p.age < 19 ? .15 : p.age < 21 ? .45 : p.age <= 31 ? 1 : p.age <= 34 ? .7 : .4) : .5;
    const numero = p.num ? (p.num <= 25 ? 1 : p.num <= 35 ? .6 : .25) : .4;
    p.score = club * .55 + age * .2 + numero * .15 + bruit(p.id) * .3;
  }
  const tries = vivier.filter(p => !MYTHIQUES.includes(p.id)).sort((a, b) => b.score - a.score);
  const n = tries.length;
  tries.forEach((p, i) => { const q = i / n; p.rang = q < .03 ? 'legendaire' : q < .13 ? 'epique' : q < .38 ? 'rare' : 'commun'; });
  for (const id of MYTHIQUES) { const p = parId.get(id); if (p) p.rang = 'mythique'; }
}

/* ---------- Sauvegarde ---------- */
function etatNeuf() {
  return { pieces: PIECES_DEPART, cartes: {}, pitieL: 0, pitieM: 0, quotidien: 1, dernierJour: jourParis(), departs: {}, ouverts: 0 };
}
function charger() {
  try { etat = JSON.parse(localStorage.getItem(CLE_SAUVEGARDE)) || etatNeuf(); } catch (e) { etat = etatNeuf(); }
  const aujourdhui = jourParis();
  const n = joursEntre(etat.dernierJour, aujourdhui);
  if (n > 0) { etat.quotidien = Math.min(MAX_QUOTIDIEN, etat.quotidien + n); etat.dernierJour = aujourdhui; }
  sauver();
}
function sauver() { try { localStorage.setItem(CLE_SAUVEGARDE, JSON.stringify(etat)); } catch (e) {} majSolde(); }
function majSolde() { $('#pieces').textContent = etat.pieces.toLocaleString('fr-FR'); }

/* ---------- Tirages ---------- */
function tirerRang(sansMythique) {
  let rang;
  if (!sansMythique && etat.pitieM >= PITIE_MYTHIQUE - 1) rang = 'mythique';
  else if (etat.pitieL >= PITIE_LEGENDAIRE - 1) rang = (!sansMythique && hasard() < .2) ? 'mythique' : 'legendaire';
  else {
    let r = hasard(), cumul = 0;
    for (const x of [...RANGS].reverse()) { cumul += TAUX[x]; if (r < cumul) { rang = x; break; } }
    rang = rang || 'commun';
    if (sansMythique && rang === 'mythique') rang = 'legendaire';
  }
  return rang;
}
function compterPitie(rang) {
  etat.pitieL = (rang === 'legendaire' || rang === 'mythique') ? 0 : etat.pitieL + 1;
  etat.pitieM = rang === 'mythique' ? 0 : etat.pitieM + 1;
}
function choisirJoueur(rang, filtre, deja) {
  let ordre = RANGS.indexOf(rang);
  while (ordre >= 0) {
    const pool = vivier.filter(p => p.rang === RANGS[ordre] && filtre(p) && !deja.has(p.id));
    if (pool.length) return pool[Math.floor(hasard() * pool.length)];
    ordre--;
  }
  return null;
}
function packClassique(nb) {
  const res = [], deja = new Set();
  for (let i = 0; i < nb; i++) {
    const rang = tirerRang(false);
    const p = choisirJoueur(rang, () => true, deja);
    if (!p) continue;
    compterPitie(p.rang); deja.add(p.id); res.push(p);
  }
  return res;
}
function packDepart(ligue) {
  const plan = [...Array(3).fill('G'), ...Array(9).fill('D'), ...Array(9).fill('M'), ...Array(6).fill('A'), null, null, null];
  const res = [], deja = new Set();
  for (const poste of plan) {
    const p = choisirJoueur(tirerRang(true), x => x.ligue === ligue && x.rang !== 'mythique' && (!poste || x.poste === poste), deja);
    if (p) { deja.add(p.id); res.push(p); }
  }
  if (!res.some(p => RANGS.indexOf(p.rang) >= 2)) {
    const i = res.findIndex(p => p.poste !== 'G');
    const rempl = choisirJoueur('epique', x => x.ligue === ligue && x.rang === 'epique' && x.poste === res[i].poste, deja);
    if (rempl) res[i] = rempl;
  }
  return res;
}
function encaisser(cartes) {
  return cartes.map(p => {
    const doublon = !!etat.cartes[p.id];
    if (doublon) etat.pieces += VALEUR_DOUBLON[p.rang];
    else etat.cartes[p.id] = Date.now();
    return { p, doublon };
  });
}

/* ---------- Affichage des cartes ---------- */
const SILHOUETTE = `<svg class="silhouette" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="34" r="20" fill="#5B6B85"/><path d="M12 100c2-24 18-38 38-38s36 14 38 38z" fill="#5B6B85"/></svg>`;
function htmlCarte(p, opts = {}) {
  const photo = sansPhoto.has(p.id) ? SILHOUETTE : `<img class="portrait" src="images/joueurs-hd/${p.id}.webp" alt="" loading="lazy" onerror="if(!this.dataset.r){this.dataset.r=1;this.src='images/joueurs/${p.id}.png'}else{this.outerHTML='${SILHOUETTE.replace(/"/g, '&quot;')}'}">`;
  const classes = ['carte-joueur', 'r-' + p.rang, opts.grande ? 'grande' : '', opts.halo && RANGS.indexOf(p.rang) >= 2 ? 'halo' : '', opts.classe || ''].join(' ');
  return `<div class="${classes}" ${opts.style ? `style="${opts.style}"` : ''}>
    <div class="int">
      <div class="photo">${photo}
        <span class="poste">${p.poste}</span>
        <span class="logos"><img src="images/clubs/${p.club}.png" alt="${echapper(clubs[p.club]?.nom || '')}"><img class="logo-ligue" src="${LIGUES[p.ligue].logo}" alt="${echapper(p.ligue)}"></span>
      </div>
      <div class="bas"><span class="nom">${echapper(p.nom)}</span><span class="rang">${NOMS_RANGS[p.rang]}</span></div>
    </div>
    ${opts.badge ? `<span class="badge-nb">${opts.badge}</span>` : ''}
  </div>`;
}
function htmlSachet(nom, compte, couleur, logo) {
  return `<div class="sachet" style="--sachet:${couleur}"><img src="${logo}" alt=""><span class="nom">${nom}</span><span class="compte">${compte}</span></div>`;
}

/* ---------- Écrans ---------- */
function afficher(onglet) {
  ongletActif = onglet;
  document.querySelectorAll('.onglets button').forEach(b => b.classList.toggle('actif', b.dataset.onglet === onglet));
  $('#titre').textContent = { accueil: 'Accueil', packs: 'Packs', collection: 'Collection', admin: 'Admin' }[onglet];
  ({ accueil: ecranAccueil, packs: ecranPacks, collection: ecranCollection, admin: ecranAdmin })[onglet]();
  window.scrollTo(0, 0);
}

function blocDuJour() {
  const q = etat.quotidien;
  return `<div class="bloc du-jour">
    ${htmlSachet('', '', '#3A2A08', 'icone-192.png').replace('class="sachet"', 'class="sachet mini"')}
    <div class="texte"><h3>Pack du jour</h3>
      <p>${q > 0 ? `${q} pack${q > 1 ? 's' : ''} disponible${q > 1 ? 's' : ''} · se cumule jusqu'à 3` : 'Prochain pack à minuit'}</p>
      <div class="pastilles">${[0, 1, 2].map(i => `<span class="${i < q ? 'plein' : ''}"></span>`).join('')}</div>
    </div>
    <button class="bouton" data-action="quotidien" ${q > 0 ? '' : 'disabled'}>Ouvrir</button>
  </div>`;
}

function ecranAccueil() {
  const possedes = Object.keys(etat.cartes).length;
  const manquants = Object.keys(LIGUES).filter(l => !etat.departs[l]);
  $('#ecran').innerHTML = `
    ${manquants.length ? `<div class="bloc"><h3>Bienvenue !</h3><p>Commence par ouvrir tes packs de départ : un par ligue, 30 joueurs répartis par poste pour pouvoir former une équipe.</p>
      <div style="display:flex;gap:8px;margin-top:12px">${manquants.map(l => `<button class="bouton" style="flex:1;font-size:17px" data-action="depart" data-ligue="${l}">Départ ${LIGUES[l].court}</button>`).join('')}</div></div>` : ''}
    ${blocDuJour()}
    <div class="stats">
      <div class="stat"><b>${possedes}</b><span>joueurs possédés</span></div>
      <div class="stat"><b>${vivier.length}</b><span>dans le vivier</span></div>
      <div class="stat"><b>${etat.ouverts}</b><span>packs ouverts</span></div>
    </div>
    <div class="bloc"><h3>Ce qui arrive</h3><p>Ligues contre les bots, mercato, compos et matchs façon MPG. Serie A et Ligue des champions après leur collecte.</p></div>`;
}

function ecranPacks() {
  const departs = Object.keys(LIGUES).filter(l => !etat.departs[l]);
  $('#ecran').innerHTML = `
    ${blocDuJour()}
    <div class="rayon">
      <div class="paquet-carte">${htmlSachet('Classique', '5 JOUEURS', '#0F2A44', 'icone-192.png')}
        <small>Tout le vivier · Mythique 0,5 %</small>
        <button class="bouton" data-action="classique" ${etat.pieces >= PRIX_CLASSIQUE ? '' : 'disabled'}><span class="piece"></span>${PRIX_CLASSIQUE}</button></div>
      ${departs.map(l => `<div class="paquet-carte">${htmlSachet('Départ', l.toUpperCase(), LIGUES[l].couleur, LIGUES[l].logo)}
        <small>30 joueurs de ${l} · offert</small>
        <button class="bouton" data-action="depart" data-ligue="${l}">Ouvrir</button></div>`).join('')}
    </div>
    <div class="bloc"><p>Pitié : une Légendaire garantie au plus tard dans ${PITIE_LEGENDAIRE - etat.pitieL} carte(s), une Mythique dans ${PITIE_MYTHIQUE - etat.pitieM}.<br>Doublons convertis en pièces : 5 / 15 / 50 / 150 / 500.</p></div>`;
}

function ecranCollection() {
  const liste = vivier.filter(p => etat.cartes[p.id]
    && (filtres.ligue === 'Toutes' || p.ligue === filtres.ligue)
    && (filtres.poste === 'Tous' || p.poste === filtres.poste)
    && (filtres.rang === 'Tous' || p.rang === filtres.rang))
    .sort((a, b) => RANGS.indexOf(b.rang) - RANGS.indexOf(a.rang) || 'GDMA'.indexOf(a.poste) - 'GDMA'.indexOf(b.poste) || a.nom.localeCompare(b.nom));
  const puce = (type, val, label) => `<button class="${filtres[type] === val ? 'actif' : ''}" data-filtre="${type}" data-val="${val}">${label}</button>`;
  $('#ecran').innerHTML = `
    <div class="filtres">${puce('ligue', 'Toutes', 'Toutes')}${Object.keys(LIGUES).map(l => puce('ligue', l, l)).join('')}</div>
    <div class="filtres">${puce('poste', 'Tous', 'Tous postes')}${['G', 'D', 'M', 'A'].map(x => puce('poste', x, { G: 'Gardiens', D: 'Défenseurs', M: 'Milieux', A: 'Attaquants' }[x])).join('')}</div>
    <div class="filtres">${puce('rang', 'Tous', 'Toutes raretés')}${RANGS.map(r => puce('rang', r, NOMS_RANGS[r])).join('')}</div>
    <div class="compteur">${liste.length} carte${liste.length > 1 ? 's' : ''} · ${Object.keys(etat.cartes).length} / ${vivier.length} au total</div>
    ${liste.length ? `<div class="grille">${liste.map(p => `<button class="toucher" data-voir="${p.id}" aria-label="${echapper(p.nom)}">${htmlCarte(p)}</button>`).join('')}</div>`
      : `<div class="vide">Aucune carte ici pour l'instant.<br>Ouvre des packs pour remplir ta collection.</div>`}`;
}

function ecranAdmin() {
  const compte = r => vivier.filter(p => p.rang === r).length;
  $('#ecran').innerHTML = `
    <div class="bloc"><h3>Outils de test</h3><p>Ces boutons n'existent que dans la version test.</p>
      <div style="display:grid;gap:8px;margin-top:12px">
        <button class="bouton secondaire" data-action="plus-pieces">+ 1 000 pièces</button>
        <button class="bouton secondaire" data-action="recharge">Recharger les packs du jour (3)</button>
        <button class="bouton danger" data-action="raz">Recommencer à zéro</button>
      </div></div>
    <div class="bloc"><h3>Vivier</h3><p>${vivier.length} joueurs · ${Object.keys(clubs).length} clubs · ${sansPhoto.size} sans photo<br>
      Raretés provisoires : ${RANGS.map(r => `${NOMS_RANGS[r]} ${compte(r)}`).join(' · ')}<br>
      Calculées d'après le niveau du club, l'âge et le numéro, en attendant les notes 2025-26.</p></div>
    <div class="bloc"><p>Version test ${VERSION} · sauvegarde dans ce navigateur uniquement.</p></div>`;
}

/* ---------- Ouverture de pack ---------- */
let sequence = null;
function ouvrir(cartes, titre, couleur, logo) {
  const res = encaisser(cartes);
  res.sort((a, b) => RANGS.indexOf(a.p.rang) - RANGS.indexOf(b.p.rang));
  etat.ouverts++; sauver();
  sequence = { res, i: -1, titre, couleur, logo, gain: res.filter(x => x.doublon).reduce((s, x) => s + VALEUR_DOUBLON[x.p.rang], 0) };
  const o = $('#ouverture');
  o.hidden = false; o.classList.remove('noir');
  o.innerHTML = `<div class="scene">${htmlSachet(titre, cartes.length + ' JOUEURS', couleur, logo)}</div>
    <div class="info">Touche le paquet pour l'ouvrir</div>
    <div class="actions"><button class="bouton secondaire" data-action="tout-voir">Tout voir</button></div>`;
  o.querySelector('.sachet').addEventListener('click', dechirer, { once: true });
}
function dechirer() {
  const s = $('#ouverture .sachet');
  s.classList.add('tremble'); sonOuverture(sequence.res.at(-1).p.rang);
  setTimeout(suivante, 1100);
}
function suivante() {
  const o = $('#ouverture');
  sequence.i++;
  if (sequence.i >= sequence.res.length) return recap();
  const { p, doublon } = sequence.res[sequence.i];
  const derniere = sequence.i === sequence.res.length - 1;
  const montrer = () => {
    o.classList.remove('noir');
    o.innerHTML = `<button class="toucher scene" data-action="suivante" aria-label="${derniere ? 'Voir le récapitulatif' : 'Carte suivante'}">${htmlCarte(p, { grande: true, halo: true, classe: 'entree' })}</button>
      <div class="info">${doublon ? `Doublon · <b>+${VALEUR_DOUBLON[p.rang]} pièces</b>` : 'Nouveau !'} · ${echapper(clubs[p.club]?.nom || '')}<br>${sequence.i + 1} / ${sequence.res.length} · touche la carte ${derniere ? 'pour le récap' : 'pour la suivante'}</div>
      <div class="actions"><button class="bouton secondaire" data-action="tout-voir">Tout voir</button></div>`;
    sonCarte(p.rang);
  };
  if (derniere && p.rang === 'mythique') {
    o.classList.add('noir');
    o.innerHTML = `<div class="info" style="color:var(--mythique);letter-spacing:6px;font-size:18px">…</div>`;
    sonNoir(); setTimeout(montrer, 1100);
  } else montrer();
}
function recap() {
  const o = $('#ouverture');
  o.classList.remove('noir');
  o.innerHTML = `<h2 style="margin:0">Ton tirage</h2>
    <div class="recap">${sequence.res.map((x, i) => htmlCarte(x.p, { style: `animation-delay:${Math.min(i, 20) * .04}s`, badge: x.doublon ? '+' + VALEUR_DOUBLON[x.p.rang] : '' })).join('')}</div>
    <div class="info">${sequence.res.filter(x => !x.doublon).length} nouvelles cartes${sequence.gain ? ` · <b>+${sequence.gain} pièces</b> de doublons` : ''}</div>
    <div class="actions"><button class="bouton" data-action="fermer">Continuer</button></div>`;
  sequence.i = sequence.res.length;
}
function fermer() { $('#ouverture').hidden = true; sequence = null; afficher(ongletActif); }

/* ---------- Sons (synthétisés) ---------- */
let ac = null;
function audio() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); return ac; } catch (e) { return null; } }
function note(f, t, d, type = 'sine', g = .2) {
  const a = audio(); if (!a) return;
  const o = a.createOscillator(), v = a.createGain(); o.type = type; o.frequency.value = f;
  v.gain.setValueAtTime(.0001, a.currentTime + t); v.gain.linearRampToValueAtTime(g, a.currentTime + t + .015); v.gain.exponentialRampToValueAtTime(.0001, a.currentTime + t + d);
  o.connect(v); v.connect(a.destination); o.start(a.currentTime + t); o.stop(a.currentTime + t + d + .05);
}
function sonOuverture(rang) { const l = RANGS.indexOf(rang); for (let i = 0; i < 8; i++) note(200 + i * (40 + l * 25), i * .12, .15, 'triangle', .06 + l * .02); }
function sonNoir() { [65.41, 98, 130.81].forEach(f => note(f, 0, .9, 'sawtooth', .1)); }
function sonCarte(rang) {
  const l = RANGS.indexOf(rang), gamme = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568, 2093];
  if (l === 0) { note(523.25, 0, .2); return; }
  gamme.slice(0, 2 + l * 1.5).forEach((f, i) => note(f, i * .06, .4 + l * .1, l >= 3 ? 'sine' : 'triangle', .18));
  if (l >= 3) [261.63, 329.63, 392].forEach(f => note(f, 0, 1.6, 'triangle', .1));
}

/* ---------- Actions ---------- */
document.addEventListener('click', e => {
  const onglet = e.target.closest('[data-onglet]');
  if (onglet) return afficher(onglet.dataset.onglet);
  const f = e.target.closest('[data-filtre]');
  if (f) { filtres[f.dataset.filtre] = f.dataset.val; return ecranCollection(); }
  const v = e.target.closest('[data-voir]');
  if (v) return voir(parId.get(Number(v.dataset.voir)));
  const b = e.target.closest('[data-action]');
  if (!b || b.disabled) return;
  const a = b.dataset.action;
  if (a === 'quotidien' && etat.quotidien > 0) { etat.quotidien--; ouvrir(packClassique(3), 'Du jour', '#3A2A08', 'icone-192.png'); }
  else if (a === 'classique' && etat.pieces >= PRIX_CLASSIQUE) { etat.pieces -= PRIX_CLASSIQUE; ouvrir(packClassique(5), 'Classique', '#0F2A44', 'icone-192.png'); }
  else if (a === 'depart' && !etat.departs[b.dataset.ligue]) { const l = b.dataset.ligue; etat.departs[l] = true; ouvrir(packDepart(l), 'Départ', LIGUES[l].couleur, LIGUES[l].logo); }
  else if (a === 'suivante') suivante();
  else if (a === 'tout-voir') { audio(); recap(); }
  else if (a === 'fermer') fermer();
  else if (a === 'fermer-details') { document.querySelector('.details')?.remove(); }
  else if (a === 'plus-pieces') { etat.pieces += 1000; sauver(); ecranAdmin(); }
  else if (a === 'recharge') { etat.quotidien = MAX_QUOTIDIEN; sauver(); afficher('accueil'); }
  else if (a === 'raz' && confirm('Tout effacer et recommencer ? Ta collection et tes pièces seront perdues.')) { etat = etatNeuf(); sauver(); afficher('accueil'); }
});
function voir(p) {
  if (!p) return;
  const d = document.createElement('div');
  d.className = 'details';
  d.innerHTML = `<div class="scene">${htmlCarte(p, { grande: true, halo: true })}</div>
    <p>${echapper(clubs[p.club]?.nom || '')} · ${p.ligue}${p.age ? ` · ${p.age} ans` : ''}${p.num ? ` · n° ${p.num}` : ''}</p>
    <button class="bouton secondaire" data-action="fermer-details">Fermer</button>`;
  document.body.appendChild(d);
}

/* ---------- Démarrage ---------- */
(async () => {
  try {
    await chargerVivier();
    charger();
    afficher('accueil');
    $('#chargement').hidden = true;
  } catch (e) {
    $('#chargement').innerHTML = `<span>Impossible de charger le vivier (${echapper(e.message)}).</span>`;
  }
})();
