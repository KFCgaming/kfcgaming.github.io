// Les trois modes de météo : réelle (Open-Meteo), dynamique (scénario crédible), manuelle.
(function () {
  'use strict';
  const O = window.Orage;
  const { clamp, lerp, smooth, bruit2, chargerJSON } = O.util;

  const CHAMPS = ['pluie', 'neige', 'grele', 'vent', 'rafales', 'dir', 'nuages', 'visibilite', 'orage', 'temp', 'humidite', 'tornade', 'oeil', 'nuagesHauts', 'cape'];

  const BASE = {
    pluie: 0,  // mm/h
    neige: 0,         // cm/h
    grele: 0,  // 0 à 1
    vent: 8,          // km/h
    rafales: 14,      // km/h
    dir: 240,         // degrés, direction d'où vient le vent
    nuages: 20,       // %
    visibilite: 24000, // m
    orage: 0,         // 0 à 1
    temp: 16,
    humidite: 60,
    tornade: 0,       // 0 à 1
    oeil: 0,   // 1 = dans l'œil du cyclone
    nuagesHauts: 20, // %
    cape: 0          // énergie disponible pour l'orage (J/kg)
  };

  const AMBIANCES = {
    nuitOrage: { nom: 'Orage de nuit', nuit: true, v: { pluie: 18, vent: 28, rafales: 58, nuages: 100, visibilite: 9000, orage: 0.75, temp: 19, humidite: 93 } },
    violent: { nom: 'Orage violent', v: { pluie: 55, grele: 0.35, vent: 48, rafales: 98, nuages: 100, visibilite: 3500, orage: 1, temp: 17, humidite: 97 } },
    grele: { nom: 'Averse de grêle', v: { pluie: 9, grele: 0.9, vent: 20, rafales: 45, nuages: 98, visibilite: 7000, orage: 0.45, temp: 9, humidite: 92 } },
    tornade: { nom: 'Tornade', v: { pluie: 3, grele: 0.08, vent: 35, rafales: 80, nuages: 96, visibilite: 14000, orage: 0.6, temp: 22, humidite: 85, tornade: 0.7 } },
    ouragan: { nom: 'Ouragan', v: { pluie: 70, vent: 150, rafales: 215, nuages: 100, visibilite: 900, orage: 0.15, temp: 26, humidite: 98 } },
    oeil: { nom: 'Œil du cyclone', v: { pluie: 0, vent: 12, rafales: 22, nuages: 82, visibilite: 22000, temp: 28, humidite: 85, oeil: 1 } },
    blizzard: { nom: 'Blizzard', v: { neige: 6, vent: 68, rafales: 112, nuages: 100, visibilite: 110, temp: -11, humidite: 90 } },
    arc: { nom: 'Arc-en-ciel', arc: true, v: { pluie: 2.5, vent: 10, rafales: 20, nuages: 48, visibilite: 24000, temp: 16, humidite: 82 } },
    sec: { nom: 'Orage sec', v: { pluie: 0.2, vent: 22, rafales: 46, nuages: 88, visibilite: 24000, orage: 0.7, temp: 29, humidite: 42 } },
    averse: { nom: 'Grosse averse', v: { pluie: 32, vent: 18, rafales: 38, nuages: 96, visibilite: 5000, temp: 14, humidite: 95 } },
    douce: { nom: 'Pluie douce', v: { pluie: 2.2, vent: 7, rafales: 13, nuages: 94, visibilite: 12000, temp: 12, humidite: 90 } },
    brouillard: { nom: 'Brouillard', v: { pluie: 0, vent: 3, rafales: 5, nuages: 80, visibilite: 220, temp: 7, humidite: 99 } },
    neige: { nom: 'Neige', v: { neige: 2.5, vent: 12, rafales: 22, nuages: 100, visibilite: 2800, temp: -2, humidite: 92 } },
    clair: { nom: 'Ciel dégagé', v: { vent: 9, rafales: 16, nuages: 12, visibilite: 40000, temp: 21, humidite: 48 } }
  };

  const LIBELLES = {
    0: 'Ciel dégagé', 1: 'Peu nuageux', 2: 'Partiellement nuageux', 3: 'Couvert',
    45: 'Brouillard', 48: 'Brouillard givrant', 51: 'Bruine légère', 53: 'Bruine', 55: 'Bruine dense',
    56: 'Bruine verglaçante', 57: 'Bruine verglaçante', 61: 'Pluie faible', 63: 'Pluie', 65: 'Forte pluie',
    66: 'Pluie verglaçante', 67: 'Pluie verglaçante', 71: 'Neige faible', 73: 'Neige', 75: 'Forte neige',
    77: 'Neige en grains', 80: 'Averses faibles', 81: 'Averses', 82: 'Violentes averses',
    85: 'Averses de neige', 86: 'Fortes averses de neige', 95: 'Orage', 96: 'Orage avec grêle', 99: 'Orage, forte grêle'
  };

  const ORAGE_CODE = { 95: 0.6, 96: 0.8, 99: 1 };
  const VARS = 'temperature_2m,relative_humidity_2m,rain,showers,snowfall,weather_code,cloud_cover,visibility,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover_low,cloud_cover_mid,cloud_cover_high,cape';
  const MODELES = ['ecmwf_ifs025', 'gfs_seamless', 'icon_seamless', 'jma_seamless', 'cma_grapes_global', 'kma_seamless', 'gem_seamless'];
  const mediane = (l) => { const t = l.filter((x) => x !== null && x !== undefined && Number.isFinite(x)).sort((a, b) => a - b); return t.length ? (t[(t.length - 1) >> 1] + t[t.length >> 1]) / 2 : null; };

  function convertir(src, i, heures) {
    const v = (k, d) => {
      const x = i === null ? src[k] : src[k] && src[k][i];
      return x === null || x === undefined ? d : x;
    };
    const code = v('weather_code', 0);
    const vent = v('wind_speed_10m', 5);
    return {
      pluie: (v('rain', 0) + v('showers', 0)) / heures,
      neige: v('snowfall', 0) / heures,
      grele: code === 99 ? 0.8 : code === 96 ? 0.4 : 0,
      vent,
      rafales: Math.max(vent, v('wind_gusts_10m', vent * 1.5)),
      dir: v('wind_direction_10m', 240),
      nuages: v('cloud_cover', 30),
      visibilite: clamp(v('visibility', code === 45 || code === 48 ? 400 : 20000), 60, 60000),
      orage: ORAGE_CODE[code] || 0,
      temp: v('temperature_2m', 15),
      humidite: v('relative_humidity_2m', 60),
      nuagesHauts: v('cloud_cover_high', 20),
      // un cirrus mince ne couvre pas le ciel comme un nuage bas
      nuagesBas: v('cloud_cover_low', null) === null ? null : Math.max(v('cloud_cover_low', 0), v('cloud_cover_mid', 0) * 0.9),
      cape: v('cape', 0),
      code
    };
  }

  // Accord entre les grands centres de prévision : la médiane écarte le modèle qui se trompe seul
  async function consensus(lat, lon) {
    const V = ['temperature_2m', 'cloud_cover', 'precipitation', 'wind_speed_10m', 'wind_gusts_10m'];
    const j = await chargerJSON(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&hourly=${V.join(',')}&models=${MODELES.join(',')}&forecast_days=3&timezone=auto&timeformat=unixtime`);
    const h = j.hourly, n = new Set();
    const lignes = h.time.map((t, i) => { const r = { t }; for (const v of V) r[v] = mediane(MODELES.map((m) => { const x = h[v + '_' + m] && h[v + '_' + m][i]; if (x !== null && x !== undefined) n.add(m); return x; })); return r; });
    return { lignes, nombre: n.size };
  }

  // Institut norvégien : prévision mondiale indépendante, utilisée si la première source ne répond pas
  async function secours(lat, lon) {
    const j = await chargerJSON(`https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}`);
    const conv = (x) => {
      const d = x.data.instant.details, s = x.data.next_1_hours || x.data.next_6_hours || {}, h = x.data.next_1_hours ? 1 : 6, p = ((s.details && s.details.precipitation_amount) || 0) / h, c = (s.summary && s.summary.symbol_code) || '', froid = d.air_temperature < 1 || /snow/.test(c), v = d.wind_speed * 3.6, n = d.cloud_area_fraction || 0;
      const code = /thunder/.test(c) ? 95 : p > 0.1 ? (froid ? (p > 2 ? 75 : 73) : p > 4 ? 65 : p > 1 ? 63 : 61) : d.fog_area_fraction > 50 ? 45 : n > 85 ? 3 : n > 45 ? 2 : n > 15 ? 1 : 0;
      return { pluie: froid ? 0 : p, neige: froid ? p : 0, grele: 0, vent: v, rafales: (d.wind_speed_of_gust || d.wind_speed * 1.5) * 3.6, dir: d.wind_from_direction || 240, nuages: n, nuagesHauts: d.cloud_area_fraction_high || 0, nuagesBas: Math.max(d.cloud_area_fraction_low || 0, (d.cloud_area_fraction_medium || 0) * 0.9), visibilite: d.fog_area_fraction > 50 ? 500 : 22000, orage: ORAGE_CODE[code] || 0, temp: d.air_temperature, humidite: d.relative_humidity || 60, cape: 0, code };
    };
    const l = j.properties.timeseries.map((x) => ({ t: Date.parse(x.time) / 1000, etat: conv(x) }));
    return { actuel: l[0].etat, releve: l[0].t, heures: l.slice(0, 60), sources: ['MET Norway'] };
  }

  const cacheReel = {
    async charger(lat, lon) {
      const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat.toFixed(4) + '&longitude=' + lon.toFixed(4) +
        '&current=' + VARS + '&hourly=' + VARS + '&forecast_days=3&timezone=auto&timeformat=unixtime';
      let j, accord = null;
      try { [j, accord] = await Promise.all([chargerJSON(url), consensus(lat, lon).catch(() => null)]); } catch (e) { return secours(lat, lon); }
      const r = { actuel: convertir(j.current, null, (j.current.interval || 900) / 3600), releve: j.current.time, heures: j.hourly.time.map((t, i) => ({ t, etat: convertir(j.hourly, i, 1) })), sources: ['Open-Meteo'] };
      if (accord && accord.nombre > 1) {
        r.sources[0] = `Open-Meteo (${accord.nombre} modèles)`; r.nombreModeles = accord.nombre;
 const meler = (e, l, k) => { if (!l) return; const f = (c, v) => { if (v !== null) e[c] = lerp(e[c], v, k); }; f('temp', l.temperature_2m); f('vent', l.wind_speed_10m); f('rafales', l.wind_gusts_10m); if (e.nuagesBas === null) f('nuages', l.cloud_cover); e.rafales = Math.max(e.rafales, e.vent); };
 // maintenant : la mesure la plus fine domine ; plus tard : l'accord des modèles compte autant
 meler(r.actuel, accord.lignes.find((l) => l.t >= j.current.time - 1800), 0.3);
        r.heures.forEach((h, i) => meler(h.etat, accord.lignes[i], 0.5));
      }
      return r;
    }
  };

  async function chercherVille(nom) {
    const j = await chargerJSON('https://geocoding-api.open-meteo.com/v1/search?count=6&language=' + O.langue.code + '&name=' + encodeURIComponent(nom));
    return (j.results || []).map((r) => ({
      nom: r.name,
      detail: [r.admin1, r.country].filter(Boolean).join(', '),
      lat: r.latitude,
      lon: r.longitude
    }));
  }

  const VILLES = [
    ['Marseille', 43.3, 5.37], ['Paris', 48.86, 2.35], ['Lyon', 45.76, 4.84], ['Toulouse', 43.6, 1.44], ['Nice', 43.7, 7.27],
    ['Bordeaux', 44.84, -0.58], ['Ajaccio', 41.92, 8.74], ['Barcelone', 41.39, 2.17], ['Rome', 41.9, 12.5], ['Milan', 45.46, 9.19],
    ['Naples', 40.85, 14.27], ['Athènes', 37.98, 23.73], ['Istanbul', 41.01, 28.98], ['Vienne', 48.21, 16.37], ['Berlin', 52.52, 13.4],
    ['Lagos', 6.52, 3.38], ['Abidjan', 5.35, -4.0], ['Accra', 5.6, -0.19], ['Douala', 4.05, 9.7], ['Libreville', 0.39, 9.45],
    ['Kinshasa', -4.32, 15.31], ['Kisangani', 0.52, 25.2], ['Goma', -1.68, 29.22], ['Kampala', 0.35, 32.58], ['Nairobi', -1.29, 36.82],
    ['Lusaka', -15.39, 28.32], ['Harare', -17.83, 31.05], ['Johannesburg', -26.2, 28.05], ['Antananarivo', -18.88, 47.51], ['Saint-Denis', -20.88, 55.45],
    ['Mumbai', 19.08, 72.88], ['Calcutta', 22.57, 88.36], ['Dacca', 23.81, 90.41], ['Colombo', 6.93, 79.85], ['Bangkok', 13.76, 100.5],
    ['Hô Chi Minh-Ville', 10.82, 106.63], ['Kuala Lumpur', 3.14, 101.69], ['Singapour', 1.35, 103.82], ['Jakarta', -6.21, 106.85], ['Bogor', -6.6, 106.8],
    ['Manille', 14.6, 120.98], ['Hong Kong', 22.32, 114.17], ['Tokyo', 35.68, 139.69], ['Darwin', -12.46, 130.84], ['Brisbane', -27.47, 153.03],
    ['Sydney', -33.87, 151.21], ['Port Moresby', -9.44, 147.18], ['Miami', 25.76, -80.19], ['Orlando', 28.54, -81.38], ['Houston', 29.76, -95.37],
    ['La Nouvelle-Orléans', 29.95, -90.07], ['Oklahoma City', 35.47, -97.52], ['Mexico', 19.43, -99.13], ['Panama', 8.98, -79.52], ['Bogota', 4.71, -74.07],
    ['Maracaibo', 10.65, -71.64], ['Manaus', -3.12, -60.02], ['Belém', -1.46, -48.5], ['São Paulo', -23.55, -46.63], ['Buenos Aires', -34.6, -58.38],
    ['Asuncion', -25.26, -57.58], ['Santa Cruz', -17.78, -63.18], ['Cayenne', 4.92, -52.31], ['Fort-de-France', 14.6, -61.07]
  ];

  async function trouverOrage() {
    const j = await chargerJSON('https://api.open-meteo.com/v1/forecast?latitude=' + VILLES.map((v) => v[1]).join(',') +
      '&longitude=' + VILLES.map((v) => v[2]).join(',') + '&current=weather_code,rain,showers,wind_gusts_10m');
    const liste = (Array.isArray(j) ? j : [j])
      .map((r, i) => ({
        nom: VILLES[i][0], detail: LIBELLES[r.current.weather_code] || '', lat: VILLES[i][1], lon: VILLES[i][2],
        orage: ORAGE_CODE[r.current.weather_code] || 0,
 score: (ORAGE_CODE[r.current.weather_code] || 0) * 100 + (r.current.rain || 0) + (r.current.showers || 0)
      }))
      .sort((a, b) => b.score - a.score);
    return liste[0].score > 0 ? liste[0] : null;
  }

  // Scénario dynamique : chaque étape a une durée (minutes) et un état visé
  const SCENARIO = [
    { nom: 'Éclaircie', d: 5, v: { nuages: 25, vent: 8, rafales: 14, visibilite: 30000, temp: 25, humidite: 55 } },
    { nom: 'Les nuages gonflent', d: 5, v: { nuages: 62, vent: 11, rafales: 20, visibilite: 24000, temp: 27, humidite: 66 } },
    { nom: 'Air lourd', d: 4, v: { nuages: 90, vent: 4, rafales: 8, visibilite: 15000, orage: 0.12, temp: 28, humidite: 80 } },
    { nom: 'Front de rafales', d: 1.6, v: { nuages: 98, vent: 38, rafales: 78, visibilite: 12000, orage: 0.4, pluie: 1.5, temp: 21, humidite: 84 } },
    { nom: 'Orage', d: 7, v: { nuages: 100, vent: 30, rafales: 70, visibilite: 4500, orage: 0.95, pluie: 42, grele: 0.12, temp: 17, humidite: 97 } },
    { nom: 'Pluie continue', d: 6, v: { nuages: 98, vent: 16, rafales: 32, visibilite: 9000, orage: 0.25, pluie: 7, temp: 16, humidite: 95 } },
    { nom: 'Soleil sous la pluie', d: 2.5, v: { nuages: 50, vent: 12, rafales: 24, visibilite: 20000, orage: 0.1, pluie: 2.2, temp: 17, humidite: 86 } },
    { nom: 'L\'orage s\'éloigne', d: 4, v: { nuages: 75, vent: 10, rafales: 20, visibilite: 18000, orage: 0.08, pluie: 0.8, temp: 17, humidite: 88 } }
  ];

  const SCENARIOS = {
    orage: SCENARIO,
    tornade: [
      { nom: 'Air lourd', d: 2, v: { nuages: 75, vent: 14, rafales: 26, visibilite: 16000, orage: 0.15, temp: 29, humidite: 78 } },
      { nom: 'Supercellule', d: 3, v: { nuages: 96, vent: 28, rafales: 60, visibilite: 12000, orage: 0.7, pluie: 9, grele: 0.15, temp: 24, humidite: 86 } },
      { nom: 'Grêle, ciel vert', d: 2, v: { nuages: 98, vent: 24, rafales: 55, visibilite: 8000, orage: 0.7, pluie: 8, grele: 0.85, temp: 19, humidite: 90 } },
      { nom: 'Tornade', d: 5, v: { nuages: 97, vent: 36, rafales: 85, visibilite: 14000, orage: 0.6, pluie: 2, tornade: 0.85, temp: 21, humidite: 86 } },
      { nom: 'Dissipation', d: 3, v: { nuages: 70, vent: 16, rafales: 34, visibilite: 20000, orage: 0.2, pluie: 3, temp: 18, humidite: 84 } }
    ],
    ouragan: [
      { nom: 'Premières bandes de pluie', d: 3, v: { nuages: 90, vent: 55, rafales: 90, pluie: 12, visibilite: 7000, temp: 27, humidite: 90, dir: 60 } },
      { nom: 'L\'ouragan approche', d: 3, v: { nuages: 100, vent: 105, rafales: 155, pluie: 40, visibilite: 2200, orage: 0.1, temp: 26, humidite: 96, dir: 70 } },
      { nom: 'Mur de l\'œil', d: 4, v: { nuages: 100, vent: 185, rafales: 260, pluie: 95, visibilite: 500, orage: 0.25, temp: 25, humidite: 99, dir: 80 } },
      { nom: 'Œil du cyclone', d: 3, v: { nuages: 82, vent: 12, rafales: 22, visibilite: 22000, oeil: 1, temp: 29, humidite: 85, dir: 90 } },
      { nom: 'Mur de l\'œil, vent inversé', d: 4, v: { nuages: 100, vent: 175, rafales: 245, pluie: 85, visibilite: 550, orage: 0.25, temp: 25, humidite: 99, dir: 260 } },
      { nom: 'Dernières bandes', d: 3, v: { nuages: 92, vent: 60, rafales: 95, pluie: 15, visibilite: 6000, temp: 25, humidite: 92, dir: 250 } }
    ],
    blizzard: [
      { nom: 'Premiers flocons', d: 2, v: { nuages: 95, vent: 18, rafales: 32, neige: 0.8, visibilite: 6000, temp: -4, humidite: 88 } },
      { nom: 'La neige se renforce', d: 3, v: { nuages: 100, vent: 42, rafales: 70, neige: 3.5, visibilite: 900, temp: -7, humidite: 90 } },
      { nom: 'Blizzard', d: 7, v: { nuages: 100, vent: 75, rafales: 120, neige: 7, visibilite: 90, temp: -12, humidite: 90 } },
      { nom: 'Accalmie', d: 3, v: { nuages: 70, vent: 20, rafales: 36, neige: 0.5, visibilite: 9000, temp: -13, humidite: 80 } }
    ]
  };

  class Meteo {
    constructor() {
      this.mode = 'reelle';
      this.etat = Object.assign({}, BASE);   // état affiché, lissé
      this.cible = Object.assign({}, BASE);
      this.manuel = Object.assign({}, BASE, AMBIANCES.nuitOrage.v);
      this.reel = null;
      this.erreur = null;
      this.echeance = 0;      // heures dans le futur, mode réel
      this.vitesse = 1;
      this.scenario = SCENARIOS.orage;
      this.tornadeReelle = false;
      this.cyclone = null;
      this.etape = 1;
      this.avance = 0;
      this.temps = 0;
      this.rafale = 0;        // vent instantané, km/h
      this.libelle = '';
      this.demande = 0;
    }

    async actualiser(lieu) {
      const n = ++this.demande;
      try {
        const r = await cacheReel.charger(lieu.lat, lieu.lon);
        if (n !== this.demande) return;
        this.reel = r;
 this.erreur = null;
      } catch (e) {
 if (n !== this.demande) return;
 this.erreur = e.message;
      }
    }

    oublierReel() { this.reel = null; this.erreur = null; this.demande++; }

    ambiance(cle) {
      this.manuel = Object.assign({}, BASE, { dir: this.manuel.dir }, AMBIANCES[cle].v);
      return AMBIANCES[cle];
    }

    choisirScenario(nom) { this.scenario = SCENARIOS[nom]; this.etape = 0; this.avance = 0; }

    viser() {
      if (this.mode === 'manuelle') {
        this.libelle = O.t('Réglage manuel');
        return Object.assign({}, this.manuel, { rafales: Math.max(this.manuel.vent, this.manuel.rafales) });
      }
      if (this.mode === 'dynamique') {
 const e = this.scenario[this.etape];
        this.libelle = O.t(e.nom);
        const c = Object.assign({}, BASE, { dir: 235 + 40 * (bruit2(this.temps / 240, 3) - 0.5) }, e.v);
        // petites variations pour que deux orages ne se ressemblent jamais
        const k = 0.65 + 0.7 * bruit2(this.temps / 25, 11);
 c.pluie *= k;
        c.orage = clamp(c.orage * (0.7 + 0.6 * bruit2(this.temps / 40, 23)), 0, 1);
        return c;
      }
      if (!this.reel) {
 this.libelle = this.erreur ? O.t('Météo réelle indisponible ({e})', { e: this.erreur }) : O.t('Chargement de la météo…');
        return Object.assign({}, BASE);
      }
      let e = this.reel.actuel;
      // le radar a le dernier mot sur la pluie qui tombe en ce moment
      if (this.echeance === 0 && this.radar && this.radar.pluie !== null && e.temp > 1.5) {
 const p = this.radar.pluie;
 e = Object.assign({}, e, { pluie: p < 0.08 ? e.pluie * 0.25 : lerp(e.pluie, p, 0.75) });
 if (p > 0.3 && e.code < 51) { e.code = p > 7 ? 82 : p > 2.5 ? 81 : 80; e.nuages = Math.max(e.nuages, 75); }
      }
      if (this.echeance > 0) {
 const t = Date.now() / 1000 + this.echeance * 3600;
        const h = this.reel.heures;
 // le cumul horaire porte sur l'heure qui précède l'échéance
 const i = h.findIndex((x) => x.t >= t);
 e = (i >= 0 ? h[i] : h[h.length - 1]).etat;
      }
      this.libelle = O.t(LIBELLES[e.code] || 'Conditions variables');
      if (e.neige > 0.3 && e.vent > 50 && e.visibilite < 1000) this.libelle = O.t('Blizzard');
      else if (e.vent > 117) this.libelle = O.t('Vents d\'ouragan');
      if (e.nuagesBas !== null && e.nuagesBas !== undefined) e = Object.assign({}, e, { nuages: Math.max(e.nuagesBas, e.pluie > 0.1 || e.neige > 0.05 ? 88 : 0) });
      if (this.echeance > 0) return e;
      return Object.assign({}, e, { tornade: this.tornadeReelle ? 0.6 : 0, oeil: this.cyclone && this.cyclone.d < 18 && e.vent < 60 ? 1 : 0 });
    }

    avancer(dt) {
      this.temps += dt * (this.mode === 'dynamique' ? this.vitesse : 1);
      if (this.mode === 'dynamique') {
 this.avance += (dt * this.vitesse) / 60;
 if (this.avance > this.scenario[this.etape].d) {
   this.avance = 0;
   this.etape = (this.etape + 1) % this.scenario.length;
        }
      }
      this.cible = this.viser();
      const duree = this.mode === 'dynamique' ? 18 / this.vitesse : 2.2;
      const k = 1 - Math.exp(-dt / duree);
      for (const c of CHAMPS) {
        const b = this.cible[c] === undefined ? BASE[c] : this.cible[c];
 if (c === 'dir') {
   const ecart = ((b - this.etat.dir + 540) % 360) - 180;
          this.etat.dir = (this.etat.dir + ecart * k + 360) % 360;
        } else if (c === 'visibilite') {
          this.etat[c] = Math.exp(lerp(Math.log(this.etat[c]), Math.log(b), k));
 } else {
          this.etat[c] = lerp(this.etat[c], b, k);
 }
      }
      // rafales : le vent reste proche de la moyenne, avec des pointes vers la valeur de rafale
      const n = 0.65 * bruit2(this.temps / 4.5, 41) + 0.35 * bruit2(this.temps / 1.3, 57);
      const pointe = smooth(0.52, 0.86, n);
      this.rafale = lerp(this.etat.vent * (0.7 + 0.5 * n), Math.max(this.etat.rafales, this.etat.vent), pointe);
    }
  }

  O.Meteo = Meteo;
  O.meteo = { LIBELLES, AMBIANCES, BASE, VILLES, chercherVille, trouverOrage, convertir, SCENARIO };
})();
