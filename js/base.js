/* Base do site: adaptador do claude.ai, utilidades, fórmulas, armazenamento e dados do curso.
   Os arquivos js/ são scripts comuns, carregados nesta ordem: base, livros, estudo, provas, telas. */
'use strict';

/* Fora do claude.ai não há conta nem Claude: o progresso fica no navegador e o download usa um link comum. */
const NO_CLAUDE = !!window.claude;
if (!window.claude) window.claude = {use: async nome => {
  if (nome !== 'downloads') return null;
  return {save: async o => {
    const blob = o.data instanceof Blob ? o.data : new Blob([o.data], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = o.filename; a.hidden = true;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }};
}};
function usar(nome){
  try { return Promise.resolve(window.claude.use(nome)).catch(() => null); }
  catch (e) { return Promise.resolve(null); }
}

/* ---------- utilidades ---------- */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
function el(tag, attrs, ...filhos){
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})){
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const f of filhos.flat(Infinity)){
    if (f == null || f === false) continue;
    e.append(f.nodeType ? f : document.createTextNode(String(f)));
  }
  return e;
}
const ICONES = {
  esquerda: 'M15 5l-7 7 7 7', direita: 'M9 5l7 7-7 7', baixo: 'M5 9l7 7 7-7', fechar: 'M6 6l12 12M18 6L6 18', mais: 'M12 5v14M5 12h14', menos: 'M5 12h14',
  busca: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20', certo: 'M5 13l4.5 4.5L19 7', livro: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11',
  lista: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01', marca: 'M7 4h10v16l-5-4-5 4z', arraste: 'M8 9l4-4 4 4M8 15l4 4 4-4',
};
function icone(nome){
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ico'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', ICONES[nome]); s.append(p);
  return s;
}
const clone = o => JSON.parse(JSON.stringify(o));
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
const pausa = ms => new Promise(r => setTimeout(r, ms || 0));
const novoId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const reduzMov = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
function dstr(d){ return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
const hojeS = () => dstr(new Date());
function somaDias(n){ const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return dstr(d); }
function dataCurta(s){ const [a, m, d] = String(s).split('-'); return d + '/' + m + (Number(a) === new Date().getFullYear() ? '' : '/' + a); }
function fmtTam(b){ return b >= 1e9 ? (b / 1e9).toFixed(1).replace('.', ',') + ' GB' : b >= 1e6 ? Math.round(b / 1e6) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB'; }
function duracao(seg){
  const m = Math.round(seg / 60);
  return m < 1 ? 'menos de 1 min' : m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
}
let avisoTimer = null;
function avisar(msg){
  const t = $('#aviso'); t.textContent = msg; t.hidden = false;
  clearTimeout(avisoTimer); avisoTimer = setTimeout(() => { t.hidden = true; }, 5200);
}
/* Pergunta curta dentro da página (sem confirm(), que não existe no claude.ai). */
function confirmar(msg, sim){
  return new Promise(res => {
    const d = el('dialog', {class: 'dialogo'},
      el('p', {text: msg}),
      el('div', {class: 'acoes'},
        el('button', {class: 'bt cheio', type: 'button', text: sim, onclick: () => { d.close('sim'); }}),
        el('button', {class: 'bt', type: 'button', text: 'Cancelar', onclick: () => { d.close(''); }})));
    d.addEventListener('close', () => { res(d.returnValue === 'sim'); d.remove(); });
    document.body.append(d); d.showModal();
  });
}

/* ---------- fórmulas (KaTeX, carregado só quando aparece a primeira) ---------- */
const KATEX = 'https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.9/';
const MACROS = {'\\sen': '\\operatorname{sen}', '\\tg': '\\operatorname{tg}', '\\cotg': '\\operatorname{cotg}', '\\cossec': '\\operatorname{cossec}',
  '\\arcsen': '\\operatorname{arcsen}', '\\arctg': '\\operatorname{arctg}', '\\senh': '\\operatorname{senh}', '\\R': '\\mathbb{R}'};
let katexPromessa = null;
function carregarScript(src){
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = () => rej(new Error(src));
    document.head.append(s);
  });
}
function carregarKatex(){
  if (!katexPromessa){
    document.head.append(el('link', {rel: 'stylesheet', href: KATEX + 'katex.min.css'}));
    katexPromessa = carregarScript(KATEX + 'katex.min.js').catch(e => { katexPromessa = null; throw e; });
  }
  return katexPromessa;
}
/* Fórmula no meio do texto que não cabe na linha ganha rolagem própria, para a página não rolar de lado. */
function cabe(s){
  const p = s.parentNode; if (!s.isConnected || !p || !s.offsetWidth) return;
  const lim = p.getBoundingClientRect().right + 1;
  if (Array.from(s.querySelectorAll('.base')).some(b => b.getBoundingClientRect().right > lim)) s.classList.add('rolavel');
}
const ajustarFormulas = raiz => $$('.tex:not(.larga)', raiz).forEach(cabe);
/* `grande`: frações, limites e integrais em tamanho cheio mesmo no meio do texto (questões, passos e cartões). */
function formula(tex, bloco, grande){
  const s = el('span', {class: bloco ? 'tex larga' : 'tex'});
  const t2 = bloco ? tex : grande && /\\(frac|int|lim|sum)(?![a-zA-Z])/.test(tex) ? '\\displaystyle ' + tex : tex.replace(/\\lim(?=_)/g, '\\lim\\limits');
  const pinta = () => { window.katex.render(t2, s, {displayMode: !!bloco, throwOnError: false, strict: 'ignore', trust: false, macros: Object.assign({}, MACROS)}); if (!bloco) requestAnimationFrame(() => cabe(s)); };
  if (window.katex) pinta();
  else { s.textContent = tex; carregarKatex().then(pinta).catch(() => {}); }
  return s;
}
/* Texto com $fórmula$, $$fórmula em bloco$$ e **negrito**. Tudo vira nó de texto; nada é lido como HTML. */
function rico(s, alvo, grande){
  const f = alvo || el('span');
  const t = String(s == null ? '' : s).replace(/(^|[\s(])(R|US)\$(?=\s?\d)/g, '$1$2\ue000');  // dinheiro não abre fórmula
  for (const p of t.split(/(\$\$[\s\S]+?\$\$|\$[^$]+?\$|\*\*[^*]+?\*\*)/)){
    if (!p) continue;
    if (p.length > 4 && p.startsWith('$$') && p.endsWith('$$')) f.append(formula(p.slice(2, -2).trim(), true));
    else if (p.length > 2 && p[0] === '$' && p.endsWith('$')) f.append(formula(p.slice(1, -1), false, grande));
    else if (p.length > 4 && p.startsWith('**') && p.endsWith('**')) f.append(rico(p.slice(2, -2), el('strong'), grande));
    else f.append(p.replace(/\ue000/g, '$'));
  }
  return f;
}

/* ---------- armazenamento ----------
   No claude.ai, cada pessoa grava na própria área privada do db; nos outros casos, no navegador. */
const LS = 'estudoseq:';
function lsOk(){ try { localStorage.setItem(LS + '_t', '1'); localStorage.removeItem(LS + '_t'); return true; } catch (e) { return false; } }
const guarda = {
  db: null, local: false, prefixo: '',
  async set(c, v){
    if (this.db) return this.db.doc(this.prefixo + c).set(v);
    if (this.local) localStorage.setItem(LS + c, JSON.stringify(v));
  },
  async del(c){
    if (this.db) return this.db.doc(this.prefixo + c).delete();
    if (this.local) localStorage.removeItem(LS + c);
  },
  async listar(col){
    if (this.db){
      const s = await this.db.collection(this.prefixo + col).limit(1000).get();
      if (s.metadata && s.metadata.fromCache) throw new Error('sem conexão');  // cópia antiga: gravar por cima apagaria o que veio de outro aparelho
      return s.docs.map(d => [d.id, clone(d.data())]);
    }
    const r = [];
    if (this.local) for (let i = 0; i < localStorage.length; i++){
      const k = localStorage.key(i);
      if (k && k.startsWith(LS + col + '/')) try { r.push([k.slice((LS + col + '/').length), JSON.parse(localStorage.getItem(k))]); } catch (e) {}
    }
    return r;
  },
};
function lsLer(c, padrao){ try { const v = localStorage.getItem(LS + c); return v == null ? padrao : JSON.parse(v); } catch (e) { return padrao; } }
function lsGravar(c, v){ try { localStorage.setItem(LS + c, JSON.stringify(v)); } catch (e) {} }

/* E = tudo o que a pessoa produz. Cada coleção é um mapa id -> documento. */
const COLECOES = ['pref', 'prog', 'notas', 'ger', 'marcas', 'hist', 'sessao', 'provas'];
const E = Object.fromEntries(COLECOES.map(c => [c, {}]));
let semGravar = false;
const filas = {};
function gravar(col, id){
  if (semGravar) return Promise.resolve();
  const c = col + '/' + id, v = E[col][id];
  const foto = v === undefined ? undefined : clone(v);
  filas[c] = (filas[c] || Promise.resolve())
    .then(() => foto === undefined ? guarda.del(c) : guarda.set(c, foto))
    .catch(e => {
      console.warn('gravar', c, e);
      const cheio = e && (e.code === 'quota_exceeded' || e.name === 'QuotaExceededError');
      avisar(cheio ? 'O espaço de armazenamento acabou. Apague itens antigos do caderno para liberar.' : 'Não consegui salvar a última alteração. Verifique a conexão.');
    });
  return filas[c];
}
const PREF0 = {sem: '1', modo: 'breve', cursando: [], concluidas: [], principal: {}, mapa: {}, ultimo: null};
const pref = () => E.pref.geral || (E.pref.geral = clone(PREF0));
function salvarPref(p){ Object.assign(pref(), p); return gravar('pref', 'geral'); }
function prog(disc){ return E.prog[disc] || (E.prog[disc] = {}); }

async function areaPrivada(){
  if (!NO_CLAUDE) return null;
  const [db, usr] = await Promise.all([usar('db'), usar('user')]);
  if (!db || !usr) return null;
  const uid = await usr.id();
  if (!uid) return null;
  const prefixo = 'data/users/' + uid + '/app/';
  try { await db.doc(prefixo + 'meta/acesso').set({em: hojeS()}); } catch (e) { return null; }
  return {db, prefixo};
}
let ondeSalva = 'Carregando seu progresso…';
async function carregarProgresso(){
  try {
    const a = await Promise.race([areaPrivada(), pausa(12000).then(() => { throw new Error('demorou'); })]);
    guarda.db = a ? a.db : null; guarda.prefixo = a ? a.prefixo : ''; guarda.local = !a && lsOk();
    const cols = await Promise.all(COLECOES.map(c => guarda.listar(c)));
    COLECOES.forEach((c, i) => { E[c] = Object.fromEntries(cols[i].filter(x => x[1] && typeof x[1] === 'object')); });
    E.pref.geral = Object.assign(clone(PREF0), E.pref.geral);
    ondeSalva = a ? 'Seu progresso fica na sua conta do claude.ai, visível só para você.' : guarda.local ? 'Seu progresso fica só neste navegador.' : 'Este navegador não deixa salvar: o progresso some ao fechar a página.';
  } catch (e) {
    console.warn('carregar', e);
    semGravar = true;
    ondeSalva = 'Não consegui carregar seu progresso. Recarregue a página; até lá, nada será salvo.';
  }
}

/* ---------- dados do curso ---------- */
let CURSO = null, DISC = {}, LIVROS = {}, COM_CONTEUDO = {}, COM_ESTILO = {};
const conteudos = {};  // 'conteudo/calculo-1' -> promessa do JSON
async function lerJson(c){ const r = await fetch(c); if (!r.ok) throw new Error(c + ' ' + r.status); return r.json(); }
async function carregarCurso(){
  const [c, ind, est] = await Promise.all([lerJson('dados/curso.json'), lerJson('dados/conteudo/indice.json').catch(() => ({})), lerJson('dados/provas/indice.json').catch(() => ({}))]);
  CURSO = c; LIVROS = c.livros; COM_CONTEUDO = ind; COM_ESTILO = est;
  DISC = Object.fromEntries(c.disciplinas.map(d => [d.id, d]));
  for (const d of c.disciplinas) d.abre = [];
  for (const d of c.disciplinas) for (const p of d.pre) DISC[p].abre.push(d.id);
}
const lerUmaVez = c => conteudos[c] || (conteudos[c] = lerJson('dados/' + c + '.json').catch(e => { delete conteudos[c]; console.warn(e); return null; }));
/* Resumos, cartões e questões escritos a partir de um livro. Sem arquivo, valem os conteúdos da ementa. */
const carregarConteudo = disc => COM_CONTEUDO[disc] ? lerUmaVez('conteudo/' + disc) : Promise.resolve(null);
/* Questões novas no estilo das provas de referência: {estilos: [{id, nome}], questoes: [{top, est, id, tipo, e, a, g, r...}]}. */
const carregarEstilo = disc => COM_ESTILO[disc] ? lerUmaVez('provas/' + disc) : Promise.resolve(null);
const nomeSem = s => s === 'opt' || s === 0 ? 'Optativas' : s === 'todos' ? 'Curso todo' : s + 'º semestre';
const semDe = d => d.sem ? String(d.sem) : 'opt';
function refLivro(id){
  const b = LIVROS[id]; if (!b) return '';
  return b.a + ', ' + b.t;
}
/* "20. Bombas" -> "Capítulo 20. Bombas"; "10 e 11. ..." -> "Capítulos ..."; apêndice fica como está. */
const rotuloCap = c => /^\d+ (e|a) \d/.test(c) ? 'Capítulos ' + c : /^\d/.test(c) ? 'Capítulo ' + c : c;
/* De onde saiu o resumo: livro e seções (ou capítulos, nos livros sem seção numerada). */
function baseDoResumo(livro, t){
  if (t.ref) return refLivro(livro) + ', ' + t.ref;
  const s = t.secoes || [], sec = s.filter(x => x.includes('.')), cap = s.filter(x => !x.includes('.')), partes = [];
  if (cap.length) partes.push((cap.length > 1 ? 'capítulos ' : 'capítulo ') + juntarNomes(cap));
  if (sec.length) partes.push((sec.length > 1 ? 'seções ' : 'seção ') + juntarNomes(sec));
  return refLivro(livro) + ', ' + (partes.join(', ') || rotuloCap(t.cap || '').toLowerCase());
}
const juntarNomes = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1] : l.join('');
function detalheLivro(b){
  return [b.e ? b.e + ' ed.' : null, b.ed, b.ano, b.l === 'en' ? 'em inglês' : null].filter(Boolean).join(', ');
}
