(() => {
  'use strict';

  const BLOCCO = 200;      // schede per file: deve coincidere con $BLOCCO in aggiorna.ps1
  const PAGINA = 90;       // titoli disegnati alla volta negli elenchi
  const corpo = document.body;
  const main = document.getElementById('contenuto');

  const SEZIONI = {
    libri: {
      nome: 'Libri', unita: ['libro', 'libri'], alto: 24, cerca: 'Cerca per titolo, autore o editore',
      chi: x => x.a, persone: x => lista(x.a), chiave: x => [x.t, x.a, x.e], filtro: ['Editore', x => x.e ? [x.e] : []],
      ordini: { titolo: 'Titolo', chi: 'Autore', arrivo: 'Ultimi arrivi', anno: 'Anno' }, parti: 'titolo'
    },
    dischi: {
      nome: 'Dischi', unita: ['disco', 'dischi'], alto: 31, cerca: 'Cerca per titolo o artista',
      chi: x => x.a, persone: x => x.a ? [x.a] : [], chiave: x => [x.t, x.a], filtro: ['Genere', x => lista(x.g)],
      ordini: { chi: 'Artista', titolo: 'Titolo', arrivo: 'Ultimi arrivi', anno: 'Anno' }, parti: 'chi'
    },
    film: {
      nome: 'Film', unita: ['titolo', 'titoli'], alto: 19, cerca: 'Cerca per titolo, regista o attore',
      chi: x => lista(x.r).join(', '), persone: x => lista(x.r), chiave: x => [x.t, x.r, x.at], filtro: ['Genere', x => lista(x.g)], tipi: true,
      ordini: { titolo: 'Titolo', chi: 'Regista', arrivo: 'Ultimi arrivi', anno: 'Anno' }, parti: 'titolo'
    }
  };

  // ---------- utilita' ----------
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const semplice = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const senzaParentesi = s => semplice(String(s ?? '').replace(/[([{].*?[)\]}]/g, ' '));
  const lista = s => String(s ?? '').split(',').map(x => x.trim()).filter(Boolean);
  const numero = n => Number(n).toLocaleString('it-IT', { useGrouping: 'always' });
  const json = s => { try { return JSON.parse(s || '[]'); } catch { return []; } };
  const paragrafi = t => String(t || '').split(/\n+/).filter(x => x.trim()).map(x => `<p>${esc(x.trim())}</p>`).join('');
  const giorno = s => { const d = new Date(`${s}T12:00`); return s && !isNaN(d) ? d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }) : ''; };
  const mese = s => { const d = new Date(`${s}T12:00`); return s && !isNaN(d) ? d.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' }) : ''; };
  const minuti = m => { m = +m; const h = Math.floor(m / 60); return !m ? '' : h ? `${h} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`; };
  const durata = s => { s = Math.round(+s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0'); return !s ? '' : h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
  const secondi = t => typeof t === 'number' ? t : String(t || '').split(':').reduce((a, b) => a * 60 + (+b || 0), 0);
  const el = id => document.getElementById(id);
  const link = (url, testo) => `<a href="${esc(url)}" target="_blank" rel="noopener">${testo}</a>`;
  function impronta(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }

  // colori di dorsi e copertine tipografiche: [fondo, testo]
  const TINTE = [['#1b2a49', '#fff'], ['#f4f1ea', '#1c1c1c'], ['#b3261e', '#fff'], ['#e9b824', '#1c1c1c'], ['#2f6f62', '#fff'], ['#111111', '#fff'],
    ['#7fa7c9', '#10202e'], ['#7a2e4d', '#fff'], ['#e2733b', '#1c1005'], ['#d9dbd6', '#1c1c1c'], ['#4a5d23', '#fff'], ['#3c4f9f', '#fff']];
  const tinta = id => TINTE[impronta(id) % TINTE.length];

  // memoria del browser per le ricerche online (30 giorni)
  const memoria = {
    get(k) { try { const v = JSON.parse(localStorage.getItem('ts:' + k)); return v && Date.now() - v.t < 30 * 864e5 ? v.d : undefined; } catch { return undefined; } },
    set(k, d) {
      const v = JSON.stringify({ t: Date.now(), d });
      try { localStorage.setItem('ts:' + k, v); }
      catch { this.svuota(/^ts:/); try { localStorage.setItem('ts:' + k, v); } catch { /* memoria non disponibile */ } }
    },
    svuota(re) { try { Object.keys(localStorage).filter(k => re.test(k)).forEach(k => localStorage.removeItem(k)); } catch { /* idem */ } }
  };
  memoria.svuota(/^(mb|st|fm|pod|podd|home):/);      // residui della versione precedente del sito

  async function prendi(url, opzioni) { const r = await fetch(url, opzioni); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.json(); }
  async function conMemoria(chiave, url, estrai) {
    const gia = memoria.get(chiave);
    if (gia !== undefined) return gia;
    const d = estrai(await prendi(url));
    memoria.set(chiave, d);
    return d;
  }

  // ---------- dati del sito ----------
  const promesse = {};
  const dati = nome => promesse[nome] ||= prendi(`dati/${nome}.json`).catch(e => { delete promesse[nome]; throw e; });
  const chiavi = {};
  async function elenco(sez) {
    const d = await dati(sez);
    chiavi[sez] ||= new Map(d.map(x => [x.id, ` ${semplice(SEZIONI[sez].chiave(x).join(' '))}`]));
    return d;
  }
  async function dettagli(sez, id, posizione) {
    if (sez === 'libri') return {};
    const n = Math.floor(posizione / BLOCCO);
    return (await dati(`${sez}/${n}`)).find(x => x.id === id) || {};
  }

  // ---------- copertine ----------
  function urlCopertina(sez, x, grande) {
    if (sez === 'libri') return x.c ? `https://covers.openlibrary.org/b/id/${x.c}-${grande ? 'L' : 'M'}.jpg?default=false` : '';
    return x.img || '';
  }
  const imgHTML = src => `<img src="${esc(src)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`;
  function copertina(sez, x, grande) {
    const [c, t] = tinta(x.id), src = urlCopertina(sez, x, grande);
    const cercala = sez === 'film' && !src && x.m ? ` data-imdb="${esc(x.m)}"` : '';
    return `<div class="cop ${sez}" style="--c:${c};--t:${t}"${cercala}><div aria-hidden="true"><strong>${esc(x.t)}</strong><em>${esc(SEZIONI[sez].chi(x) || x.y || '')}</em></div>${src ? imgHTML(src) : ''}</div>`;
  }
  // se un'immagine non si carica resta la copertina tipografica che sta sotto
  document.addEventListener('error', e => { if (e.target.tagName === 'IMG' && !e.target.closest('.video')) e.target.remove(); }, true);

  function voce(sez, x) {
    const sotto = [SEZIONI[sez].chi(x), x.y].filter(Boolean).join(', ');
    return `<a class="voce" href="#/${sez}/${x.id}">${copertina(sez, x)}<b>${esc(x.t)}</b><span>${esc(sotto)}</span></a>`;
  }

  // ---------- Wikipedia, Wikidata ----------
  const wikiApi = (lang, q) => `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&${q}`;
  const wikiUrl = (lang, titolo) => `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(titolo.replace(/ /g, '_'))}`;
  const trovate = d => Object.values(d.query?.pages || {}).sort((a, b) => a.index - b.index).map(p => ({ t: p.title, x: (p.extract || '').slice(0, 2500), i: p.thumbnail?.source || '' }));
  const cercaPagine = (lang, testo) => conMemoria(`q:${lang}:${semplice(testo)}`,
    wikiApi(lang, `generator=search&gsrsearch=${encodeURIComponent(testo)}&gsrlimit=8&prop=extracts|pageimages&exintro=1&explaintext=1&exlimit=8&piprop=thumbnail&pithumbsize=300&pilimit=8`), trovate);
  const eAmbigua = p => /disambigu/i.test(`${p.t} ${p.x.slice(0, 200)}`);

  // cerca la voce di un'opera: il titolo deve coincidere e l'introduzione deve nominare l'autore
  // se le voci possibili sono piu' d'una (album omonimi) vince quella che cita i brani del disco
  async function trovaOpera(titolo, autore, parola, tipo, brani = [], mai = null) {
    const t = senzaParentesi(titolo), a = semplice(autore).replace(/^the /, ''), cognome = a.split(' ').pop();
    if (!t) return null;
    for (const lang of ['it', 'en']) {
      const pagine = await cercaPagine(lang, `${titolo} ${autore} ${parola}`).catch(() => []);
      let buone = pagine.filter(p => {
        const pt = senzaParentesi(p.t), testo = semplice(p.x);
        return !eAmbigua(p) && !mai?.test(p.x.slice(0, 220)) && (pt === t || pt.startsWith(`${t} `) || (pt.length > 5 && t.startsWith(`${pt} `))) &&
          tipo.test(p.x.slice(0, 400)) && (!cognome || testo.includes(a) || testo.includes(cognome));
      });
      if (buone.length > 1 && brani.length > 2) {
        const testi = await Promise.all(buone.map(p => prendi(wikiApi(lang, `prop=extracts&explaintext=1&titles=${encodeURIComponent(p.t)}`))
          .then(d => semplice(Object.values(d.query?.pages || {})[0]?.extract)).catch(() => '')));
        const punti = testi.map(x => brani.filter(b => x.includes(b)).length), top = Math.max(...punti);
        buone = top ? [buone[punti.indexOf(top)]] : [];
      }
      if (buone.length) return { lang, titolo: buone[0].t };
    }
    return null;
  }
  // cerca la voce di una persona o di un gruppo
  async function trovaPersona(nome, musica) {
    const n = semplice(nome).replace(/^the /, '');
    for (const lang of ['it', 'en']) {
      const pagine = await cercaPagine(lang, musica ? `${nome} ${lang === 'it' ? 'musica' : 'music'}` : nome).catch(() => []);
      const buona = pagine.find(p => {
        const tra = (p.t.match(/\((.*)\)$/) || [])[1] || '';
        return p.x && !eAmbigua(p) && senzaParentesi(p.t).replace(/^the /, '') === n &&
          (!tra || !musica || /grupp|band|music|cantant|rapper|singer|compos|duo/i.test(tra)) &&
          !/\b(album|singolo|single|brano|canzone|song|film|romanzo)\b/i.test(p.x.slice(0, 160));
      });
      if (buona) return { lang, titolo: buona.t, testo: buona.x, foto: buona.i };
    }
    return null;
  }

  const SALTA = /^(trama|plot|synopsis|note|notes|bibliografia|bibliography|collegamenti|external links|voci correlate|see also|altri progetti|references|riferimenti$|further reading|interpreti|cast$|doppia|tracce|track|formazione$|personnel|musicisti|episodi|episodes|edizioni$|filmografia|discografia|opere$|classific|charts|certifications)/i;
  const TRACCE = /^(disco|disc|cd|lato|side|lp|dvd)\s*\w?\b|^tracce|^brani|^track/i;
  async function voceIntera(lang, titolo, salta = SALTA) {
    const d = await prendi(wikiApi(lang, `redirects=1&prop=extracts&explaintext=1&exsectionformat=wiki&titles=${encodeURIComponent(titolo)}`));
    const pezzi = (Object.values(d.query?.pages || {})[0]?.extract || '').split(/\n(={2,4})\s*(.+?)\s*\1[ \t]*(?=\n|$)/);
    if (!pezzi[0].trim()) return '';
    const capitoli = []; let ora = null;
    for (let i = 1; i < pezzi.length; i += 3) {
      const testo = paragrafi(pezzi[i + 2]);
      if (pezzi[i].length === 2) { ora = salta.test(pezzi[i + 1]) ? null : { t: pezzi[i + 1], h: testo }; if (ora) capitoli.push(ora); }
      else if (ora && testo && !TRACCE.test(pezzi[i + 1])) ora.h += `<h4>${esc(pezzi[i + 1])}</h4>${testo}`;
    }
    return paragrafi(pezzi[0]) + capitoli.filter(c => c.h).map(c => `<details><summary>${esc(c.t)}</summary>${c.h}</details>`).join('') + fonteWiki(lang, titolo);
  }
  const fonteWiki = (lang, titolo) => `<p class="fonte">Da ${link(wikiUrl(lang, titolo), `Wikipedia${lang === 'en' ? ' in inglese' : ''}: ${esc(titolo)}`)}, licenza CC BY-SA.</p>`;

  async function immaginiPagine(lang, titoli, largo, licenza) {
    const fuori = {};
    if (!titoli.length) return fuori;
    const d = await prendi(wikiApi(lang, `redirects=1&prop=pageimages&piprop=thumbnail&pithumbsize=${largo}&pilicense=${licenza}&pilimit=50&titles=${encodeURIComponent(titoli.slice(0, 50).join('|'))}`));
    const alias = {}, foto = {};
    [...(d.query?.normalized || []), ...(d.query?.redirects || [])].forEach(n => { alias[n.from] = n.to; });
    Object.values(d.query?.pages || {}).forEach(p => { if (p.thumbnail) foto[p.title] = p.thumbnail.source; });
    titoli.forEach(t => { let f = t, giri = 0; while (alias[f] && giri++ < 5) f = alias[f]; if (foto[f]) fuori[t] = foto[f]; });
    return fuori;
  }
  // dal codice IMDb alle voci di Wikipedia
  async function vociFilm(codici) {
    const nuovi = codici.filter(c => /^tt\d+$/.test(c) && memoria.get('w:' + c) === undefined);
    if (nuovi.length) {
      const q = `SELECT ?m ?it ?en WHERE { VALUES ?m { ${nuovi.map(c => `"${c}"`).join(' ')} } ?x wdt:P345 ?m .` +
        ' OPTIONAL { ?it schema:about ?x ; schema:isPartOf <https://it.wikipedia.org/> }' +
        ' OPTIONAL { ?en schema:about ?x ; schema:isPartOf <https://en.wikipedia.org/> } }';
      const d = await prendi(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`);
      const v = {}, titolo = u => u ? decodeURIComponent(u.value.split('/wiki/')[1]).replace(/_/g, ' ') : '';
      d.results.bindings.forEach(b => { v[b.m.value] = { it: titolo(b.it), en: titolo(b.en) }; });
      nuovi.forEach(c => memoria.set('w:' + c, v[c] || { it: '', en: '' }));
    }
    return Object.fromEntries(codici.map(c => [c, memoria.get('w:' + c) || { it: '', en: '' }]));
  }
  async function locandine(codici) {
    const nuovi = codici.filter(c => memoria.get('l:' + c) === undefined);
    if (nuovi.length) {
      const v = await vociFilm(nuovi);
      const [en, it] = await Promise.all([
        immaginiPagine('en', nuovi.map(c => v[c].en).filter(Boolean), 400, 'any'),
        immaginiPagine('it', nuovi.filter(c => !v[c].en).map(c => v[c].it).filter(Boolean), 400, 'any')]);
      nuovi.forEach(c => memoria.set('l:' + c, en[v[c].en] || it[v[c].it] || ''));
    }
    return Object.fromEntries(codici.map(c => [c, memoria.get('l:' + c) || '']));
  }
  // le locandine si cercano solo per i film sullo schermo, a gruppi, una richiesta alla volta
  const coda = new Set(); let attesa = 0, occupato = false;
  const occhio = new IntersectionObserver(v => v.forEach(e => {
    if (!e.isIntersecting) return;
    occhio.unobserve(e.target); coda.add(e.target.dataset.imdb); clearTimeout(attesa); attesa = setTimeout(smaltisci, 200);
  }), { rootMargin: '300px' });
  async function smaltisci() {
    if (occupato || !coda.size) return;
    occupato = true;
    const gruppo = [...coda].slice(0, 40); gruppo.forEach(c => coda.delete(c));
    const l = await locandine(gruppo).catch(() => ({}));
    for (const [c, src] of Object.entries(l)) if (src) document.querySelectorAll(`.cop[data-imdb="${c}"]`).forEach(n => { if (!n.querySelector('img')) n.insertAdjacentHTML('beforeend', imgHTML(src)); });
    occupato = false;
    smaltisci();
  }
  const osservaLocandine = dentro => dentro.querySelectorAll('.cop[data-imdb]:not([data-visto])').forEach(n => { n.dataset.visto = 1; occhio.observe(n); });

  // ---------- homepage ----------
  function dorso(sez, x) {
    const h = impronta(x.id), [c, t] = tinta(x.id);
    let l, alt, extra = '';
    if (sez === 'libri') { l = Math.min(46, 22 + (h >>> 5) % 17); alt = 18 + (h >>> 9) % 6; }
    else if (sez === 'dischi') { l = 15; alt = 31; }
    else { l = 19; alt = 19; }
    if (sez === 'film') { extra = `;--f:${c === '#111111' ? '#c9ced1' : c}`; }
    const [fondo, testo] = sez === 'film' ? ['#17191b', '#fff'] : [c, t];
    const nome = (sez === 'libri' ? lista(x.a)[0] : x.a) || '', chi = sez === 'film' ? '' : sez === 'libri' && nome !== 'Autori vari' ? nome.split(' ').pop() : nome;   // sui libri basta il cognome
    return `<a class="dorso di-${sez}" tabindex="-1" href="#/${sez}/${x.id}" title="${esc(x.t)}${x.a ? `, ${esc(x.a)}` : ''}" style="--l:${l}px;--h:calc(${alt} * var(--cm));--c:${fondo};--t:${testo}${extra}"><b>${esc(x.t)}</b>${chi ? `<small>${esc(chi)}</small>` : ''}</a>`;
  }
  async function pagHome(vivo) {
    const d = await dati('home');
    if (!vivo()) return;
    document.title = 'Tre scaffali';
    const totale = d.libri.n + d.dischi.n + d.film.n;
    main.innerHTML = `
      <section class="apertura"><h1>Tre scaffali</h1><p>${numero(totale)} titoli tra libri, dischi e film di casa. Sfila un dorso per aprire la sua scheda.</p></section>
      ${Object.entries(SEZIONI).map(([sez, s]) => `
        <section class="scaffale" data-sezione="${sez}" style="--alto:${s.alto}" aria-label="${s.nome}">
          <a class="cartello" href="#/${sez}"><h2>${s.nome}</h2><span>${numero(d[sez].n)} ${s.unita[1]}</span><span><i>Sfoglia tutti</i></span></a>
          <div class="ripiano">${d[sez].ultimi.map(x => dorso(sez, x)).join('')}</div>
          <div class="asse"></div>
        </section>`).join('')}
      <footer class="fondo">Aggiornato il ${giorno(d.aggiornato)}. Copertine e notizie da Open Library, Discogs e Wikipedia.</footer>`;
  }

  // ---------- elenco di una sezione ----------
  const stati = {};
  const stato = sez => stati[sez] ||= { q: '', tipo: '', filtro: '', ordine: SEZIONI[sez].parti, mostrati: PAGINA, y: 0 };
  const alfabeto = new Intl.Collator('it', { sensitivity: 'base', ignorePunctuation: true, numeric: true });

  function selezione(sez, tutti) {
    const s = stato(sez), S = SEZIONI[sez], parole = semplice(s.q).split(' ').filter(Boolean);
    const trovati = tutti.filter(x => (!s.tipo || x.k === s.tipo) && (!s.filtro || S.filtro[1](x).includes(s.filtro)) && parole.every(p => chiavi[sez].get(x.id).includes(p)));
    const titolo = (a, b) => alfabeto.compare(a.t, b.t);
    const confronti = {
      titolo, anno: (a, b) => (b.y || 0) - (a.y || 0) || titolo(a, b), arrivo: (a, b) => String(b.da || '').localeCompare(a.da || '') || titolo(a, b),
      chi: (a, b) => { const x = S.chi(a) || '', y = S.chi(b) || ''; return (!x - !y) || alfabeto.compare(x, y) || (a.y || 0) - (b.y || 0); }
    };
    return trovati.sort(confronti[s.ordine]);
  }

  let fine;
  async function pagElenco(sez, q, vivo) {
    const S = SEZIONI[sez], s = stato(sez);
    if (q !== null && q !== s.q) Object.assign(s, { q, tipo: '', filtro: '', mostrati: PAGINA, y: 0 });
    document.title = `${S.nome} · Tre scaffali`;
    const tutti = await elenco(sez);
    if (!vivo()) return;
    const conta = (f) => { const m = new Map(); tutti.forEach(x => f(x).forEach(v => m.set(v, (m.get(v) || 0) + 1))); return m; };
    const valori = [...conta(S.filtro[1])].sort((a, b) => alfabeto.compare(a[0], b[0]));
    const tipi = S.tipi ? [...conta(x => [x.k])].sort((a, b) => b[1] - a[1]) : [];
    main.innerHTML = `
      <div class="banda"><h1>${S.nome}</h1>
        <form class="cerca" role="search"><input type="search" id="q" value="${esc(s.q)}" placeholder="${S.cerca}" aria-label="${S.cerca}" autocomplete="off"><button type="button" id="caso">Pesca a caso</button></form></div>
      <div class="filtri"><span class="quanti" id="quanti" role="status"></span>
        ${tipi.length ? `<div class="tipi" id="tipi">${[['', tutti.length], ...tipi].map(([t]) => `<button type="button" data-t="${esc(t)}" aria-pressed="${t === s.tipo}">${esc(t || 'Tutti')}</button>`).join('')}</div>` : ''}
        <label>${S.filtro[0]}<select id="filtro"><option value="">Tutti</option>${valori.map(([v, n]) => `<option value="${esc(v)}"${v === s.filtro ? ' selected' : ''}>${esc(v)} (${numero(n)})</option>`).join('')}</select></label>
        <label>Ordina per<select id="ordine">${Object.entries(S.ordini).filter(([k]) => k !== 'arrivo' || tutti[0].da).map(([k, v]) => `<option value="${k}"${k === s.ordine ? ' selected' : ''}>${v}</option>`).join('')}</select></label></div>
      <div id="risultati"></div>`;

    let scelti = [];
    const disegna = () => {
      scelti = selezione(sez, tutti);
      el('quanti').textContent = `${numero(scelti.length)} ${S.unita[scelti.length === 1 ? 0 : 1]}`;
      const zona = el('risultati');
      fine?.disconnect();
      if (!scelti.length) { zona.innerHTML = `<p class="vuoto">Nessun risultato. Prova con meno parole o togli i filtri.</p>`; return; }
      zona.innerHTML = '<div class="griglia"></div><div class="coda"></div>';
      const griglia = zona.firstChild; let fatti = 0;
      const aggiungi = fino => {
        griglia.insertAdjacentHTML('beforeend', scelti.slice(fatti, fino).map(x => voce(sez, x)).join(''));
        fatti = Math.min(fino, scelti.length); s.mostrati = fatti; osservaLocandine(griglia);
      };
      aggiungi(Math.max(s.mostrati, PAGINA));
      fine = new IntersectionObserver(e => { if (e[0].isIntersecting && fatti < scelti.length) { aggiungi(fatti + PAGINA); fine.unobserve(zona.lastChild); fine.observe(zona.lastChild); } }, { rootMargin: '900px' });
      fine.observe(zona.lastChild);
    };
    const cambia = nuovo => { Object.assign(s, nuovo, { mostrati: PAGINA }); disegna(); };
    let t;
    el('q').addEventListener('input', e => { clearTimeout(t); const v = e.target.value; t = setTimeout(() => { if (el('q') === e.target) cambia({ q: v }); }, 160); });
    main.querySelector('.cerca').addEventListener('submit', e => { e.preventDefault(); clearTimeout(t); cambia({ q: el('q').value }); });
    el('filtro').onchange = e => cambia({ filtro: e.target.value });
    el('ordine').onchange = e => cambia({ ordine: e.target.value });
    el('caso').onclick = () => { if (scelti.length) location.hash = `#/${sez}/${scelti[Math.floor(Math.random() * scelti.length)].id}`; };
    el('tipi')?.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      el('tipi').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
      cambia({ tipo: b.dataset.t });
    });
    disegna();
    scrollTo(0, s.y);
  }

  // ---------- scheda ----------
  const righe = coppie => { const r = coppie.filter(c => c[1]); return r.length ? `<dl class="dati">${r.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>` : ''; };
  const parte = (id, titolo, dentro, larga) => `<section class="parte${larga ? ' larga' : ''}" id="p-${id}"><h2>${titolo}</h2><div>${dentro}</div></section>`;
  const inAttesa = '<p class="attesa">Cerco online…</p>';
  function riempi(id, html) { const p = el(`p-${id}`); if (!p) return; if (html) p.lastElementChild.innerHTML = html; else p.remove(); }

  async function pagScheda(sez, id, vivo) {
    const S = SEZIONI[sez], tutti = await elenco(sez), posizione = tutti.findIndex(x => x.id === id), x = tutti[posizione];
    if (!vivo()) return;
    if (!x) { main.innerHTML = `<p class="vuoto">Questo titolo non è più sullo scaffale. <a href="#/${sez}">Torna ai ${S.nome.toLowerCase()}</a>.</p>`; return; }
    const d = await dettagli(sez, id, posizione);
    if (!vivo()) return;
    document.title = `${x.t} · Tre scaffali`;

    const persone = S.persone(x), vera = p => !/^(autori vari|various|artisti vari|aa\.? ?vv)/i.test(p);
    const chi = persone.map(p => vera(p) ? `<a href="#/${sez}?q=${encodeURIComponent(p)}">${esc(p)}</a>` : esc(p)).join(', ');
    const primo = persone.find(vera);
    const uguali = primo ? tutti.filter(y => y !== x && S.persone(y).includes(primo)) : [];

    main.innerHTML = `
      <a class="indietro" href="#/${sez}">Torna ai ${S.nome.toLowerCase()}</a>
      <article class="scheda">
        <div class="lato">${copertina(sez, x, true)}</div>
        <div><h1>${esc(x.t)}</h1>${chi ? `<p class="chi">${sez === 'film' ? 'di ' : ''}${chi}</p>` : ''}
          ${PAGINE[sez].html(x, d)}
          ${uguali.length ? parte('altri', `Di ${esc(primo)} ho anche`, `<div class="altri">${uguali.slice(0, 12).map(y => voce(sez, y)).join('')}</div>${uguali.length > 12 ? `<p style="margin-top:18px"><a href="#/${sez}?q=${encodeURIComponent(primo)}">Vedi tutti (${uguali.length + 1})</a></p>` : ''}`, true) : ''}
        </div>
      </article>`;
    osservaLocandine(main);
    main.querySelectorAll('[data-video]').forEach(b => b.addEventListener('click', () => {
      const s = el('schermo');
      s.className = 'schermo';
      s.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(b.dataset.video)}?autoplay=1" title="Video" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
      s.scrollIntoView({ block: 'center' });
    }));
    el('tutto-cast')?.addEventListener('click', e => { main.querySelectorAll('.elenco [hidden]').forEach(n => { n.hidden = false; }); e.target.remove(); });
    PAGINE[sez].online(x, d, primo, vivo);
  }

  async function biografia(nome, musica, vivo) {
    const p = nome ? await trovaPersona(nome, musica).catch(() => null) : null;
    if (vivo()) riempi('chi', p && `${p.foto ? `<img class="ritratto" src="${esc(p.foto)}" alt="${esc(nome)}">` : ''}${paragrafi(p.testo)}${fonteWiki(p.lang, p.titolo)}`);
  }

  function braniHTML(tr) {
    let totale = 0, quanti = 0;
    const r = tr.map(b => {
      if (b.type_ === 'heading') return `<li class="titolo">${esc(b.title)}</li>`;
      let n = b.position || '', t = b.title || '';
      const m = !n && t.match(/^([A-Z]{0,2}\d+[a-z]?|[A-Z]\d*)\.\s+(.*)$/);
      if (m) [, n, t] = m;
      const s = secondi(b.duration); totale += s; quanti++;
      return `<li><span class="n">${esc(n)}</span><span>${esc(t)}</span><span class="d">${durata(s)}</span></li>`;
    }).join('');
    return `<ol class="brani">${r}</ol><p class="fonte" style="margin-top:10px">${quanti} ${quanti === 1 ? 'brano' : 'brani'}${totale ? `, ${durata(totale)} in tutto` : ''}</p>`;
  }

  const PAGINE = {
    libri: {
      html: (x) => `
        ${righe([['Editore', esc(x.e)], ['Anno', x.y], ['Pagine', x.p ? `circa ${x.p}` : ''], ['In casa da', mese(x.da)]])}
        ${x.w ? `<div class="fuori">${link(`https://openlibrary.org/works/${x.w}`, 'Open Library')}</div>` : ''}
        ${parte('opera', 'Il libro', x.s ? paragrafi(x.s) : inAttesa)}
        ${parte('chi', "Chi l'ha scritto", inAttesa)}`,
      online: async (x, d, primo, vivo) => {
        biografia(primo, false, vivo);
        const [descr, voceLibro] = await Promise.all([
          x.w && !x.s ? conMemoria(`ol:${x.w}`, `https://openlibrary.org/works/${x.w}.json`, r => (r.description?.value || r.description || '').slice(0, 3000)).catch(() => '') : '',
          primo ? trovaOpera(x.t, primo, '', /romanzo|libro|saggio|raccolta|racconti|autobiograf|biografia|opera|novel|book|memoir|essay|poe/i, [], /(è|e'|is|was) (un|una|a|an|il|the)\b[^.]{0,60}\b(film|miniserie|serie televisiva|television series|album|singolo|videogioco)\b/i).catch(() => null) : null]);
        const wiki = voceLibro ? await voceIntera(voceLibro.lang, voceLibro.titolo, /^(note|notes|bibliografia|bibliography|collegamenti|external links|voci correlate|see also|altri progetti|references|further reading|edizioni)/i).catch(() => '') : '';
        if (!vivo()) return;
        if (x.s) {      // "Il libro" mostra il riassunto della collezione; Wikipedia, se c'e', va in una parte sua
          if (wiki) (el('p-chi') || el('p-opera')).insertAdjacentHTML('afterend', parte('approfondire', 'Per saperne di più', wiki));
          return;
        }
        const testo = descr.replace(/\r/g, '').split(/\n-{3,}|\(\[source|\[source|\n\*\*?Contains|\nContains:/i)[0].replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim();
        riempi('opera', (wiki || (testo ? `${paragrafi(testo)}<p class="fonte">Descrizione da ${link(`https://openlibrary.org/works/${x.w}`, 'Open Library')}.</p>` : '')) ||
          '<p>Su Open Library e Wikipedia non ho trovato una descrizione di questo libro.</p>');
      }
    },

    dischi: {
      html: (x, d) => {
        const brani = json(d.tr), video = json(d.v).filter(v => v.youtubeID), q = encodeURIComponent(`${x.a} ${x.t}`);
        const ruoli = new Map();      // un musicista, tutti i suoi strumenti
        lista(d.pf).forEach(p => { const [ruolo, ...nome] = p.split(' - '), n = (nome.join(' - ') || p).replace(/\s\(\d+\)$/, ''); ruoli.set(n, [...(ruoli.get(n) || []), nome.length ? ruolo : '']); });
        const musicisti = [...ruoli].map(([n, r]) => `<li>${esc(n)} <span>${esc(r.filter(Boolean).join(', '))}</span></li>`);
        return `
          ${righe([['Edizione', esc(x.y)], ['Genere', esc(lista(x.g).join(', '))], ['Composto da', esc(lista(d.co).join(', '))], ['Orchestra', esc(lista(d.or).join(', '))], ['Direzione', esc(lista(d.di).join(', '))], ['In casa da', mese(x.da)]])}
          <div class="fuori">${d.d ? link(`https://www.discogs.com/release/${encodeURIComponent(d.d)}`, 'Discogs') : ''}${link(`https://open.spotify.com/search/${q}`, 'Ascolta su Spotify')}${link(`https://www.youtube.com/results?search_query=${q}`, 'Cerca su YouTube')}</div>
          ${parte('brani', 'I brani', brani.length ? braniHTML(brani) : '<p>La lista dei brani di questo disco non è disponibile.</p>')}
          ${parte('opera', 'La storia del disco', inAttesa)}
          ${musicisti.length ? parte('musicisti', 'Chi suona', `<ul class="elenco">${musicisti.join('')}</ul>`) : ''}
          ${parte('chi', `Chi è ${esc(x.a)}`, inAttesa)}
          ${video.length ? parte('video', 'Da ascoltare', `<div id="schermo"></div><div class="video">${video.slice(0, 12).map(v => `<button type="button" data-video="${esc(v.youtubeID)}"><img src="https://i.ytimg.com/vi/${encodeURIComponent(v.youtubeID)}/mqdefault.jpg" alt="" loading="lazy">${esc(v.title)}</button>`).join('')}</div>`, true) : ''}`;
      },
      online: async (x, d, primo, vivo) => {
        biografia(primo, true, vivo);
        const titoli = json(d.tr).map(b => senzaParentesi(String(b.title).replace(/^[A-Z]{0,2}\d*[a-z]?\.\s+/, ''))).filter(b => b.length > 4 && b !== senzaParentesi(x.t)).slice(0, 12);
        const v = primo ? await trovaOpera(x.t, primo, 'album', /\b(album|disco|lp|ep|raccolta|compilation|colonna sonora|soundtrack|singolo|single|record)\b/i, titoli).catch(() => null) : null;
        const testo = v ? await voceIntera(v.lang, v.titolo).catch(() => '') : '';
        if (vivo()) riempi('opera', testo);
      }
    },

    film: {
      html: (x, d) => {
        const cast = json(d.c).filter(c => c?.actor).map(c => ({ ...c, character: /^(self|himself|herself|se stess)/i.test(c.character || '') || c.character === c.actor ? '' : c.character })), volti = cast.slice(0, 6), altri = cast.slice(6), q = encodeURIComponent(`${x.t} ${x.y || ''} trailer`);
        return `
          ${righe([['Anno', esc(x.y)], ['Durata', minuti(d.rt)], ['Genere', esc(lista(x.g).join(', '))], ['Ideata da', esc(d.cr)], ['Rete', esc(d.net)], ['Stagioni', esc(d.se)], ['Uscita', giorno(d.rd)], ['Lingue', esc(lista(d.l).join(', '))], ['Classificazione', esc(d.fr)], ['In casa da', mese(x.da)]])}
          <div class="fuori">${x.m ? link(`https://www.imdb.com/title/${encodeURIComponent(x.m)}/`, 'IMDb') : ''}${d.yt ? '' : link(`https://www.youtube.com/results?search_query=${q}`, 'Cerca il trailer')}</div>
          ${d.yt ? `<p style="margin:22px 0 0"><button type="button" class="pulsante" data-video="${esc(d.yt)}">Guarda il trailer</button></p><div id="schermo" style="margin-top:18px"></div>` : ''}
          ${d.s ? parte('trama', x.k === 'Concerti' ? 'Il concerto' : 'La trama', paragrafi(d.s)) : ''}
          ${volti.length ? parte('volti', x.k === 'Concerti' ? 'Sul palco' : 'I protagonisti', `<div class="volti">${volti.map(c => `<div><div class="foto" data-attore="${esc(c.actor)}" aria-hidden="true">${esc(c.actor.split(/\s+/).map(p => p[0]).slice(0, 2).join(''))}</div><b>${esc(c.actor)}</b><span>${esc(c.character)}</span></div>`).join('')}</div>`, true) : ''}
          ${altri.length ? parte('cast', 'Il resto del cast', `<ul class="elenco">${altri.map((c, i) => `<li${i > 19 ? ' hidden' : ''}>${esc(c.actor)} <span>${esc(c.character)}</span></li>`).join('')}</ul>${altri.length > 20 ? `<p style="margin-top:18px"><button type="button" class="pulsante" id="tutto-cast">Mostra tutti (${altri.length})</button></p>` : ''}`) : ''}
          ${parte('opera', 'Dietro le quinte', inAttesa)}`;
      },
      online: async (x, d, primo, vivo) => {
        const attori = json(d.c).filter(c => c?.actor).slice(0, 6).map(c => c.actor);
        immaginiPagine('en', attori, 300, 'free').then(f => { if (vivo()) main.querySelectorAll('[data-attore]').forEach(n => { const src = f[n.dataset.attore]; if (src) n.innerHTML = `<img src="${esc(src)}" alt="">`; }); }).catch(() => {});
        let v = null;
        if (x.m) { const w = (await vociFilm([x.m]).catch(() => ({})))[x.m]; if (w?.it || w?.en) v = w.it ? { lang: 'it', titolo: w.it } : { lang: 'en', titolo: w.en }; }
        v ||= await trovaOpera(x.t, primo || '', x.k === 'Concerti' ? 'concerto' : 'film', /film|concert|video|dvd|serie|series|miniserie|documentar/i).catch(() => null);
        const testo = v ? await voceIntera(v.lang, v.titolo).catch(() => '') : '';
        if (vivo()) riempi('opera', testo);
      }
    }
  };

  // ---------- navigazione ----------
  history.scrollRestoration = 'manual';
  let giro = 0, qui = { sez: '', id: '' };
  async function vai() {
    const mio = ++giro, vivo = () => mio === giro;
    if (qui.sez && !qui.id) stato(qui.sez).y = scrollY;
    const [percorso, query] = location.hash.replace(/^#\/?/, '').split('?');
    const [sez, id] = percorso.split('/').map(decodeURIComponent);
    const q = query ? new URLSearchParams(query).get('q') : null;
    const buona = Object.hasOwn(SEZIONI, sez), cambiata = qui.sez !== (buona ? sez : '') || qui.id !== (id || '');
    qui = { sez: buona ? sez : '', id: buona && id || '' };
    if (buona) corpo.dataset.sezione = sez; else delete corpo.dataset.sezione;
    document.querySelectorAll('#testata nav a').forEach(a => { if (a.dataset.sez === sez) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    fine?.disconnect();
    try {
      if (!buona) await pagHome(vivo); else if (id) await pagScheda(sez, id, vivo); else await pagElenco(sez, q, vivo);
      if (vivo() && (!buona || id)) scrollTo(0, 0);
      if (vivo() && cambiata && mio > 1) main.focus({ preventScroll: true });
    } catch (e) {
      console.error(e);
      if (vivo()) main.innerHTML = `<p class="vuoto">${location.protocol === 'file:' ? 'Aperto così, come file, il sito non può leggere i suoi dati: avvia serve.ps1 e vai su http://localhost:8080.' : 'Non riesco a leggere i dati del sito. Controlla la connessione e ricarica la pagina.'}</p>`;
    }
  }
  addEventListener('hashchange', vai);
  document.querySelector('.salta').addEventListener('click', e => { e.preventDefault(); main.focus(); });
  vai();
})();
