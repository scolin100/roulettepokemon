// ====== MINI-JEUX de La Roulette Pokémon ======
// Chargé au premier clic sur « 🎮 Mini-jeux ». Utilise la page : fullList, dex, dexPretty, cleanName, fileInfo, genOf, FORM_GEN, GEN_NAMES,
// TYPE_FR, TYPE_COUL, typesDe, LEGENDAIRES, MYTHIQUES, SHINY_FOLDER, toastSucces, jourLocal ; le Pokédle charge aussi monde.js (tailles).
// Défi du jour : le même pour tout le monde (tiré à partir de la date). Réussi : son Pokémon du jour est boosté shiny à la roulette jusqu'à minuit
// (la page lit « boosts » dans roulette_jeux, voir boostsJeux()).
(function () {
  'use strict';
  if (window.ouvrirJeux) return;
  const CLE = 'roulette_jeux', QUI_CHOIX = 8, MEMO_MAX = 20, CH_N = 4;
  const SANS_SHINY = new Set([1010, 1017, 1022, 1023, 1025]);            // pas de shiny dans les jeux : jamais Pokémon du jour
  // table des types : attaquant → types sur lesquels il est super efficace
  const SE = { fire: ['grass', 'ice', 'bug', 'steel'], water: ['fire', 'ground', 'rock'], electric: ['water', 'flying'], grass: ['water', 'ground', 'rock'],
    ice: ['grass', 'ground', 'flying', 'dragon'], fighting: ['normal', 'ice', 'rock', 'dark', 'steel'], poison: ['grass', 'fairy'], ground: ['fire', 'electric', 'poison', 'rock', 'steel'],
    flying: ['grass', 'fighting', 'bug'], psychic: ['fighting', 'poison'], bug: ['grass', 'psychic', 'dark'], rock: ['fire', 'ice', 'flying', 'bug'], ghost: ['psychic', 'ghost'],
    dragon: ['dragon'], dark: ['psychic', 'ghost'], steel: ['ice', 'rock', 'fairy'], fairy: ['fighting', 'dragon', 'dark'] };
  const JEUX = {
    pokedle: { ico: '🔍', nom: 'Pokédle', desc: 'Devine le Pokémon mystère grâce aux indices : types, génération, taille et rareté.', defi: 'Le mystère du jour est le Pokémon du jour. Essais illimités.', cache: true },
    qui: { ico: '❓', nom: 'Qui est-ce ?', desc: 'Reconnais les Pokémon à leur silhouette.', defi: 'Une seule silhouette, celle du Pokémon du jour, et 8 propositions qui lui ressemblent. Une seule tentative.', cache: true },
    memory: { ico: '🃏', nom: 'Mémory', desc: 'Retrouve chaque Pokémon et sa version shiny.', defi: '8 paires en ' + MEMO_MAX + ' coups au plus. Essais illimités.' },
    chaine: { ico: '🔗', nom: 'Chaîne de purification', desc: 'Inspirée de la salle de purification de Pokémon XD : ferme une boucle de types super efficaces.', defi: 'Boucle de 4, le Pokémon du jour est imposé en premier.' }
  };

  // ---- outils ----
  const $j = id => document.getElementById(id);
  function graine(s) { let x = 2166136261; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619); return x >>> 0; }
  function rngDe(s) { let a = graine(s); return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const melange = (t, R = Math.random) => { t = t.slice(); for (let i = t.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [t[i], t[j]] = [t[j], t[i]]; } return t; };
  const un = (t, R = Math.random) => t[Math.floor(R() * t.length)];
  const num = e => parseInt(e.id, 10);
  const nom = e => dexPretty(cleanName(e.id));
  const sans = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’‘`´]/g, "'");
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const img = e => e.src;
  const imgS = e => SHINY_FOLDER + '/' + encodeURIComponent(cleanName(e.id) + ' shiny.gif');
  const types = e => typesDe(e);
  const pastille = t => '<span class="jxT" style="background:' + (TYPE_COUL[t] || '#666') + '">' + (TYPE_FR[t] || t) + '</span>';
  const sortants = e => types(e).some(t => SE[t]);
  const unique = L => { const v = new Set(); return L.filter(e => !v.has(num(e)) && v.add(num(e))); };   // une seule forme par espèce
  let P = [], R0 = null, vue = 'menu', minut = [];
  const tard = (f, ms) => minut.push(setTimeout(() => { if (R0) f(); }, ms));
  const arret = () => { minut.forEach(clearTimeout); minut = []; };
  const miens = () => P.filter(e => dex[e.id] && (dex[e.id].n || dex[e.id].s));

  // ---- mémoire : défis du jour, boosts, records ----
  function lire() {
    let s = {}; try { s = JSON.parse(localStorage.getItem(CLE) || '{}') || {}; } catch (e) {}
    if (s.jour !== jourLocal()) { s.jour = jourLocal(); s.defis = {}; s.boosts = {}; }
    s.defis = s.defis || {}; s.boosts = s.boosts || {}; s.stats = s.stats || {};
    for (const k in s.stats) s.stats[k] = +s.stats[k] || 0;                 // des nombres seulement, même si la sauvegarde restaurée a été trafiquée
    return s;
  }
  function maj(f) { const s = lire(); f(s); try { localStorage.setItem(CLE, JSON.stringify(s)); } catch (e) {} return s; }
  // défi commencé avant minuit et fini après : c'était celui d'hier, il ne compte ni ne donne de boost pour le nouveau jour
  let jourDefi = null; const perime = () => jourDefi !== jourLocal();
  function majDefi(f) { if (!perime()) maj(f); }
  // Pokémon du jour de chaque jeu (le même pour tout le monde)
  function duJour(jeu) { jourDefi = jourLocal(); return un(P.filter(e => !SANS_SHINY.has(num(e)) && (jeu !== 'chaine' || sortants(e))), rngDe(jourLocal() + '|' + jeu)); }
  function gagner(jeu, e) {
    if (perime() || lire().boosts[jeu]) return;
    maj(s => { s.boosts[jeu] = e.id; });
    toastSucces({ ico: '<img src="' + imgS(e) + '" alt="" style="width:48px;height:48px;object-fit:contain;image-rendering:pixelated">', titre: '✨ Boost shiny jusqu’à minuit', nom: nom(e) + ' : 4 fois plus souvent shiny' });
  }
  const gain = e => perime() ? '<p class="jxGain">Minuit est passé : ce défi était celui d’hier. Un nouveau t’attend !</p>' : '<p class="jxGain">✨ Récompense : <b>' + esc(nom(e)) + '</b> est 4 fois plus souvent shiny à la roulette jusqu’à minuit.</p>';
  function resultat(e, ok, titre, texte, boutons, shiny) {
    return '<div class="jxRes' + (ok ? ' ok' : '') + '"><img src="' + (shiny ? imgS(e) : img(e)) + '" alt=""><div><b>' + titre + '</b>' + (texte ? '<p>' + texte + '</p>' : '') + (boutons ? '<div class="jxBtns">' + boutons + '</div>' : '') + '</div></div>';
  }

  // ---- fenêtre ----
  const css = document.createElement('style');
  css.textContent = `
  #jeux { position:fixed; inset:0; z-index:150; display:flex; align-items:center; justify-content:center; padding:20px; background:rgba(4,7,18,.74); backdrop-filter:blur(4px); color:#fff; font:15px/1.4 system-ui, sans-serif; text-align:left; }
  #jxBoite { display:flex; flex-direction:column; width:min(1000px, 100%); height:min(840px, 100%); border-radius:18px; background:#131726; border:1px solid rgba(255,255,255,.12); box-shadow:0 24px 70px rgba(0,0,0,.55); overflow:hidden; }
  #jxTete { flex:none; display:flex; align-items:center; gap:10px; padding:10px 12px; background:#191e30; border-bottom:1px solid rgba(255,255,255,.08); }
  #jxTete h2 { flex:1; min-width:0; margin:0; font:700 21px Fredoka, system-ui, sans-serif; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  #jxCorps { flex:1; overflow:auto; overscroll-behavior:contain; padding:16px 18px 24px; }
  #jeux button { font:inherit; color:#fff; cursor:pointer; min-height:40px; padding:8px 14px; border-radius:10px; border:1px solid rgba(255,255,255,.16); background:#232a40; box-shadow:none; text-transform:none; letter-spacing:normal; }
  #jeux button:hover:not(:disabled) { background:#2e3652; }
  #jeux button.pri { background:var(--orange); border-color:var(--orange); color:#111; font-weight:700; }
  #jeux button.pri:hover:not(:disabled) { background:var(--orange); filter:brightness(1.1); }
  #jeux button:disabled { cursor:default; }
  #jeux :focus-visible { outline:2px solid #fff; outline-offset:2px; }
  #jeux img { image-rendering:pixelated; }
  #jeux p { margin:0; }
  .jxIntro, .jxAide { margin:0 0 14px !important; color:#cfd6e6; }
  .jxMenu { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
  .jxCarte { display:flex; flex-direction:column; gap:10px; padding:14px; border-radius:14px; background:#1b2135; border:1px solid rgba(255,255,255,.08); }
  .jxCarte.fait { border-color:#57c968; }
  .jxTete2 { display:flex; align-items:center; gap:10px; } .jxIco { font-size:28px; line-height:1; }
  .jxCarte b.jxNom { font:700 19px Fredoka, system-ui, sans-serif; }
  .jxCarte p { margin-top:2px; color:#c3cad8; font-size:14px; } .jxCarte .jxDefi { color:#ffd27a; }
  .jxEtat { font-size:13.5px; } .jxCarte.fait .jxEtat { color:#8fe39b; }
  .jxBtns { display:flex; flex-wrap:wrap; gap:8px; margin-top:auto; padding-top:4px; }
  .jxT { display:inline-block; padding:2px 8px; border-radius:999px; color:#fff; font-size:12px; font-weight:700; line-height:1.4; text-shadow:0 1px 2px rgba(0,0,0,.6); }
  .jxRes { display:flex; align-items:center; gap:16px; margin:0 0 16px; padding:14px; border-radius:14px; background:#1b2135; border:1px solid rgba(255,255,255,.1); }
  .jxRes.ok { border-color:#57c968; background:linear-gradient(135deg, #173320, #1b2135 70%); }
  .jxRes > img { flex:none; width:96px; height:96px; object-fit:contain; }
  .jxRes b { font:700 19px Fredoka, system-ui, sans-serif; } .jxRes p { margin-top:4px !important; } .jxRes .jxBtns { margin-top:10px; }
  .jxGain { color:#ffd84a; }
  .jxOpt { display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin:0 0 14px; color:#cfd6e6; }
  #jeux .jxOpt button.on { background:#3a4670; border-color:#8ea2e0; }
  .jxOpt .jxEcart { flex:1; }
  /* Pokédle */
  #pdZone { display:flex; gap:8px; margin-bottom:14px; }
  #pdZone[hidden], #pdF[hidden], #pdFin:empty { display:none; }
  #pdFBtn.on { background:#3a2f66; border-color:#9b7bff; }
  #pdF { margin:-4px 0 14px; padding:12px; border-radius:12px; background:rgba(255,255,255,.04); border:1px solid rgba(255,255,255,.08); }
  .pdFl { display:flex; flex-wrap:wrap; align-items:flex-end; gap:8px; margin-bottom:8px; }
  .pdSel { display:flex; flex-direction:column; gap:3px; flex:1; min-width:120px; font-size:12px; }
  .pdSel span { opacity:.75; font-weight:600; }
  .pdSel select { padding:7px 9px; border-radius:9px; border:1px solid rgba(255,255,255,.16); background:#202741; color:inherit; font:inherit; font-size:14px; cursor:pointer; }
  .pdSel.on select { border-color:#9b7bff; background:#3a2f66; }
  #pdFRaz { padding:7px 12px; }
  .pdFbas { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin:4px 0 8px; font-size:13px; }
  .pdFbas span { flex:1; opacity:.8; }
  #pdGrille { display:grid; grid-template-columns:repeat(auto-fill, minmax(78px, 1fr)); gap:5px; max-height:300px; overflow:auto; padding-right:2px; }
  #pdGrille button { display:flex; flex-direction:column; align-items:center; gap:1px; padding:4px 2px; border-radius:9px; background:rgba(255,255,255,.04); border:1px solid rgba(255,255,255,.08); color:inherit; cursor:pointer; font-size:11px; line-height:1.15; }
  #pdGrille button:hover { background:#34406a; }
  #pdGrille img { width:48px; height:48px; object-fit:contain; }
  .jxCherche { position:relative; flex:1; }
  #pdIn { width:100%; box-sizing:border-box; height:46px; padding:0 14px; border-radius:10px; border:1px solid rgba(255,255,255,.25); background:#0d111d; color:#fff; font:16px system-ui, sans-serif; }
  #pdSug { position:absolute; left:0; right:0; top:calc(100% + 4px); z-index:3; border-radius:10px; background:#202741; box-shadow:0 12px 30px rgba(0,0,0,.55); overflow:hidden; }
  #pdSug div { display:flex; align-items:center; gap:10px; padding:3px 12px; cursor:pointer; }
  #pdSug div.on, #pdSug div:hover { background:#34406a; }
  #pdSug img { width:40px; height:40px; object-fit:contain; }
  .pdTable { overflow-x:auto; padding-bottom:4px; }
  .pdLigne { display:grid; grid-template-columns:92px repeat(5, minmax(76px, 1fr)); gap:5px; min-width:490px; margin-bottom:5px; }
  .pdLigne > span { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:2px; min-height:64px; padding:4px; border-radius:8px; text-align:center; font-size:13px; line-height:1.2; }
  .pdEnt > span { min-height:0; padding:0; font-size:12px; color:#aab3c7; }
  .pdP img { width:50px; height:50px; object-fit:contain; } .pdP small { font-size:11px; }
  .pdC { background:#3d2027; border:1px solid #a1424f; } .pdC.ok { background:#1c4a2a; border-color:#57c968; } .pdC.mi { background:#4a3a12; border-color:#e0a82e; }
  .pdC small { font-size:11px; opacity:.85; } .pdC em { font-style:normal; font-weight:700; font-size:17px; line-height:1; } .pdC i { opacity:.8; }
  .pdNeuf .pdC { animation:pdTourne .45s both; } @keyframes pdTourne { from { transform:rotateX(90deg); opacity:0; } to { transform:none; opacity:1; } }
  .pdL { padding:0 6px; border-radius:5px; } .pdL.ok { background:#1c4a2a; } .pdL.mi { background:#4a3a12; } .pdL.ko { background:#3d2027; }
  /* Qui est-ce ? */
  .quiHaut { display:flex; justify-content:space-between; gap:10px; flex-wrap:wrap; margin-bottom:10px; color:#cfd6e6; font-weight:600; }
  .quiScene { display:flex; align-items:center; justify-content:center; height:240px; border-radius:16px; background:radial-gradient(circle, #3b5aa6 0, #16203d 72%); }
  .quiScene img { width:210px; height:210px; object-fit:contain; transition:filter .5s; }
  .quiScene img.sil { filter:brightness(0) drop-shadow(0 0 1px rgba(255,255,255,.4)); transition:none; }
  .quiMsg { min-height:26px; margin:10px 0 !important; text-align:center; font:600 18px Fredoka, system-ui, sans-serif; }
  .quiChoix { display:grid; grid-template-columns:1fr 1fr; gap:8px; max-width:640px; margin:0 auto; }
  #jeux .quiChoix button { min-height:54px; font-size:16px; font-weight:600; }
  #jeux .quiChoix button.bon { background:#1c4a2a; border-color:#57c968; } #jeux .quiChoix button.faux { background:#4a1d24; border-color:#e05a6a; }
  /* Mémory */
  .mmGrille { display:grid; grid-template-columns:repeat(var(--c), 1fr); gap:8px; max-width:var(--l); margin:0 auto; }
  #jeux .mmCarte { position:relative; aspect-ratio:1; min-height:0; padding:0; border:none; background:none; perspective:600px; }
  #jeux .mmCarte:hover { background:none; }
  .mmCarte > span { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; border-radius:12px; backface-visibility:hidden; -webkit-backface-visibility:hidden; transition:transform .35s; }
  .mmDos { background:radial-gradient(circle, #f4f4f4 0 9%, #222 9% 14%, transparent 14%), linear-gradient(#e3350d 0 46%, #222 46% 54%, #f4f4f4 54%); border:3px solid #222; box-sizing:border-box; }
  .mmFace { transform:rotateY(180deg); background:#1f2740; border:2px solid rgba(255,255,255,.15); box-sizing:border-box; }
  .mmFace.sh { background:linear-gradient(135deg, #4a3d12, #1f2740 70%); border-color:#ffd84a; }
  .mmFace.sh::after { content:'✨'; position:absolute; right:5px; top:3px; font-size:14px; }
  .mmFace img { width:82%; height:82%; object-fit:contain; }
  .mmCarte.vu .mmDos, .mmCarte.ok .mmDos { transform:rotateY(180deg); } .mmCarte.vu .mmFace, .mmCarte.ok .mmFace { transform:none; }
  .mmCarte.ok .mmFace { border-color:#57c968; box-shadow:0 0 0 2px #57c968 inset; }
  .mmCarte.jour.ok .mmFace::before { content:'⭐'; position:absolute; left:5px; top:3px; font-size:14px; }
  /* Chaîne de purification */
  .chZone { display:flex; gap:22px; align-items:flex-start; }
  .chGauche { flex:none; width:min(360px, 100%); }
  .chAnneau { position:relative; width:100%; aspect-ratio:1; }
  .chAnneau svg { position:absolute; inset:0; width:100%; height:100%; overflow:visible; }
  .chCentre { position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); width:30%; aspect-ratio:1; border-radius:50%; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; font:600 13px Fredoka, system-ui, sans-serif; background:radial-gradient(circle, #6a2f9b, #241536 72%); box-shadow:0 0 28px #7b3fc0; transition:background .6s, box-shadow .6s, color .6s; }
  .chCentre.pur { background:radial-gradient(circle, #fff, #ffe9a8 60%, #d9b44a); color:#3a2a00; box-shadow:0 0 44px #ffd84a; }
  .chCentre b { font-size:22px; line-height:1.1; }
  #jeux .chSlot { position:absolute; width:var(--s); height:var(--s); min-height:0; padding:0; transform:translate(-50%,-50%); border-radius:50%; background:#1b2135; border:2px dashed rgba(255,255,255,.32); display:flex; flex-direction:column; align-items:center; justify-content:center; font-size:11px; line-height:1.1; overflow:hidden; }
  #jeux .chSlot.plein { border-style:solid; border-color:rgba(255,255,255,.45); }
  #jeux .chSlot.fixe { border-color:#c78cff; box-shadow:0 0 14px rgba(199,140,255,.55); cursor:default; }
  .chSlot img { width:60%; height:60%; object-fit:contain; } .chSlot small { max-width:88%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:10.5px; }
  .chSlot .chVide { font-size:22px; opacity:.45; }
  .chLiens { margin:12px 0 0; padding:0; list-style:none; font-size:13.5px; }
  .chLiens li { display:flex; align-items:center; gap:5px; flex-wrap:wrap; padding:3px 0; color:#aab3c7; }
  .chLiens li.ok { color:#8fe39b; } .chLiens li.ko { color:#ff8f9c; }
  .chDroite { flex:1; min-width:0; }
  .chRes { display:grid; grid-template-columns:repeat(auto-fill, minmax(118px, 1fr)); gap:8px; }
  #jeux .chCarte { display:flex; flex-direction:column; align-items:center; gap:3px; padding:6px 4px 8px; min-height:0; }
  .chCarte img { width:60px; height:60px; object-fit:contain; } .chCarte small { font-size:12.5px; } .chCarte .jxT { font-size:10.5px; padding:1px 6px; }
  #jeux .chCarte.pris { opacity:.28; }
  .chTypes { display:flex; gap:3px; flex-wrap:wrap; justify-content:center; }
  @media (max-width:760px) {
    #jeux { padding:0; } #jxBoite { height:100%; border-radius:0; border:none; }
    #jxCorps { padding:14px 12px 24px; }
    .jxMenu { grid-template-columns:1fr; }
    .jxRes > img { width:72px; height:72px; }
    .chZone { flex-direction:column; align-items:stretch; } .chGauche { width:min(330px, 100%); margin:0 auto; }
    .chRes { grid-template-columns:repeat(auto-fill, minmax(98px, 1fr)); }
    .quiScene { height:190px; } .quiScene img { width:165px; height:165px; }
    .mmGrille { --c:4 !important; }
    .pdSel { min-width:0; flex:1 1 30%; } .pdSel select { font-size:13px; padding:6px 4px; } #pdGrille { grid-template-columns:repeat(auto-fill, minmax(68px, 1fr)); max-height:260px; }
    .pdLigne { grid-template-columns:60px repeat(5, minmax(0, 1fr)); gap:3px; min-width:0; }
    .pdLigne > span { min-height:58px; padding:3px 2px; font-size:12px; } .pdP img { width:42px; height:42px; } .pdP small { font-size:10px; }
    .pdC small { font-size:10px; } .jxT { padding:2px 5px; font-size:11px; }
  }
  @media (prefers-reduced-motion: reduce) { .mmCarte > span, .quiScene img, .chCentre { transition:none; } .pdNeuf .pdC { animation:none; } }
  `;
  document.head.appendChild(css);

  window.ouvrirJeux = function () {
    if (R0) return;
    P = fullList.filter(e => e.src && fileInfo(e).n != null);
    R0 = document.createElement('div'); R0.id = 'jeux'; R0.setAttribute('role', 'dialog'); R0.setAttribute('aria-modal', 'true'); R0.setAttribute('aria-labelledby', 'jxTitre');
    R0.innerHTML = '<div id="jxBoite"><div id="jxTete"><button id="jxRetour" hidden>‹ Jeux</button><h2 id="jxTitre"></h2><button id="jxX" aria-label="Fermer" title="Fermer (Échap)">✕</button></div><div id="jxCorps"></div></div>';
    document.body.appendChild(R0);
    R0.addEventListener('mousedown', e => { if (e.target === R0) window.fermerJeux(); });
    $j('jxX').onclick = window.fermerJeux; $j('jxRetour').onclick = menu;
    if (!P.length) { ecran('🎮 Mini-jeux', '<p class="jxAide">La liste des Pokémon est encore en chargement, réessaie dans un instant.</p>'); return; }
    menu(); $j('jxX').focus({ preventScroll: true });
  };
  window.fermerJeux = function () {
    if (!R0) return; arret(); R0.remove(); R0 = null; vue = 'menu';
    const b = $j('jeuxBtn'); if (b) b.focus({ preventScroll: true });
  };
  window.jeuxOuvert = () => !!R0;
  window.jeuxEchap = () => { const s = $j('pdSug'); if (s && s.childElementCount) { s.textContent = ''; return; } if (vue !== 'menu') menu(); else window.fermerJeux(); };

  function ecran(titre, html) {
    arret(); $j('jxTitre').textContent = titre; $j('jxRetour').hidden = vue === 'menu';
    const c = $j('jxCorps'); c.innerHTML = html; c.scrollTop = 0; return c;
  }
  function menu() {
    vue = 'menu'; const s = lire();
    let h = '<p class="jxIntro">Réussis le <b>défi du jour</b> d’un jeu : son Pokémon du jour devient <b>4 fois plus souvent shiny</b> à la roulette, jusqu’à minuit. Un nouveau défi chaque jour, le même pour tout le monde. La partie libre se rejoue sans limite, sans récompense.</p><div class="jxMenu">';
    for (const k in JEUX) {
      const J = JEUX[k], e = duJour(k), b = s.boosts[k], d = s.defis[k] || {};
      const etat = b ? '✔ Défi réussi : <b>' + esc(nom(e)) + '</b> boosté jusqu’à minuit' : d.fini ? '✘ Défi raté aujourd’hui. Nouveau défi demain !' : 'Pokémon du jour : <b>' + (J.cache ? '???' : esc(nom(e))) + '</b>';
      h += '<div class="jxCarte' + (b ? ' fait' : '') + '"><div class="jxTete2"><span class="jxIco">' + J.ico + '</span><b class="jxNom">' + J.nom + '</b></div><div><p>' + J.desc + '</p><p class="jxDefi">Défi du jour : ' + J.defi + '</p></div><div class="jxEtat">' + etat + '</div>' +
        '<div class="jxBtns"><button class="pri" data-j="' + k + '" data-m="defi">' + (b || d.fini ? 'Voir le défi' : 'Défi du jour') + '</button><button data-j="' + k + '" data-m="libre">Partie libre</button></div></div>';
    }
    const c = ecran('🎮 Mini-jeux', h + '</div>');
    c.querySelectorAll('[data-j]').forEach(b => b.onclick = () => { vue = b.dataset.j; ({ pokedle, qui, memory, chaine })[vue](b.dataset.m === 'defi'); });
  }

  // ====== POKÉDLE ======
  let PD = null;
  async function donneesPD() {                                   // tailles réelles (dm) : MONDE_DATA de monde.js
    if (PD) return PD;
    await chargerMonde();
    return (PD = { taille: e => MONDE_DATA.hn[num(e)] || 0 });
  }
  const genDe = e => { const f = fileInfo(e); return (f.form && FORM_GEN[f.form]) || genOf(f.n); };
  const statut = e => MYTHIQUES.has(num(e)) ? 'Fabuleux' : LEGENDAIRES.has(num(e)) ? 'Légendaire' : 'Normal';
  const metres = dm => (dm / 10).toLocaleString('fr-FR') + ' m';
  function comparer(g, a) {
    const tg = types(g), ta = types(a), hg = PD.taille(g), ha = PD.taille(a), gg = genDe(g), ga = genDe(a);
    const fl = (x, y) => x === y ? '' : '<em>' + (y > x ? '↑' : '↓') + '</em>';
    return [
      { c: tg[0] === ta[0] ? 'ok' : ta.includes(tg[0]) ? 'mi' : 'ko', h: pastille(tg[0]) },
      { c: (tg[1] || '') === (ta[1] || '') ? 'ok' : tg[1] && ta.includes(tg[1]) ? 'mi' : 'ko', h: tg[1] ? pastille(tg[1]) : '<i>Aucun</i>' },
      { c: gg === ga ? 'ok' : Math.abs(gg - ga) === 1 ? 'mi' : 'ko', h: '<b>' + gg + '</b><small>' + (GEN_NAMES[gg - 1] || '') + '</small>' + fl(gg, ga) },
      { c: hg === ha ? 'ok' : Math.abs(hg - ha) <= Math.max(2, ha * .2) ? 'mi' : 'ko', h: '<b>' + metres(hg) + '</b>' + fl(hg, ha) },
      { c: statut(g) === statut(a) ? 'ok' : 'ko', h: statut(g) }
    ];
  }
  async function pokedle(defi) {
    ecran('🔍 Pokédle', '<p class="jxAide">Chargement…</p>');
    try { await donneesPD(); } catch (x) { if (vue === 'pokedle') ecran('🔍 Pokédle', '<p class="jxAide">Chargement impossible. Vérifie la connexion et réessaie.</p>'); return; }
    if (!R0 || vue !== 'pokedle') return;
    const rep = defi ? duJour('pokedle') : un(P.filter(e => !SANS_SHINY.has(num(e)))), d = defi ? lire().defis.pokedle || {} : {};
    const essais = (d.essais || []).map(id => P.find(e => e.id === id)).filter(Boolean); let fini = false, sel = 0, L = [], apresEssai = () => {};
    ecran('🔍 Pokédle · ' + (defi ? 'défi du jour' : 'partie libre'), '<p class="jxAide">Trouve le Pokémon mystère' + (defi ? ' du jour' : '') + '. Chaque essai montre ce qui correspond : <span class="pdL ok">vert</span> identique, <span class="pdL mi">orange</span> proche ou en partie, <span class="pdL ko">rouge</span> différent. ↑ : le mystère est plus récent ou plus grand, ↓ : plus ancien ou plus petit.</p>' +
      '<div id="pdZone"><div class="jxCherche"><input id="pdIn" type="text" placeholder="Nom d’un Pokémon…" autocomplete="off" spellcheck="false" aria-label="Nom d’un Pokémon" aria-autocomplete="list" aria-controls="pdSug"><div id="pdSug" role="listbox"></div></div><button id="pdFBtn" aria-expanded="false">🔎 Filtres</button>' + (defi ? '' : '<button id="pdStop">Abandonner</button>') + '</div><div id="pdF" hidden></div>' +
      '<div id="pdFin" aria-live="polite"></div><div class="pdTable"><div class="pdLigne pdEnt"><span>Pokémon</span><span>Type 1</span><span>Type 2</span><span>Génération</span><span>Taille</span><span>Statut</span></div><div id="pdLignes"></div></div>');
    const inp = $j('pdIn'), sug = $j('pdSug');
    function lignes(neuf) {
      const z = $j('pdLignes'); z.textContent = '';
      essais.slice().reverse().forEach((g, k) => {
        const r = document.createElement('div'); r.className = 'pdLigne' + (neuf && !k ? ' pdNeuf' : '');
        r.innerHTML = '<span class="pdP"><img src="' + img(g) + '" alt=""><small>' + esc(nom(g)) + '</small></span>' + comparer(g, rep).map((x, i) => '<span class="pdC ' + x.c + '" style="animation-delay:' + i * .12 + 's">' + x.h + '</span>').join('');
        z.appendChild(r);
      });
    }
    function finir(gagne) {
      fini = true; $j('pdZone').hidden = true; $j('pdF').hidden = true; const n = essais.length;
      $j('pdFin').innerHTML = resultat(rep, gagne, (gagne ? 'Bravo, c’était ' : 'C’était ') + esc(nom(rep)) + ' !', (gagne ? 'Trouvé en ' + n + ' essai' + (n > 1 ? 's' : '') + '.' : 'Pas trouvé cette fois.') + (defi && gagne ? gain(rep) : ''),
        (defi && gagne ? '<button id="pdPart">📋 Copier le résultat</button>' : '') + (defi ? '' : '<button class="pri" id="pdRe">Nouvelle partie</button>'));
      const re = $j('pdRe'); if (re) re.onclick = () => pokedle(false);
      const pa = $j('pdPart'); if (pa) pa.onclick = () => {
        const t = 'Pokédle du ' + new Date().toLocaleDateString('fr-FR') + ' : trouvé en ' + n + ' essai' + (n > 1 ? 's' : '') + '\n' + essais.map(g => comparer(g, rep).map(x => ({ ok: '🟩', mi: '🟨', ko: '🟥' })[x.c]).join('')).join('\n') + '\nhttps://laroulettepokemon.stream';
        (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => pa.textContent = '✔ Copié', () => pa.textContent = 'Copie impossible');
      };
    }
    function essayer(g) {
      if (fini || !g || essais.includes(g)) return;
      essais.push(g); inp.value = ''; sug.textContent = ''; L = [];
      const ok = g === rep;
      if (defi) majDefi(s => { s.defis.pokedle = { essais: essais.map(x => x.id), fini: ok ? 1 : 0 }; });
      lignes(true); apresEssai();
      if (ok) { fini = true; if (defi) gagner('pokedle', rep); tard(() => finir(true), 1000); } else inp.focus();
    }
    function proposer() {
      const q = sans(inp.value.trim()); sel = 0;
      L = !q ? [] : P.filter(e => { const n = sans(nom(e)); return !essais.includes(e) && (n.startsWith(q) || n.includes(' ' + q) || n.includes('-' + q)); })
        .sort((a, b) => (!sans(nom(a)).startsWith(q)) - (!sans(nom(b)).startsWith(q)) || nom(a).localeCompare(nom(b), 'fr')).slice(0, 8);
      montrer();
    }
    function montrer() { sug.innerHTML = L.map((e, i) => '<div role="option" id="pdO' + i + '" aria-selected="' + (i === sel) + '" class="' + (i === sel ? 'on' : '') + '" data-i="' + i + '"><img src="' + img(e) + '" alt="">' + esc(nom(e)) + '</div>').join(''); inp.setAttribute('aria-activedescendant', L.length ? 'pdO' + sel : ''); }
    inp.oninput = proposer;
    inp.onkeydown = ev => {
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { if (L.length) { sel = (sel + (ev.key === 'ArrowDown' ? 1 : L.length - 1)) % L.length; montrer(); } ev.preventDefault(); }
      else if (ev.key === 'Enter') { ev.preventDefault(); essayer(L[sel]); }
    };
    sug.onmousedown = ev => { const o = ev.target.closest('[data-i]'); if (o) { ev.preventDefault(); essayer(L[+o.dataset.i]); } };
    const st = $j('pdStop'); if (st) st.onclick = () => { if (!fini) { lignes(false); finir(false); } };
    // ---- filtres (génération, type 1, type 2) : retrouver un Pokémon sans connaître les 1025 noms par cœur ;
    //      une case trouvée (verte) dans un essai règle le filtre correspondant par défaut ----
    const F = { g: '', t1: '', t2: '' }; let fMax = 60;
    const pdF = $j('pdF'), fBtn = $j('pdFBtn');
    function auto() {
      essais.forEach(g => comparer(g, rep).forEach((x, i) => { if (x.c !== 'ok') return; const t = types(g);
        if (i === 0) F.t1 = t[0]; if (i === 1) F.t2 = t[1] || '-'; if (i === 2) F.g = String(genDe(g)); }));
    }
    function filtres() {
      const opt = (k, v, txt) => '<option value="' + v + '"' + (F[k] === String(v) ? ' selected' : '') + '>' + txt + '</option>';
      const T = k => Object.keys(TYPE_FR).sort((a, b) => TYPE_FR[a].localeCompare(TYPE_FR[b], 'fr')).map(t => opt(k, t, TYPE_FR[t])).join('');
      const sel = (k, lib, html) => '<label class="pdSel' + (F[k] ? ' on' : '') + '"><span>' + lib + '</span><select data-f="' + k + '">' + html + '</select></label>';
      pdF.innerHTML = '<div class="pdFl">' +
        sel('g', 'Génération', opt('g', '', 'Toutes') + GEN_NAMES.map((n, i) => opt('g', i + 1, (i + 1) + ' · ' + n)).join('')) +
        sel('t1', 'Type 1', opt('t1', '', 'Tous') + T('t1')) +
        sel('t2', 'Type 2', opt('t2', '', 'Tous') + opt('t2', '-', 'Aucun') + T('t2')) +
        '<button id="pdFRaz">Effacer</button></div><div class="pdFbas"><span id="pdFn"></span></div><div id="pdGrille"></div>';
      grille();
    }
    function garde(e) {
      if (essais.includes(e)) return false;
      const t = types(e);
      if (F.g && String(genDe(e)) !== F.g) return false;
      if (F.t1 && t[0] !== F.t1) return false;
      if (F.t2 && (t[1] || '-') !== F.t2) return false;
      const q = sans(inp.value.trim()); return !q || sans(nom(e)).includes(q);
    }
    function grille() {
      if (pdF.hidden) return;
      const G = P.filter(garde).sort((a, b) => num(a) - num(b) || nom(a).localeCompare(nom(b), 'fr')), z = $j('pdGrille');
      $j('pdFn').textContent = G.length + ' Pokémon correspond' + (G.length > 1 ? 'ent' : '') + (G.length > fMax ? ' (les ' + fMax + ' premiers affichés)' : '');
      z.innerHTML = G.slice(0, fMax).map(e => '<button data-id="' + esc(e.id) + '" title="' + esc(nom(e)) + '"><img loading="lazy" src="' + img(e) + '" alt="">' + esc(nom(e)) + '</button>').join('') +
        (G.length > fMax ? '<button data-plus="1" style="justify-content:center">Afficher plus…</button>' : '');
    }
    pdF.onclick = ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.plus) { fMax += 120; return grille(); }
      if (b.dataset.id) { essayer(P.find(x => x.id === b.dataset.id)); return; }
      if (b.id === 'pdFRaz') { F.g = F.t1 = F.t2 = ''; inp.value = ''; sug.textContent = ''; fMax = 60; return filtres(); }
    };
    pdF.onchange = ev => { const k = ev.target.dataset.f; if (k) { F[k] = ev.target.value; fMax = 60; filtres(); } };
    fBtn.onclick = () => { pdF.hidden = !pdF.hidden; fBtn.classList.toggle('on', !pdF.hidden); fBtn.setAttribute('aria-expanded', !pdF.hidden); if (!pdF.hidden) filtres(); };
    apresEssai = () => { auto(); fMax = 60; if (!fini) filtres(); };
    auto(); fBtn.click();                                          // ouverts par défaut
    inp.addEventListener('input', grille);
    lignes(false);
    if (essais.includes(rep)) finir(true); else inp.focus({ preventScroll: true });
  }

  // ====== QUI EST-CE ? ======
  function leurres(rep, n, R) {                                   // de préférence des Pokémon qui partagent un type avec la réponse
    const t = types(rep), A = melange(P.filter(e => num(e) !== num(rep)), R), out = [];
    for (const e of [...A.filter(e => types(e).some(x => t.includes(x))), ...A]) { if (out.length >= n) break; if (!out.some(x => num(x) === num(e))) out.push(e); }
    return out;
  }
  function sosies(rep, n, R) {                                    // défi du jour : leurres qui ressemblent (types, taille, génération)
    const t = types(rep), H = window.MONDE_DATA ? MONDE_DATA.hn : null, h0 = H ? H[num(rep)] || 0 : 0, g0 = genDe(rep);
    const note = e => { let x = 3 * types(e).filter(y => t.includes(y)).length + (types(e)[0] === t[0] ? 1 : 0) + (genDe(e) === g0 ? 2 : 0);
      if (H && h0) { const r = Math.abs((H[num(e)] || 0) - h0) / h0; x += r <= .2 ? 3 : r <= .5 ? 1.5 : 0; } return x + R() * 1.5; };
    const A = P.filter(e => num(e) !== num(rep)).map(e => [note(e), e]).sort((a, b) => b[0] - a[0]), out = [];
    for (const [, e] of A) { if (out.length >= n) break; if (!out.some(x => num(x) === num(e))) out.push(e); }
    return out;
  }
  async function qui(defi) {
    if (defi) { ecran('❓ Qui est-ce ? · défi du jour', '<p class="jxAide">Chargement…</p>'); try { await chargerMonde(); } catch (x) {} if (vue !== 'qui') return; }
    const s = lire(), M = miens(); let pool = P, rep = null, verrou = false, serie = 0;
    const dj = defi ? duJour('qui') : null, d0 = defi ? s.defis.qui || {} : {};
    const opts = defi ? '' : '<div class="jxOpt"><span>Pokémon :</span><button data-p="tous" class="on">Tous</button><button data-p="miens"' + (M.length < 10 ? ' disabled title="Il faut au moins 10 Pokémon dans ton Pokédex"' : '') + '>Mon Pokédex (' + M.length + ')</button></div>';
    ecran('❓ Qui est-ce ? · ' + (defi ? 'défi du jour' : 'partie libre'), opts + '<div id="quiJeu"><div class="quiHaut"><span id="quiInfo"></span><span id="quiScore"></span></div><div class="quiScene"><img id="quiImg" class="sil" alt="Silhouette d’un Pokémon mystère"></div><p id="quiMsg" class="quiMsg" aria-live="polite"></p><div id="quiChoix" class="quiChoix"></div></div><div id="quiFin"></div>');
    document.querySelectorAll('#jxCorps [data-p]').forEach(b => b.onclick = () => {
      pool = b.dataset.p === 'miens' ? M : P; document.querySelectorAll('#jxCorps [data-p]').forEach(x => x.classList.toggle('on', x === b)); serie = 0; $j('quiFin').textContent = ''; tour();
    });
    function bilan(choix, nouveau) {
      const ok = choix === dj.id;
      if (nouveau) { majDefi(s => { s.defis.qui = { choix, fini: 1 }; }); if (ok) gagner('qui', dj); }
      const e = P.find(x => x.id === choix);
      $j('quiFin').innerHTML = resultat(dj, ok, ok ? 'Bien vu, c’était ' + esc(nom(dj)) + ' !' : 'Raté, c’était ' + esc(nom(dj)) + '.',
        (ok ? gain(dj).replace(/^<br>/, '') : 'Tu avais choisi ' + esc(e ? nom(e) : '?') + '. Nouveau défi demain, et la partie libre pour s’entraîner !'), '<button class="pri" id="quiLibre">Partie libre</button>');
      $j('quiLibre').onclick = () => qui(false);
    }
    function tour() {
      verrou = false; $j('quiJeu').hidden = false;
      const R = defi ? rngDe(jourLocal() + '|qui|choix') : Math.random;
      rep = defi ? dj : un(pool.filter(e => !rep || num(e) !== num(rep)));
      const ch = defi ? melange([rep, ...sosies(rep, QUI_CHOIX - 1, R)], R) : melange([rep, ...leurres(rep, 3, R)], R), im = $j('quiImg');
      im.className = 'sil'; im.src = img(rep); $j('quiMsg').textContent = '';
      $j('quiInfo').textContent = defi ? 'Pokémon du jour · une seule tentative' : 'Série : ' + serie;
      $j('quiScore').textContent = defi ? QUI_CHOIX + ' propositions' : 'Record : ' + (lire().stats.qui || 0);
      const z = $j('quiChoix'); z.classList.toggle('huit', !!defi); z.innerHTML = ch.map((e, k) => '<button data-k="' + k + '">' + esc(nom(e)) + '</button>').join('');
      z.querySelectorAll('button').forEach(b => b.onclick = () => repondre(ch[+b.dataset.k], b));
      if (defi && d0.fini && d0.choix) {                          // déjà joué aujourd'hui : on remontre la réponse
        const e = ch.find(x => x.id === d0.choix); repondre(e || ch[0], z.querySelector('[data-k="' + Math.max(0, ch.indexOf(e)) + '"]'), true);
      }
    }
    function repondre(e, b, deja) {
      if (verrou) return; verrou = true; const ok = e === rep;
      $j('quiImg').className = '';
      $j('quiChoix').querySelectorAll('button').forEach(x => { x.disabled = true; if (x.textContent === nom(rep)) x.classList.add('bon'); });
      if (!ok) b.classList.add('faux');
      $j('quiMsg').textContent = (ok ? '✔ Oui, c’est ' : '✘ Non, c’était ') + nom(rep) + ' !';
      if (defi) bilan(e.id, !deja);
      else if (ok) { serie++; tard(tour, 1300); }
      else {
        const rec = lire().stats.qui || 0; if (serie > rec) maj(s => { s.stats.qui = serie; });
        $j('quiFin').innerHTML = '<div class="jxBtns" style="justify-content:center;margin-top:14px"><span style="align-self:center">Série terminée : <b>' + serie + '</b>' + (serie > rec ? ' · nouveau record !' : ' · record : ' + rec) + '</span><button class="pri" id="quiRe">Rejouer</button></div>';
        $j('quiRe').onclick = () => { serie = 0; $j('quiFin').textContent = ''; tour(); }; $j('quiRe').focus();
      }
    }
    tour();
  }

  // ====== MÉMORY ======
  function memory(defi, paires) {
    const s = lire(), base = P.filter(e => !SANS_SHINY.has(num(e)));
    paires = defi ? 8 : paires || s.stats.memoT || 8;
    const dj = defi ? duJour('memory') : null;
    if (defi && s.boosts.memory) {
      ecran('🃏 Mémory · défi du jour', resultat(dj, true, 'Défi réussi !', gain(dj), '<button class="pri" id="mmLibre">Partie libre</button>', true));
      $j('mmLibre').onclick = () => memory(false); return;
    }
    const L = defi ? [dj, ...unique(melange(base.filter(e => num(e) !== num(dj)), rngDe(jourLocal() + '|memory'))).slice(0, 7)] : unique(melange(base)).slice(0, paires);
    const cartes = melange(L.flatMap(e => [{ e, sh: 0 }, { e, sh: 1 }])), col = paires > 8 ? 6 : 4, larg = paires > 8 ? 720 : 470;
    const opts = defi ? '' : '<div class="jxOpt"><span>Paires :</span>' + [6, 8, 12].map(n => '<button data-n="' + n + '"' + (n === paires ? ' class="on"' : '') + '>' + n + '</button>').join('') + '<span class="jxEcart"></span><button id="mmRe">Mélanger</button></div>';
    ecran('🃏 Mémory · ' + (defi ? 'défi du jour' : 'partie libre'), opts + '<p class="jxAide">Retrouve chaque Pokémon et sa version shiny ✨.' + (defi ? ' Pokémon du jour : <b>' + esc(nom(dj)) + '</b>. Il faut tout trouver en ' + MEMO_MAX + ' coups au plus.' : '') + '</p>' +
      '<div class="quiHaut"><span id="mmCoups"></span><span id="mmInfo"></span></div><div id="mmFin" aria-live="polite"></div><div class="mmGrille" style="--c:' + col + ';--l:' + larg + 'px">' +
      cartes.map((x, i) => '<button class="mmCarte' + (x.e === dj ? ' jour' : '') + '" data-i="' + i + '" aria-label="Carte retournée"><span class="mmDos"></span><span class="mmFace' + (x.sh ? ' sh' : '') + '"><img src="' + (x.sh ? imgS(x.e) : img(x.e)) + '" alt=""></span></button>').join('') + '</div>');
    document.querySelectorAll('#jxCorps [data-n]').forEach(b => b.onclick = () => { maj(s => { s.stats.memoT = +b.dataset.n; }); memory(false, +b.dataset.n); });
    const re = $j('mmRe'); if (re) re.onclick = () => memory(false, paires);
    let ouv = [], coups = 0, trouves = 0, bloque = false, fini = false;
    const rec = () => lire().stats['memo' + paires];
    const compte = () => { $j('mmCoups').textContent = 'Coups : ' + coups + (defi ? ' / ' + MEMO_MAX : ''); $j('mmInfo').textContent = 'Paires : ' + trouves + ' / ' + L.length + (defi ? '' : rec() ? ' · record : ' + rec() + ' coups' : ''); };
    compte();
    document.querySelector('#jxCorps .mmGrille').onclick = ev => {
      const b = ev.target.closest('.mmCarte'); if (!b || bloque || fini || b.classList.contains('vu') || b.classList.contains('ok')) return;
      const x = cartes[+b.dataset.i]; b.classList.add('vu'); b.setAttribute('aria-label', nom(x.e) + (x.sh ? ' shiny' : '')); ouv.push(b);
      if (ouv.length < 2) return;
      const [a, c] = ouv; ouv = []; coups++;
      if (cartes[+a.dataset.i].e === cartes[+c.dataset.i].e) { a.classList.add('ok'); c.classList.add('ok'); trouves++; }
      else { bloque = true; tard(() => { [a, c].forEach(y => { y.classList.remove('vu'); y.setAttribute('aria-label', 'Carte retournée'); }); bloque = false; }, 850); }
      compte();
      if (trouves === L.length) {
        fini = true;
        if (defi) { gagner('memory', dj); tard(() => { $j('mmFin').innerHTML = resultat(dj, true, 'Défi réussi en ' + coups + ' coups !', gain(dj), '<button class="pri" id="mmLibre">Partie libre</button>', true); $j('mmLibre').onclick = () => memory(false); }, 600); }
        else { const r = rec(), mieux = !r || coups < r; if (mieux) maj(s => { s.stats['memo' + paires] = coups; }); $j('mmFin').innerHTML = resultat(L[0], true, 'Terminé en ' + coups + ' coups' + (mieux ? ' : nouveau record !' : ''), r && !mieux ? 'Record : ' + r + ' coups.' : '', '<button class="pri" id="mmRe2">Rejouer</button>'); $j('mmRe2').onclick = () => memory(false, paires); }
      } else if (defi && coups >= MEMO_MAX) {
        fini = true; $j('mmFin').innerHTML = resultat(dj, false, MEMO_MAX + ' coups joués', 'Il reste ' + (L.length - trouves) + ' paire' + (L.length - trouves > 1 ? 's' : '') + ' à trouver. Les cartes sont mélangées à chaque essai.', '<button class="pri" id="mmEncore">Réessayer</button>');
        $j('mmEncore').onclick = () => memory(true);
      }
    };
  }

  // ====== CHAÎNE DE PURIFICATION (salle de purification de Pokémon XD) ======
  // Chaque Pokémon doit avoir un type super efficace contre un des types du suivant ; le dernier contre le premier ferme la boucle.
  const lien = (a, b) => { for (const x of types(a)) for (const y of types(b)) if (SE[x] && SE[x].includes(y)) return [x, y]; return null; };
  function solution(p0, n, R) {
    for (let k = 0; k < 300; k++) {
      const sol = [p0]; let ok = true;
      for (let i = 1; i < n && ok; i++) {
        const prev = sol[i - 1], C = P.filter(e => !sol.some(x => num(x) === num(e)) && lien(prev, e) && (i < n - 1 || lien(e, p0)));
        if (C.length) sol.push(un(C, R)); else ok = false;
      }
      if (ok) return sol;
    }
    return null;
  }
  function chaine(defi, n) {
    const s = lire(); n = defi ? CH_N : n || s.stats.chT || 4;
    const R = defi ? rngDe(jourLocal() + '|chaine') : Math.random;
    let p0 = defi ? duJour('chaine') : un(P.filter(sortants)), sol = solution(p0, n, R);
    for (let k = 0; !sol && k < 50; k++) { p0 = un(P.filter(sortants), R); sol = solution(p0, n, R); }   // (jamais vu : au cas où ce Pokémon n'aurait pas de boucle)
    const res = melange([...sol.slice(1), ...unique(melange(P, R)).filter(e => !sol.some(x => num(x) === num(e))).slice(0, n + 3)], R);
    const slots = [p0, ...Array(n - 1).fill(null)], d = s.defis.chaine || {};
    let fini = false;
    if (defi && s.boosts.chaine && d.sol) d.sol.forEach((id, i) => { slots[i] = P.find(e => e.id === id) || slots[i]; });
    const opts = defi ? '' : '<div class="jxOpt"><span>Taille de la boucle :</span>' + [3, 4, 5, 6].map(k => '<button data-n="' + k + '"' + (k === n ? ' class="on"' : '') + '>' + k + '</button>').join('') + '<span class="jxEcart"></span><button id="chRe">Nouvelle chaîne</button></div>';
    ecran('🔗 Chaîne de purification · ' + (defi ? 'défi du jour' : 'partie libre'), opts + '<p class="jxAide">Place les Pokémon de la réserve autour du cercle. Chacun doit avoir un type <b>super efficace</b> contre un des types du suivant, dans le sens des flèches, et le dernier contre le premier pour fermer la boucle. Le premier (violet) est imposé. Clique sur un Pokémon placé pour le retirer.</p>' +
      '<div id="chFin" aria-live="polite"></div><div class="chZone"><div class="chGauche"><div class="chAnneau" id="chAnneau"></div><ol class="chLiens" id="chLiens"></ol></div><div class="chDroite"><div class="chRes" id="chRes"></div></div></div>');
    document.querySelectorAll('#jxCorps [data-n]').forEach(b => b.onclick = () => { maj(s => { s.stats.chT = +b.dataset.n; }); chaine(false, +b.dataset.n); });
    const re = $j('chRe'); if (re) re.onclick = () => chaine(false, n);
    const COUL = { ok: '#57c968', ko: '#e05a6a', vide: 'rgba(255,255,255,.35)' };
    function dessiner() {
      const liens = slots.map((a, i) => { const b = slots[(i + 1) % n]; if (!a || !b) return { k: 'vide' }; const l = lien(a, b); return l ? { k: 'ok', l } : { k: 'ko' }; });
      const nb = liens.filter(x => x.k === 'ok').length, r = 37, pas = 360 / n, gap = n >= 5 ? 19 : 23, pt = a => [50 + r * Math.cos(a * Math.PI / 180), 50 + r * Math.sin(a * Math.PI / 180)];
      let h = '<svg viewBox="0 0 100 100" aria-hidden="true"><defs>' + Object.keys(COUL).map(k => '<marker id="chm' + k + '" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0L10 5L0 10z" fill="' + COUL[k] + '"/></marker>').join('') + '</defs>';
      liens.forEach((x, i) => { const [x1, y1] = pt(-90 + i * pas + gap), [x2, y2] = pt(-90 + (i + 1) * pas - gap); h += '<path d="M' + x1.toFixed(2) + ' ' + y1.toFixed(2) + 'A' + r + ' ' + r + ' 0 0 1 ' + x2.toFixed(2) + ' ' + y2.toFixed(2) + '" fill="none" stroke="' + COUL[x.k] + '" stroke-width="1.6" stroke-linecap="round"' + (x.k === 'vide' ? ' stroke-dasharray="2 2.5"' : '') + ' marker-end="url(#chm' + x.k + ')"/>'; });
      h += '</svg><div class="chCentre' + (nb === n ? ' pur' : '') + '">' + (nb === n ? '<b>✨</b>Purifié !' : '<b>' + nb + ' / ' + n + '</b>liens') + '</div>';
      slots.forEach((e, i) => { const [x, y] = pt(-90 + i * pas); h += '<button class="chSlot' + (e ? ' plein' : '') + (i ? '' : ' fixe') + '" data-s="' + i + '" style="left:' + x + '%;top:' + y + '%;--s:' + (n >= 5 ? 21 : 25) + '%" aria-label="' + (e ? esc(nom(e)) + (i ? ', retirer' : ', imposé') : 'Place ' + (i + 1) + ', vide') + '">' + (e ? '<img src="' + img(e) + '" alt=""><small>' + esc(nom(e)) + '</small>' : '<span class="chVide">' + (i + 1) + '</span>') + '</button>'; });
      $j('chAnneau').innerHTML = h;
      $j('chLiens').innerHTML = liens.map((x, i) => { const a = slots[i], b = slots[(i + 1) % n]; return '<li class="' + x.k + '">' + (a ? esc(nom(a)) : (i + 1)) + ' → ' + (b ? esc(nom(b)) : ((i + 1) % n + 1)) + ' : ' + (x.k === 'ok' ? pastille(x.l[0]) + ' super efficace sur ' + pastille(x.l[1]) : x.k === 'ko' ? '✘ aucun type super efficace' : '…') + '</li>'; }).join('');
      $j('chRes').innerHTML = res.map((e, k) => '<button class="chCarte' + (slots.includes(e) ? ' pris' : '') + '" data-k="' + k + '"' + (slots.includes(e) || fini ? ' disabled' : '') + '><img src="' + img(e) + '" alt=""><small>' + esc(nom(e)) + '</small><span class="chTypes">' + types(e).map(pastille).join('') + '</span></button>').join('');
      if (nb === n && !fini) {
        fini = true; document.querySelectorAll('#chRes button').forEach(b => b.disabled = true);
        if (defi) { const neuf = !lire().boosts.chaine; majDefi(s => { s.defis.chaine = { sol: slots.map(e => e.id) }; }); if (neuf) gagner('chaine', p0); }
        else maj(s => { s.stats.chaines = (s.stats.chaines || 0) + 1; });
        $j('chFin').innerHTML = resultat(p0, true, 'Boucle fermée, ' + esc(nom(p0)) + ' est purifié !', defi ? gain(p0) : 'Chaînes réussies en partie libre : ' + lire().stats.chaines + '.', defi ? '<button class="pri" id="chLibre">Partie libre</button>' : '<button class="pri" id="chRe2">Nouvelle chaîne</button>');
        const b = $j('chLibre') || $j('chRe2'); b.onclick = () => chaine(false, defi ? undefined : n);
      }
    }
    $j('chAnneau').onclick = ev => { const b = ev.target.closest('[data-s]'); if (!b || fini || b.dataset.s === '0') return; slots[+b.dataset.s] = null; dessiner(); };
    $j('chRes').onclick = ev => { const b = ev.target.closest('[data-k]'); if (!b || fini) return; const i = slots.indexOf(null); if (i < 0) return; slots[i] = res[+b.dataset.k]; dessiner(); };
    dessiner();
  }
})();
