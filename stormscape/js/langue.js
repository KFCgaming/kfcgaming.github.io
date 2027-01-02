// Langue : anglais par défaut, français si le navigateur est en français. Le choix manuel est retenu.
// Les textes sont écrits en français dans le code ; ce dictionnaire donne l'anglais.
(function () {
  'use strict';
  const O = (window.Orage = window.Orage || {});
  const EN = {
    // accueil et navigation
    'La météo réelle de n\'importe quel endroit du monde, à voir, à écouter et à traverser en voiture.': 'The real weather of any place on Earth, to watch, listen to and drive through.',
    'Mets un casque si tu en as un. Les éclairs produisent des flashs : tu peux les adoucir dans Affichage.': 'Headphones recommended. Lightning causes flashes: you can soften them under Display.',
    'Entrer': 'Enter', 'Crédits': 'Credits', 'Fermer': 'Close', 'Point de vue': 'Viewpoint', 'Réglages': 'Settings',
    'Rue': 'Street', 'Voiture': 'Car', 'Tente': 'Tent', 'Fenêtre': 'Window', 'Survol': 'Flyover',
    'Lieu': 'Place', 'Météo': 'Weather', 'Heure': 'Time', 'Son': 'Sound', 'Affichage': 'Display',
    'Vue 3D du lieu. Glisser pour regarder autour de soi.': '3D view of the place. Drag to look around.',
    // lieu
    'Ville': 'City', 'Chercher une ville': 'Search for a city', 'Chercher': 'Search', 'Ma position': 'My location', 'Trouver un orage': 'Find a storm', 'Carte météo': 'Weather map',
    'Aller quelque part': 'Go somewhere', 'Lieux conseillés': 'Suggested places', 'Derniers lieux': 'Recent places',
    // météo
    'Source': 'Source', 'Réelle': 'Live', 'Scénario': 'Scenario', 'Libre': 'Custom', 'Échéance': 'Forecast', 'maintenant': 'now', 'dans {n} h': 'in {n} h', 'Vitesse': 'Speed',
    'La météo mesurée et prévue pour ce lieu.': 'Measured and forecast weather for this place.', 'Un épisode complet, du début à la fin.': 'A complete episode, from start to finish.', 'Choisis une ambiance, puis ajuste.': 'Pick a mood, then fine-tune it.',
    'Réglages fins': 'Fine-tuning', 'Déclencher un éclair': 'Trigger lightning', 'Orage': 'Storm', 'Tornade': 'Tornado', 'Ouragan': 'Hurricane', 'Blizzard': 'Blizzard',
    'Pluie': 'Rain', 'Vent': 'Wind', 'Rafales': 'Gusts', 'Direction': 'Direction', 'Nuages': 'Clouds', 'Visibilité': 'Visibility', 'Neige': 'Snow', 'Grêle': 'Hail', 'Température': 'Temperature',
    'Orage de nuit': 'Night storm', 'Orage violent': 'Severe storm', 'Averse de grêle': 'Hailstorm', 'Œil du cyclone': 'Eye of the cyclone', 'Arc-en-ciel': 'Rainbow', 'Orage sec': 'Dry storm', 'Grosse averse': 'Heavy shower', 'Pluie douce': 'Gentle rain', 'Brouillard': 'Fog', 'Ciel dégagé': 'Clear sky',
    'Nuages du satellite': 'Satellite clouds', 'Place les nuages d\'après l\'image satellite du moment.': 'Places the clouds from the current satellite image.',
    'Sources utilisées': 'Sources in use',
    // heure
    'Auto': 'Auto', 'Jour': 'Day', 'Nuit': 'Night', 'Choisir': 'Choose', 'Heure solaire': 'Solar time', 'L\'heure réelle du lieu.': 'The real time at this place.',
    // son
    'Volume': 'Volume', 'Tonnerre': 'Thunder', 'Ambiance sonore': 'Soundscape', 'Enregistrée': 'Recorded', 'Synthèse d\'origine': 'Original synthesis', 'Ma pluie (fichier audio)': 'My own rain (audio file)', 'aucun': 'none', 'actif': 'active', 'Revenir à la pluie du simulateur': 'Back to the built-in rain',
    'Arrêt automatique': 'Sleep timer', 'Jamais': 'Never', 'Sirènes automatiques': 'Automatic sirens', 'Faire sonner la sirène': 'Sound the siren', 'Arrêter la sirène': 'Stop the siren', 'Sirènes et minuterie': 'Sirens and timer',
    // affichage
    'Qualité': 'Quality', 'Légère': 'Low', 'Normale': 'Medium', 'Haute': 'High', 'Ultra': 'Ultra', 'Bâtiments': 'Buildings', 'Lumières artificielles': 'Artificial lights', 'Essuie-glaces': 'Wipers', 'Lumière intérieure': 'Interior light', 'Phares': 'Headlights', 'Adoucir les flashs': 'Soften flashes',
    'Photo': 'Photo', 'Plein écran': 'Full screen', 'Casque VR': 'VR headset', 'Quitter la VR': 'Exit VR', 'Langue': 'Language', 'Commandes': 'Controls', 'Installer l\'application': 'Install the app', 'Masquer l\'interface': 'Hide the interface', 'Afficher l\'interface': 'Show the interface',
    'Clavier': 'Keyboard', 'Tactile': 'Touch', 'Manette': 'Gamepad',
    'Glisser pour regarder. ZQSD ou flèches pour marcher et conduire, Maj pour accélérer, Espace pour freiner. En survol, A et E pour descendre et monter. L allume les phares, H masque l\'interface.': 'Drag to look. WASD or arrows to walk and drive, Shift to speed up, Space to brake. In flyover, Q and E go down and up. L toggles headlights, H hides the interface.',
    'Glisser pour regarder, le rond à gauche pour avancer. En voiture : flèches à gauche, pédales à droite.': 'Drag to look, use the circle on the left to move. In the car: arrows on the left, pedals on the right.',
    'Stick gauche pour avancer, stick droit pour regarder. Gâchettes : accélérer et freiner. LB et RB changent de vue, A déclenche un éclair, X les essuie-glaces, Y les phares, Start ouvre les réglages.': 'Left stick to move, right stick to look. Triggers: accelerate and brake. LB and RB change the view, A triggers lightning, X wipers, Y headlights, Start opens the settings.',
    'Dans un casque : stick gauche pour avancer, stick droit pour tourner, gâchette pour un éclair, A ou X pour changer de vue.': 'In a headset: left stick to move, right stick to turn, trigger for lightning, A or X to change the view.',
    // états
    'Relief et images satellite…': 'Terrain and satellite imagery…', 'Bâtiments et arbres (OpenStreetMap)…': 'Buildings and trees (OpenStreetMap)…', 'Chargement incomplet : {e}': 'Loading incomplete: {e}',
    'relief inventé': 'made-up terrain', 'pas d\'image satellite': 'no satellite imagery', 'bâtiments indisponibles': 'buildings unavailable', 'Données manquantes : {l}.': 'Missing data: {l}.', 'La suite de la route charge…': 'Loading the road ahead…', 'Impossible de charger la suite de la route.': 'Could not load the road ahead.',
    'Éclair au sol': 'Ground strike', 'Éclair entre nuages': 'Cloud-to-cloud lightning', 'Éclair rampant sous les nuages': 'Lightning crawling under the clouds', 'Éclair dans le nuage': 'Lightning inside the cloud',
    '{n} à {d} km, tonnerre {s} s après': '{n}, {d} km away, thunder {s} s later', ' (détecté par satellite)': ' (satellite-detected)', ' (placé d\'après le radar)': ' (placed from radar)', 'Éclair lointain à {d} km, inaudible': 'Distant lightning {d} km away, inaudible',
    'pluie': 'rain', 'neige': 'snow', 'vent': 'wind', 'rafales': 'gusts',
    'Foudre en direct : activité à {d} km': 'Live lightning: activity {d} km away', 'Foudre en direct : rien à moins de 90 km': 'Live lightning: nothing within 90 km', 'Foudre placée sur les vraies cellules orageuses, la plus proche à {d} km': 'Lightning placed on real storm cells, nearest {d} km away', 'Aucune cellule orageuse à moins de 90 km': 'No storm cell within 90 km', 'Foudre simulée': 'Simulated lightning',
    'Tornade à {d} m': 'Tornado {d} m away', 'Sirène : {n}, à {d} km': 'Siren: {n}, {d} km away', 'caserne de pompiers': 'fire station', 'sirène': 'siren', 'Alerte tornade officielle en cours ici': 'Official tornado warning in effect here', 'Cyclone {n} à {d} km': 'Cyclone {n} {d} km away',
    'Son arrêté par la minuterie. Touche le volume pour le relancer.': 'Sound stopped by the timer. Move the volume to restart it.', 'Son indisponible : {e}': 'Sound unavailable: {e}', 'Fichier audio inutilisable : {e}': 'Unusable audio file: {e}', 'Plein écran refusé par le navigateur.': 'Full screen refused by the browser.',
    'Aucune ville trouvée pour « {q} ».': 'No city found for “{q}”.', 'Recherche impossible : {e}': 'Search failed: {e}', 'Recherche d\'un orage en cours…': 'Looking for an ongoing storm…', 'Ni orage ni pluie dans les villes suivies.': 'No storm or rain in the tracked cities.', 'Orage en cours à {n}.': 'Storm in progress in {n}.', 'Pas d\'orage dans les villes suivies. La plus forte pluie est à {n}.': 'No storm in the tracked cities. The heaviest rain is in {n}.',
    'La carte n\'a pas pu se charger.': 'The map could not load.', 'Position indisponible dans ce navigateur.': 'Location unavailable in this browser.', 'Position refusée ou indisponible.': 'Location refused or unavailable.',
    'Recherche des casernes en cours, réessaie dans quelques secondes.': 'Still looking for fire stations, try again in a few seconds.', 'Ni caserne ni sirène connue à moins de 5 km.': 'No known fire station or siren within 5 km.',
    'Le simulateur n\'a pas pu démarrer : {e}. Il a besoin de WebGL 2 et de l\'accélération matérielle du navigateur.': 'The simulator could not start: {e}. It needs WebGL 2 and hardware acceleration.',
    'La VR n\'a pas pu démarrer : {e}': 'VR could not start: {e}', 'il faut au moins 8 secondes': 'it must last at least 8 seconds', 'Manette détectée.': 'Gamepad detected.',
    'Réglage manuel': 'Custom settings', 'Chargement de la météo…': 'Loading the weather…', 'Conditions variables': 'Variable conditions', 'Vents d\'ouragan': 'Hurricane-force winds', 'Météo réelle indisponible ({e})': 'Live weather unavailable ({e})',
    // codes météo
    'Peu nuageux': 'Mostly clear', 'Partiellement nuageux': 'Partly cloudy', 'Couvert': 'Overcast', 'Brouillard givrant': 'Freezing fog', 'Bruine légère': 'Light drizzle', 'Bruine': 'Drizzle', 'Bruine dense': 'Dense drizzle', 'Bruine verglaçante': 'Freezing drizzle', 'Pluie faible': 'Light rain', 'Forte pluie': 'Heavy rain', 'Pluie verglaçante': 'Freezing rain', 'Neige faible': 'Light snow', 'Forte neige': 'Heavy snow', 'Neige en grains': 'Snow grains', 'Averses faibles': 'Light showers', 'Averses': 'Showers', 'Violentes averses': 'Violent showers', 'Averses de neige': 'Snow showers', 'Fortes averses de neige': 'Heavy snow showers', 'Orage avec grêle': 'Thunderstorm with hail', 'Orage, forte grêle': 'Thunderstorm, heavy hail',
    // scénarios
    'Éclaircie': 'Sunny spell', 'Les nuages gonflent': 'Clouds are building', 'Air lourd': 'Heavy air', 'Front de rafales': 'Gust front', 'Pluie continue': 'Steady rain', 'Soleil sous la pluie': 'Sun through the rain', 'L\'orage s\'éloigne': 'The storm moves away', 'Supercellule': 'Supercell', 'Grêle, ciel vert': 'Hail, green sky', 'Dissipation': 'Dissipating', 'Premières bandes de pluie': 'First rain bands', 'L\'ouragan approche': 'The hurricane is closing in', 'Mur de l\'œil': 'Eyewall', 'Mur de l\'œil, vent inversé': 'Eyewall, reversed wind', 'Dernières bandes': 'Last rain bands', 'Premiers flocons': 'First flakes', 'La neige se renforce': 'Snow intensifies', 'Accalmie': 'Lull',
    // carte
    'Pluie (radar)': 'Rain (radar)', 'Foudre': 'Lightning', 'Europe, Afrique': 'Europe, Africa', 'Nuages (satellite)': 'Clouds (satellite)', 'Température et vent': 'Temperature and wind', 'Pluie faible ': 'Light rain ', 'forte': 'heavy', 'Lecture': 'Play', 'Pause': 'Pause', 'Chargement…': 'Loading…', 'Zoomer': 'Zoom in', 'Dézoomer': 'Zoom out', 'Fond Esri': 'Esri basemap', 'Radar indisponible': 'Radar unavailable', 'Heure du radar': 'Radar time', 'Point choisi sur la carte': 'Point picked on the map', 'Recherche du lieu…': 'Finding the place…', 'Aller ici en 3D': 'Go here in 3D', 'Météo indisponible pour ce point.': 'Weather unavailable for this point.', 'Aucune ville trouvée.': 'No city found.', 'Recherche impossible.': 'Search failed.',
    '{c}, {t} °C. Pluie {p} mm/h, vent {v} km/h, rafales {r} km/h.': '{c}, {t} °C. Rain {p} mm/h, wind {v} km/h, gusts {r} km/h.',
    // conduite
    'Accélérer': 'Accelerate', 'Freiner': 'Brake', 'Gauche': 'Left', 'Droite': 'Right', 'Avancer': 'Move', 'Navigation': 'Navigation',
    // crédits
    'Conception et idée': 'Concept and idea', 'Programmation, rendu et son': 'Programming, rendering and sound', 'Données': 'Data', 'Modèles et textures': 'Models and textures', 'Enregistrements': 'Recordings', 'Bibliothèques': 'Libraries', 'Détail des licences': 'Licence details',
    'Le propriétaire du projet': 'The project owner', 'sous la direction du propriétaire du projet': 'directed by the project owner', 'Météo et prévisions': 'Weather and forecasts', 'Nuages vus de l\'espace': 'Clouds seen from space', 'Rues, bâtiments, tunnels, eau': 'Streets, buildings, tunnels, water', 'Images aériennes': 'Aerial imagery', 'Relief': 'Terrain', 'Radar de pluie': 'Rain radar', 'Cyclones et alertes': 'Cyclones and alerts', 'Modèles 3D et textures': '3D models and textures', 'Tonnerres': 'Thunder', 'Pluie, vent, vagues': 'Rain, wind, waves', 'Affichage 3D': '3D display', 'Carte': 'Map'
  };

  let langue = 'en';
  try { langue = localStorage.getItem('stormscape.langue') || (/^fr\b/i.test(navigator.language || '') ? 'fr' : 'en'); } catch (e) { langue = /^fr\b/i.test(navigator.language || '') ? 'fr' : 'en'; }

  const t = (fr, v) => {
    let s = langue === 'fr' ? fr : EN[fr] === undefined ? fr : EN[fr];
    if (v) for (const k in v) s = s.replaceAll('{' + k + '}', v[k]);
    return s;
  };
  // Textes posés dans la page : data-t garde l'original français, pour changer de langue sans recharger
  const poser = (racine) => {
    for (const e of (racine || document).querySelectorAll('[data-t]')) { if (!e.dataset.t) e.dataset.t = e.textContent.trim(); e.textContent = t(e.dataset.t); }
    for (const a of ['aria-label', 'placeholder', 'title']) for (const e of (racine || document).querySelectorAll(`[data-t-${a}]`)) e.setAttribute(a, t(e.getAttribute('data-t-' + a)));
  };
  const abonnes = [];
  O.t = t;
  O.langue = {
    get code() { return langue; },
    get region() { return langue === 'fr' ? 'fr-FR' : 'en-GB'; },
    nombre: (x, d) => { const s = (+x).toFixed(d || 0); return langue === 'fr' ? s.replace('.', ',') : s; },
    choisir(l) { langue = l === 'fr' ? 'fr' : 'en'; try { localStorage.setItem('stormscape.langue', langue); } catch (e) { /* stockage bloqué */ } document.documentElement.lang = langue; poser(); abonnes.forEach((f) => f()); },
    surChangement: (f) => abonnes.push(f), poser, EN
  };
  document.documentElement.lang = langue;
})();
