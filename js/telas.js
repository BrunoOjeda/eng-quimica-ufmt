/* Telas: início com a coluna de semestres, disciplina, revisar hoje, caderno, livros e sessão. As de prova e simulado estão em provas.js. */
'use strict';

const ABAS = [['conteudos', 'Conteúdos'], ['livro', 'Livro'], ['exemplos', 'Exemplos'], ['capitulos', 'Revisão de capítulo'], ['ementa', 'Ementa e livros']];
const VISTAS = {};  // o que está aberto em cada disciplina, só enquanto a página está aberta
const vista = id => VISTAS[id] || (VISTAS[id] = {sel: new Set(), aberto: null, busca: '', filtro: '', ex: {cap: '', top: '', st: ''}, exAberto: null, cap: null, pag: null});
const botao = (txt, f, classe, ic) => el('button', {class: 'bt' + (classe ? ' ' + classe : ''), type: 'button', onclick: f}, ic ? icone(ic) : null, txt);
const opcoes = (l, v) => l.map(([k, t]) => el('option', {value: k, text: t, selected: k === v}));
const selo = x => { const e = estadoDe(x); return el('span', {class: 'selo e-' + e, text: e === 'dia' || e === 'firme' ? 'Volta em ' + dataCurta(x.v) : ESTADOS[e]}); };
const totalTops = d => COM_CONTEUDO[d.id] ? COM_CONTEUDO[d.id].t.length : d.topicos.length;
const vistosTops = d => Object.keys((E.prog[d.id] || {}).top || {}).length;
const linkDisc = id => el('a', {href: '#d-' + id, text: DISC[id].nome});
const juntar = (l, sep) => l.flatMap((x, i) => i ? [sep || ', ', x] : [x]);

/* ---------- rotas ---------- */
function rota(){
  const h = location.hash.slice(1);
  if (h.startsWith('d-')){
    const r = h.slice(2), aba = ABAS.find(a => r.endsWith('-' + a[0])), id = aba ? r.slice(0, -aba[0].length - 1) : r;
    if (DISC[id]) return {v: 'disc', id, aba: aba ? aba[0] : 'conteudos'};
  }
  if (h.startsWith('prova-')){ const id = h.slice(6); return id === 'nova' || (E.provas[id] && DISC[E.provas[id].d]) ? {v: 'prova', id} : {v: 'provas'}; }
  return {v: ['hoje', 'provas', 'simulado', 'caderno', 'livros', 'sessao'].includes(h) ? h : 'inicio'};
}
let telaVez = 0, rotaAntes = null, telaAtual = null;
const desmontar = t => { if (t && t.limpar) t.limpar.splice(0).forEach(f => f()); };
function contarHoje(){
  const n = vencidos().length, conta = $('#conta-hoje'); conta.textContent = n; conta.hidden = !n; conta.parentNode.setAttribute('aria-label', 'Revisar hoje' + (n ? ', ' + n + ' para revisar' : ''));
}
document.addEventListener('progresso', contarHoje);
async function pintar(){
  const r = rota(), minha = ++telaVez, mesma = rotaAntes && rotaAntes.v === r.v && rotaAntes.id === r.id;
  estudando = ['disc', 'sessao', 'simulado'].includes(r.v);
  const guia = {disc: 'inicio', prova: 'provas', simulado: 'provas'}[r.v] || r.v;
  $$('.nav a').forEach(a => { const eu = a.hash === '#' + guia; if (eu) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  contarHoje();
  let t;
  try { t = await {inicio: telaInicio, disc: telaDisc, hoje: telaHoje, provas: telaProvas, prova: telaProva, simulado: telaSimulado, caderno: telaCaderno, livros: telaLivros, sessao: telaSessao}[r.v](r); }
  catch (e) { console.error(e); t = el('div', {class: 'pagina'}, el('h1', {text: 'Não consegui abrir esta tela'}), el('p', {text: 'Recarregue a página. Seu progresso está salvo.'})); }
  if (minha !== telaVez){ desmontar(t); return; }
  desmontar(telaAtual); telaAtual = t;
  $('#tela').replaceChildren(t);
  if (!mesma){ scrollTo(0, 0); const h = $('h1', t); if (rotaAntes && h){ h.tabIndex = -1; h.focus({preventScroll: true}); } }
  rotaAntes = r;
}

/* ---------- início ---------- */
const SEMESTRES = ['todos', '10', '9', '8', '7', '6', '5', '4', '3', '2', '1', 'opt'];
const discsDe = sem => CURSO.disciplinas.filter(d => sem === 'todos' ? d.sem : sem === 'opt' ? !d.sem : String(d.sem) === sem);
let buscaDisc = '';
function telaInicio(){
  const col = el('nav', {class: 'coluna', 'aria-label': 'Filtrar por semestre'}), lista = el('div', {class: 'inicio-lista'});
  const botoes = SEMESTRES.map(s => {
    const ds = discsDe(s), feitas = ds.filter(d => pref().concluidas.includes(d.id)).length, tot = ds.reduce((n, d) => n + totalTops(d), 0), vis = ds.reduce((n, d) => n + Math.min(totalTops(d), vistosTops(d)), 0);
    return el('button', {class: 'prato ' + (Number(s) ? 's' + s : 'tambor t-' + s), type: 'button', 'data-sem': s, style: '--o:' + (s === 'todos' ? 11 : s === 'opt' ? 12 : s), onclick: () => { salvarPref({sem: s}); buscaDisc = ''; pinta(); }},
      el('span', {class: 'num', text: Number(s) ? s + 'º' : nomeSem(s)}), el('span', {class: 'qt', text: feitas ? feitas + ' de ' + ds.length + ' concluídas' : plural(ds.length, 'disciplina', 'disciplinas')}),
      vis ? el('span', {class: 'nivel', style: 'width:' + Math.round(vis / tot * 100) + '%'}) : null);
  });
  col.append(...botoes);
  const busca = el('input', {class: 'campo', id: 'busca-disc', type: 'search', placeholder: 'Buscar disciplina ou conteúdo', 'aria-label': 'Buscar disciplina ou conteúdo', value: buscaDisc, oninput: () => { buscaDisc = busca.value; pintaLista(); }});
  const titulo = el('h1'), sub = el('p', {class: 'sub'}), ul = el('ul', {class: 'discs'});
  lista.append(el('div', {class: 'lista-cab'}, el('div', null, titulo, sub), el('label', {class: 'busca'}, icone('busca'), busca)), atalhos() || '', ul);
  function pinta(){
    const s = pref().sem; botoes.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sem === s)));
    lista.className = 'inicio-lista ' + (Number(s) ? 's' + s : 't-' + s); busca.value = buscaDisc;
    pintaLista();
  }
  function pintaLista(){
    const s = pref().sem, q = norm(buscaDisc);
    let ds = q ? CURSO.disciplinas : discsDe(s); const achou = {};
    if (q) ds = ds.filter(d => {
      if (norm(d.nome).includes(q)) return true;
      const t = (COM_CONTEUDO[d.id] ? COM_CONTEUDO[d.id].t.map(x => x[1]) : d.topicos.map(x => x.t)).filter(x => norm(x).includes(q));
      achou[d.id] = t; return t.length;
    });
    titulo.textContent = q ? 'Busca' : nomeSem(s);
    const opt = !q && CURSO.curso.optativas[s];
    sub.textContent = plural(ds.length, 'disciplina', 'disciplinas') + (q ? ' com "' + buscaDisc.trim() + '"' : ', ' + ds.reduce((n, d) => n + d.ch, 0) + ' h' + (s === 'opt' ? '. O curso pede ' + CURSO.curso.chOpt + ' h.' : opt ? ', mais ' + opt + ' optativas (' + opt * 32 + ' h)' : ''));
    const grupos = q || s === 'todos';
    ul.replaceChildren(...(ds.length ? ds.map((d, i) => linhaDisc(d, achou[d.id], grupos && (!i || ds[i - 1].sem !== d.sem))) : [el('li', {class: 'vazio', text: 'Nada encontrado. Tente outra palavra, como "derivada" ou "reatores".'})]));
  }
  pinta();
  return el('div', {class: 'inicio'}, el('div', {class: 'campo-cor'}, col), lista);
}
function atalhos(){
  const s = E.sessao.atual, v = vencidos(), u = pref().ultimo, l = [];
  if (s) l.push(el('a', {class: 'atalho', href: '#sessao'}, el('strong', {text: 'Continuar'}), ' ' + s.titulo + ', passo ' + (s.i + 1) + ' de ' + s.passos.length));
  else if (u && DISC[u.d]) l.push(el('a', {class: 'atalho', href: '#d-' + u.d}, el('strong', {text: 'Voltar para'}), ' ' + DISC[u.d].nome));
  l.push(...atalhosProvas());
  if (v.length) l.push(el('a', {class: 'atalho', href: '#hoje'}, el('strong', {text: 'Revisar hoje'}), ' ' + contagem(v)));
  if (!Bib.size) l.push(el('a', {class: 'atalho', href: '#livros'}, el('strong', {text: 'Adicionar livros'}), ' O PDF abre aqui dentro e os exemplos são separados sozinhos.'));
  return l.length ? el('div', {class: 'atalhos'}, l) : null;
}
function linhaDisc(d, achados, abreGrupo){
  const pdf = pdfAtivo(d), b = LIVROS[d.principal], n = vistosTops(d), tot = totalTops(d), sit = pref().cursando.includes(d.id) ? 'Cursando' : pref().concluidas.includes(d.id) ? 'Concluída' : '';
  return el('li', {class: 'disc ' + (d.sem ? 's' + d.sem : 't-opt') + (abreGrupo ? ' abre' : ''), 'data-grupo': abreGrupo ? nomeSem(d.sem) : null},
    el('div', {class: 'disc-corpo'},
      el('h2', null, el('a', {href: '#d-' + d.id, text: d.nome}), sit ? el('span', {class: 'selo sit', text: sit}) : null, COM_CONTEUDO[d.id] ? el('span', {class: 'selo sit', text: 'Resumos prontos'}) : null),
      el('p', {class: 'meta'}, d.ch + ' h', d.pre.length ? ['. Depende de ', d.pre.map(p => DISC[p].nome).join(' e ')] : null),
      achados && achados.length ? el('p', {class: 'meta achou', text: achados.slice(0, 4).join(', ') + (achados.length > 4 ? ' e mais ' + (achados.length - 4) : '')}) : null),
    el('div', {class: 'disc-livro'}, pdf ? [icone('livro'), el('span', {text: tituloArquivo(pdf.id)})] : b ? el('span', {class: 'falta', text: 'Livro: ' + b.a}) : el('span', {class: 'falta', text: 'Livro a definir'})),
    el('div', {class: 'disc-prog'}, el('span', {text: n ? n + ' de ' + tot + ' vistos' : plural(tot, 'conteúdo', 'conteúdos')}), el('span', {class: 'barra'}, el('span', {style: 'width:' + Math.min(100, n / tot * 100) + '%'}))));
}

/* ---------- disciplina ---------- */
/* Obrigatórias com link; as optativas só na conta, para a lista não ficar enorme. */
function abreLista(d){
  const ob = d.abre.filter(x => DISC[x].sem), op = d.abre.length - ob.length;
  if (!ob.length || !op) return juntar(d.abre.map(linkDisc));
  return [ob.flatMap((x, i) => [i ? ', ' : '', linkDisc(x)]), ' e ' + plural(op, 'optativa', 'optativas')];
}
async function telaDisc(r){
  const cx = await contexto(r.id), d = cx.d;
  if (!pref().ultimo || pref().ultimo.d !== d.id) salvarPref({ultimo: {d: d.id}});
  const t = el('div', {class: 'disciplina ' + (d.sem ? 's' + d.sem : 't-opt')}), painel = el('div', {class: 'painel'});
  t.limpar = [];
  const sit = el('select', {class: 'campo', id: 'situacao', 'aria-label': 'Situação', onchange: () => {
    const p = pref(), sem = l => l.filter(x => x !== d.id);
    salvarPref({cursando: sit.value === 'c' ? sem(p.cursando).concat(d.id) : sem(p.cursando), concluidas: sit.value === 'f' ? sem(p.concluidas).concat(d.id) : sem(p.concluidas)});
  }}, opcoes([['', 'Ainda não cursei'], ['c', 'Cursando'], ['f', 'Concluída']], pref().cursando.includes(d.id) ? 'c' : pref().concluidas.includes(d.id) ? 'f' : ''));
  const modos = el('div', {class: 'modos', role: 'radiogroup', 'aria-label': 'Tipo de revisão'}, Object.entries(MODOS).map(([k, m]) => el('label', {class: 'modo'},
    el('input', {type: 'radio', name: 'modo', id: 'modo-' + k, value: k, checked: pref().modo === k, onchange: () => { salvarPref({modo: k}); refaz(); }}), el('span', {class: 'modo-nome', text: m.nome}), el('span', {class: 'modo-diz', text: m.diz}))));
  t.append(
    el('header', {class: 'disc-cab'},
      el('p', {class: 'trilha'}, el('a', {href: '#inicio', text: nomeSem(d.sem), onclick: () => { pref().sem = semDe(d); salvarPref({}); }}), ', ' + d.ch + ' h' + (d.pra ? ' (' + d.teo + ' teóricas e ' + d.pra + ' práticas)' : '')),
      el('div', {class: 'disc-tit'}, el('h1', {text: d.nome}), sit),
      d.pre.length || d.abre.length ? el('p', {class: 'liga'}, d.pre.length ? ['Depende de ', juntar(d.pre.map(linkDisc)), '. '] : null, d.abre.length ? ['Abre caminho para ', abreLista(d), '.'] : null) : null),
    modos,
    el('nav', {class: 'abas', 'aria-label': 'Partes da disciplina'}, ABAS.map(([k, nome]) => el('a', {href: '#d-' + d.id + '-' + k, 'aria-current': k === r.aba ? 'page' : null, text: nome}))),
    painel);
  async function refaz(){
    const c2 = await contexto(d.id);
    desmontar(t);
    const corpo = {conteudos: abaConteudos, livro: abaLivro, exemplos: abaExemplos, capitulos: abaCapitulos, ementa: abaEmenta}[r.aba](c2, refaz, t.limpar);
    painel.replaceChildren(corpo);
  }
  await refaz();
  requestAnimationFrame(() => { const a = $('.abas [aria-current]', t); if (a && a.parentNode.scrollWidth > a.parentNode.clientWidth) a.parentNode.scrollLeft = a.offsetLeft - 16; });
  return t;
}
/* Sem PDF: diz qual livro falta e recebe o arquivo ali mesmo. */
function faltaLivro(d, frase){
  const b = LIVROS[d.principal], ap = d.apoio.map(refLivro);
  return el('div', {class: 'vazio-livro'},
    el('h3', {text: b ? 'Aqui entra o seu PDF do livro' : 'Livro a definir'}),
    el('p', {text: frase}),
    b ? el('p', null, 'Livro principal: ', el('strong', {text: refLivro(d.principal)}), ' (' + detalheLivro(b) + ')', ap.length ? '. Também servem: ' + ap.join('; ') + '.' : '.') : el('p', {text: 'O plano do curso deixa a bibliografia desta disciplina com quem dá a aula. Adicione o livro ou a apostila indicada.'}),
    el('div', {class: 'acoes'}, pedirPdf('Adicionar o PDF', d.id, 'cheio'), el('a', {class: 'bt', href: '#livros', text: 'Ver todos os livros do curso'})));
}
function estadoIndice(cx, alvo){
  const st = indexando.get(cx.pdf.id);
  if (st) return el('div', {class: 'vazio-livro', 'data-espera': cx.pdf.id}, el('h3', {text: 'Lendo o livro'}), el('p', {text: 'Estou separando capítulos, exemplos e revisões. Livros grandes levam cerca de um minuto; pode continuar usando o site.'}), el('progress', {max: st.total || 1, value: st.p}));
  if (!cx.ix) return el('div', {class: 'vazio-livro'}, el('h3', {text: 'Falta separar os capítulos'}), el('p', {text: 'O PDF está guardado, mas a leitura não terminou.'}), botao('Ler o livro agora', () => { indexar(cx.pdf.id); pintar(); }, 'cheio'));
  if (!cx.ix.caps.length || (alvo === 'ex' && !cx.ix.exs.length)) return el('div', {class: 'vazio-livro'},
    el('h3', {text: cx.ix.texto < 0.2 ? 'Este PDF é uma digitalização' : alvo === 'ex' ? 'Não achei exemplos neste livro' : 'Não achei os capítulos deste livro'}),
    el('p', {text: cx.ix.texto < 0.2 ? 'As páginas são imagens, sem texto para o site ler. ' + (alvo === 'livro' ? 'Use' : 'Abra o livro e use') + ' "Marcar" para indicar capítulos e exemplos; o resto funciona igual.' : (alvo === 'livro' ? 'Use' : 'Abra o livro e use') + ' "Marcar" para indicar onde começam. As marcas entram nesta lista.'}),
    alvo === 'livro' ? null : el('a', {class: 'bt cheio', href: '#d-' + cx.d.id + '-livro', text: 'Abrir o livro e marcar'}));
  return null;
}

/* aba Conteúdos */
function abaConteudos(cx, refaz){
  const d = cx.d, v = vista(d.id), p = prog(d.id).top || {}, modo = pref().modo;
  if (!cx.tops.length) return faltaLivro(d, 'A ementa desta disciplina é aberta: o conteúdo muda a cada oferta.');
  if (v.aberto && !cx.top(v.aberto)) v.aberto = null;
  const raizEl = el('div', {class: 'duas' + (v.aberto ? ' com-detalhe' : '')}), lista = el('div', {class: 'mestre'}), det = el('div', {class: 'detalhe'}), ul = el('div', {class: 'tops'}), barra = el('div', {class: 'acao-fixa'});
  const cai = quemCai(d.id); if (v.filtro === 'prova' && !cai.size) v.filtro = '';
  const busca = el('input', {class: 'campo', type: 'search', id: 'busca-top', placeholder: 'Filtrar conteúdos', 'aria-label': 'Filtrar conteúdos', value: v.busca, oninput: () => { v.busca = busca.value; pintaLista(); }});
  const filtro = el('select', {class: 'campo', id: 'filtro-top', 'aria-label': 'Situação', onchange: () => { v.filtro = filtro.value; pintaLista(); }}, opcoes([['', 'Todos'], ['novo', 'Não vistos'], ['rever', 'Para revisar'], ['ok', 'Em dia'], ...(cai.size ? [['prova', 'Cai na prova']] : [])], v.filtro));
  const passa = t => { const e = estadoDe(p[t.id]), q = norm(v.busca); return (!v.filtro || (v.filtro === 'ok' ? e === 'dia' || e === 'firme' : v.filtro === 'prova' ? cai.has(t.id) : e === v.filtro)) && (!q || norm(t.t + ' ' + (t.cap || '') + ' ' + (t.k || []).join(' ')).includes(q)); };
  function pintaLista(){
    const vis = cx.tops.filter(passa); let cap = null; ul.replaceChildren();
    for (const t of vis){
      if (t.cap && t.cap !== cap){ cap = t.cap; ul.append(el('h3', {class: 'grupo', text: rotuloCap(cap)})); }
      const cb = el('input', {type: 'checkbox', id: 'sel-' + t.id, checked: v.sel.has(t.id), 'aria-label': 'Selecionar ' + t.t, onchange: () => { if (cb.checked) v.sel.add(t.id); else v.sel.delete(t.id); pintaBarra(); }});
      ul.append(el('div', {class: 'top' + (t.id === v.aberto ? ' ativo' : '')}, el('label', {class: 'caixa'}, cb), el('button', {class: 'top-nome', type: 'button', 'aria-current': t.id === v.aberto ? 'true' : null, onclick: () => abre(t.id)}, t.t, cai.has(t.id) ? el('span', {class: 'cai-em', text: cai.get(t.id)}) : null), p[t.id] ? selo(p[t.id]) : null));
    }
    if (!vis.length) ul.append(el('p', {class: 'vazio', text: 'Nenhum conteúdo com esse filtro.'}));
    pintaBarra();
  }
  function pintaBarra(){
    const sel = cx.tops.filter(t => v.sel.has(t.id)), vis = cx.tops.filter(passa);
    barra.replaceChildren(sel.length
      ? el('div', {class: 'acoes'}, botao('Começar ' + MODOS[modo].nome.toLowerCase() + ' (' + sel.length + ')', () => abrirSessao(d.nome + ': ' + (sel.length === 1 ? sel[0].t : plural(sel.length, 'conteúdo', 'conteúdos')), modo, sel.flatMap(t => passosDoConteudo(cx, t, modo)), '#d-' + d.id), 'cheio'), botao('Marcar prova', () => marcarProvaCom(d.id, sel.map(t => t.id))), botao('Limpar', () => { v.sel.clear(); pintaLista(); }, 'leve'))
      : el('div', {class: 'acoes'}, botao(v.busca || v.filtro ? 'Marcar os ' + vis.length + ' filtrados' : 'Marcar todos', () => { vis.forEach(t => v.sel.add(t.id)); pintaLista(); }), el('span', {class: 'nota', text: 'Marque o que quer revisar.'})));
  }
  function abre(id){
    v.aberto = id; raizEl.classList.toggle('com-detalhe', !!id);
    $$('.top', ul).forEach(x => x.classList.remove('ativo'));
    pintaLista(); pintaDet();
    if (id){ if (matchMedia('(max-width: 899px)').matches) raizEl.scrollIntoView(); const h = $('h2', det); if (h){ h.tabIndex = -1; h.focus({preventScroll: true}); } }
  }
  function pintaDet(){
    const t = v.aberto && cx.top(v.aberto);
    det.replaceChildren(t ? detalheTopico(cx, t, refaz, () => abre(null)) : el('div', {class: 'convite'}, el('h2', {text: 'Escolha um conteúdo'}), el('p', {text: cx.cont ? 'Abra um para ler o resumo, ou marque vários e comece a revisão.' : cx.pdf ? 'Abra um para ver as seções e os exemplos do livro, ou marque vários e comece a revisão.' : 'Estes são os conteúdos da ementa. Os resumos desta disciplina entram depois que o livro chegar.'}), cx.pdf || cx.cont ? null : faltaLivro(d, 'Com o PDF aqui, o site acha as seções e os exemplos de cada conteúdo.')));
  }
  lista.append(el('div', {class: 'filtros'}, el('label', {class: 'busca'}, icone('busca'), busca), filtro), ul, barra);
  raizEl.append(lista, det); pintaLista(); pintaDet();
  return raizEl;
}
function detalheTopico(cx, t, refaz, voltar){
  cx = cxDe(cx, t);
  const d = cx.d, modo = pref().modo, x = (prog(d.id).top || {})[t.id], secs = secoesDe(cx, t), exs = exemplosDe(cx, t), art = el('article', {class: 'topico'});
  const bloco = (h, ...f) => el('section', {class: 'bloco'}, el('h3', {text: h}), f);
  art.append(el('button', {class: 'bt leve volta', type: 'button', onclick: voltar}, icone('esquerda'), 'Conteúdos'), el('h2', {text: t.t}),
    el('div', {class: 'acoes'}, passosDoConteudo(cx, t, modo).length > 1 ? botao('Revisar só este (' + MODOS[modo].bt + ')', () => abrirSessao(d.nome + ': ' + t.t, modo, passosDoConteudo(cx, t, modo), '#d-' + d.id), 'cheio') : null, botoesProva(d, t, refaz), x ? selo(x) : null));
  if (t.breve) art.append(bloco(modo === 'breve' ? 'Resumo breve' : 'Resumo completo', verResumo(t, modo), !t.gerado && cx.cont ? el('p', {class: 'nota', text: 'Base: ' + baseDoResumo(livroDe(cx, t), t) + '.'}) : null, t.gerado ? el('div', {class: 'acoes'}, botao('Apagar este resumo', async () => { if (await confirmar('Apagar o resumo, os cartões e as questões deste conteúdo?', 'Apagar')){ delete E.ger[chaveGer(d.id, t.id)]; gravar('ger', chaveGer(d.id, t.id)); refaz(); } }, 'leve')) : null));
  else art.append(semResumo(cx, t, secs, refaz));
  if (cx.pdf && cx.ix && cx.ix.caps.length) art.append(bloco('No livro',
    el('ul', {class: 'secs'}, secs.map(s => el('li', null, el('button', {class: 'ligacao', type: 'button', text: (s.s ? (s.s.n ? s.s.n + ' ' : '') + s.s.t : nomeCap(s.c)), onclick: () => janelaLivro(cx.pdf.id, s.p, s.s && s.s.y)}), el('span', {class: 'nota', text: ' p. ' + s.p + (s.fim > s.p ? ' a ' + s.fim : '') + ' do PDF'})))),
    secs.length ? null : el('p', {class: 'nota', text: 'Não achei este conteúdo no sumário do livro.'}),
    botao(secs.length ? 'Ajustar as seções' : 'Escolher as seções', () => ajustarSecoes(cx, t, refaz), 'leve')));
  if (exs.length) art.append(bloco('Exemplos do livro', fichasEx(cx, exs, t)));
  else if (!cx.pdf && t.breve) art.append(bloco('Exemplos do livro', el('p', {text: 'Com o PDF do ' + refLivro(livroDe(cx, t)) + ' aqui, você abre as seções deste conteúdo e faz os exemplos com a solução coberta.'}), el('div', {class: 'acoes'}, pedirPdf('Adicionar o PDF', d.id))));
  if ((t.cartoes || []).length){ const al = el('div', null, botao('Treinar ' + plural(t.cartoes.length, 'cartão', 'cartões'), () => al.replaceChildren(verCartoes(d.id, t)))); art.append(bloco('Cartões', al)); }
  if ((t.questoes || []).length) art.append(bloco('Questões', emSequencia(t.questoes, (q, pronto) => verQuestao(d.id, t, q, {aoResponder: pronto}), 'Fazer ' + plural(t.questoes.length, 'questão', 'questões'), 'Questão', 'Próxima questão')));
  art.append(bloco('Minhas anotações', anotacoes(d.id, t.id)),
    bloco('Como está este conteúdo?', notas3(r => { registrar(d.id, 'top', t.id, r); avisar(r === 'a' ? 'Volta para revisão em ' + dataCurta(prog(d.id).top[t.id].v) + '.' : 'Volta para revisão amanhã.'); refaz(); }, ['Ainda não sei', 'Com dúvida', 'Sei bem'])));
  return art;
}
function semResumo(cx, t, secs, refaz){
  const d = cx.d;
  if (!cx.pdf) return faltaLivro(d, 'O resumo deste conteúdo é feito a partir do livro. Com o PDF aqui, você já abre as seções e faz os exemplos.');
  const e = estadoIndice(cx); if (e) return e;
  const cx2 = el('section', {class: 'bloco'}, el('h3', {text: 'Resumo'})), txt = el('p'), alvo = el('div', {class: 'acoes'}); cx2.append(txt, alvo);
  txt.textContent = secs.length ? 'Ainda não há resumo deste conteúdo. Leia as seções abaixo e escreva o seu em "Minhas anotações".' : 'Escolha abaixo as seções do livro que tratam deste conteúdo.';
  if (secs.length) quandoClaude.then(s => {
    if (!s) return;
    txt.textContent = 'O Claude pode montar o resumo breve, o completo, cartões e questões a partir das seções abaixo. O texto dessas páginas é enviado a ele.';
    const b = botao('Montar com o Claude', async () => {
      const ctl = new AbortController(), t0 = Date.now(); b.disabled = true;
      const rel = setInterval(() => { txt.textContent = 'Lendo o livro e escrevendo… ' + duracaoCurta((Date.now() - t0) / 1000); }, 1000), para = botao('Cancelar', () => ctl.abort(), 'leve'); alvo.append(para);
      try { await gerarConteudo(cx, t, ctl.signal); avisar('Resumo pronto. Confira no livro antes de confiar.'); refaz(); }
      catch (err) { console.warn(err); txt.textContent = ctl.signal.aborted ? 'Cancelado.' : /texto/.test(err.message) ? 'Estas páginas não têm texto para o Claude ler (PDF digitalizado).' : err.code ? erroClaude(err) : 'A resposta veio incompleta. Tente de novo ou escolha menos seções.'; b.disabled = false; }
      finally { clearInterval(rel); para.remove(); }
    }, 'cheio');
    alvo.append(b);
  });
  return cx2;
}
const duracaoCurta = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
function ajustarSecoes(cx, t, refaz){
  const atuais = new Set(secoesDe(cx, t).map(x => x.k)), todas = listaSecs(cx.ix), cxs = []; let cap = null;
  const corpo = el('div', {class: 'rol'});
  todas.forEach((s, i) => {
    if (s.c !== cap){ cap = s.c; corpo.append(el('h3', {class: 'grupo', text: nomeCap(cap)})); }
    const c = el('input', {type: 'checkbox', id: 'sec-' + i, value: s.k, checked: atuais.has(s.k)}); cxs.push(c);
    corpo.append(el('label', {class: 'linha-sec'}, c, el('span', {text: s.s ? (s.s.n ? s.s.n + ' ' : '') + s.s.t : 'Capítulo inteiro'})));
  });
  const salva = l => { const m = pref().mapa[cx.d.id] || (pref().mapa[cx.d.id] = {}); if (l) m[t.id] = l; else delete m[t.id]; salvarPref({}); j.close(); refaz(); };
  const j = janela('Seções de "' + t.t + '"', corpo, [botao('Salvar', () => salva(cxs.filter(c => c.checked).map(c => c.value)), 'cheio'), (pref().mapa[cx.d.id] || {})[t.id] ? botao('Voltar ao automático', () => salva(null)) : null]);
  const m = $('input:checked', corpo); if (m) m.scrollIntoView({block: 'center'});
}
function janela(titulo, corpo, acoes){
  const d = el('dialog', {class: 'dialogo largo'}, el('div', {class: 'janela-cab'}, el('h2', {text: titulo}), el('button', {class: 'bt ico-so', type: 'button', 'aria-label': 'Fechar', title: 'Fechar', onclick: () => d.close()}, icone('fechar'))), corpo, acoes ? el('div', {class: 'acoes'}, acoes) : null);
  d.addEventListener('close', () => d.remove());
  document.body.append(d); d.showModal();
  return d;
}
/* Exemplos em fichas; o escolhido abre embaixo. */
function fichasEx(cx, exs, t){
  const alvo = el('div', {class: 'ex-alvo'}), m = prog(cx.d.id).ex || {}, cxs = el('div', {class: 'fichas'});
  let sec = null; const varias = new Set(exs.map(e => e.sec)).size > 1;
  for (const e of exs){
    const composto = /[.\-]/.test(e.n);
    if (varias && !composto && e.sec !== sec){ sec = e.sec; cxs.append(el('span', {class: 'ficha-sec', text: 'Seção ' + sec})); }
    const x = m[chaveEx(cx.pdf, e)], b = el('button', {class: 'ficha' + (x ? ' r-' + x.r : '') + (t && recomendado(t, e) ? ' rec' : ''), type: 'button', title: e.t, 'aria-label': rotuloEx(e) + (x ? ', ' + RESP[x.r].toLowerCase() : ''), onclick: () => {
      $$('.ficha[aria-pressed]', cxs).forEach(z => z.removeAttribute('aria-pressed')); b.setAttribute('aria-pressed', 'true');
      alvo.replaceChildren(verExemplo(cx.d.id, cx.pdf, e, {aoResponder: r => { b.classList.remove('r-a', 'r-d', 'r-e'); b.classList.add('r-' + r); }}));
    }}, e.n || 'p. ' + e.p);
    cxs.append(b);
  }
  return [cxs, t && exs.some(e => recomendado(t, e)) ? el('p', {class: 'nota', text: 'Os de borda forte são os mais úteis para este conteúdo.'}) : null, alvo];
}
function emSequencia(l, monta, inicio, nome, proximo){
  const alvo = el('div', {class: 'seq'}); let i = 0;
  const vai = () => {
    if (i >= l.length){ alvo.replaceChildren(el('p', {class: 'fim-bloco', text: 'Acabou. As que você errou voltam amanhã.'}), botao('Refazer', () => { i = 0; vai(); })); return; }
    const segue = botao(i + 1 < l.length ? proximo : 'Terminar', () => { i++; vai(); }, 'cheio'); segue.hidden = true;
    alvo.replaceChildren(el('p', {class: 'conta', text: nome + ' ' + (i + 1) + ' de ' + l.length}), monta(l[i], () => { segue.hidden = false; }), segue);
  };
  alvo.append(botao(inicio, vai));
  return alvo;
}
function anotacoes(disc, top){
  const k = disc + '--' + top, n = E.notas[k]; let tm = null;
  const a = el('textarea', {class: 'campo nota-txt', id: 'nota-' + top, rows: 4, 'aria-label': 'Minhas anotações', placeholder: 'Escreva com suas palavras. Fórmulas entre cifrões também funcionam: $v = Q/A$'}), ver = el('div', {class: 'nota-ver'});
  a.value = n ? n.t : '';
  const pinta = () => { ver.replaceChildren(); if (/\$[^$]+\$|\*\*/.test(a.value)) ver.append(...a.value.split(/\n+/).map(x => rico(x, el('p')))); };
  const salva = () => { clearTimeout(tm); const t = a.value.slice(0, 20000); if (t.trim()) E.notas[k] = {t, em: Date.now()}; else if (E.notas[k]) delete E.notas[k]; else return; gravar('notas', k); };
  a.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { salva(); pinta(); }, 900); }); a.addEventListener('blur', () => { if (tm){ salva(); tm = null; } });
  pinta();
  return el('div', null, a, ver);
}

/* aba Livro */
function abaLivro(cx, refaz, limpa){
  const d = cx.d, v = vista(d.id), pdfs = pdfsDaDisc(d);
  if (!cx.pdf) return faltaLivro(d, 'O livro abre aqui dentro e fica guardado só neste navegador.');
  const raizEl = el('div', {class: 'livro-tela'}), lado = el('div', {class: 'livro-lado'}), alvo = el('div', {class: 'leitor'});
  const troca = pdfs.length > 1 ? el('select', {class: 'campo', id: 'qual-pdf', 'aria-label': 'Livro aberto', onchange: () => { pref().principal[d.id] = troca.value; salvarPref({}); v.pag = null; v.exAberto = null; v.cap = null; refaz(); }}, opcoes(pdfs.map(x => [x.id, tituloArquivo(x.id)]), cx.pdf.id)) : el('p', {class: 'livro-nome', text: tituloArquivo(cx.pdf.id)});
  const achados = el('div', {class: 'achados'}); let tm = null;
  const busca = el('input', {class: 'campo', type: 'search', id: 'busca-livro', placeholder: 'Buscar no livro', 'aria-label': 'Buscar no livro', oninput: () => { clearTimeout(tm); tm = setTimeout(async () => {
    const q = busca.value.trim(); if (q.length < 3){ achados.replaceChildren(); return; }
    const l = await buscarNoLivro(cx.pdf.id, q); if (busca.value.trim() !== q) return;
    achados.replaceChildren(l.length ? el('ul', null, l.map(a => el('li', null, el('button', {type: 'button', onclick: () => leitor.ir(a.p)}, el('strong', {text: 'p. ' + a.p}), ' ' + a.t)))) : el('p', {class: 'nota', text: 'Não achei no texto deste PDF.'}));
  }, 350); }});
  const est = estadoIndice(cx, 'livro'), arvore = el('div', {class: 'arvore'});
  if (est) arvore.append(est); else for (const [i, c] of cx.ix.caps.entries()) arvore.append(el('details', {name: 'cap'}, el('summary', null, nomeCap(c)), el('ul', null,
    el('li', null, irPara('Início do capítulo', c.p)), c.secs.map(s => el('li', null, irPara((s.n ? s.n + ' ' : '') + s.t, s.p, s.y))), c.revs.map(r => el('li', {class: 'rev'}, irPara(r.t || r.tipo, r.p, r.y))))));
  function irPara(t, p, y){ return el('button', {type: 'button', onclick: () => { leitor.ir(p, false, y); if (matchMedia('(max-width: 899px)').matches) alvo.scrollIntoView(); }}, el('span', {text: t}), el('span', {class: 'pg', text: p})); }
  lado.append(troca, el('label', {class: 'busca'}, icone('busca'), busca), achados, el('details', {class: 'sumario', open: matchMedia('(min-width: 900px)').matches}, el('summary', {text: 'Capítulos e seções'}), arvore), el('div', {class: 'acoes'}, pedirPdf('Adicionar outro PDF', d.id, 'leve')));
  raizEl.append(lado, alvo);
  const leitor = criarLeitor(alvo, cx.pdf.id, {p: v.pag || undefined, salvar: true, aoMudar: p => { v.pag = p; }, aoMarcar: refaz}); limpa.push(() => leitor.destruir());
  return raizEl;
}

/* aba Exemplos */
function abaExemplos(cx, refaz){
  const d = cx.d, v = vista(d.id), f = v.ex;
  if (!cx.pdf) return faltaLivro(d, 'Com o PDF aqui, o site separa os exemplos e cobre a solução para você resolver antes de conferir.');
  const est = estadoIndice(cx, 'ex'); if (est) return est;
  const m = prog(d.id).ex || {}, raizEl = el('div', {class: 'duas' + (v.exAberto ? ' com-detalhe' : '')}), lista = el('div', {class: 'mestre'}), det = el('div', {class: 'detalhe'}), ul = el('div', {class: 'tops'}), topo = el('div', {class: 'acoes'});
  const sel = (k, rot, l) => { const s = el('select', {class: 'campo', id: 'fex-' + k, 'aria-label': rot, onchange: () => { f[k] = s.value; pinta(); }}, opcoes(l, f[k])); return s; };
  const comEx = cx.ix.caps.map((c, i) => [String(i), nomeCap(c)]).filter(([i]) => cx.ix.exs.some(e => e.cap === Number(i)));
  const filtros = el('div', {class: 'filtros tres'}, sel('cap', 'Capítulo', [['', 'Todos os capítulos'], ...comEx]), sel('top', 'Conteúdo', [['', 'Todos os conteúdos'], ...cx.tops.map(t => [t.id, t.t])]), sel('st', 'Situação', [['', 'Todas as situações'], ['novo', 'Ainda não fiz'], ['e', 'Errei'], ['d', 'Com dúvida'], ['a', 'Acertei'], ['rever', 'Para revisar']]));
  let vis = [];
  function pinta(){
    const doTop = f.top ? new Set(exemplosDe(cx, cx.top(f.top) || {}).map(e => e.k)) : null;
    vis = cx.ix.exs.filter(e => { const x = m[chaveEx(cx.pdf, e)]; return (f.cap === '' || e.cap === Number(f.cap)) && (!doTop || doTop.has(e.k)) && (!f.st || (f.st === 'novo' ? !x : f.st === 'rever' ? x && x.v <= hojeS() : x && x.r === f.st)); });
    topo.replaceChildren(vis.length ? botao('Fazer em sequência (' + Math.min(vis.length, 40) + ')', () => abrirSessao(d.nome + ': exemplos', pref().modo, vis.slice(0, 40).map(e => ({k: 'ex', d: d.id, e: chaveEx(cx.pdf, e)})), '#d-' + d.id + '-exemplos'), 'cheio') : '', vis.length > 1 ? botao('Sortear um', () => abre(vis[Math.floor(Math.random() * vis.length)])) : '');
    ul.replaceChildren(); let g = null;
    for (const e of vis.slice(0, v.maisEx || 120)){
      const c = cx.ix.caps[e.cap], s = c && c.secs.find(z => z.n && z.n === e.sec), nome = c ? nomeCap(c) + (s ? ', ' + s.n + ' ' + s.t : '') : 'Fora dos capítulos';
      if (nome !== g){ g = nome; ul.append(el('h3', {class: 'grupo', text: g})); }
      const x = m[chaveEx(cx.pdf, e)];
      ul.append(el('div', {class: 'top' + (e.k === v.exAberto ? ' ativo' : '')}, el('button', {class: 'top-nome', type: 'button', onclick: () => abre(e)}, el('strong', {text: rotuloEx(e)}), e.t ? el('span', {class: 'previa', text: e.t}) : null), x ? el('span', {class: 'selo r-' + x.r, text: RESP[x.r]}) : null));
    }
    if (vis.length > (v.maisEx || 120)) ul.append(botao('Mostrar mais', () => { v.maisEx = (v.maisEx || 120) + 200; pinta(); }));
    if (!vis.length) ul.append(el('p', {class: 'vazio', text: 'Nenhum exemplo com esse filtro.'}));
  }
  function abre(e){
    v.exAberto = e ? e.k : null; raizEl.classList.toggle('com-detalhe', !!e); pinta(); pintaDet();
    if (e && matchMedia('(max-width: 899px)').matches) raizEl.scrollIntoView();
  }
  function pintaDet(){
    const e = v.exAberto && cx.ix.exs.find(z => z.k === v.exAberto);
    if (!e){ det.replaceChildren(el('div', {class: 'convite'}, el('h2', {text: plural(cx.ix.exs.length, 'exemplo', 'exemplos') + ' neste livro'}), el('p', {text: 'Escolha um. A solução vem coberta por uma folha: resolva no papel e puxe a folha para conferir linha a linha.'}))); return; }
    const i = vis.findIndex(z => z.k === e.k), prox = vis[i + 1];
    det.replaceChildren(el('button', {class: 'bt leve volta', type: 'button', onclick: () => abre(null)}, icone('esquerda'), 'Exemplos'), verExemplo(d.id, cx.pdf, e, {aoResponder: () => pinta()}), prox ? el('div', {class: 'acoes'}, botao('Próximo: ' + rotuloEx(prox), () => { abre(prox); det.scrollIntoView(); })) : '');
  }
  lista.append(filtros, topo, ul); raizEl.append(lista, det); pinta(); pintaDet();
  return raizEl;
}

/* aba Revisão de capítulo */
function abaCapitulos(cx, refaz){
  const d = cx.d, v = vista(d.id), modo = pref().modo, caps = capitulosDe(cx);
  if (!caps.length) return cx.pdf ? estadoIndice(cx) : faltaLivro(d, 'A revisão de capítulo junta o resumo, os exemplos e os problemas do livro. Ela precisa do PDF.');
  const raizEl = el('div', {class: 'duas' + (v.cap ? ' com-detalhe' : '')}), lista = el('div', {class: 'mestre'}), det = el('div', {class: 'detalhe'}), ul = el('div', {class: 'tops'});
  const m = prog(d.id).cap || {}, exsM = prog(d.id).ex || {};
  function pinta(){ ul.replaceChildren(...caps.map(c => el('div', {class: 'top' + (c.chave === v.cap ? ' ativo' : '')}, el('button', {class: 'top-nome', type: 'button', text: c.nome, onclick: () => abre(c.chave)}), m[c.chave] ? selo(m[c.chave]) : null))); }
  function abre(k){ v.cap = k; raizEl.classList.toggle('com-detalhe', !!k); pinta(); pintaDet(); if (k && matchMedia('(max-width: 899px)').matches) raizEl.scrollIntoView(); }
  function pintaDet(){
    const cp = caps.find(c => c.chave === v.cap);
    if (!cp){ det.replaceChildren(el('div', {class: 'convite'}, el('h2', {text: 'Escolha um capítulo'}), el('p', {text: modo === 'breve' ? 'Na revisão breve: fechamento do capítulo, resumos curtos, 2 cartões por conteúdo, 3 exemplos e 3 questões.' : 'Na revisão intensiva: resumo completo, 2 exemplos por seção, teste com o resultado só no fim e problemas do livro.'}))); return; }
    const passos = passosDoCapitulo(cx, cp, modo), qt = {}; passos.forEach(p => { qt[p.k] = (qt[p.k] || 0) + 1; });
    const conta = [qt.revcap ? 'resumo do capítulo no livro' : null, qt.resumo ? plural(qt.resumo, 'resumo', 'resumos') : null, qt.cartoes ? plural(passos.reduce((n, p) => n + (p.k !== 'cartoes' ? 0 : p.so ? p.so.length : cx.top(p.top).cartoes.length), 0), 'cartão', 'cartões') : null, qt.ex ? plural(qt.ex, 'exemplo', 'exemplos') : null, qt.q ? plural(qt.q, 'questão', 'questões') + (modo === 'intensiva' ? ' em forma de teste' : '') : null, qt.prob ? 'problemas do livro' : null].filter(Boolean);
    const c = cp.c, exs = c ? cx.ix.exs.filter(e => e.cap === cp.i) : [], feitos = exs.filter(e => exsM[chaveEx(cx.pdf, e)]).length;
    det.replaceChildren(el('article', {class: 'topico'},
      el('button', {class: 'bt leve volta', type: 'button', onclick: () => abre(null)}, icone('esquerda'), 'Capítulos'), el('h2', {text: cp.nome}),
      el('p', {text: MODOS[modo].nome + ': ' + conta.join(', ') + '.'}),
      el('div', {class: 'acoes'}, botao('Começar ' + MODOS[modo].nome.toLowerCase(), () => abrirSessao(d.nome + ', ' + cp.nome, modo, passosDoCapitulo(cx, cp, modo), '#d-' + d.id + '-capitulos'), 'cheio'), m[cp.chave] ? selo(m[cp.chave]) : null),
      cp.tops.length ? el('section', {class: 'bloco'}, el('h3', {text: 'Conteúdos do capítulo'}), el('ul', {class: 'secs'}, cp.tops.map(t => el('li', null, el('a', {href: '#d-' + d.id, text: t.t, onclick: () => { vista(d.id).aberto = t.id; }}), ' ', (prog(d.id).top || {})[t.id] ? selo(prog(d.id).top[t.id]) : null)))) : null,
      c && c.revs.length ? el('section', {class: 'bloco'}, el('h3', {text: 'Fechamento do capítulo no livro'}), el('ul', {class: 'secs'}, c.revs.map(r => el('li', null, el('button', {class: 'ligacao', type: 'button', text: r.t || r.tipo, onclick: () => janelaLivro(cx.pdf.id, r.p, r.y)}), el('span', {class: 'nota', text: ' p. ' + r.p + ' do PDF'}))))) : null,
      exs.length ? el('section', {class: 'bloco'}, el('h3', {text: 'Exemplos'}), el('p', null, feitos + ' de ' + exs.length + ' feitos. ', el('a', {href: '#d-' + d.id + '-exemplos', text: 'Ver os exemplos do capítulo', onclick: () => { v.ex = {cap: String(cp.i), top: '', st: ''}; v.exAberto = null; }}))) : null,
      el('section', {class: 'bloco'}, el('h3', {text: 'Problemas do livro'}), el('p', {class: 'nota', text: 'Anote o número e como foi. Os que você errou voltam na revisão.'}), anotarProblema(d.id, cp.chave)),
      c ? null : el('p', {class: 'nota', text: 'Com o PDF do livro, entram também os exemplos e os problemas do capítulo.'})));
  }
  lista.append(ul); raizEl.append(lista, det); pinta(); pintaDet();
  return raizEl;
}

/* aba Ementa e livros */
function abaEmenta(cx){
  const d = cx.d, c = CURSO.curso;
  const linha = id => { const x = arquivoDe(id); return el('li', null, el('strong', {text: refLivro(id)}), ' (' + detalheLivro(LIVROS[id]) + ')', id === d.principal ? el('span', {class: 'selo rec', text: 'Principal'}) : null, x ? el('span', {class: 'selo e-dia', text: 'PDF aqui'}) : null); };
  const outros = (d.basica || []).filter(x => x !== d.principal), apoio = d.apoio.filter(x => !(d.basica || []).includes(x) && x !== d.principal);
  return el('div', {class: 'ementa'},
    el('section', {class: 'bloco'}, el('h2', {text: 'Ementa'}), el('p', {text: d.ementa || 'Ementa aberta, definida a cada oferta.'})),
    el('section', {class: 'bloco'}, el('h2', {text: 'Livros'}),
      d.principal ? el('ul', {class: 'refs'}, [d.principal, ...outros].map(linha)) : el('p', {text: 'O plano do curso deixa a bibliografia com quem dá a aula.'}),
      apoio.length ? [el('h3', {text: 'Também servem'}), el('ul', {class: 'refs'}, apoio.map(linha))] : null,
      el('div', {class: 'acoes'}, pedirPdf('Adicionar PDF', d.id, 'cheio'))),
    d.compl.length ? el('section', {class: 'bloco'}, el('h3', {text: 'Bibliografia complementar'}), el('ul', {class: 'refs'}, d.compl.map(x => el('li', {text: x})))) : null,
    el('p', {class: 'nota'}, 'Fonte: ' + c.ppc + ' (' + c.resolucao + '). ', el('a', {href: c.ppcUrl, target: '_blank', rel: 'noopener', text: 'Abrir o documento da UFMT'})));
}

/* ---------- revisar hoje ---------- */
async function telaHoje(){
  const l = vencidos(), hoje = hojeS(), t = el('div', {class: 'pagina'}), porD = {};
  for (const x of l) (porD[x.d] = porD[x.d] || []).push(x);
  const futuro = n => { const lim = somaDias(n); let q = 0; for (const [id, p] of Object.entries(E.prog)) if (DISC[id]) for (const k of Object.keys(TIPOS)) for (const x of Object.values(p[k] || {})) if (x.v > hoje && x.v <= lim) q++; return q; };
  t.append(el('h1', {text: 'Revisar hoje'}));
  if (l.length) t.append(el('p', {class: 'sub', text: contagem(l)}),
    el('div', {class: 'acoes'}, botao('Revisar tudo', async () => abrirSessao('Revisão de hoje', 'breve', await passosVencidos(l), '#hoje'), 'cheio')),
    el('ul', {class: 'linhas'}, Object.entries(porD).map(([id, x]) => el('li', null, el('div', null, el('strong', null, linkDisc(id)), el('p', {class: 'meta', text: contagem(x)})), botao('Revisar', async () => abrirSessao(DISC[id].nome + ': revisão de hoje', 'breve', await passosVencidos(x), '#hoje'))))));
  else t.append(el('p', {class: 'sub', text: Object.keys(E.prog).length ? 'Nada vence hoje.' : 'Nada para revisar ainda.'}), el('p', {text: 'Tudo o que você marca (conteúdo, exemplo, questão, cartão ou problema) volta aqui na hora certa: no dia seguinte se errou ou ficou com dúvida; em 7, 30 e 60 dias se acertou.'}));
  const pv = await provasDeHoje(); if (pv.length) t.append(el('section', {class: 'bloco'}, el('h2', {text: 'Para as provas'}), el('ul', {class: 'linhas'}, pv)));
  const am = futuro(1), sem = futuro(7);
  if (sem) t.append(el('p', {class: 'nota', text: 'Amanhã: ' + am + '. Nos próximos 7 dias: ' + sem + '.'}));
  const dias = Array.from({length: 7}, (_, i) => somaDias(i - 6)), h = dias.map(x => E.hist[x] || {}), seg = h.reduce((n, x) => n + (x.seg || 0), 0);
  if (h.some(x => Object.keys(x).length)) {
    const max = Math.max(600, ...h.map(x => x.seg || 0)), soma = k => h.reduce((n, x) => n + (x[k] || 0), 0);
    t.append(el('section', {class: 'bloco'}, el('h2', {text: 'Últimos 7 dias'}), el('p', {text: duracao(seg) + ' de estudo, ' + ['ex', 'q', 'c', 'p'].filter(soma).map(k => plural(soma(k), ...TIPOS[k])).join(', ') + '.'}),
      el('div', {class: 'semana'}, dias.map((x, i) => el('div', {class: 'dia', title: dataCurta(x) + ': ' + duracao(h[i].seg || 0)}, el('span', {class: 'alt', style: 'height:' + Math.round((h[i].seg || 0) / max * 100) + '%'}), el('span', {class: 'rot', text: ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(x + 'T12:00').getDay()]}))))));
  }
  return t;
}

/* ---------- caderno ---------- */
const FC = {r: '', d: '', tipo: ''};
async function telaCaderno(){
  const t = el('div', {class: 'pagina larga'}), tudo = [];
  for (const [id, p] of Object.entries(E.prog)) if (DISC[id]) for (const tipo of ['ex', 'q', 'p', 'c']) for (const [k, x] of Object.entries(p[tipo] || {})) tudo.push({d: id, tipo, k, x});
  tudo.sort((a, b) => b.x.em.localeCompare(a.x.em));
  t.append(el('h1', {text: 'Caderno'}));
  if (!tudo.length){ t.append(el('p', {class: 'sub', text: 'Vazio por enquanto.'}), el('p', {text: 'Os exemplos, questões, cartões e problemas que você fizer ficam aqui, separados em errei, com dúvida e acertei.'}), el('a', {class: 'bt cheio', href: '#inicio', text: 'Escolher uma disciplina'})); return t; }
  const ds = Array.from(new Set(tudo.map(x => x.d))), ctx = {}; for (const id of ds) ctx[id] = await contexto(id);
  const nome = x => {
    if (x.tipo === 'ex') return nomeEx(x.k); if (x.tipo === 'p') return nomeProb(x.k);
    if (x.tipo === 'q') for (const z of ctx[x.d].tops){ const i = (z.questoes || []).findIndex(q => q.id === x.k); if (i >= 0) return z.t + ', questão ' + (i + 1); }
    if (x.tipo === 'c'){ const z = ctx[x.d].top(x.k.replace(/_\d+$/, '')); if (z) return z.t + ', cartão ' + (Number(/\d+$/.exec(x.k)[0]) + 1); }
    return null;
  };
  const ul = el('ul', {class: 'linhas'}), sub = el('p', {class: 'sub'});
  const sel = (k, rot, l) => { const s = el('select', {class: 'campo', id: 'cad-' + k, 'aria-label': rot, onchange: () => { FC[k] = s.value; pinta(); }}, opcoes(l, FC[k])); return s; };
  function pinta(){
    const vis = tudo.filter(x => (!FC.r || x.x.r === FC.r) && (!FC.d || x.d === FC.d) && (!FC.tipo || x.tipo === FC.tipo) && nome(x));
    sub.textContent = vis.length ? contagem(vis) : 'Nada com esse filtro.';
    ul.replaceChildren(...vis.slice(0, 200).map(x => {
      const alvo = el('div', {class: 'cad-alvo'});
      const refazer = botao('Refazer', async () => {
        if (alvo.firstChild){ alvo.replaceChildren(); return; }
        const cx = ctx[x.d];
        if (x.tipo === 'ex'){ const a = acharExemplo(x.k); alvo.append(a ? verExemplo(x.d, a.pdf, a.e) : el('p', {class: 'nota', text: 'O PDF deste livro não está neste navegador.'})); }
        else if (x.tipo === 'q'){ const z = cx.tops.find(y => (y.questoes || []).some(q => q.id === x.k)); alvo.append(verQuestao(x.d, z, z.questoes.find(q => q.id === x.k))); }
        else if (x.tipo === 'c') alvo.append(verCartoes(x.d, cx.top(x.k.replace(/_\d+$/, '')), {so: [x.k]}));
        else alvo.append(notas3(r => { registrar(x.d, 'p', x.k, r); alvo.replaceChildren(el('p', {class: 'nota', text: 'Anotado.'})); }));
      });
      return el('li', null, el('div', null, el('strong', {text: nome(x)}), el('p', {class: 'meta', text: DISC[x.d].nome + ', ' + dataCurta(x.x.em)})), el('span', {class: 'selo r-' + x.x.r, text: RESP[x.x.r]}), refazer, alvo);
    }));
  }
  t.append(sub, el('div', {class: 'filtros tres'}, sel('r', 'Resultado', [['', 'Todos os resultados'], ['e', 'Errei'], ['d', 'Com dúvida'], ['a', 'Acertei']]), sel('d', 'Disciplina', [['', 'Todas as disciplinas'], ...ds.map(id => [id, DISC[id].nome])]), sel('tipo', 'Tipo', [['', 'Tudo'], ['ex', 'Exemplos'], ['q', 'Questões'], ['p', 'Problemas'], ['c', 'Cartões']])), ul);
  pinta();
  return t;
}

/* ---------- livros ---------- */
function pedirPdf(txt, disc, classe){
  const inp = el('input', {type: 'file', accept: 'application/pdf,.pdf', multiple: true, class: 'arq', id: novoId('arq'), onchange: () => { const l = Array.from(inp.files); inp.value = ''; if (l.length) receberPdfs(l, disc); }});
  return el('label', {class: 'bt ' + (classe || '')}, inp, icone('mais'), txt);
}
async function receberPdfs(arqs, disc){
  const pdfs = arqs.filter(f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
  if (!pdfs.length){ avisar('Escolha arquivos PDF.'); return; }
  if (!bibOk){ avisar('Este navegador não deixa guardar arquivos (modo anônimo?). Abra numa janela comum.'); return; }
  const d = disc && DISC[disc], pref1 = d ? [d.principal, ...d.apoio, ...(d.basica || [])].filter(Boolean) : null;
  const corpo = el('div', {class: 'rol'}), itens = [];
  for (const f of pdfs){
    const desta = pref1 ? el('optgroup', {label: 'Desta disciplina'}, opcoes(Array.from(new Set(pref1)).map(id => [id, refLivro(id)]))) : null;
    const ids = Object.keys(LIVROS).sort((a, b) => refLivro(a).localeCompare(refLivro(b), 'pt'));
    const s = el('select', {class: 'campo', id: novoId('liv'), 'aria-label': 'Que livro é', onchange: () => mostra()}, el('option', {value: '', text: 'Outro material (lista, apostila, prova)'}), desta, el('optgroup', {label: 'Livros do curso'}, opcoes(ids.map(id => [id, refLivro(id)]))));
    const tit = el('input', {class: 'campo', id: novoId('tit'), 'aria-label': 'Nome do material', value: f.name.replace(/\.pdf$/i, '').slice(0, 90)});
    const qd = el('select', {class: 'campo', id: novoId('qd'), 'aria-label': 'Disciplina'}, opcoes(CURSO.disciplinas.map(x => [x.id, x.nome]), disc || pref().ultimo && pref().ultimo.d || '')), vols = el('div', {class: 'vols'}), av = el('p', {class: 'nota', text: 'Lendo a capa…'});
    const mostra = () => { tit.hidden = qd.hidden = !!s.value; vols.replaceChildren(...outrosVolumes(s.value).map(v => el('label', {class: 'linha-sec'}, el('input', {type: 'checkbox', value: v, id: novoId('v')}), el('span', {text: 'Este PDF traz também o volume ' + LIVROS[v].v})))); };
    mostra(); itens.push({f, s, tit, qd, vols}); corpo.append(el('div', {class: 'novo-pdf'}, el('strong', {text: f.name + ' (' + fmtTam(f.size) + ')'}), av, s, vols, tit, qd));
    (async () => {
      let txt = f.name.replace(/[_.\-]+/g, ' ');
      try {
        const doc = await abrirPdf(f), me = await doc.getMetadata().catch(() => null); if (me && me.info) txt += ' ' + (me.info.Title || '') + ' ' + (me.info.Author || '');
        for (let p = 1; p <= Math.min(5, doc.numPages); p++){ const c = await (await doc.getPage(p)).getTextContent(); txt += ' ' + c.items.map(i => i.str).join(' ').slice(0, 1500); }
        const id = adivinharLivro(txt, pref1); doc.destroy();
        if (id && !s.value){ s.value = id; mostra(); }
        av.textContent = id ? 'Parece ser este livro. Confira:' : 'Não reconheci. Escolha o livro:';
      } catch (e) { console.warn(e); av.textContent = e && e.name === 'PasswordException' ? 'Este PDF tem senha. Salve uma cópia sem senha e adicione de novo.' : 'Não consegui ler este arquivo. Confira se é um PDF.'; }
    })();
  }
  const ok = botao('Guardar e ler', async () => {
    ok.disabled = true; const novos = [];
    try {
      for (const x of itens){ const id = await guardarPdf(x.f, x.s.value ? {livros: [x.s.value, ...$$('input:checked', x.vols).map(c => c.value)], discs: disc && !(pref1 || []).includes(x.s.value) ? [disc] : []} : {titulo: x.tit.value.trim() || x.f.name, discs: [x.qd.value]}); novos.push(id); if (disc && pref().principal[disc] && x.s.value === DISC[disc].principal){ delete pref().principal[disc]; salvarPref({}); } }
    } catch (e) { console.warn(e); avisar(e && e.name === 'QuotaExceededError' ? 'Não há espaço no navegador para este PDF.' : 'Não consegui guardar o PDF.'); }
    j.close(); pintar();
    for (const id of novos) await indexar(id);
  }, 'cheio');
  const j = janela(pdfs.length > 1 ? 'Que livros são estes?' : 'Que livro é este?', corpo, [ok]);
}
async function indexar(id){
  try {
    const ix = await indexarLivro(id);
    avisar(ix.texto < 0.2 ? 'Este PDF é uma digitalização. Use "Marcar" no leitor para indicar os exemplos.' : 'Livro lido: ' + plural(ix.caps.length, 'capítulo', 'capítulos') + ' e ' + plural(ix.exs.length, 'exemplo', 'exemplos') + '.');
  } catch (e) { console.warn('índice', e); avisar('Não consegui ler este PDF até o fim.'); }
  const r = rota(); if (r.v === 'livros' || $('[data-espera]')) pintar();
}
document.addEventListener('indice', ev => {
  const {id, p, total, fim} = ev.detail, b = $('#lendo');
  b.hidden = !!fim;
  if (!fim){ $('span', b).textContent = 'Lendo ' + tituloArquivo(id) + ': página ' + p + ' de ' + total; const g = $('progress', b); g.max = total; g.value = p; const q = $('[data-espera] progress'); if (q){ q.max = total; q.value = p; } }
});
function telaLivros(){
  const t = el('div', {class: 'pagina larga'}), aqui = Array.from(Bib.values()).sort((a, b) => b.em - a.em);
  const zona = el('div', {class: 'zona'}, el('p', null, el('strong', {text: 'Solte aqui os PDFs dos livros'}), ' ou escolha no aparelho. Pode mandar vários de uma vez.'), pedirPdf('Escolher PDFs', null, 'cheio'), el('p', {class: 'nota', text: 'Os arquivos ficam só neste navegador: nada é enviado nem publicado, e cada aparelho precisa recebê-los uma vez. O site lê o texto para achar capítulos, exemplos e soluções.'}));
  for (const ev of ['dragenter', 'dragover']) zona.addEventListener(ev, e => { e.preventDefault(); zona.classList.add('sobre'); });
  for (const ev of ['dragleave', 'drop']) zona.addEventListener(ev, () => zona.classList.remove('sobre'));
  zona.addEventListener('drop', e => { e.preventDefault(); receberPdfs(Array.from(e.dataTransfer.files)); });
  t.append(el('h1', {text: 'Livros'}), zona);
  if (aqui.length) t.append(el('section', {class: 'bloco'}, el('h2', {text: 'Neste navegador'}), el('ul', {class: 'linhas'}, aqui.map(x => {
    const ix = indiceDe(x.id), usos = CURSO.disciplinas.filter(d => pdfsDaDisc(d).some(z => z.id === x.id));
    return el('li', null, el('div', null, el('strong', {text: tituloArquivo(x.id)}), el('p', {class: 'meta', text: fmtTam(x.tam) + (indexando.has(x.id) ? ', lendo…' : ix ? ', ' + plural(ix.caps.length, 'capítulo', 'capítulos') + ', ' + plural(ix.exs.length, 'exemplo', 'exemplos') : ', ainda não lido')}), usos.length ? el('p', {class: 'meta'}, 'Usado em ', juntar(usos.slice(0, 6).map(d => el('a', {href: '#d-' + d.id + '-livro', text: d.nome})))) : null),
      botao('Ler de novo', () => { indexar(x.id); pintar(); }, 'leve'), botao('Apagar', async () => { if (await confirmar('Apagar "' + tituloArquivo(x.id) + '" deste navegador? O arquivo original e o seu progresso continuam.', 'Apagar')){ await apagarPdf(x.id); pintar(); } }, 'leve'));
  }))));
  const sec = el('section', {class: 'bloco'}, el('h2', {text: 'O que conseguir, por semestre'}), el('p', {text: 'Um livro principal por disciplina, tirado da bibliografia do plano do curso. Outras edições servem.'}));
  const vistos = new Set();
  for (const s of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'opt']){
    const ds = discsDe(s).filter(d => d.principal); if (!ds.length) continue;
    const m = new Map(); for (const d of ds) (m.get(d.principal) || m.set(d.principal, []).get(d.principal)).push(d);
    sec.append(el('h3', {class: 'grupo', text: nomeSem(s)}), el('ul', {class: 'linhas simples'}, Array.from(m, ([id, l]) => {
      const tem = arquivoDe(id), rep = vistos.has(id); vistos.add(id);
      return el('li', null, el('div', null, el('strong', {text: refLivro(id)}), el('p', {class: 'meta'}, detalheLivro(LIVROS[id]) + '. ', juntar(l.map(d => linkDisc(d.id))))), el('span', {class: 'selo ' + (tem ? 'e-dia' : 'e-novo'), text: tem ? 'Já está aqui' : rep ? 'Já listado antes' : 'Sem PDF'}));
    })));
  }
  t.append(sec);
  return t;
}

/* ---------- sessão ---------- */
async function telaSessao(){
  const s = E.sessao.atual, t = el('div', {class: 'sessao'}); t.limpar = [];
  if (!s){ t.append(el('h1', {text: 'Nenhuma revisão aberta'}), el('p', {text: 'Abra uma disciplina, marque os conteúdos e comece.'}), el('a', {class: 'bt cheio', href: '#inicio', text: 'Ver as disciplinas'})); return t; }
  const palco = el('div', {class: 'sessao-palco'}), topo = el('div', {class: 'sessao-topo'}), pe = el('div', {class: 'sessao-pe'});
  t.append(topo, palco, pe);
  let destroi = null, vez = 0; t.limpar.push(() => { vez = -1; if (destroi) destroi(); });
  async function mostra(){
    const minha = ++vez; if (destroi){ destroi(); destroi = null; }
    if (s.i >= s.passos.length){ topo.replaceChildren(); pe.replaceChildren(); palco.replaceChildren(await fimSessao(s)); scrollTo(0, 0); return; }
    const x = s.passos[s.i], cont = botao('Continuar', avanca, 'cheio'); cont.disabled = true;
    topo.replaceChildren(el('div', {class: 'sessao-linha'}, el('h1', {text: s.titulo}), el('a', {class: 'bt leve', href: s.volta, text: 'Sair e continuar depois'})),
      el('progress', {max: s.passos.length, value: s.i, 'aria-label': 'Andamento'}), el('p', {class: 'conta', text: (x.teste ? 'Teste do capítulo' : NOMES_PASSO[x.k]) + ', passo ' + (s.i + 1) + ' de ' + s.passos.length}));
    pe.replaceChildren(cont, botao('Pular', () => { s.i++; gravar('sessao', 'atual'); mostra(); }, 'leve'), el('span', {class: 'vao'}), botao('Encerrar aqui', () => { s.passos.length = s.i; gravar('sessao', 'atual'); mostra(); }, 'leve'));
    let guardou = false;
    const corpo = await montarPasso(s, x, (res, direto) => { if (minha !== vez) return; if (res && !guardou){ guardou = true; s.res.push(res); } cont.disabled = false; if (direto) avanca(); });
    if (minha !== vez) return;
    const cx = await contexto(x.d), tp = x.top && cx.top(x.top);
    palco.replaceChildren(...[tp && x.k !== 'auto' ? el('h2', {text: tp.t}) : null, corpo].filter(Boolean));
    const l = corpo.querySelector && corpo.querySelector('.leitor'); if (l && l.destruir) destroi = l.destruir;
    if (s.i) scrollTo(0, 0);
  }
  function avanca(){ s.i++; gravar('sessao', 'atual'); mostra(); }
  await mostra();
  return t;
}
async function fimSessao(s){
  const r = s.res, soma = q => r.filter(x => x.r === q).length, fracos = {}, r2 = el('div', {class: 'fim'});
  for (const x of r) if (x.top && x.r !== 'a') fracos[x.d + '|' + x.top] = (fracos[x.d + '|' + x.top] || 0) + (x.r === 'e' ? 2 : 1);
  r2.append(el('h1', {text: 'Revisão concluída'}), el('p', {class: 'sub', text: s.titulo + (s.seg >= 60 ? ', ' + duracao(s.seg) : '')}));
  if (r.length) r2.append(el('div', {class: 'placar'}, [['a', 'acerto', 'acertos'], ['d', 'com dúvida', 'com dúvida'], ['e', 'erro', 'erros']].map(([k, um, n]) => el('div', {class: 'r-' + k}, el('strong', {text: soma(k)}), ' ' + (soma(k) === 1 ? um : n)))));
  const teste = s.passos.filter(x => x.teste && r.some(z => z.q === x.q));
  if (teste.length){
    const sec = el('section', {class: 'bloco'}, el('h2', {text: 'Teste do capítulo'}));
    for (const x of teste){ const cx = await contexto(x.d), tp = cx.top(x.top), q = tp && tp.questoes.find(z => z.id === x.q), z = r.find(y => y.q === x.q); if (q) sec.append(el('details', {class: 'conf'}, el('summary', null, el('span', {class: 'selo r-' + z.r, text: RESP[z.r]}), ' ' + tp.t), rico(q.e, el('div', {class: 'enun'}), true), el('p', null, el('strong', {text: 'Resposta: '}), rico(q.a ? q.a[q.g] : q.gt || (typeof q.g === 'number' ? fmtNum(q.g) + (q.u ? ' ' + q.u : '') : q.g))), passosEl(q.r || []))); }
    r2.append(sec);
  }
  const lf = Object.entries(fracos).sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (lf.length){ const li = []; for (const [k] of lf){ const [d, top] = k.split('|'), cx = await contexto(d), tp = cx.top(top); if (tp) li.push(el('li', null, el('a', {href: '#d-' + d, text: tp.t, onclick: () => { vista(d).aberto = top; }}))); } r2.append(el('section', {class: 'bloco'}, el('h2', {text: 'Onde insistir'}), el('ul', {class: 'secs'}, li))); }
  const errados = s.passos.filter(x => r.some(z => z.r !== 'a' && ((z.q && z.q === x.q) || (z.e && z.e === x.e)))).map(x => Object.assign({}, x, {teste: false}));
  if (errados.length) r2.append(el('p', {text: 'O que você errou ou marcou com dúvida volta amanhã em "Revisar hoje".'}));
  r2.append(el('div', {class: 'acoes'}, el('a', {class: 'bt cheio', href: s.volta, text: 'Terminar'}), errados.length ? botao('Refazer agora o que errei', () => abrirSessao(s.titulo, s.modo, errados, s.volta)) : null));
  encerrarSessao();
  return r2;
}
document.addEventListener('sessao', () => pintar());

/* ---------- levar o progresso para outro aparelho ---------- */
const FORMATO = 'estudos-engquimica';
async function baixarProgresso(){
  const d = await usar('downloads'); if (!d){ avisar('Não consegui iniciar o download aqui.'); return; }
  const docs = {}; for (const c of COLECOES) if (Object.keys(E[c]).length) docs[c] = E[c];
  try { await d.save({filename: 'progresso-engquimica-' + hojeS() + '.json', data: JSON.stringify({formato: FORMATO, versao: 1, exportadoEm: new Date().toISOString(), docs})}); }
  catch (e) { if (!e || (e.name !== 'AbortError' && e.code !== 'canceled')){ console.warn(e); avisar('Não consegui salvar o arquivo.'); } }
}
/* Junta sem apagar: de cada item, fica o mais recente. */
function juntarProgresso(docs){
  let n = 0; const ok = k => /^[A-Za-z0-9_-]{1,160}$/.test(k), obj = x => x && typeof x === 'object' && !Array.isArray(x);
  for (const [id, p] of Object.entries(docs.prog || {})) if (DISC[id] && obj(p)){
    const m = prog(id); let mudou = false;
    for (const tipo of Object.keys(TIPOS)) for (const [k, x] of Object.entries(obj(p[tipo]) ? p[tipo] : {})){
      if (!ok(k) || !obj(x) || !RESP[x.r] || !/^\d{4}-\d\d-\d\d$/.test(x.v) || !/^\d{4}-\d\d-\d\d$/.test(x.em)) continue;
      const a = (m[tipo] || (m[tipo] = {}))[k]; if (!a || x.em > a.em || (x.em === a.em && x.v > a.v)){ m[tipo][k] = {r: x.r, n: Math.min(3, Math.max(0, x.n | 0)), v: x.v, em: x.em}; n++; mudou = true; }
    }
    if (mudou) gravar('prog', id);
  }
  for (const c of ['notas', 'ger', 'marcas']) for (const [k, x] of Object.entries(docs[c] || {})) if (ok(k) && obj(x) && (!E[c][k] || (x.em || 0) > (E[c][k].em || 0))){
    if (c === 'notas'){ if (typeof x.t !== 'string') continue; E.notas[k] = {t: x.t.slice(0, 20000), em: x.em || 0}; }
    else if (c === 'ger'){ const g = limparGerado(x.conteudo, k.split('--')[1] || 'x'); if (!g || !Array.isArray(x.pag)) continue; (x.conteudo.questoes || []).forEach((q, i) => { if (g.questoes[i] && ok(String(q.id))) g.questoes[i].id = q.id; }); E.ger[k] = {conteudo: g, pag: x.pag.map(Number).slice(0, 2), livro: String(x.livro || ''), em: Number(x.em) || 0}; }
    else { const lim = l => (Array.isArray(l) ? l : []).filter(obj).slice(0, 2000).map(y => ({k: ok(String(y.k)) ? y.k : undefined, n: String(y.n || '').slice(0, 12), t: String(y.t || '').slice(0, 160), tipo: y.tipo === 'problemas' ? 'problemas' : y.tipo === 'resumo' ? 'resumo' : undefined, p: Number(y.p) || 1, y: Number(y.y) || 0, s: obj(y.s) ? {p: Number(y.s.p) || 1, c: 0, y: Number(y.s.y) || 0} : null})); E.marcas[k] = JSON.parse(JSON.stringify({nome: String(x.nome || '').slice(0, 200), total: Number(x.total) || 0, caps: lim(x.caps), exs: lim(x.exs).filter(y => y.k), revs: lim(x.revs), em: Number(x.em) || 0})); limparIndice(k); }
    gravar(c, k); n++;
  }
  for (const [k, x] of Object.entries(docs.provas || {})){ const y = ok(k) && k !== 'nova' && obj(x) ? provaLimpa(x) : null; if (y && (!E.provas[k] || y.em > (E.provas[k].em || 0))){ E.provas[k] = y; gravar('provas', k); n++; } }
  for (const [k, x] of Object.entries(docs.hist || {})) if (/^\d{4}-\d\d-\d\d$/.test(k) && obj(x)){ const a = E.hist[k] || (E.hist[k] = {}); let mudou = false; for (const c of ['seg', ...Object.keys(TIPOS)]) if (Number(x[c]) > (a[c] || 0)){ a[c] = Number(x[c]); mudou = true; } if (mudou) gravar('hist', k); }
  const p2 = docs.pref && docs.pref.geral, p = pref();
  if (obj(p2)){ const uniao = (a, b) => Array.from(new Set([...(a || []), ...(Array.isArray(b) ? b : [])])).filter(x => DISC[x]); salvarPref({concluidas: uniao(p.concluidas, p2.concluidas), cursando: uniao(p.cursando, p2.cursando).filter(x => !uniao(p.concluidas, p2.concluidas).includes(x)), mapa: Object.assign({}, obj(p2.mapa) ? Object.fromEntries(Object.entries(p2.mapa).filter(([k, v]) => DISC[k] && obj(v)).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).filter(([a, b]) => ok(a) && Array.isArray(b)).map(([a, b]) => [a, b.map(String).slice(0, 200)]))])) : {}, p.mapa)}); }
  return n;
}
async function carregarArquivo(f){
  try {
    const j = JSON.parse(await f.text());
    if (!j || j.formato !== FORMATO || typeof j.docs !== 'object') throw new Error('formato');
    const n = juntarProgresso(j.docs);
    avisar(n ? 'Progresso juntado: ' + plural(n, 'item novo ou mais recente', 'itens novos ou mais recentes') + '.' : 'O arquivo não traz nada mais recente do que já está aqui.');
    pintar();
  } catch (e) { console.warn(e); avisar('Este arquivo não é um progresso deste site.'); }
}
function menuDados(){
  const inp = el('input', {type: 'file', accept: 'application/json,.json', class: 'arq', id: 'arq-prog', onchange: () => { const f = inp.files[0]; inp.value = ''; if (f){ j.close(); carregarArquivo(f); } }});
  const tema = NO_CLAUDE ? null : el('section', {class: 'bloco'}, el('h3', {text: 'Aparência'}), el('div', {class: 'acoes'}, [['', 'Automática'], ['light', 'Clara'], ['dark', 'Escura']].map(([k, n]) => botao(n, () => { lsGravar('tema', k); aplicarTema(); }))));
  const j = janela('Progresso', el('div', null, el('p', {text: ondeSalva}), el('p', {text: 'Para continuar em outro aparelho, baixe o arquivo aqui e carregue lá. O que já existe não é apagado: de cada item fica o mais recente. Os PDFs não vão no arquivo.'}),
    el('div', {class: 'acoes'}, botao('Baixar progresso', baixarProgresso, 'cheio'), el('label', {class: 'bt'}, inp, 'Carregar progresso')), tema));
}
function aplicarTema(){ if (NO_CLAUDE) return; const t = lsLer('tema', ''); if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; }

/* ---------- começo ---------- */
async function comecar(antes){
  aplicarTema();
  $('#bt-dados').addEventListener('click', menuDados);
  $('#pular').addEventListener('click', () => $('#tela').focus());
  try { await carregarCurso(); }
  catch (e) { console.error(e); $('#tela').replaceChildren(el('div', {class: 'pagina'}, el('h1', {text: 'Não consegui carregar as disciplinas'}), el('p', {text: 'Verifique a conexão e recarregue a página.'}))); return; }
  await Promise.all([carregarProgresso(), carregarBib()]);
  if (semGravar) avisar(ondeSalva);
  voltaRascunho(antes);
  addEventListener('hashchange', pintar);
  await pintar();
  if (antes && antes.y) scrollTo(0, antes.y);
  // leituras interrompidas e índices de versões antigas do site são refeitos
  for (const x of Bib.values()) if (!Indices.has(x.id) || Indices.get(x.id).v !== VERSAO_INDICE) await indexar(x.id);
}
const QUENTE = (window.claude && window.claude.hot) || {};
if (QUENTE.snapshot) QUENTE.snapshot(() => Object.assign(fotoRascunho(), {y: Math.round(scrollY)}));
if (QUENTE.ready) QUENTE.ready(comecar); else comecar(QUENTE.data);
