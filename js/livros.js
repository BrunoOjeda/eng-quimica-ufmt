/* Livros: PDFs guardados no navegador, índice automático (capítulos, exemplos, soluções e revisões),
   leitor de páginas e recortes para fazer os exemplos com a solução coberta. */
'use strict';

/* ---------- pdf.js ---------- */
const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/', PDFJS_DADOS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/';
let pdfjsPromessa = null;
function carregarPdfjs(){
  if (!pdfjsPromessa) pdfjsPromessa = carregarScript(PDFJS + 'pdf.min.js').then(() => {
    if (!window.pdfjsLib) throw new Error('pdf.js');
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
    return window.pdfjsLib;
  }).catch(e => { pdfjsPromessa = null; throw e; });
  return pdfjsPromessa;
}
/* Lê do arquivo só os pedaços necessários: um livro grande não precisa caber inteiro na memória. */
async function abrirPdf(blob){
  const lib = await carregarPdfjs();
  class Faixa extends lib.PDFDataRangeTransport {
    requestDataRange(ini, fim){
      blob.slice(ini, fim).arrayBuffer().then(b => this.onDataRange(ini, new Uint8Array(b))).catch(e => console.warn('pdf', e));
    }
  }
  const inicio = new Uint8Array(await blob.slice(0, 1 << 18).arrayBuffer());
  return lib.getDocument({range: new Faixa(blob.size, inicio), isEvalSupported: false, disableAutoFetch: true, disableStream: true, rangeChunkSize: 1 << 18,
    cMapUrl: PDFJS_DADOS + 'cmaps/', cMapPacked: true, standardFontDataUrl: PDFJS_DADOS + 'standard_fonts/'}).promise;
}

/* ---------- biblioteca (IndexedDB) ---------- */
function abrirBanco(){
  return new Promise((res, rej) => {
    const r = indexedDB.open(LS + 'biblioteca', 1);
    r.onupgradeneeded = () => { for (const s of ['livros', 'indices', 'textos']) r.result.createObjectStore(s, {keyPath: 'id'}); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function noBanco(loja, modo, fn){
  const db = await abrirBanco();
  try {
    return await new Promise((res, rej) => {
      const t = db.transaction(loja, modo), q = fn(t.objectStore(loja));
      t.oncomplete = () => res(q ? q.result : undefined);
      t.onerror = t.onabort = () => rej(t.error);
    });
  } finally { db.close(); }
}
const Bib = new Map();      // arquivo -> {id, nome, tam, em, livros: [ids da bibliografia], discs: [ids], titulo}
const Indices = new Map();  // arquivo -> índice automático
let bibOk = true;
async function carregarBib(){
  try {
    for (const x of await noBanco('livros', 'readonly', s => s.getAll())){ const {blob, ...r} = x; Bib.set(x.id, r); }
    for (const x of await noBanco('indices', 'readonly', s => s.getAll())) Indices.set(x.id, x);
  } catch (e) { console.warn('biblioteca', e); bibOk = false; }
}
/* O mesmo PDF recebe o mesmo código em qualquer navegador, e o progresso dos exemplos acompanha. */
async function codigoArquivo(f){
  const pedacos = await Promise.all([f.slice(0, 65536).arrayBuffer(), f.slice(Math.max(0, f.size - 65536)).arrayBuffer()]);
  let a = 0xdeadbeef ^ f.size, b = 0x41c6ce57 ^ f.size;
  for (const p of pedacos) for (const c of new Uint8Array(p)){ a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 'f' + (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
async function guardarPdf(f, dados){
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  const id = await codigoArquivo(f), antes = Bib.get(id);
  const junta = (a, b) => Array.from(new Set([...(a || []), ...(b || [])]));
  const rec = {id, nome: f.name.replace(/\.pdf$/i, ''), tam: f.size, em: Date.now(), titulo: dados.titulo || (antes && antes.titulo) || '',
    livros: junta(antes && antes.livros, dados.livros), discs: junta(antes && antes.discs, dados.discs)};
  // um livro da lista aponta para um arquivo só: o mais recente
  for (const outro of Bib.values()) if (outro.id !== id && outro.livros.some(l => rec.livros.includes(l))){
    outro.livros = outro.livros.filter(l => !rec.livros.includes(l));
    await atualizarFicha(outro);
  }
  await noBanco('livros', 'readwrite', s => s.put(Object.assign({}, rec, {blob: f})));
  Bib.set(id, rec);
  return id;
}
async function atualizarFicha(rec){
  const v = await noBanco('livros', 'readonly', s => s.get(rec.id));
  if (v) await noBanco('livros', 'readwrite', s => s.put(Object.assign(v, rec)));
}
async function apagarPdf(id){
  await fecharLivro(id);
  for (const loja of ['livros', 'indices', 'textos']) await noBanco(loja, 'readwrite', s => s.delete(id));
  Bib.delete(id); Indices.delete(id); limparIndice(id);
}
const arquivoDe = livro => { for (const x of Bib.values()) if (x.livros.includes(livro)) return x; return null; };
function tituloArquivo(id){
  const x = Bib.get(id); if (!x) return '';
  if (x.titulo) return x.titulo;
  if (x.livros.length) return refLivro(x.livros[0]).replace(/, volume \d+(?=:|$)/, x.livros.length > 1 ? '' : '$&');
  return x.nome;
}
/* PDFs que servem a uma disciplina: primeiro o escolhido, depois os da bibliografia, o livro em que os resumos se baseiam e os avulsos. */
function pdfsDaDisc(d){
  const vistos = new Set(), r = [];
  const poe = x => { if (x && !vistos.has(x.id)){ vistos.add(x.id); r.push(x); } };
  poe(Bib.get(pref().principal[d.id]));
  for (const l of [d.principal, ...d.apoio, ...(d.basica || []), (COM_CONTEUDO[d.id] || {}).livro]) if (l) poe(arquivoDe(l));
  for (const x of Bib.values()) if (x.discs.includes(d.id)) poe(x);
  return r;
}
const pdfAtivo = d => pdfsDaDisc(d)[0] || null;

/* Palpite de qual livro da lista é o arquivo, pelo nome e pelas primeiras páginas. */
function adivinharLivro(texto, preferidos){
  const t = ' ' + norm(texto) + ' ';
  let melhor = null;
  for (const [id, b] of Object.entries(LIVROS)){
    const autores = norm(b.a).split(' ').filter(w => w.length > 3 && w !== 'outros'), titulo = b.k.filter(k => !autores.includes(k));
    const na = autores.filter(w => t.includes(' ' + w + ' ')).length, nt = titulo.filter(w => t.includes(' ' + w + ' ')).length;
    if (!na && nt < Math.max(3, titulo.length - 1)) continue;
    let pts = na * 3 + nt * 1.5 - (titulo.length - nt) * 0.4 + (preferidos && preferidos.includes(id) ? 2.5 : 0);
    if (b.v) pts += new RegExp(' (v|vol|volume|tomo) ?' + b.v + ' ').test(t) ? 2 : / (v|vol|volume|tomo) ?\d /.test(t) ? -2 : b.v === 1 ? 0.2 : 0;
    if (pts >= 4 && (!melhor || pts > melhor.pts)) melhor = {id, pts};
  }
  return melhor ? melhor.id : null;
}
/* Outros volumes da mesma obra: um PDF pode trazer todos juntos. */
function outrosVolumes(id){
  const b = LIVROS[id]; if (!b || !b.v) return [];
  const base = s => norm(s).replace(/volume \d+.*/, '');
  return Object.keys(LIVROS).filter(x => x !== id && LIVROS[x].v && LIVROS[x].a === b.a && base(LIVROS[x].t) === base(b.t));
}

const docs = new Map();  // arquivo -> promessa do documento aberto
function abrirLivro(id){
  if (!docs.has(id)){
    if (docs.size >= 2) fecharLivro(docs.keys().next().value);
    const p = noBanco('livros', 'readonly', s => s.get(id)).then(r => { if (!r) throw new Error('sem arquivo'); return abrirPdf(r.blob); });
    p.catch(() => docs.delete(id));
    docs.set(id, p);
  }
  return docs.get(id);
}
async function fecharLivro(id){
  const p = docs.get(id); if (!p) return;
  docs.delete(id);
  for (const k of Array.from(analises.keys())) if (k.startsWith(id + '|')) analises.delete(k);
  try { (await p).destroy(); } catch (e) {}
}

/* ---------- leitura de uma página: linhas, colunas e fontes ---------- */
const analises = new Map();
async function analisar(id, doc, p){
  const k = id + '|' + p;
  if (!analises.has(k)){
    if (analises.size > 24) analises.delete(analises.keys().next().value);
    analises.set(k, doc.getPage(p).then(lerPagina));
  }
  return analises.get(k);
}
const colarLetras = s => /^(?:\S\s){4,}\S/.test(s) ? s.replace(/(\S) (?=\S(?: |$))/g, '$1').replace(/ {2,}/g, ' ') : s;
const semSimbolo = s => s.replace(/^[^A-Za-zÀ-ú0-9§(]+/, '');
const percentil = (l, q) => l.length ? l.slice().sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * q))] : 0;
async function lerPagina(page){
  const vp = page.getViewport({scale: 1}), W = vp.width, H = vp.height;
  const tc = await page.getTextContent(), T = window.pdfjsLib.Util;
  const itens = [];
  for (const t of tc.items){
    const str = (t.str || '').replace(/[\u0000-\u001f\u007f-\u009f\ufffd\u00ad]/g, '');
    if (!str.trim()) continue;
    const m = T.transform(vp.transform, t.transform);
    if (Math.abs(m[1]) > Math.abs(m[0])) continue;  // texto na vertical
    itens.push({x: m[4], y: m[5], w: t.width, h: Math.hypot(m[2], m[3]) || t.height || 10, s: str, f: t.fontName});
  }
  itens.sort((a, b) => a.y - b.y || a.x - b.x);
  const fileiras = [];
  let f = null;
  for (const t of itens){
    if (f && Math.abs(t.y - f.y) <= 0.45 * Math.max(t.h, f.h)){ f.it.push(t); if (t.h > f.h){ f.h = t.h; f.y = t.y; } }
    else fileiras.push(f = {y: t.y, h: t.h, it: [t]});
  }
  const segs = [];
  for (const fi of fileiras){
    fi.it.sort((a, b) => a.x - b.x);
    let s = null;
    for (const t of fi.it){
      const folga = s ? t.x - s.fim : 0;
      if (s && folga <= Math.max(7, 0.95 * t.h)){
        s.s += (folga > 0.12 * t.h && !s.s.endsWith(' ') && !t.s.startsWith(' ') ? ' ' : '') + t.s;
        s.fim = Math.max(s.fim, t.x + t.w); s.h = Math.max(s.h, t.h);
      } else segs.push(s = {x: t.x, y: fi.y, h: t.h, fim: t.x + t.w, s: t.s, f: t.f});
    }
  }
  return {W, H, segs, calha: acharCalha(segs, W), linhas: null};
}
/* Calha entre duas colunas de texto: quase nada a atravessa e os dois lados têm largura parecida
   (uma margem com notas ou figuras não conta como coluna). */
function acharCalha(segs, W){
  if (segs.length < 16) return null;
  const letras = segs.reduce((n, s) => n + s.s.length, 0);
  let menor = Infinity, xs = [];
  for (let x = W * 0.38; x <= W * 0.62; x += 2){
    let cruza = 0, esq = 0, dir = 0;
    for (const s of segs){ if (s.x < x - 2 && s.fim > x + 2) cruza += s.s.length; else if (s.fim <= x + 2) esq++; else dir++; }
    if (esq < 8 || dir < 8 || cruza > letras * 0.1) continue;
    if (cruza < menor){ menor = cruza; xs = [x]; } else if (cruza === menor) xs.push(x);
  }
  if (!xs.length) return null;
  const c = xs[Math.floor(xs.length / 2)];
  const a = c - percentil(segs.filter(s => s.fim <= c + 2).map(s => s.x), 0.1), b = percentil(segs.filter(s => s.x >= c - 2).map(s => s.fim), 0.9) - c;
  return Math.min(a, b) >= 0.62 * Math.max(a, b) && Math.min(a, b) >= 0.24 * W ? c : null;
}
/* Junta os pedaços em linhas de leitura: coluna da esquerda inteira, depois a da direita. */
function montarLinhas(segs, calha){
  const m = new Map();
  for (const s of segs){
    const c = calha && s.x >= calha - 2 ? 1 : 0, k = c + '|' + s.y;
    if (!m.has(k)) m.set(k, {c, y: s.y, h: 0, segs: []});
    const l = m.get(k); l.segs.push(s); l.h = Math.max(l.h, s.h);
  }
  const ls = Array.from(m.values()).sort((a, b) => a.c - b.c || a.y - b.y);
  let ant = null;
  for (const l of ls){
    l.x = l.segs[0].x; l.fim = l.segs[l.segs.length - 1].fim; l.f = l.segs[0].f;
    l.s = l.segs.map(s => s.s.trim()).join(' ');
    l.folga = ant && ant.c === l.c ? l.y - ant.y : 99;
    ant = l;
  }
  return ls;
}

/* ---------- índice automático do livro ---------- */
const VERSAO_INDICE = 6;
const RE_EX = /^(problemas?[\s\-–]*exemplo|exemplo(?:\s+(?:resolvido|trabalhado|ilustrativo|pr[áa]tico))?|exerc[íi]cio\s+resolvido|problema\s+resolvido|worked\s+example|(?:sample|solved)\s+(?:problem|exercise)|example|ilustra[çc][ãa]o)(?![a-zà-ú])\s*(?:n[.ºo°]*\s*)?((?:\d{1,3}|[A-Z](?=\s?[.\-–—]\s?\d))(?:\s?[.\-–—]\s?\d{1,3}){0,2}[A-Za-z]?(?![A-Za-zà-ú]))?\s*[.:\-–—)|]*\s*(.*)$/i;
const RE_SOL = /^(solu[çc][ãa]o|resolu[çc][ãa]o|solution|resposta|id[ée]ias?[\s-]*chaves?|key ideas?)(?![a-zà-ú])/i;
const RE_FIM = /^(problemas? pr[áa]ticos?|practice (problem|exercise)|exerc[íi]cios? (propostos?|de fixa[çc][ãa]o|de aprendizagem|pr[áa]ticos?|de acompanhamento)|para praticar|pratique|teste (seu|sua|r[áa]pido|a sua)|autoteste|self[- ]?test|check your|verifique (seu|sua)|quick check|agora tente|agora [ée] sua vez|skill assessment|exerc[íi]cio de avalia[çc][ãa]o)(?![a-zà-ú])/i;
const RE_CAP = /^\s*(?:(cap[íi]tulo|cap\.?|chapter|ch\.?|unidade|m[óo]dulo)\s*)?(\d{1,2}|[IVXL]{1,6}(?=[\s.:–—\-]))(?!\s?[.\-–]?\d)\s*[.:\-–—)|]*\s*(.*)$/i;
const RE_SEC = /^\s*(?:(?:se[çc][ãa]o|section|§)\s*)?(\d{1,2}|[A-H])\s?[.\-–]\s?(\d{1,2})(?!\s?[.\-–]?\d)\s*[.:\-–—)|]*\s*(.*)$/i;
const RE_DENTRO = /^(an[áa]lise|discuss|hip[óo]tese|suposi|propriedade|coment|verifica|passo|step|etapa|solu|resolu|c[áa]lcul|dados|objetiv|estrat[ée]g|avalia|resposta|nota|observa|conclus|figura|fig\.|figure|tabela|table|parte|item|lembre|aten[çc]|dica|assum|analysis|discussion|comment|given|find|plan|check|schematic|esquema|determinar?|enunciado)/i;
const TIPOS_REV = [
  ['resumo', /^(resumo( e revis[ãa]o)?( do cap[íi]tulo)?( \d+)?( e .{3,40})?|revis[ãa]o( e resumo)?( do cap[íi]tulo)?( \d+)?|em resumo|recapitula[çc][ãa]o|pontos( principais| importantes| chave)|(chapter |key )?(summary|review)( and .{3,40})?|chapter \d+ (summary|review)|key (ideas|points|equations|concepts|terms)( and .{3,30})?|equa[çc][õo]es[ -]chave|f[óo]rmulas importantes|termos (chave|importantes|e conceitos importantes)|(resumo|revis[ãa]o) dos? .{4,30})$/i],
  ['conceitos', /^(concept (check|questions)|verifica[çc][ãa]o (de|dos) conceitos|quest[õo]es( conceituais| de revis[ãa]o| te[óo]ricas| para (discuss[ãa]o|revis[ãa]o))?|perguntas( de revis[ãa]o| conceituais)?|review questions|true.false quiz|testes? conceitua(l|is)|verdadeiro ou falso)$/i],
  ['problemas', /^(problemas( propostos| suplementares| de revis[ãa]o| selecionados| do cap[íi]tulo)?|exerc[íi]cios( propostos| de revis[ãa]o| selecionados| adicionais| do cap[íi]tulo| de fixa[çc][ãa]o)?|(review |end of chapter |supplementary )?(problems|exercises)|problems plus)$/i],
];
function tipoRevisao(s){
  const t = semSimbolo(colarLetras(s.trim())).replace(/^\d{1,2}([.\-–]\d{1,2})?[\s.:\-–—]+/, '').replace(/[\s.:]+$/, '').replace(/[-–]/g, ' ');
  if (t.length < 5 || t.length > 70) return null;
  for (const [tipo, re] of TIPOS_REV) if (re.test(t)) return tipo;
  return null;
}
const ROM = {I: 1, V: 5, X: 10, L: 50};
function numCap(s){
  if (/^\d+$/.test(s)) return Number(s);
  let n = 0; const u = s.toUpperCase();
  for (let i = 0; i < u.length; i++) n += ROM[u[i]] < (ROM[u[i + 1]] || 0) ? -ROM[u[i]] : ROM[u[i]];
  return n;
}
const depois = (a, b) => a.p - b.p || (a.c || 0) - (b.c || 0) || (a.y || 0) - (b.y || 0);  // ordem de leitura
/* aceita versaletes mal convertidos, como "eXeMPLO" */
const maiuscula = s => (s.match(/[A-ZÀ-Ú]/g) || []).length >= Math.max(2, 0.4 * (s.match(/[A-Za-zÀ-ú]/g) || []).length);
const tituloLimpo = s => { const t = s.replace(/^[^A-Za-zÀ-ú0-9(]+/, '').replace(/\s+/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
/* Maior sequência crescente (1, 2, 3…; um volume 2 pode começar no 9), com saltos pequenos. */
function sequencia(lista, salto){
  const melhor = lista.map(() => 1), antes = lista.map(() => -1);
  let fim = -1;
  for (let i = 0; i < lista.length; i++){
    for (let j = Math.max(0, i - 400); j < i; j++){
      const d = lista[i].n - lista[j].n;
      if (d > 0 && d <= salto && melhor[j] + 1 > melhor[i]){ melhor[i] = melhor[j] + 1; antes[i] = j; }
    }
    if (fim < 0 || melhor[i] > melhor[fim]) fim = i;
  }
  const r = [];
  for (let i = fim; i >= 0; i = antes[i]) r.unshift(lista[i]);
  return r;
}

async function lerSumario(doc){
  const raiz = await doc.getOutline(); if (!raiz) return [];
  const r = [], memo = new Map();
  async function pagina(dest){
    try {
      const d = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
      if (!Array.isArray(d) || d[0] == null) return null;
      if (typeof d[0] === 'number') return d[0] + 1;
      const k = d[0].num + '-' + d[0].gen;
      if (!memo.has(k)) memo.set(k, doc.getPageIndex(d[0]).then(i => i + 1));
      return await memo.get(k);
    } catch (e) { return null; }
  }
  async function desce(lista, nivel){
    const ps = await Promise.all(lista.map(x => pagina(x.dest)));
    for (let i = 0; i < lista.length; i++){
      const t = (lista[i].title || '').replace(/[\u0000-\u001f\u00ad]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (ps[i] && t) r.push({nivel, t, p: ps[i]});
      if (lista[i].items && lista[i].items.length && nivel < 4) await desce(lista[i].items, nivel + 1);
    }
  }
  await desce(raiz, 1);
  return r;
}
const FORA_DO_MIOLO = /^(capa|contracapa|front cover|back cover|cover|folha de rosto|title page|copyright|sum[áa]rio|[íi]ndice|index|contents|table of contents|pref[áa]cio|preface|agradecimentos|dedicat[óo]ria|refer[êe]ncias|bibliogra|ap[êe]ndice|appendi|anexo|respostas|answers|gloss[áa]rio|cr[ée]ditos|sobre o|about the|to the |ao (estudante|aluno|leitor|professor)|nota|material suplementar|encarte|orelha|lista de)/i;
function capitulosDoSumario(sum, total){
  if (sum.length < 3) return [];
  const niveis = {};
  for (const x of sum){
    const m = RE_CAP.exec(x.t);
    if (m && !RE_SEC.test(x.t) && (m[1] || (/^\d/.test(m[2]) && m[3] && !FORA_DO_MIOLO.test(m[3])))) (niveis[x.nivel] = niveis[x.nivel] || []).push({x, n: numCap(m[2]), t: m[3]});
  }
  let caps = [];
  for (const nv of [1, 2, 3, 4]) if (niveis[nv] && niveis[nv].length >= 3){
    caps = sequencia(niveis[nv], 6).map(c => ({n: String(c.n), t: c.t || c.x.t, p: c.x.p, nivel: nv}));
    if (caps.length >= 3) break;
    caps = [];
  }
  // trecho de livro com um ou dois capítulos numerados, cada um com seções numeradas embaixo
  if (!caps.length && niveis[1] && sum.some(x => x.nivel > 1 && RE_SEC.test(x.t))) caps = niveis[1].map(c => ({n: String(c.n), t: c.t || c.x.t, p: c.x.p, nivel: 1}));
  if (!caps.length) for (const nv of [1, 2]){  // capítulos sem número
    const l = sum.filter(x => x.nivel === nv && !FORA_DO_MIOLO.test(x.t));
    if (l.length >= 4 && l.length <= 60 && (l[l.length - 1].p - l[0].p) / l.length >= 5){ caps = l.map(x => ({n: '', t: x.t, p: x.p, nivel: nv})); break; }
  }
  if (!caps.length) return [];
  const nv = caps[0].nivel;
  caps.forEach((c, i) => {
    const prox = caps[i + 1] ? caps[i + 1].p : null;
    const irmao = sum.find(x => x.nivel <= nv && x.p > c.p && !(prox && x.p >= prox));
    c.fim = prox ? prox - 1 : irmao ? irmao.p - 1 : total;
    c.secs = []; c.revs = [];
    const vistos = new Set();
    for (const x of sum){
      if (x.nivel <= nv || x.p < c.p || x.p > c.fim) continue;
      const m = RE_SEC.exec(x.t), tipo = tipoRevisao(x.t);
      if (tipo) c.revs.push({tipo, t: x.t, p: x.p, c: 0, y: 0, nv: x.nivel});
      else if (m && (!c.n || m[1] === c.n) && !vistos.has(m[1] + '.' + m[2])){ vistos.add(m[1] + '.' + m[2]); c.secs.push({n: m[1] + '.' + m[2], t: m[3] || x.t, p: x.p, c: 0, y: 0}); }
      else if (!m && x.nivel === nv + 1 && !FORA_DO_MIOLO.test(x.t)) c.secs.push({n: '', t: x.t, p: x.p, c: 0, y: 0});
    }
    delete c.nivel;
  });
  return caps;
}
/* Sem sumário no PDF: lê o sumário impresso nas primeiras páginas e acha a diferença entre a página do livro e a do PDF. */
function capitulosDoImpresso(toc, cabecas, total){
  const secs = [], caps = [];
  for (const l of toc){
    const m = /^(.*?\D)[\s.·…_]*\s(\d{1,4})$/.exec(l.s); if (!m) continue;
    const pg = Number(m[2]), corpo = m[1].replace(/[\s.·…_]+$/, '');
    const s = RE_SEC.exec(corpo), c = s ? null : RE_CAP.exec(corpo);
    if (s && s[3].length > 2) secs.push({n: s[1] + '.' + s[2], t: s[3], pg, p0: l.p});
    else if (c && /^\d/.test(c[2]) && c[3].length > 2) caps.push({n: String(numCap(c[2])), t: c[3], pg});
  }
  if (secs.length < 6) return [];
  const ultToc = Math.max(...secs.map(s => s.p0)), votos = new Map();
  for (const s of secs) for (const h of cabecas) if (h.n === s.n && h.p > ultToc && norm(h.t).slice(0, 12) === norm(s.t).slice(0, 12)){ const d = h.p - s.pg; votos.set(d, (votos.get(d) || 0) + 1); }
  let dif = null, q = 2;
  for (const [d, v] of votos) if (v > q){ dif = d; q = v; }
  if (dif == null) return [];
  const m = new Map();
  for (const s of secs){
    const p = s.pg + dif, n = s.n.split('.')[0]; if (p < 1 || p > total) continue;
    if (!m.has(n)){ const c = caps.find(x => x.n === n); m.set(n, {n, t: c ? c.t : 'Capítulo ' + n, p: c && c.pg + dif <= p && c.pg + dif > p - 25 ? c.pg + dif : p, secs: [], revs: []}); }
    const k = m.get(n); if (!k.secs.some(x => x.n === s.n) && !tipoRevisao(s.t)) k.secs.push({n: s.n, t: s.t, p, c: 0, y: 0});
  }
  return Array.from(m.values()).filter(c => /^\d/.test(c.n));
}
/* Último recurso: títulos "Capítulo N" no texto ou, sem eles, a numeração dos exemplos. */
function capitulosDoTexto(cabCap, exs, paginas){
  const porPag = {};
  for (const h of cabCap) (porPag[h.p] = porPag[h.p] || new Set()).add(h.n);
  let caps = sequencia(cabCap.filter(h => porPag[h.p].size < 3).sort(depois), 3).map(h => ({n: String(h.n), t: h.t || paginas[h.p] || 'Capítulo ' + h.n, p: h.p, secs: [], revs: []}));
  if (caps.length < 3){
    const l = exs.map(e => ({n: Number((/^(\d{1,2})[.\-]/.exec(e.n) || [])[1]), p: e.p})).filter(x => x.n);
    caps = sequencia(l, 3).map(x => ({n: String(x.n), t: 'Capítulo ' + x.n, p: x.p, secs: [], revs: []}));
  }
  return caps.length >= 2 ? caps : [];
}
/* O sumário impresso costuma sair incompleto (duas colunas, linhas quebradas): os títulos achados no texto corrigem páginas e completam o que falta. */
function completarImpresso(caps, doTexto, cabCap){
  const porCap = new Map();
  for (const h of doTexto){ const n = h.n.split('.')[0]; if (/^\d/.test(n)) (porCap.get(n) || porCap.set(n, []).get(n)).push(h); }
  for (const [n, l] of porCap){
    let c = caps.find(x => x.n === n);
    if (!c){ if (l.length < 2) continue; caps.push(c = {n, t: 'Capítulo ' + n, p: l[0].p, secs: [], revs: []}); }
    for (const h of l){
      const s = c.secs.find(x => x.n === h.n);
      if (!s) c.secs.push({n: h.n, t: h.t, p: h.p, c: h.c, y: h.y}); else if (Math.abs(s.p - h.p) <= 3) s.p = h.p;
    }
    c.p = Math.min(...c.secs.map(s => s.p));
    const cab = cabCap.filter(x => String(x.n) === n && x.p <= c.p && x.p > c.p - 6).pop();
    if (cab){ c.p = cab.p; if (/^Capítulo \d+$/.test(c.t)) c.t = cab.t || (cab.prox && cab.prox.h > 14 ? cab.prox.s : c.t); }
  }
}
function fecharCapitulos(caps, total){
  caps.sort((a, b) => a.p - b.p);
  caps.forEach((c, i) => { const lim = caps[i + 1] ? Math.max(c.p, caps[i + 1].p - 1) : total; c.fim = c.fim && c.fim <= lim ? c.fim : lim; });
  return caps;
}
/* Títulos de seção no texto: o estilo (tamanho) cujos números seguem em ordem e não se amontoam na página, como fazem os problemas. */
function secoesDoTexto(cand){
  const grupos = new Map();
  for (const x of cand){ const k = Math.round(x.h * 2) / 2; (grupos.get(k) || grupos.set(k, []).get(k)).push(x); }
  let melhor = [], nota = 0;
  for (const [h, l] of grupos){
    const pags = new Set(l.map(x => x.p)).size; if (l.length / pags > 1.8) continue;
    const porCap = new Map();
    for (const x of l.sort(depois)){ const [c, n] = x.n.split('.'); (porCap.get(c) || porCap.set(c, []).get(c)).push({n: Number(n), x}); }
    const ok = [];
    for (const v of porCap.values()){ const s = sequencia(v, 2); if (s[0].n <= 2 && s.length >= 2) ok.push(...s.map(y => y.x)); }
    const pts = ok.length * h * h;
    if (ok.length >= 4 && pts > nota){ nota = pts; melhor = ok; }
  }
  return melhor;
}

/* Livros da bibliografia que circulam sem marcadores, ou com marcadores incompletos. Linhas "título|página do PDF"; "-" no início marca seção.
   Só vale para o arquivo com o mesmo número de páginas. */
const MAPAS = {
  peters: {total: 923, sempre: true, m: `1. Introdução ao projeto de instalações|15
-Projeto em engenharia química|16
-Considerações gerais do projeto e estimativa de custos|18
-Fatores que afetam a rentabilidade|19
-Projeto ótimo|20
-Considerações práticas no projeto|23
-A abordagem do projeto|25
2. Desenvolvimento do projeto de processo|27
-Procedimento de um projeto|28
-Informações de projeto na literatura|33
-Diagramas de fluxo|34
-Projeto preliminar|36
-Comparação de processos diferentes|48
-Projeto e especificação de equipamentos|50
-Ampliação de escala|50
-Fatores de segurança|53
-Folhas de especificação|54
-Materiais de construção|56
3. Considerações gerais de projeto|61
-Riscos à saúde e segurança|61
-Prevenção de perdas|76
-Proteção ambiental|89
-Localização da planta|105
-Arranjo físico da planta|109
-Operação e controle da planta|110
-Utilidades|112
-Projeto estrutural|113
-Armazenamento|114
-Manuseio de materiais|115
-Patentes|116
4. Projeto auxiliado por computador|124
-Planilhas eletrônicas|126
-Programas de projeto de equipamentos e de propriedades|131
-Síntese de processos|131
-Simuladores de fluxograma|139
-Graus de liberdade|142
-Reciclo e ordem de cálculo|144
5. Contabilidade de custos e ativos|151
-Procedimento contábil|152
-Balanço patrimonial|154
-Demonstração de resultado|156
-Métodos de contabilidade de custos|159
6. Estimativa de custos|164
-Fluxo de caixa de operações industriais|164
-Fatores que afetam investimento e custos de produção|168
-Investimento de capital: fixo e circulante|171
-Estimativa do investimento de capital|172
-Índices de custo|177
-Componentes do investimento fixo|180
-Métodos para estimar o investimento|193
-Estimativa do custo total do produto|206
-Custos diretos de produção|211
-Encargos fixos|218
-Custos gerais da planta e administrativos|219
-Distribuição, pesquisa e financiamento|221
-Lucro bruto e ponto de equilíbrio|222
7. Juros e custos do investimento|230
-Tipos de juros|230
-Taxas nominal e efetiva|232
-Juros contínuos|236
-Valor presente e desconto|239
-Anuidades|240
-Perpetuidades e custo capitalizado|244
-Fluxo de caixa contínuo|246
-Custo do capital|260
8. Impostos e seguros|267
-Tipos de impostos|267
-Imposto de renda|268
-Seguros|276
9. Depreciação|281
-Tipos de depreciação|283
-Vida útil|284
-Valor residual e valor contábil|290
-Métodos de depreciação|292
-Avaliação dos métodos de depreciação|305
10. Rentabilidade, alternativas de investimento e substituição|309
-Padrões de rentabilidade e custo do capital|310
-Bases para avaliar a rentabilidade|311
-Taxa de retorno sobre o investimento|312
-Fluxo de caixa descontado|315
-Valor presente líquido|318
-Custo capitalizado|322
-Tempo de retorno do capital|323
-Retornos aceitáveis|328
-Alternativas de investimento|329
-Investimento incremental|334
-Comparação das medidas de rentabilidade|337
-Substituição de equipamentos|343
11. Projeto ótimo e estratégia de projeto|355
-Custos incrementais e considerações práticas|356
-Condição ótima com uma variável|358
-Condição ótima com duas ou mais variáveis|359
-Ponto de equilíbrio e programa de produção|363
-Taxa ótima de produção|364
-Operações cíclicas|367
-Diâmetro econômico de tubulação|375
-Vazão ótima de água de resfriamento|382
-Razão de refluxo ótima|385
-Programação linear|390
-Algoritmo simplex|402
-Programação dinâmica|407
-Multiplicadores de Lagrange|416
-Método da descida mais íngreme|417
12. Seleção de materiais e fabricação de equipamentos|435
13. O relatório de projeto|466
14. Transferência e manuseio de materiais: projeto e custos|492
-Bombas e tubulações|493
-Efeitos do atrito|500
-Padrões e projeto de tubulações|506
-Custos de tubulações|511
-Bombas|529
-Medição de vazão|548
-Tanques, vasos de pressão e armazenamento|550
-Filtros|557
-Outros equipamentos|570
15. Equipamentos de transferência de calor: projeto e custos|593
-Teoria básica|594
-Coeficientes globais e força motriz média|599
-Coeficientes de película|606
-Perda de carga em trocadores|610
-Seleção de trocadores|620
-Custos de trocadores|629
-Projeto ótimo de trocadores|635
-Métodos gerais de projeto|656
16. Transferência de massa e reatores: projeto e custos|663
-Contatores de estágios finitos|665
-Velocidade máxima do vapor|670
-Eficiência de pratos e colunas|675
-Perda de carga em pratos|681
-Torres de recheio|701
-Comparação entre pratos e recheio|720
-Custos de equipamentos de transferência de massa|721
-Secadores|727
-Reatores|728
17. Análise estatística no projeto|754`},
  shreve: {total: 119, m: `1. Processamento químico|14
-Operações unitárias e conversões químicas|14
-Fontes de informação|17
2. Processamento químico e o trabalho do engenheiro químico|19
-Dados químicos fundamentais: rendimento e conversão|20
-Processos contínuos e descontínuos|21
-Fluxogramas|21
-Seleção do processo químico, projeto e operação|22
-Controle e instrumentação dos processos químicos|23
-Economia dos processos químicos|24
-Avaliação do mercado|27
-Localização da fábrica|29
-Segurança: riscos de incêndio ou de materiais tóxicos|29
-Construção da fábrica|30
-Pesquisa e desenvolvimento|30
-Patentes|31
-Sistemas químicos|32
3. Tratamento de água e proteção do ambiente|35
-Reutilização|36
-Métodos de tratamento de água|36
-Desmineralização|40
-Processos de precipitação|40
-Dessalinização|45
-Proteção do ambiente|46
-Tratamento de águas industriais e de esgotos|48
-Poluição atmosférica|51
4. Energia, combustíveis, condicionamento do ar e refrigeração|55
-Projeção das demandas de energia|56
-Combustíveis fósseis|57
-Geração de vapor|62
-Outras fontes possíveis de energia|66
-Condicionamento do ar|69
-Refrigeração|70
5. Produtos carboquímicos|72
-Destilação destrutiva do carvão mineral|72
-Coqueificação do carvão|75
-Destilação do alcatrão do carvão|80
-Do carvão às substâncias carboquímicas|83
6. Gases combustíveis|86
-Gás natural|87
-Gás de coqueria|90
-Gás de água|91
-Gás de gerador|92
-Gases liquefeitos de petróleo|94
-Gás natural sintético|94
7. Gases industriais|97
-Dióxido de carbono|98
-Hidrogênio|101
-Gás de síntese|107
-Purificação do hidrogênio|107
-Oxigênio e nitrogênio|109
-Gases raros e hélio|113
-Acetileno|116
-Dióxido de enxofre|118
-Monóxido de carbono|119`},
  'shuler-kargi': {total: 576, m: `1. What Is a Bioprocess Engineer?|21
-1.1 Introductory Remarks|21
-1.2 Biotechnology and Bioprocess Engineering|22
-1.3 Biologists and Engineers Differ in Their Approach to Research|23
-1.4 The Story of Penicillin: How Biologists and Engineers Work Together|23
-1.5 Bioprocesses: Regulatory Constraints|28
2. An Overview of Biological Basics|31
-2.1 Are All Cells the Same?|31
-2.2 Cell Construction|45
-2.3 Cell Nutrients|66
3. Enzymes|77
-3.1 Introduction|77
-3.2 How Enzymes Work|78
-3.3 Enzyme Kinetics|80
-3.4 Immobilized Enzyme Systems|99
-3.5 Large-scale Production of Enzymes|111
-3.6 Medical and Industrial Utilization of Enzymes|112
4. How Cells Work|125
-4.2 The Central Dogma|125
-4.3 DNA Replication: Preserving and Propagating the Cellular Message|127
-4.4 Transcription: Sending the Message|130
-4.5 Translation: Message to Product|133
-4.6 Metabolic Regulation|139
-4.7 How the Cell Senses Its Extracellular Environment|144
-4.9 Appendix: Examples of Regulation of Complex Pathways|149
5. Major Metabolic Pathways|153
-5.1 Introduction|153
-5.2 Bioenergetics|154
-5.3 Glucose Metabolism: Glycolysis and the TCA Cycle|157
-5.4 Respiration|161
-5.5 Control Sites in Aerobic Glucose Metabolism|162
-5.6 Metabolism of Nitrogenous Compounds|163
-5.7 Nitrogen Fixation|164
-5.8 Metabolism of Hydrocarbons|164
-5.9 Overview of Biosynthesis|165
-5.10 Overview of Anaerobic Metabolism|168
-5.11 Overview of Autotrophic Metabolism|170
6. How Cells Grow|175
-6.2 Batch Growth|176
-6.2.1 Quantifying Cell Concentration|176
-6.2.2 Growth Patterns and Kinetics in Batch Culture|180
-6.2.3 How Environmental Conditions Affect Growth Kinetics|189
-6.2.4 Heat Generation by Microbial Growth|193
-6.3 Quantifying Growth Kinetics|195
-6.3.2 Using Unstructured Nonsegregated Models to Predict Specific Growth Rate|196
-6.3.3 Models for Transient Behavior|203
-6.3.4 Cybernetic Models|209
-6.4 How Cells Grow in Continuous Culture|209
-6.4.2 Some Specific Devices for Continuous Culture|210
-6.4.3 The Ideal Chemostat|211
-6.4.4 The Chemostat as a Tool|218
-6.4.5 Deviations from Ideality|218
7. Stoichiometry of Microbial Growth and Product Formation|227
-7.1 Introduction|227
-7.2 Some Other Definitions|227
-7.3 Stoichiometric Calculations|229
-7.4 Theoretical Predictions of Yield Coefficients|235
8. How Cellular Information Is Altered|239
-8.2 Evolving Desirable Biochemical Activities through Mutation and Selection|239
-8.3 Natural Mechanisms for Gene Transfer and Rearrangement|245
-8.4 Genetically Engineering Cells|250
-8.5 Genomics|256
9. Operating Considerations for Bioreactors|265
-9.2 Choosing the Cultivation Method|266
-9.3 Modifying Batch and Continuous Reactors|268
-9.3.1 Chemostat with Recycle|268
-9.3.2 Multistage Chemostat Systems|270
-9.3.3 Fed-batch Operation|276
-9.3.4 Perfusion Systems|282
-9.4 Immobilized Cell Systems|283
-9.4.2 Active Immobilization of Cells|283
-9.4.3 Passive Immobilization: Biological Films|286
-9.4.4 Diffusional Limitations in Immobilized Cell Systems|288
-9.4.5 Bioreactor Considerations in Immobilized Cell Systems|293
-9.5 Solid-state Fermentations|296
10. Selection, Scale-up, Operation, and Control of Bioreactors|305
-10.2 Scale-up and Its Difficulties|306
-10.2.2 Overview of Reactor Types|306
-10.2.3 Some Considerations in Aeration, Agitation, and Heat Transfer|312
-10.2.4 Scale-up|317
-10.2.5 Scale-down|321
-10.3 Bioreactor Instrumentation and Control|327
-10.3.2 Instrumentation for Measurements of Active Fermentation|327
-10.3.3 Using the Information Obtained|331
-10.4 Sterilization of Process Fluids|334
-10.4.1 Introduction and the Kinetics of Death|334
-10.4.2 Sterilization of Liquids|335
-10.4.3 Sterilization of Gases|340
11. Recovery and Purification of Products|349
-11.1 Strategies to Recover and Purify Products|349
-11.2 Separation of Insoluble Products|351
-11.2.1 Filtration|352
-11.2.2 Centrifugation|356
-11.2.3 Coagulation and Flocculation|360
-11.3 Cell Disruption|361
-11.3.1 Mechanical Methods|361
-11.3.2 Nonmechanical Methods|362
-11.4 Separation of Soluble Products|363
-11.4.1 Liquid-Liquid Extraction|363
-11.4.2 Aqueous Two-phase Extraction|368
-11.4.3 Precipitation|369
-11.4.4 Adsorption|371
-11.4.5 Dialysis|375
-11.4.6 Reverse Osmosis|376
-11.4.7 Ultrafiltration and Microfiltration|378
-11.4.8 Cross-flow Ultrafiltration and Microfiltration|380
-11.4.9 Chromatography|385
-11.4.10 Electrophoresis|395
-11.4.11 Electrodialysis|396
-11.5 Finishing Steps for Purification|398
-11.5.1 Crystallization|398
-11.5.2 Drying|398
-11.6 Integration of Reaction and Separation|399
12. Using Animal Cell Cultures|405
-12.1 Structure and Biochemistry of Animal Cells|405
-12.2 Methods Used for the Cultivation of Animal Cells|407
-12.3 Bioreactor Considerations for Animal Cell Culture|416
-12.4 Products of Animal Cell Cultures|420
13. Using Plant Cell Cultures|425
-13.1 Why Plant Cell Cultures?|425
-13.2 Plant Cells in Culture Compared to Microbes|427
-13.3 Bioreactor Considerations|431
-13.4 Economics of Plant Cell Tissue Cultures|437
14. Utilizing Genetically Engineered Organisms|441
-14.2 How the Product Influences Process Decisions|441
-14.3 Guidelines for Choosing Host-Vector Systems|444
-14.4 Process Constraints: Genetic Instability|453
-14.5 Considerations in Plasmid Design to Avoid Process Problems|458
-14.6 Predicting Host-Vector Interactions and Genetic Instability|461
-14.7 Regulatory Constraints on Genetic Processes|471
-14.8 Metabolic Engineering|472
-14.9 Protein Engineering|476
15. Medical Applications of Bioprocess Engineering|483
-15.2 Tissue Engineering|483
-15.3 Gene Therapy Using Viral Vectors|487
-15.4 Bioreactors|491
16. Mixed Cultures|495
-16.2 Major Classes of Interactions in Mixed Cultures|496
-16.3 Simple Models Describing Mixed-culture Interactions|499
-16.4 Mixed Cultures in Nature|505
-16.5 Industrial Utilization of Mixed Cultures|507
-16.6 Biological Waste Treatment: An Example of the Industrial Utilization of Mixed Cultures|508
Appendix. Traditional Industrial Bioprocesses|535
-A.1 Anaerobic Bioprocesses|535
-A.1.1 Ethanol Production|535
-A.1.2 Lactic Acid Production|539
-A.1.3 Acetone-Butanol Production|541
-A.2 Aerobic Processes|544
-A.2.1 Citric Acid Production|544
-A.2.3 Production of Penicillins|547`},
  medeiros: {total: 300, m: `1. Como tornar o estudo e a aprendizagem mais eficazes|15
-1.2 Anotação|18
-1.3 Anotações resumidas|22
-1.5 Seminário|27
2. Pesquisa científica|37
-2.1 Pesquisa geral|37
-2.2 Métodos de pesquisa|39
-2.3 Etapas da pesquisa|41
-2.4 Técnicas de pesquisa: documental e bibliográfica|43
-2.5 Acesso à documentação|44
-2.6 Pesquisa bibliográfica|46
-2.7 Passos da pesquisa bibliográfica|47
-2.8 Identificação do material bibliográfico|48
-2.9 Seleção de leitura|48
3. Qualidade das fontes da pesquisa|51
-3.1 Consulta bibliográfica|51
4. Prática da leitura|62
5. Estratégias de leitura|72
6. Fichamento|105
-6.1 Regras do jogo|105
-6.2 Fichas de leitura|109
7. Resumo|127
-7.6 Regras de apresentação do resumo|134
-7.7 Técnicas de elaboração de resumo|136
8. Resenha|148
9. Paráfrase e citações diretas e indiretas|170
-9.1 Conceito de paráfrase|170
-9.3 Citações diretas e indiretas|176
10. Como elaborar referências bibliográficas|191
-10.2 Elementos essenciais|193
-10.2.1 Citação de monografias|196
11. Publicações científicas|220
-11.2 Artigo científico|220
-11.3 Comunicação científica|222
-11.4 Ensaio|223
-11.6 Monografia, dissertação, tese e TCC|224
-11.7 Projeto de pesquisa|231
-11.8 Pesquisa-piloto|232
-11.9 Relatório de pesquisa|232
12. Estrutura do texto dissertativo|234
-12.1 Escrever, atividade social imprescindível|234
-12.2 Estrutura da monografia|236
-12.2.1 Introdução|238
-12.2.1.1 Objetivo|239
-12.2.1.2 Problema e problematização|241
-12.2.1.3 Hipóteses e variáveis|241
-12.2.1.4 Justificativa|242
-12.2.1.5 Metodologia de pesquisa|243
-12.2.2 Desenvolvimento|243
-12.2.3 Conclusão|244
-12.3 Plano de trabalho escrito|244
-12.4 Formas de expansão do parágrafo|246
-12.5 Articuladores textuais|250
13. Apresentação gráfica da monografia|262
-13.1 Margem, espaçamento e formato|262
-13.2 Títulos e seções|265
-13.3 Tipos e corpos, itálico, negrito e maiúsculas|270
-13.4 Ordem de apresentação do trabalho|271
-13.5 Capa|271
-13.6 Folha de rosto|273
-13.12 Sumário|281
-13.14 Prefácio e introdução|282
-13.16 Conclusão da monografia|283
-13.18 Apêndice e anexo|283
-13.20 Numeração das folhas|284`},
  perlingeiro: {total: 32, m: `1. Introdução geral|6
-1.4 Inteligência artificial|7
-1.5 Sistematização do projeto de processos|7
2. Introdução à análise de processos|10
-2.1 Objetivo e procedimento geral|10
-2.3 Etapas executivas: dimensionamento e simulação|11
-2.4 Um programa computacional para a análise de processos|12
3. Estratégias de cálculo|13
-3.4 Dimensionamento e simulação de processos|14
4. Avaliação econômica preliminar|16
-4.1 Introdução|16
-4.2 Estimativas econômicas|17
5. Otimização paramétrica|19
-5.1 Conceito de otimização|19
-5.4 Problemas e métodos de otimização|20
-5.5 Método analítico|20
-5.6 Métodos numéricos|21
6. Introdução à síntese de processos|22
-6.1 Natureza combinatória do problema de síntese|22
-6.2 Inteligência artificial na síntese de processos|23
-6.3 Decomposição de problemas|23
-6.6 O fluxograma embrião|24
7. Síntese de sistemas de separação|25
-7.4 Resolução pelo método heurístico|26
-7.6 Resolução por método de busca orientada por árvore de estados|27
8. Síntese de sistemas de integração energética|28
-8.5 Resolução pelo método evolutivo|29
-8.7 Resolução pelo método da superestrutura|30`}
};
function mapaDoLivro(id, total, temMarcadores){
  const b = Bib.get(id), k = b && (b.livros || []).find(l => MAPAS[l] && MAPAS[l].total === total && (!temMarcadores || MAPAS[l].sempre));  // sempre: os marcadores do arquivo pulam capítulos
  return k ? MAPAS[k].m.split('\n').map(l => { const i = l.lastIndexOf('|'), s = l[0] === '-'; return {nivel: s ? 2 : 1, t: l.slice(s ? 1 : 0, i), p: +l.slice(i + 1)}; }) : [];
}
const indiceVelho = id => { const a = Indices.get(id); return !a || a.v !== VERSAO_INDICE || (a.origem !== 'mapa' && mapaDoLivro(id, a.total, a.origem === 'sumario').length > 0); };

const indexando = new Map();  // arquivo -> {p, total, ctl}
async function indexarLivro(id){
  if (indexando.has(id)) return indexando.get(id).fim;
  const st = {p: 0, total: 0, ctl: new AbortController()};
  indexando.set(id, st);
  st.fim = fazerIndice(id, st).finally(() => { indexando.delete(id); document.dispatchEvent(new CustomEvent('indice', {detail: {id, fim: true}})); });
  return st.fim;
}
async function fazerIndice(id, st){
  const doc = await abrirLivro(id), total = st.total = doc.numPages;
  let sum = await lerSumario(doc).catch(() => []);
  const mapa = mapaDoLivro(id, total, sum.length >= 3);
  if (mapa.length) sum = mapa;
  const textos = new Array(total + 1).fill(''), maior = {}, tamanhos = new Map();
  const cEx = [], cSol = [], cSec = [], cCap = [], cRev = [], cFim = [], cTit = [], toc = [], todasFontes = new Set();
  let comTexto = 0, duas = 0;
  const limToc = Math.min(45, Math.round(total * 0.1) + 8), LOTE = 6;
  const vistas = [];
  for (let p = 1; p <= total; p += LOTE){
    if (st.ctl.signal.aborted) throw new Error('cancelado');
    const lote = [];
    for (let q = p; q < p + LOTE && q <= total; q++) lote.push(doc.getPage(q).then(async pg => { const a = await lerPagina(pg); pg.cleanup(); a.p = q; return a; }));
    for (const a of await Promise.all(lote)){ if (a.segs.length > 3) comTexto++; if (a.calha) duas++; vistas.push(a); }
    st.p = Math.min(total, p + LOTE - 1);
    document.dispatchEvent(new CustomEvent('indice', {detail: {id, p: st.p, total}}));
    // processa com atraso, para decidir as colunas pela maioria das páginas
    if (p > total * 0.2 || p + LOTE > total) while (vistas.length) processar(vistas.shift());
    await pausa();
  }
  function processar(a){
    const p = a.p, linhas = montarLinhas(a.segs, duas >= comTexto * 0.2 ? a.calha : null);
    textos[p] = linhas.map(l => l.s).join('\n');
    const fontes = new Map(); let gd = null;
    for (const l of linhas){
      fontes.set(l.f, (fontes.get(l.f) || 0) + l.s.length); todasFontes.add(l.f);
      const t = Math.round(l.h * 2) / 2; tamanhos.set(t, (tamanhos.get(t) || 0) + l.s.length);
      if ((!gd || l.h > gd.h) && l.s.length > 3 && !/^\d+$/.test(l.s)) gd = l;
    }
    maior[p] = gd ? gd.s : '';
    const fonte = Array.from(fontes).sort((x, y) => y[1] - x[1]).map(x => x[0])[0];  // fonte do corpo nesta página
    linhas.forEach((l, i) => {
      const base = {p, c: l.c, h: l.h, dif: l.f !== fonte, folga: l.folga, y: Math.max(0, (l.y - l.h * 1.05) / a.H), x: l.x / a.W};
      for (let j = 0; j < l.segs.length; j++){
        const sg = l.segs[j], s = semSimbolo(colarLetras((j ? l.segs.slice(j).map(z => z.s.trim()).join(' ') : l.s).trim()));
        const b = j ? Object.assign({}, base, {dif: sg.f !== fonte, h: sg.h, x: sg.x / a.W}) : base;
        const m = RE_EX.exec(s);
        if (m){
          let prox = '';
          for (const z of linhas.slice(i + 1, i + 4)) if (z.c === l.c && !RE_SOL.test(z.s) && z.s.length > 12){ prox = z.s; break; }
          cEx.push(Object.assign({rot: m[1], n: (m[2] || '').replace(/\s+/g, '').replace(/[–—]/g, '-'), resto: m[3], prox}, b)); break;
        }
        if (RE_SOL.test(s)){ cSol.push(Object.assign({s}, b)); break; }
        if (RE_FIM.test(s)){ cFim.push(Object.assign({s}, b)); break; }
      }
      if (l.s.length < 120){
        const s = semSimbolo(l.s), so = RE_SEC.exec(semSimbolo(l.segs[0].s));  // o que está ao lado, na margem, não entra no título
        const ms = so && /[A-Za-zÀ-ú]{3}/.test(so[3]) ? so : RE_SEC.exec(semSimbolo(l.segs.slice(0, 2).map(z => z.s.trim()).join(' ')));
        if (ms && /[A-Za-zÀ-ú]{3}/.test(ms[3])) cSec.push(Object.assign({n: ms[1] + '.' + ms[2], t: tituloLimpo(ms[3])}, base));
        const mc = /^(cap[íi]tulo|chapter)\s+(\d{1,2}|[ivxl]{1,6})\b[\s.:\-–—|]*(.*)$/i.exec(colarLetras(s));
        if (mc) cCap.push(Object.assign({n: numCap(mc[2]), t: mc[3].replace(/\s+\d{1,4}$/, ''), prox: linhas[i + 1] ? {s: linhas[i + 1].s, h: linhas[i + 1].h} : null}, base));
        const tipo = tipoRevisao(l.s);
        if (tipo) cRev.push(Object.assign({tipo, s: l.s}, base));
        const w = l.segs[0].s.trim();
        if (w.length > 5 && w.length < 90 && /^[A-ZÀ-Ú0-9]/.test(w) && !/[.,;=]$/.test(w) && w.replace(/[^A-Za-zÀ-ú ]/g, '').length > w.length * 0.75 && !RE_DENTRO.test(w)) cTit.push(Object.assign({s: w}, base));
      }
      if (p <= limToc && /\s\d{1,4}$/.test(l.s)) toc.push({p, s: l.s});
    });
    a.segs = null;
  }

  let corpo = 10, q = 0, letras = 0;  // tamanho do corpo do texto
  for (const [h, v] of tamanhos){ letras += v; if (v > q){ q = v; corpo = h; } }
  const titulo = x => (x.h > corpo * 1.08 ? 2 : 0) + (x.dif ? 1 : 0) + (x.folga > corpo * 1.8 ? 1 : 0);

  let caps = capitulosDoSumario(sum, total), origem = mapa.length ? 'mapa' : 'sumario';
  if (!caps.length){ caps = capitulosDoImpresso(toc, cSec.filter(x => titulo(x) >= 1), total); origem = 'impresso'; }
  const inicio = caps.length ? Math.min(...caps.map(c => c.p)) : 1;

  // exemplos: separa o título do exemplo de uma citação no meio do texto
  const nota = x => {
    let n = 0;
    if (maiuscula(x.rot)) n += 3;
    if (x.dif) n += 2;
    if (Math.abs(x.h - corpo) > corpo * 0.06) n += 1;
    if (x.folga > corpo * 1.8) n += 1; else if (x.folga < corpo * 1.35) n -= 1;
    if (!x.resto) n += 1;
    else if (/^\(?(cont|continua)/i.test(x.resto)) n -= 9;
    else if (/^[a-zà-ú(,;)\]]/.test(x.resto)) n -= 4;
    if (!x.n && !maiuscula(x.rot)) n -= 2;
    return n;
  };
  // livro digitalizado com texto reconhecido: uma fonte só, sem negrito nem tamanho para marcar o título do exemplo;
  // vale o rótulo numerado no começo da linha, seguido de frase com maiúscula
  const ocr = todasFontes.size <= 2;
  let exs = cEx.filter(x => x.p >= inicio && ((x.nota = nota(x)) >= 3 || (ocr && x.n && x.nota >= -1))).sort(depois);
  // numeração dominante no livro: 3.1, só o número, ou nenhum
  const forma = x => !x.n ? 'nada' : /^[A-Z\d]+[.\-]\d/i.test(x.n) ? 'composto' : 'simples', formas = {nada: 0, composto: 0, simples: 0};
  exs.forEach(x => formas[forma(x)]++);
  for (const k of ['composto', 'simples']) if (formas[k] >= exs.length * 0.6) exs = exs.filter(x => forma(x) === k);

  if (!caps.length){ caps = capitulosDoTexto(cCap.filter(x => x.y < 0.5 || titulo(x) >= 2), exs, maior); origem = caps.length ? 'texto' : 'nenhum'; }
  // seções no texto: cabeçalho corrido (repetido no alto das páginas) não conta
  const noAlto = {};
  for (const x of cSec) if (x.y < 0.075) (noAlto[x.n] = noAlto[x.n] || new Set()).add(x.p);
  const cabSec = cSec.filter(x => (x.y >= 0.075 || noAlto[x.n].size < 2) && !tipoRevisao(x.t)), doTexto = secoesDoTexto(cabSec.filter(x => titulo(x) >= 1));
  if (origem === 'impresso') completarImpresso(caps, doTexto, cCap.filter(x => x.h > corpo * 1.5));
  fecharCapitulos(caps, total);
  const capDe = p => { for (let i = caps.length - 1; i >= 0; i--) if (p >= caps[i].p) return p <= caps[i].fim ? i : -1; return -1; };

  // posição na página de cada seção e as que o sumário não traz
  for (const [i, c] of caps.entries()){
    for (const s of c.secs) if (s.n){ const h = cabSec.filter(x => x.n === s.n && x.p === s.p && (x.y >= 0.075 || titulo(x) >= 2)).sort((a, b) => b.h - a.h)[0]; if (h){ s.c = h.c; s.y = h.y; } }
    if (!c.secs.length && c.n) for (const h of doTexto) if (h.n.split('.')[0] === c.n && capDe(h.p) === i && !c.secs.some(x => x.n === h.n)) c.secs.push({n: h.n, t: h.t, p: h.p, c: h.c, y: h.y});
    c.secs.sort(depois);
  }
  // revisões, resumos e listas de problemas
  for (const r of cRev) if (titulo(r) >= 1 || maiuscula(r.s)){
    const c = caps[capDe(r.p)]; if (!c || r.y < 0.06) continue;
    const igual = c.revs.find(x => x.tipo === r.tipo && Math.abs(x.p - r.p) <= 1);
    if (igual){ if (!igual.y){ igual.p = r.p; igual.c = r.c; igual.y = r.y; } }
    else c.revs.push({tipo: r.tipo, t: semSimbolo(r.s), p: r.p, c: r.c, y: r.y});
  }
  for (const c of caps){  // o que vem antes da última seção é exercício ou revisão da própria seção
    c.revs.sort(depois);
    const ult = c.secs[c.secs.length - 1];
    if (!ult) continue;
    const res = c.revs.filter(r => r.tipo === 'resumo' && depois(r, ult) > 0)[0] || null;
    const noFim = r => r.nv ? true : depois(r, ult) > 0 && (r.tipo === 'resumo' ? r === res : res ? depois(r, res) > 0 : true);
    const daSecao = c.revs.filter(r => !noFim(r));
    for (const r of daSecao) if (r.tipo !== 'resumo'){ const s = c.secs.filter(x => depois(x, r) <= 0).pop(); if (s) (s.revs = s.revs || []).push({tipo: r.tipo, t: r.t, p: r.p, c: r.c, y: r.y}); }
    if (daSecao.length < c.revs.length) c.revs = c.revs.filter(noFim);
    c.revs.forEach(r => { delete r.nv; });
  }

  // identidade de cada exemplo: 3.1, ou seção + número quando a contagem recomeça
  const secDe = x => { const c = caps[capDe(x.p)]; if (!c) return null; let r = null; for (const s of c.secs) if (depois(s, x) <= 0) r = s; return r; };
  const porChave = new Map();
  for (const x of exs){
    const i = capDe(x.p), s = secDe(x), composto = forma(x) === 'composto';
    x.cap = i; x.sec = s ? s.n : '';
    let k = composto ? x.n : (s && s.n ? s.n : caps[i] && caps[i].n ? caps[i].n : 'p' + x.p) + '_' + (x.n || 'p' + x.p);
    const a = porChave.get(k);
    if (a && !composto && x.p - a.p > 1 && x.nota >= 4) k += '_p' + x.p;
    if (!porChave.has(k) || x.nota > porChave.get(k).nota) porChave.set(k, Object.assign(x, {k: k.replace(/[^A-Za-z0-9_-]+/g, '-')}));
  }
  exs = Array.from(porChave.values()).sort(depois);

  // fim de cada exemplo: o próximo título, exercício proposto, seção ou revisão; a solução fica entre os dois
  const grandes = Array.from(tamanhos).filter(([h]) => h > corpo * 1.08).reduce((n, [, v]) => n + v, 0);
  const subtitulos = grandes < letras * 0.12 ? cTit.filter(x => x.h > corpo * 1.08 && x.h < corpo * 2.6 && x.y > 0.075 && x.folga > corpo * 1.5) : [];
  const marcos = [...exs, ...cFim.filter(x => x.dif || maiuscula(x.s.slice(0, 9))), ...subtitulos, ...caps.flatMap(c => [{p: c.p, c: 0, y: 0}, ...c.secs.filter(s => s.y), ...c.secs.flatMap(s => s.revs || []), ...c.revs.filter(r => r.y)])].sort(depois);
  const sols = cSol.filter(x => x.dif || maiuscula(x.s.split(/[\s:.]/)[0]) || x.folga > corpo * 1.5 || /^\S+[:.]?$/.test(x.s) || /^\S+:/.test(x.s)).sort(depois);
  let im = 0, is = 0;
  exs = exs.map(x => {
    while (im < marcos.length && depois(marcos[im], x) <= 0.0001) im++;
    const fim = marcos.slice(im).find(m => m.p > x.p || m.c !== x.c || m.y - x.y > 0.012) || null;
    while (is < sols.length && depois(sols[is], x) <= 0) is++;
    const z = sols[is], s = z && z.p - x.p <= 2 && (!fim || depois(z, fim) < 0) ? z : null;
    const texto = ((x.resto && !RE_SOL.test(x.resto) ? x.resto + ' ' : '') + x.prox).replace(/[\ue000-\uf8ff]/g, '').replace(/\s+/g, ' ').trim();
    return {k: x.k, n: x.n, t: texto.slice(0, 150), p: x.p, c: x.c, y: x.y, x: x.x, cap: x.cap, sec: x.sec,
      s: s ? {p: s.p, c: s.c, y: s.y} : null, f: fim && fim.p - x.p <= 4 ? {p: fim.p, c: fim.c, y: fim.y} : null};
  });
  const ix = {id, v: VERSAO_INDICE, total, texto: comTexto / total, duas: duas >= comTexto * 0.2, origem, caps, exs, em: Date.now()};
  await noBanco('textos', 'readwrite', s => s.put({id, paginas: textos}));
  await noBanco('indices', 'readwrite', s => s.put(ix));
  Indices.set(id, ix); limparIndice(id);
  return ix;
}
async function textoPaginas(id, ini, fim, max){
  const r = await noBanco('textos', 'readonly', s => s.get(id)); if (!r) return '';
  let t = '';
  for (let p = ini; p <= fim && p < r.paginas.length; p++){ t += '\n[p. ' + p + ']\n' + r.paginas[p]; if (max && t.length > max) return t.slice(0, max); }
  return t;
}

/* Índice usado pelas telas: o automático mais as marcas feitas à mão. */
const juntos = new Map();
function limparIndice(id){ juntos.delete(id); }
function indiceDe(id){
  if (!id) return null;
  if (juntos.has(id)) return juntos.get(id);
  const a = Indices.get(id), m = E.marcas[id];
  if (!a && !m) return null;
  const ix = a ? clone(a) : {id, total: (m && m.total) || 9999, texto: 0, origem: 'marcas', caps: [], exs: []};
  if (m){
    for (const c of m.caps || []){
      const igual = ix.caps.find(x => c.n && x.n === c.n);
      if (igual){ Object.assign(igual, {p: c.p, t: c.t || igual.t}); delete igual.fim; }
      else ix.caps.push({n: c.n || '', t: c.t || 'Capítulo ' + (c.n || ''), p: c.p, secs: [], revs: []});
    }
    fecharCapitulos(ix.caps, ix.total);
    const capDe = p => { let r = -1; ix.caps.forEach((c, i) => { if (p >= c.p && p <= c.fim) r = i; }); return r; };
    for (const e of ix.exs) e.cap = capDe(e.p);
    for (const e of m.exs || []) ix.exs.push({k: e.k, n: e.n, t: e.t || '', p: e.p, c: 0, y: e.y || 0, cap: capDe(e.p), sec: '', s: e.s || null, f: null, manual: true});
    for (const r of m.revs || []){ const c = ix.caps[capDe(r.p)]; if (c) c.revs.push({tipo: r.tipo, t: r.t || '', p: r.p, c: 0, y: 0, manual: true}); }
    ix.exs.sort(depois); ix.caps.forEach(c => c.revs.sort(depois));
    const marcos = ix.exs.concat(ix.caps.map(c => ({p: c.p, c: 0, y: 0})));
    for (const e of ix.exs) if (e.manual){ const f = marcos.filter(z => depois(z, e) > 0).sort(depois)[0]; e.f = f && f.p - e.p <= 4 ? {p: f.p, c: f.c, y: f.y} : null; }
  }
  juntos.set(id, ix);
  return ix;
}
const rotuloEx = e => 'Exemplo ' + (e.n || 'da página ' + e.p);
const capKey = (c, i) => 'c' + (c.n || 'x' + i);
const nomeCap = c => (c.n ? c.n + '. ' : '') + c.t;

/* ---------- desenho das páginas ---------- */
async function pintarPagina(doc, p, largura){
  const page = await doc.getPage(p), v = page.getViewport({scale: 1}), dpr = Math.min(window.devicePixelRatio || 1, 2);
  const vp = page.getViewport({scale: Math.min(largura * dpr, 2600) / v.width});
  const cv = el('canvas'); cv.width = Math.floor(vp.width); cv.height = Math.floor(vp.height);
  await page.render({canvasContext: cv.getContext('2d', {alpha: false}), viewport: vp}).promise;
  return cv;
}
/* Onde o texto começa e termina na página, sem o cabeçalho e o rodapé: a linha que traz o número impresso, próximo do número no PDF. */
function miolo(a, p){
  const num = l => { const w = l.s.trim().split(/\s+/); return [w[0], w[w.length - 1]].some(x => /^\d{1,4}$/.test(x) && p - x >= 0 && p - x < 60); };
  let topo = 0.035, base = 0.965;
  for (const l of a.linhas) if (num(l)){ const y = l.y / a.H; if (y < 0.1) topo = Math.max(topo, y + 0.008); else if (y > 0.9) base = Math.min(base, (l.y - l.h * 1.3) / a.H); }
  return [topo, base];
}
/* Pedaços da página que formam um exemplo, na ordem de leitura, com a posição da solução. */
async function trechosDoExemplo(id, e, extra){
  const doc = await abrirLivro(id), ix = Indices.get(id), r = [];
  const ult = Math.min(doc.numPages, e.f ? e.f.p : Math.max(e.s ? e.s.p : e.p, e.p) + (extra || 0));
  for (let p = e.p; p <= ult; p++){
    const a = await analisar(id, doc, p), calha = ix && ix.duas ? a.calha : null;
    a.linhas = montarLinhas(a.segs, calha);
    const xs = a.linhas.filter(l => l.s.length > 2), [topo, base] = miolo(a, p);
    const minX = xs.length ? Math.max(0, Math.min(...xs.map(l => l.x)) / a.W - 0.025) : 0, maxX = xs.length ? Math.min(1, Math.max(...xs.map(l => l.fim)) / a.W + 0.025) : 1;
    const cols = calha ? [[minX, calha / a.W], [calha / a.W, maxX]] : [[minX, maxX]];
    cols.forEach(([x0, x1], c) => {
      const col = a.linhas.filter(l => !calha || l.c === c);
      /* Corte acima de um título. Símbolos altos na linha do título aumentam a medida dela; o corte não pode invadir a linha de cima. */
      const corte = y => { const i = col.findIndex(l => Math.abs((l.y - l.h * 1.05) / a.H - y) < 0.0015); return i > 0 ? Math.max(y - 0.004, Math.min(col[i - 1].y / a.H + 0.004, col[i].y / a.H - 0.0105)) : y - 0.004; };
      if (p === e.p && c < (calha ? e.c : 0)) return;
      if (e.f && p === e.f.p && c > (calha ? e.f.c : 0)) return;
      let y0 = p === e.p && c === (calha ? e.c : 0) ? Math.max(0, e.y - 0.008) : topo;
      let y1 = e.f && p === e.f.p && c === (calha ? e.f.c : 0) ? corte(e.f.y) : base;
      const dentro = col.filter(l => l.y / a.H >= y0 && l.y / a.H <= y1);
      if (y1 - y0 < 0.012 || (a.linhas.length && !dentro.length && !(p === e.p))) return;
      if (dentro.length && !(e.f && p === e.f.p)) y1 = Math.min(y1, Math.max(...dentro.map(l => l.y)) / a.H + 0.05);
      r.push({p, x0, x1, y0, y1, razao: a.H / a.W, linhas: dentro.map(l => l.y / a.H + 0.006).sort((m, n) => m - n),
        sol: e.s && e.s.p === p && (calha ? e.s.c : 0) === c && e.s.y >= y0 && e.s.y <= y1 ? Math.max(y0, corte(e.s.y)) : null});
    });
  }
  return {partes: r, ult, total: doc.numPages};
}

/* ---------- leitor ---------- */
const posDe = id => lsLer('pos:' + id, null) || {};
/* Pedaço da linha em volta do termo, sem cortar palavra. */
function recorte(l, i){
  let a = i > 60 ? l.indexOf(' ', i - 50) + 1 : 0; if (a > i) a = i;
  let b = l.length - a > 120 ? l.lastIndexOf(' ', a + 120) : l.length; if (b <= i) b = a + 120;
  return (a ? '… ' : '') + l.slice(a, b) + (b < l.length ? ' …' : '');
}
async function buscarNoLivro(id, termo){
  const r = await noBanco('textos', 'readonly', s => s.get(id)), t = norm(termo); if (!r || t.length < 2) return [];
  const achados = [];
  for (let p = 1; p < r.paginas.length && achados.length < 80; p++){
    const linhas = r.paginas[p].split('\n'), i = linhas.findIndex(l => norm(l).includes(t));
    if (i >= 0) achados.push({p, t: recorte(linhas[i], norm(linhas[i]).indexOf(t))});
    else if (norm(r.paginas[p]).includes(t)) achados.push({p, t: '…'});
  }
  return achados;
}
function criarLeitor(alvo, id, op){
  op = op || {};
  const st = {p: op.p || posDe(id).p || 1, y: op.y, zoom: 1, total: 0, vez: 0, vivo: true, marcar: null};
  const cx = el('div', {class: 'pdf-cx', tabindex: '0', 'aria-label': 'Página do livro'});
  const camada = el('div', {class: 'pdf-pag'}); cx.append(camada);
  const campo = el('input', {class: 'campo pag', id: 'leitor-pag', type: 'number', min: '1', inputmode: 'numeric', 'aria-label': 'Página do PDF', onchange: () => ir(Number(campo.value))});
  const tot = el('span', {class: 'de'});
  const bt = (ic, rot, f) => el('button', {class: 'bt ico-so', type: 'button', 'aria-label': rot, title: rot, onclick: f}, icone(ic));
  const barra = el('div', {class: 'pdf-barra'},
    bt('esquerda', 'Página anterior', () => ir(st.p - 1)), campo, tot, bt('direita', 'Próxima página', () => ir(st.p + 1)),
    el('span', {class: 'vao'}),
    bt('menos', 'Diminuir', () => zoom(-0.25)), bt('mais', 'Aumentar', () => zoom(0.25)),
    op.semMarcas ? null : el('button', {class: 'bt', type: 'button', onclick: abrirMarca}, icone('marca'), 'Marcar'));
  const painelMarca = el('div', {class: 'marca-form', hidden: true});
  alvo.replaceChildren(barra, painelMarca, cx);
  let doc = null, larg = 0;
  abrirLivro(id).then(d => { if (!st.vivo) return; doc = d; st.total = d.numPages; tot.textContent = 'de ' + d.numPages; campo.max = d.numPages; ir(st.p, true, st.y); })
    .catch(e => { console.warn(e); camada.replaceChildren(el('p', {class: 'nota', text: 'Não consegui abrir este PDF. Se ele tiver senha, salve uma cópia sem senha e adicione de novo.'})); });
  async function desenhar(){
    if (!doc || !st.vivo) return;
    const vez = ++st.vez; larg = cx.clientWidth;
    const w = Math.max(240, (larg - 2)) * st.zoom;
    try {
      const cv = await pintarPagina(doc, st.p, w);
      if (vez !== st.vez || !st.vivo) return;
      cv.style.width = w + 'px';
      camada.style.width = w + 'px';
      camada.replaceChildren(cv);
      if (st.y != null){ cx.scrollTop = st.y * cv.offsetHeight - 16; st.y = null; }
      if (st.marcar) guias();
    } catch (e) { if (vez === st.vez) console.warn('página', e); }
  }
  /* `y`: altura na página (0 a 1) do título procurado. */
  function ir(p, manter, y){
    if (!doc) { st.p = p; st.y = y; return; }
    p = Math.min(st.total, Math.max(1, Math.round(p) || st.p));
    st.p = p; campo.value = p; st.y = y > 0.08 ? y : null;
    if (!op.p || op.salvar) lsGravar('pos:' + id, {p, n: st.total});
    if (!manter) cx.scrollTop = 0;
    desenhar();
    if (op.aoMudar) op.aoMudar(p);
  }
  function zoom(d){ st.zoom = Math.min(3, Math.max(0.5, st.zoom + d)); desenhar(); }
  const obs = new ResizeObserver(() => { if (doc && Math.abs(cx.clientWidth - larg) > 6) desenhar(); });
  obs.observe(cx);
  cx.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === 'PageDown'){ e.preventDefault(); ir(st.p + 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp'){ e.preventDefault(); ir(st.p - 1); }
  });
  /* marcas à mão, para livros digitalizados ou quando o índice automático falha */
  function abrirMarca(){
    if (!painelMarca.hidden){ painelMarca.hidden = true; st.marcar = null; guias(); return; }
    st.marcar = {tipo: 'ex', y: null, s: null};
    const tipo = el('select', {class: 'campo', id: 'marca-tipo', onchange: () => { st.marcar.tipo = tipo.value; dica(); }},
      el('option', {value: 'ex', text: 'Exemplo'}), el('option', {value: 'cap', text: 'Início de capítulo'}), el('option', {value: 'resumo', text: 'Resumo ou revisão do capítulo'}), el('option', {value: 'problemas', text: 'Problemas do capítulo'}));
    const num = el('input', {class: 'campo curto', id: 'marca-num', placeholder: '3.1', 'aria-label': 'Número'}), tit = el('input', {class: 'campo', id: 'marca-tit', placeholder: 'Título ou assunto', 'aria-label': 'Título ou assunto'});
    const txt = el('p', {class: 'nota'});
    function dica(){ txt.textContent = st.marcar.tipo === 'ex' ? 'Toque na página onde o enunciado começa e, depois, onde a solução começa. O site cobre a solução na hora de resolver.' : 'A marca vale para a página ' + st.p + '. Mude de página antes de salvar, se for o caso.'; }
    dica();
    painelMarca.replaceChildren(el('div', {class: 'linha'}, tipo, num, tit),  txt,
      el('div', {class: 'acoes'}, el('button', {class: 'bt cheio', type: 'button', text: 'Salvar marca', onclick: () => {
        const m = E.marcas[id] || (E.marcas[id] = {nome: tituloArquivo(id), total: st.total, caps: [], exs: [], revs: []});
        const n = num.value.trim().slice(0, 12), t = tit.value.trim().slice(0, 160), g = st.marcar;
        if (g.tipo === 'ex') m.exs.push({k: 'm-' + (n || 'p' + st.p).replace(/[^A-Za-z0-9]+/g, '-') + '-' + st.p, n, t, p: g.p || st.p, y: g.y || 0, s: g.s});
        else if (g.tipo === 'cap') m.caps = m.caps.filter(c => c.n !== n || !n).concat({n, t, p: st.p});
        else m.revs.push({tipo: g.tipo, t, p: st.p});
        m.em = Date.now(); limparIndice(id); gravar('marcas', id);
        painelMarca.hidden = true; st.marcar = null; guias();
        avisar('Marca salva.');
        if (op.aoMarcar) op.aoMarcar();
      }}), el('button', {class: 'bt', type: 'button', text: 'Fechar', onclick: abrirMarca})));
    painelMarca.hidden = false; num.focus();
  }
  function guias(){
    $$('.guia', camada).forEach(g => g.remove());
    const m = st.marcar; if (!m) return;
    if (m.y != null && m.p === st.p) camada.append(el('div', {class: 'guia', style: 'top:' + m.y * 100 + '%', text: 'Enunciado'}));
    if (m.s && m.s.p === st.p) camada.append(el('div', {class: 'guia', style: 'top:' + m.s.y * 100 + '%', text: 'Solução'}));
  }
  camada.addEventListener('click', e => {
    const m = st.marcar; if (!m || m.tipo !== 'ex') return;
    const r = camada.getBoundingClientRect(), y = Math.min(0.99, Math.max(0, (e.clientY - r.top) / r.height));
    if (m.y == null || (m.s && true)){ m.p = st.p; m.y = y; m.s = null; } else m.s = {p: st.p, c: 0, y};
    guias();
  });
  return {ir, pagina: () => st.p, destruir(){ st.vivo = false; obs.disconnect(); }};
}
