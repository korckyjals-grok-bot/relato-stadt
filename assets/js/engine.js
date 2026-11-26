/* Mein Tag in der Stadt — lógica pura (sin DOM): puntaje, marca verde, selección sin repetir, cola del Desafío sin tiempo. v1.1.1 */
(function (g) {
  'use strict';
  var CK = 'aleman_check_relato', BK = 'relato_best', TOPICS = ['zu', 'mit', 'in', 'satz'];
  /* v1.1.0: Desafío sin tiempo. Clave propia; nunca toca CK ni BK */
  var BK_UNTIMED = 'relato_best_untimed', UNTIMED_N = 10;
  function qualifies(score, done) { return score >= 13 && done === score; }
  function getChecks(st) { try { var v = JSON.parse(st.getItem(CK) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  /* Guarda récord y marcas. Devuelve {record, granted, checks} */
  function applyChallenge(st, topics, score, done) {
    var out = { record: false, granted: false, checks: getChecks(st) };
    var best = +(st.getItem(BK) || 0);
    if (score > best) { st.setItem(BK, String(score)); out.record = true; }
    if (qualifies(score, done)) {
      (topics || []).forEach(function (t) { if (TOPICS.indexOf(t) >= 0 && out.checks.indexOf(t) < 0) out.checks.push(t); });
      st.setItem(CK, JSON.stringify(out.checks));
      out.granted = true;
    }
    return out;
  }
  /* El Desafío usa SIEMPRE las preguntas rápidas de los 4 temas (los filtros no lo afectan; nunca queda con una sola respuesta posible).
     Practicar: solo los temas marcados. */
  function pool(items, topics, chal) {
    if (chal) return items.filter(function (it) { return it.kind === 'mc' && it.fast === true; });
    return items.filter(function (it) { return topics.indexOf(it.topic) >= 0; });
  }
  function key(given) { return Array.isArray(given) ? given.join(' ') : given; }
  function rightOf(it) { return it.kind === 'orden' ? it.a.join(' ') : it.a; }
  function isRight(it, given) {
    if (it.kind === 'orden') return it.acc.indexOf(key(given)) >= 0;
    return given === it.a;
  }
  /* Elige al azar evitando los últimos N ids y el mismo grupo (palabra/frase) dos veces seguidas */
  function makePicker(list, rng, recentN) {
    rng = rng || Math.random;
    var recent = [], lastG = null;
    var N = Math.min(recentN == null ? 12 : recentN, Math.max(0, list.length - 1));
    return function () {
      var cand = list.filter(function (x) { return recent.indexOf(x.id) < 0 && x.grp !== lastG; });
      if (!cand.length) cand = list.filter(function (x) { return x.grp !== lastG; });
      if (!cand.length) cand = list.slice();
      var pick = cand[Math.floor(rng() * cand.length)];
      recent.push(pick.id); if (recent.length > N) recent.shift();
      lastG = pick.grp;
      return pick;
    };
  }
  function shuffle(a, rng) { rng = rng || Math.random; a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  /* Mezcla las fichas sin dejarlas en un orden ya correcto (eso regalaría la respuesta) */
  function shuffleChunks(it, rng) {
    var s, tries = 0;
    do { s = shuffle(it.chunks, rng); tries++; } while (it.acc.indexOf(s.join(' ')) >= 0 && tries < 50);
    return s;
  }
  /* v1.0.1 (N1): opciones visibles. Si el ítem tiene show, se muestran la correcta + (show-1) incorrectas al azar; siempre en orden al azar */
  function optionsFor(it, rng) {
    var o = it.o;
    if (it.show && o.length > it.show) o = [it.a].concat(shuffle(o.filter(function (x) { return x !== it.a; }), rng).slice(0, it.show - 1));
    return shuffle(o, rng);
  }
  /* ---------- v1.1.0: Desafío sin tiempo (mismas convenciones que Fahrzeuge 1.1.x y der·die·das Orte 1.1.x) ---------- */
  /* Mejor marca sin tiempo: solo enteros de 0 a max escritos tal cual (vacío, «abc», «1e1», «999», «-3», «5.5», « 7 », «07» → 0) */
  function clampUntimedBest(v, max) {
    max = max == null ? UNTIMED_N : max;
    var s = v == null ? '' : String(v);
    if (!/^(0|[1-9]\d*)$/.test(s)) return 0;
    var n = Number(s);
    return Number.isInteger(n) && n >= 0 && n <= max ? n : 0;
  }
  function getUntimedBest(st) { try { return clampUntimedBest(st.getItem(BK_UNTIMED)); } catch (e) { return 0; } }
  /* Guarda solo BK_UNTIMED, solo si la ronda se completó y supera la mejor marca. Nunca toca CK ni BK. */
  function applyUntimed(st, score, goal, completed) {
    var best = getUntimedBest(st), out = { record: false, best: best, saved: false };
    if (!completed) return out;
    if (clampUntimedBest(score, goal) !== score) return out;
    if (score > best) { st.setItem(BK_UNTIMED, String(score)); out.record = true; out.best = score; out.saved = true; }
    return out;
  }
  /* ---- Regla «ninguna pregunta muestra la respuesta de otra» ----
     Lo que se ve de una pregunta A, antes y después de contestar: consigna, frase con hueco, CADA opción, frase completa,
     lo que se oye, la explicación y la Ayuda (en el sin tiempo no hay botón de Ayuda; se cuenta igual).
     A revela B si en eso aparece:
     - género: el sustantivo que pregunta B (zum/zur, mit dem/der, Wo?/Wohin?) con CUALQUIER artículo o contracción
       (der, die, das, dem, den, zum, zur, im, ins, am, vom, beim, ein…): «mit dem Bus» revela «Ich fahre ___ Bus zum Zoo»,
       «zur Bäckerei» revela «Ich gehe ___ Bäckerei» (in die), «der Park → zum Park» revela «___ Park spiele ich»;
     - verbo: la forma que pide B (gehe, fährt, sieht…) en la consigna, frase completa, lo que se oye, explicación o Ayuda;
       con «wir», «wir gehen» / «gehen wir» (gehen sola también es el infinitivo);
     - frase: la respuesta de B junto a la palabra de al lado del hueco («gehe nach Hause», «Wir gehen»), o la frase completa de B;
     - casa: «nach Hause» / «zu Hause» en una frase con el mismo verbo que la de B (gehen, fahren, sein, spielen).
     Dos preguntas que se revelan no van en la misma ronda (en cualquier orden), ni dos del mismo sustantivo. */
  var DETS = ['der', 'die', 'das', 'dem', 'den', 'des', 'zum', 'zur', 'im', 'ins', 'am', 'vom', 'beim', 'ein', 'eine', 'einen', 'einem', 'einer'];
  var LEMMAS = [/(^| )(geh(e|st|t|en))( |$)/, /(^| )(fahr(e|en|t)|fährs?t)( |$)/, /(^| )(bin|bist|ist|sind|seid)( |$)/, /(^| )(spiel(e|st|t|en))( |$)/];
  function norm(x) { return ' ' + String(x || '').replace(/<[^>]+>/g, ' ').replace(/[^\p{L}\p{N}-]+/gu, ' ').toLowerCase().trim() + ' '; }
  function filled(it) { return it.de ? it.de.replace('___', it.a) : ''; }
  var MEMO = { all: {}, seen: {}, sent: {} };
  /* todo lo visible (con las opciones) */
  function allText(it) { if (MEMO.all[it.id]) return MEMO.all[it.id]; return MEMO.all[it.id] = norm([it.q, it.de, filled(it), it.a, it.say, it.e, it.help].concat(it.o || []).join(' | ')); }
  /* lo visible sin las opciones (las opciones de un verbo muestran varias formas a la vez: no dicen cuál va) */
  function seenText(it) { if (MEMO.seen[it.id]) return MEMO.seen[it.id]; return MEMO.seen[it.id] = norm([it.q, filled(it), it.say, it.e, it.help].join(' | ')); }
  /* frases sueltas (para «casa») */
  function sentences(it) {
    if (MEMO.sent[it.id]) return MEMO.sent[it.id];
    var out = [];
    [it.q, filled(it), it.say, it.e, it.help].concat(it.o || []).forEach(function (t) { String(t || '').replace(/<[^>]+>/g, ' ').split(/[.!?|·]+/).forEach(function (x) { x = norm(x); if (x.trim()) out.push(x); }); });
    return MEMO.sent[it.id] = out;
  }
  function hasW(t, w) { return t.indexOf(' ' + norm(w).trim() + ' ') >= 0; }
  function shownNoun(a, noun) { var t = allText(a); for (var i = 0; i < DETS.length; i++) if (hasW(t, DETS[i] + ' ' + noun)) return true; return false; }
  function person(f) { f = f.toLowerCase(); return /st$/.test(f) ? 'du' : /en$/.test(f) ? 'wir' : /e$/.test(f) ? 'ich' : 'er'; }
  function gapCtx(b) {
    if (!b.de || b.de.indexOf('___') < 0) return [];
    var p = b.de.split('___'), l = norm(p[0]).trim().split(' ').filter(Boolean), r = norm(p[1]).trim().split(' ').filter(Boolean), a = norm(b.a).trim(), out = [];
    if (l.length) out.push(l[l.length - 1] + ' ' + a); if (r.length) out.push(a + ' ' + r[0]);
    return out;
  }
  function reveals(a, b) {
    if (b.kind !== 'mc' || a === b) return false;
    if (b.noun && shownNoun(a, b.noun)) return 'genero';
    if (b.type === 'verb') {
      var f = b.a, p = person(f);
      if (p === 'wir' ? (hasW(allText(a), 'wir ' + f) || hasW(allText(a), f + ' wir')) : hasW(seenText(a), f)) return 'verbo';
    }
    var t = allText(a), g = gapCtx(b);
    for (var i = 0; i < g.length; i++) if (hasW(t, g[i])) return 'frase';
    if (b.de && hasW(t, filled(b))) return 'frase';
    if (b.type === 'haus') {
      var nb = norm(b.de), L = LEMMAS.filter(function (re) { return re.test(nb); }), X = norm(b.a).trim();
      if (L.length && sentences(a).some(function (s) { return s.indexOf(' ' + X + ' ') >= 0 && L.some(function (re) { return re.test(s); }); })) return 'casa';
    }
    return false;
  }
  function gk(it) { return it.grp || it.id; }
  function clash(a, b) {
    if (a === b || a.id === b.id || gk(a) === gk(b)) return true;
    if (a.noun && a.noun === b.noun) return true;
    return !!(reveals(a, b) || reveals(b, a));
  }
  function clashMap(items) {
    MEMO = { all: {}, seen: {}, sent: {} };
    var m = {}; items.forEach(function (x) { m[x.id] = {}; });
    for (var i = 0; i < items.length; i++) for (var j = i + 1; j < items.length; j++) if (clash(items[i], items[j])) { m[items[i].id][items[j].id] = 1; m[items[j].id][items[i].id] = 1; }
    return m;
  }
  /* Pesos por pregunta (solo el sin tiempo): una pregunta que choca con muchas saldría menos que en el 60 s; su peso lo compensa.
     Calculados con tests/calibrate_weights.mjs. Una pregunta sin peso cuenta como 1. */
  var UW = {"zu-0":2.258,"zu-1":1.275,"zu-2":9.013,"zu-3":1.405,"zu-4":0.5134,"zu-5":0.4343,"zu-6":1.03,"zu-7":1.025,"zu-8":0.3828,"zu-9":0.4824,"zu-10":1.022,"zu-11":0.9109,"zu-12":0.5766,"zu-13":0.4967,"zu-14":8.314,"zu-15":0.5051,"zu-16":1.072,"zu-17":0.9923,"zu-18":1.335,"mit-0":1.402,"mit-1":10.58,"mit-2":10.65,"mit-3":0.7188,"mit-4":0.5768,"mit-5":0.4915,"mit-6":2.356,"mit-7":2.005,"mit-8":1.619,"mit-9":2.33,"mit-10":0.5664,"mit-11":0.6734,"mit-12":9.921,"wo-0":0.4132,"wo-1":1.125,"wo-2":1.326,"wo-3":0.7708,"wo-4":0.9728,"wo-5":0.4186,"wo-6":0.4558,"wo-7":0.491,"wo-8":0.5721,"wo-9":0.4102,"wo-10":0.4368,"wo-11":0.5078,"wohin-0":2.642,"wohin-1":0.6455,"wohin-2":1.492,"wohin-3":1.216,"wohin-4":1.738,"wohin-5":0.9037,"wohin-6":0.5917,"wohin-7":0.4616,"wohin-8":0.612,"wohin-9":0.4166,"verb-0":3.32,"verb-1":0.5652,"verb-2":11.7,"verb-3":0.4269,"verb-4":0.4199,"verb-5":13,"verb-6":2.804,"verb-7":0.7567,"verb-8":0.7075,"verb-9":0.3568,"verb-10":0.4022,"verb-11":0.5535,"verb-12":0.5102,"verb-13":3.051,"verb-14":1.563,"verb-15":3.175,"haus-0":10.99,"haus-1":1.065,"haus-2":1.274,"haus-3":0.3819,"haus-4":0.3735,"haus-5":0.3525,"haus-6":1.701};
  function setWeights(w) { UW = w || {}; }
  /* orden al azar con pesos (sin reemplazo): clave −ln(u)/peso, de menor a mayor */
  function wshuffle(list, rng) {
    return list.map(function (it) { var w = UW[it.id] || 1; return [Math.max(1e-12, -Math.log(1 - rng())) / w, it]; })
      .sort(function (x, y) { return x[0] - y[0]; }).map(function (x) { return x[1]; });
  }
  var CMAP = { list: null, map: null }, STATS = { rounds: 0, attempts: 0, fallback: 0 };
  /* Cola de la ronda sin tiempo: n preguntas ÚNICAS del mismo pozo que el Desafío 60 s (las preguntas rápidas de los 4 temas),
     sin dos que choquen (ninguna muestra la respuesta de otra, en ningún orden). Si el pozo tiene menos de n ítems, se usa entero.
     Sin cupos por tipo: se recorre el pozo en un orden al azar con pesos y se toma cada pregunta que no choca con las ya elegidas.
     Con los pesos UW cada pregunta (y por eso cada tipo y cada respuesta) sale casi tan seguido como en el 60 s.
     v1.1.0: 10 preguntas y no 20 — con 77 preguntas de una sola historia, las reglas de choque dejan como mucho ~28 compatibles;
     con 20 algunas saldrían 2 veces más que en el 60 s y otras 2 veces menos (y «zu Hause» pasaría del 43 % al 68 %). */
  function buildUntimedQueue(items, n, rng) {
    rng = rng || Math.random; n = n == null ? UNTIMED_N : n;
    var goal = Math.min(n, items.length);
    if (!goal) return [];
    if (CMAP.list !== items) { CMAP.list = items; CMAP.map = clashMap(items); }
    var M = CMAP.map;
    function free(it, chosen) { for (var i = 0; i < chosen.length; i++) if (M[it.id][chosen[i].id]) return false; return true; }
    for (var attempt = 0; attempt < 400; attempt++) {
      var out = [], cand = wshuffle(items, rng); STATS.attempts++;
      for (var i = 0; i < cand.length && out.length < goal; i++) if (free(cand[i], out)) out.push(cand[i]);
      if (out.length === goal) { STATS.rounds++; return shuffle(out, rng); }
    }
    STATS.fallback++;
    /* Respaldo (pozos chicos o raros; no pasa con el pozo real): primero sin choques, luego ítems únicos;
       nunca la misma pregunta dos veces y, si se puede, nunca dos del mismo grupo seguidas */
    var pool = shuffle(items, rng), res = [], rest = [];
    pool.forEach(function (it) { if (res.length < goal && free(it, res)) res.push(it); else rest.push(it); });
    while (res.length < goal && rest.length) res.push(rest.shift());
    var seq = [];
    while (res.length) {
      var last = seq.length ? gk(seq[seq.length - 1]) : null, left = {};
      res.forEach(function (it) { left[gk(it)] = (left[gk(it)] || 0) + 1; });
      var best = -1, idx = -1;
      res.forEach(function (it, k) { if (gk(it) !== last && left[gk(it)] > best) { best = left[gk(it)]; idx = k; } });
      if (idx < 0) idx = 0;
      seq.push(res.splice(idx, 1)[0]);
    }
    return seq;
  }

  g.RELATO_ENGINE = { CK: CK, BK: BK, TOPICS: TOPICS, qualifies: qualifies, getChecks: getChecks, applyChallenge: applyChallenge, pool: pool, isRight: isRight, rightOf: rightOf, makePicker: makePicker, shuffle: shuffle, shuffleChunks: shuffleChunks, optionsFor: optionsFor,
    BK_UNTIMED: BK_UNTIMED, UNTIMED_N: UNTIMED_N, clampUntimedBest: clampUntimedBest, getUntimedBest: getUntimedBest, applyUntimed: applyUntimed,
    buildUntimedQueue: buildUntimedQueue, clash: clash, reveals: reveals, setWeights: setWeights, UW: function () { return UW; }, STATS: STATS };
})(typeof window !== 'undefined' ? window : globalThis);
