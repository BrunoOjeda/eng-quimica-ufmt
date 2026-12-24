/* Provas: o que vai cair e em que dia, a revisão dividida até lá e o simulado. */
'use strict';

const DIA_SEM = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const meioDia = s => new Date(s + 'T12:00');
const diasAte = s => Math.round((meioDia(s) - meioDia(hojeS())) / 864e5);
function dataLonga(s){
  const d = meioDia(s), dia = d.getDate();
  return DIA_SEM[d.getDay()] + ', ' + (dia === 1 ? '1º' : dia) + ' de ' + MESES[d.getMonth()] + (d.getFullYear() === new Date().getFullYear() ? '' : ' de ' + d.getFullYear());
}
const diaMes = s => s.slice(8) + '/' + s.slice(5, 7);  // sem o ano: só para dias próximos
const inicial = s => s.replace(/^./, c => c.toUpperCase());
const quandoE = n => n < 0 ? 'já passou' : n === 0 ? 'é hoje' : n === 1 ? 'é amanhã' : 'em ' + n + ' dias';
const classeSem = d => d.sem ? 's' + d.sem : 't-opt';
const feitosDe = disc => (E.prog[disc] || {}).top || {};
const sabido = x => !!x && x.r === 'a' && x.v > hojeS();
const embaralha = l => { const r = l.slice(); for (let i = r.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };

/* ---------- as provas marcadas ----------
   {d: disciplina, nome, data: 'AAAA-MM-DD' ou '', tops: [conteúdos], obs, sims: [resultados], em} */
const idsProvas = disc => Object.keys(E.provas).filter(id => DISC[E.provas[id].d] && (!disc || E.provas[id].d === disc));
/* As que ainda vão acontecer, da mais próxima para a mais distante; as sem data ficam no fim. */
const proximas = disc => idsProvas(disc).filter(id => !E.provas[id].data || E.provas[id].data >= hojeS()).sort((a, b) => (E.provas[a].data || '9').localeCompare(E.provas[b].data || '9'));
const nomeProva = p => p.nome + ' de ' + DISC[p.d].nome;
const sabidosDe = p => p.tops.filter(k => sabido(feitosDe(p.d)[k])).length;
/* Os conteúdos da prova, na ordem da disciplina. */
const topsDaProva = (cx, p) => cx.tops.filter(t => p.tops.includes(t.id));
function salvarProva(id){ E.provas[id].em = Date.now(); return gravar('provas', id); }
let provaNova = null, editando = null, rascunho = null;
/* O formulário aberto, para voltar igual quando uma versão nova do site recarrega a página no claude.ai. */
const trocaSel = (r, f) => Object.assign({}, r, {sel: Object.fromEntries(Object.entries(r.sel).map(([k, l]) => [k, f(l)]))});
const fotoRascunho = () => ({rascunho: rascunho && trocaSel(rascunho, l => [...l]), editando});
function voltaRascunho(x){ if (x && x.rascunho && x.rascunho.sel && DISC[x.rascunho.d]){ rascunho = trocaSel(x.rascunho, l => new Set(l)); editando = x.editando || null; } }
function marcarProvaCom(d, tops){ provaNova = {d, tops}; location.hash = '#prova-nova'; }
/* Confere o que vem do arquivo de progresso antes de guardar. */
function provaLimpa(x){
  const txt = (s, n) => typeof s === 'string' ? s.slice(0, n) : '', dia = /^\d{4}-\d\d-\d\d$/, num = v => Math.max(0, v | 0);
  if (!DISC[x.d] || !Array.isArray(x.tops)) return null;
  return {d: x.d, nome: txt(x.nome, 60) || 'Prova', data: dia.test(x.data) ? x.data : '', obs: txt(x.obs, 5000), em: Number(x.em) || 0,
    tops: x.tops.filter(k => typeof k === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(k)).slice(0, 200),
    sims: (Array.isArray(x.sims) ? x.sims : []).filter(y => y && dia.test(y.em)).slice(-30).map(y => ({id: txt(y.id, 40), em: y.em, n: num(y.n), ok: num(y.ok), seg: num(y.seg)}))};
}

/* Divide os conteúdos pelos dias que faltam. Os novos vêm primeiro, o que já foi visto volta no dia da
   revisão espaçada e a véspera fica para o simulado. Recalcula sozinho quando a pessoa adianta ou atrasa. */
function planoDaProva(cx, p){
  const n = diasAte(p.data), m = feitosDe(p.d), tops = topsDaProva(cx, p), uteis = Math.max(1, n - 1);
  const dias = Array.from({length: Math.max(1, n)}, (_, i) => ({i, data: somaDias(i), novos: [], rever: [], sim: false}));
  const novos = tops.filter(t => !m[t.id]), feitos = tops.filter(t => m[t.id] && m[t.id].em === hojeS()).length;
  const porDia = Math.max(1, Math.ceil((novos.length + feitos) / uteis));
  let i = 0, vaga = Math.max(0, porDia - feitos);
  for (const t of novos){ if (!vaga){ i++; vaga = porDia; } dias[Math.min(i, uteis - 1)].novos.push(t); vaga--; }
  for (const t of tops){ const x = m[t.id]; if (!x) continue; const k = Math.max(0, diasAte(x.v)); if (k < dias.length) dias[k].rever.push(t); }
  if (n > 0) dias[n - 1].sim = true;
  const fim = novos.length ? Math.min(i, uteis - 1) + 1 : 0;
  if (n - 1 - fim >= 3) dias[fim].sim = true;  // sobra tempo: um simulado logo depois de ver tudo
  return dias;
}
const nomesTops = l => l.length <= 4 ? l.map(t => t.t).join('; ') : l.slice(0, 3).map(t => t.t).join('; ') + ' e mais ' + (l.length - 3);
function textoDia(x, vespera){
  return [x.novos.length ? nomesTops(x.novos) : null, x.rever.length ? 'Rever: ' + nomesTops(x.rever) : null, x.sim ? (vespera ? 'Simulado e uma passada nos resumos' : 'Simulado') : null].filter(Boolean).join('. ');
}
function revisarDia(id, cx, x){
  const p = E.provas[id], modo = pref().modo;
  abrirSessao(nomeProva(p) + ': revisão do dia', modo, x.novos.flatMap(t => passosDoConteudo(cx, t, modo)).concat(x.rever.flatMap(t => passosDoConteudo(cx, t, 'breve'))), '#prova-' + id);
}

/* ---------- lista de provas ---------- */
async function telaProvas(){
  editando = null;
  const t = el('div', {class: 'pagina larga'}), prox = proximas(), antes = idsProvas().filter(id => !prox.includes(id)).sort((a, b) => E.provas[b].data.localeCompare(E.provas[a].data));
  const novo = () => el('a', {class: 'bt cheio', href: '#prova-nova'}, icone('mais'), 'Marcar prova');
  t.append(el('div', {class: 'lista-cab'}, el('h1', {text: 'Provas'}), prox.length || antes.length ? novo() : null));
  if (!prox.length && !antes.length) t.append(el('p', {class: 'sub', text: 'Nenhuma prova marcada.'}),
    el('p', {text: 'Escolha a disciplina, marque o que vai cair e informe o dia. O site divide a revisão pelos dias que faltam e monta simulados só com esses conteúdos.'}), el('div', {class: 'acoes'}, novo()));
  if (prox.length) t.append(el('ul', {class: 'provas'}, prox.map(linhaProva)));
  if (antes.length) t.append(el('h2', {class: 'provas-tit', text: 'Já passaram'}), el('ul', {class: 'provas'}, antes.map(linhaProva)));
  return t;
}
function linhaProva(id){
  const p = E.provas[id], d = DISC[p.d], n = p.data ? diasAte(p.data) : null, u = (p.sims || []).slice(-1)[0];
  return el('li', {class: 'prova ' + classeSem(d)},
    el('span', {class: 'folhinha', 'aria-hidden': 'true'}, p.data ? [el('strong', {text: Number(p.data.slice(8))}), MESES[Number(p.data.slice(5, 7)) - 1].slice(0, 3)] : 'Sem data'),
    el('div', null, el('h2', null, el('a', {href: '#prova-' + id, text: nomeProva(p)})),
      el('p', {class: 'meta', text: (p.data ? inicial(dataLonga(p.data)) + '. ' : '') + sabidosDe(p) + ' de ' + plural(p.tops.length, 'conteúdo', 'conteúdos') + ' em dia' + (u ? '. Último simulado: ' + u.ok + ' de ' + u.n : '') + '.'})),
    n != null && n >= 0 ? el('strong', {class: 'prova-em', text: quandoE(n)}) : null);
}

/* ---------- marcar ou editar ---------- */
function formProva(id){
  const chave = id || 'nova', antes = id ? E.provas[id] : null;
  if (!rascunho || rascunho.chave !== chave || provaNova){
    const u = pref().ultimo, d = antes ? antes.d : provaNova ? provaNova.d : u && DISC[u.d] ? u.d : pref().cursando.find(x => DISC[x]) || CURSO.disciplinas[0].id;
    rascunho = {chave, d, nome: antes ? antes.nome : '', data: antes ? antes.data : '', obs: antes ? antes.obs || '' : '', sel: {[d]: new Set(antes ? antes.tops : provaNova ? provaNova.tops : [])}};
    provaNova = null;
  }
  const r = rascunho, t = el('div', {class: 'pagina prova-form'}), padrao = () => 'Prova ' + (idsProvas(r.d).length + 1);
  const rotulo = (txt, c, ...mais) => el('div', {class: 'rotulado'}, el('label', {for: c.id, text: txt}), c, mais);
  const cursando = CURSO.disciplinas.filter(d => pref().cursando.includes(d.id)), grupo = (nome, l) => l.length ? el('optgroup', {label: nome}, opcoes(l.map(d => [d.id, d.nome]), r.d)) : null;
  const disc = el('select', {class: 'campo', id: 'prova-disc', onchange: () => { r.d = disc.value; nome.placeholder = padrao(); erro.hidden = true; pintaTops(); }},
    grupo('Cursando', cursando), [...Array(10).keys()].map(i => grupo(nomeSem(i + 1), CURSO.disciplinas.filter(d => d.sem === i + 1 && !cursando.includes(d)))), grupo('Optativas', CURSO.disciplinas.filter(d => !d.sem && !cursando.includes(d))));
  const nome = el('input', {class: 'campo', id: 'prova-nome', maxlength: 60, autocomplete: 'off', placeholder: antes ? antes.nome : padrao(), oninput: () => { r.nome = nome.value; }}); nome.value = r.nome;
  const quando = el('p', {class: 'nota', 'aria-live': 'polite'}), data = el('input', {class: 'campo', type: 'date', id: 'prova-data', min: antes ? null : hojeS(), oninput: () => { r.data = data.value; diz(); }}); data.value = r.data;
  const diz = () => { quando.textContent = !r.data ? 'Sem o dia, dá para fazer simulados, mas não para dividir a revisão.' : inicial(dataLonga(r.data)) + ', ' + quandoE(diasAte(r.data)) + '.'; };
  const obs = el('textarea', {class: 'campo', id: 'prova-obs', rows: 3, placeholder: 'Páginas, listas, o que foi avisado em aula', oninput: () => { r.obs = obs.value; }}); obs.value = r.obs;
  const caixa = el('div', {class: 'prova-tops'}), conta = el('p', {class: 'nota', 'aria-live': 'polite'}), erro = el('p', {class: 'veredito nao', role: 'alert', hidden: true});
  let cx = null, vez = 0;
  async function pintaTops(){
    const minha = ++vez, c = await contexto(r.d); if (minha !== vez) return; cx = c;
    const sel = r.sel[r.d] || (r.sel[r.d] = new Set()), m = feitosDe(r.d), grupos = [];
    for (const x of cx.tops){ const g = grupos[grupos.length - 1]; if (g && g.cap === (x.cap || '')) g.l.push(x); else grupos.push({cap: x.cap || '', l: [x]}); }
    const contar1 = () => { conta.textContent = cx.tops.length ? sel.size + ' de ' + plural(cx.tops.length, 'conteúdo marcado', 'conteúdos marcados') + '.' : 'A ementa desta disciplina é aberta. Anote abaixo o que vai cair.'; };
    caixa.replaceChildren(...grupos.map(g => {
      const caixas = g.l.map(x => { const c = el('input', {type: 'checkbox', id: 'pt-' + x.id, checked: sel.has(x.id), onchange: () => { if (c.checked) sel.add(x.id); else sel.delete(x.id); erro.hidden = true; acerta(); }}); return c; });
      const todos = botao('', () => { const liga = !g.l.every(x => sel.has(x.id)); g.l.forEach((x, i) => { caixas[i].checked = liga; if (liga) sel.add(x.id); else sel.delete(x.id); }); erro.hidden = true; acerta(); }, 'leve');
      const acerta = () => { todos.textContent = g.l.every(x => sel.has(x.id)) ? 'Desmarcar' : 'Marcar todos'; contar1(); };
      acerta();
      return el('section', {class: 'cap-marca'}, el('div', null, el('h3', {text: g.cap ? rotuloCap(g.cap) : 'Conteúdos da ementa'}), todos),
        g.l.map((x, i) => el('label', {class: 'linha-sec'}, caixas[i], el('span', {text: x.t}), m[x.id] ? selo(m[x.id]) : null)));
    }));
    contar1();
  }
  function salva(){
    if (!cx) return;
    const tops = cx.tops.filter(x => r.sel[r.d].has(x.id)).map(x => x.id);
    const [falha, onde] = data.validity && data.validity.badInput ? ['Complete o dia da prova ou deixe em branco.', data] : r.data && r.data < hojeS() && !(antes && antes.data === r.data) ? ['Esse dia já passou. Confira a data da prova.', data]
      : cx.tops.length && !tops.length ? ['Marque pelo menos um conteúdo que vai cair.', $('input', caixa)] : [];
    if (falha){ erro.textContent = falha; erro.hidden = false; onde.focus(); return; }
    const novo = id || 'p' + Date.now().toString(36);
    E.provas[novo] = Object.assign({sims: []}, antes, {d: r.d, nome: r.nome.trim().slice(0, 60) || (antes ? antes.nome : padrao()), data: r.data, tops, obs: r.obs.slice(0, 5000)});
    salvarProva(novo); rascunho = null; editando = null;
    if (location.hash === '#prova-' + novo) pintar().then(() => scrollTo(0, 0)); else location.hash = '#prova-' + novo;
  }
  t.append(el('h1', {text: antes ? 'Editar prova' : 'Marcar prova'}),
    antes ? el('p', {class: 'sub', text: DISC[r.d].nome}) : rotulo('Disciplina', disc),
    el('div', {class: 'dupla'}, rotulo('Dia da prova', data, quando), rotulo('Nome', nome)),
    el('section', {class: 'bloco'}, el('h2', {text: 'O que vai cair'}), conta, caixa),
    rotulo('Anotações sobre a prova (opcional)', obs), erro,
    el('div', {class: 'acoes prova-pe'}, botao(antes ? 'Salvar' : 'Salvar prova', salva, 'cheio'), botao('Cancelar', () => { rascunho = null; if (antes){ editando = null; pintar().then(() => scrollTo(0, 0)); } else location.hash = '#provas'; }, 'leve')));
  diz(); pintaTops();
  return t;
}

/* ---------- uma prova ---------- */
async function telaProva(r){
  if (r.id === 'nova' || editando === r.id) return formProva(r.id === 'nova' ? null : r.id);
  const id = r.id, p = E.provas[id], cx = await contexto(p.d), d = cx.d, tops = topsDaProva(cx, p), n = p.data ? diasAte(p.data) : null;
  const editar = async () => { editando = id; await pintar(); scrollTo(0, 0); };
  const t = el('div', {class: 'disciplina ' + classeSem(d)}), m = feitosDe(p.d), sumiu = p.tops.length - tops.length;
  const obs = el('textarea', {class: 'campo', id: 'obs-prova', rows: 4, 'aria-label': 'Anotações sobre a prova', placeholder: 'Páginas, listas, o que foi avisado em aula'}); obs.value = p.obs || '';
  let tm = null; const guardaObs = () => { clearTimeout(tm); if (E.provas[id] && obs.value !== (p.obs || '')){ p.obs = obs.value.slice(0, 5000); salvarProva(id); } };
  obs.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(guardaObs, 900); }); obs.addEventListener('blur', guardaObs);
  t.append(
    el('header', {class: 'disc-cab'}, el('p', {class: 'trilha'}, el('a', {href: '#provas', text: 'Provas'}), ', ', linkDisc(p.d)),
      el('div', {class: 'disc-tit'}, el('h1', {text: p.nome}), n == null ? null : el('p', {class: 'faltam'}, n > 1 ? ['faltam ', el('strong', {text: n}), ' dias'] : el('strong', {text: n === 1 ? 'Amanhã' : n === 0 ? 'Hoje' : 'Já passou'}))),
      el('p', {class: 'liga', text: (p.data ? inicial(dataLonga(p.data)) : 'Sem dia marcado') + '. ' + sabidosDe(p) + ' de ' + plural(p.tops.length, 'conteúdo', 'conteúdos') + ' em dia.'})),
    el('div', {class: 'prova-corpo'},
      el('div', null, blocoSimulado(id, cx, tops), blocoPlano(id, cx, n, editar)),
      el('div', null,
        el('section', {class: 'bloco'}, el('h2', {text: 'O que vai cair'}),
          tops.length ? el('ul', {class: 'cai'}, tops.map(x => el('li', null, el('a', {href: '#d-' + d.id, text: x.t, onclick: () => { vista(d.id).aberto = x.id; }}), m[x.id] ? selo(m[x.id]) : null))) : el('p', {text: 'Nenhum conteúdo marcado.'}),
          sumiu ? el('p', {class: 'nota', text: plural(sumiu, 'conteúdo desta prova mudou', 'conteúdos desta prova mudaram') + ' na disciplina. Confira a lista em "Editar prova".'}) : null,
          el('div', {class: 'acoes'}, botao('Editar prova', editar), botao('Apagar prova', async () => {
            if (!await confirmar('Apagar "' + nomeProva(p) + '" e os resultados dos simulados dela?', 'Apagar')) return;
            delete E.provas[id]; gravar('provas', id); const s = E.sessao.simulado; if (s && s.prova === id){ delete E.sessao.simulado; gravar('sessao', 'simulado'); } location.hash = '#provas';
          }, 'leve'))),
        el('section', {class: 'bloco'}, el('h2', {text: 'Anotações'}), obs))));
  return t;
}
function blocoPlano(id, cx, n, editar){
  const p = E.provas[id], sec = el('section', {class: 'bloco'}, el('h2', {text: 'Até a prova'}));
  if (n == null){ sec.append(el('p', {text: 'Informe o dia e o site divide a revisão pelo tempo que falta.'}), botao('Informar o dia', editar)); return sec; }
  if (n < 0){ sec.append(el('p', {text: 'Esta prova já passou. O que você errou continua voltando em "Revisar hoje".'})); return sec; }
  if (!p.tops.length){ sec.append(el('p', {text: 'Marque os conteúdos para dividir a revisão.'})); return sec; }
  const dias = planoDaProva(cx, p), cheio = dias.filter(x => x.novos.length || x.rever.length || x.sim), comResumo = topsDaProva(cx, p).filter(x => x.breve), ul = el('ul', {class: 'plano'});
  const linha = x => {
    const temHoje = x.novos.length + x.rever.length, txt = textoDia(x, x.i === n - 1);
    return el('li', {class: x.i ? null : 'hoje'}, el('strong', {text: x.i === 0 ? 'Hoje' : x.i === 1 ? 'Amanhã' : DIA_SEM[meioDia(x.data).getDay()].slice(0, 3) + ', ' + diaMes(x.data)}), el('span', {text: txt || (n === 0 ? 'Uma última passada nos resumos' : 'Nada marcado para hoje')}),
      !x.i && temHoje ? botao('Revisar', () => revisarDia(id, cx, x), 'cheio') : !x.i && n === 0 && comResumo.length ? botao('Passar os resumos', () => abrirSessao(nomeProva(p) + ': resumos', 'breve', comResumo.map(k => ({k: 'resumo', d: p.d, top: k.id, m: 'breve'})), '#prova-' + id), 'cheio') : null);
  };
  const lista = cheio.filter(x => x.i), curta = lista.length > 6 ? lista.slice(0, 4).concat(lista[lista.length - 1]) : lista;
  const pinta = l => ul.replaceChildren(linha(dias[0]), ...l.map(linha), n ? el('li', null, el('strong', {text: n === 1 ? 'Amanhã' : DIA_SEM[meioDia(p.data).getDay()].slice(0, 3) + ', ' + diaMes(p.data)}), el('span', {class: 'forte', text: 'Prova'})) : '');
  pinta(curta); sec.append(ul);
  if (curta.length < lista.length){ const b = botao('Mostrar todos os dias', () => { pinta(lista); b.remove(); }, 'leve'); sec.append(b); }
  return sec;
}

/* ---------- simulado: montagem ---------- */
/* Tudo o que pode virar questão: as do site e os exemplos do livro em que dá para separar enunciado e solução. */
function banco(cx, tops){
  const q = [], ex = [], ja = new Set(), est = new Map();
  for (const t of tops){
    for (const x of t.questoes || []){ q.push({k: 'q', top: t.id, q: x.id}); if (x.est) est.set(x.id, x.est); }
    const c = cxDe(cx, t); if (c.pdf) for (const e of exemplosDe(c, t)){ const k = chaveEx(c.pdf, e); if (e.s && !ja.has(k)){ ja.add(k); ex.push({k: 'ex', top: t.id, e: k}); } }
  }
  return {q, ex, est};
}
/* Os estilos de prova que têm questão nestes conteúdos: [tipo do simulado, nome, quantas]. */
function estilosDe(cx, b){
  const todos = (cx.ref || {}).estilos || [], n = k => [...b.est.values()].filter(x => x === k).length;
  return todos.map(x => ['est-' + x.id, todos.length > 1 ? 'Estilo: ' + x.nome : 'No estilo das provas', n(x.id)]).filter(x => x[2]);
}
/* Uma questão de cada conteúdo por vez, para a prova cobrir tudo; dentro do conteúdo, primeiro o que falta ou foi errado. */
function sortear(cx, tops, cfg){
  const b = banco(cx, tops), p = E.prog[cx.d.id] || {}, estilo = cfg.tipo.startsWith('est-') ? cfg.tipo.slice(4) : null;
  const peso = x => pesoProg((p[x.k] || {})[x.k === 'q' ? x.q : x.e]) + Math.random() * 1.5 + (b.est.has(x.q) ? 1 : 0);
  const tira = (l, n) => {
    const filas = new Map(), r = []; for (const [x] of l.map(x => [x, peso(x)]).sort((a, c) => c[1] - a[1])) (filas.get(x.top) || filas.set(x.top, []).get(x.top)).push(x);
    let vez = embaralha([...filas.values()]);
    while (r.length < n && vez.length){ for (const f of vez) if (r.length < n) r.push(f.shift()); vez = vez.filter(f => f.length); }
    return embaralha(r);
  };
  if (estilo) return comOrdem(cx, tira(b.q.filter(x => b.est.get(x.q) === estilo), cfg.n));
  let nEx = cfg.tipo === 'q' ? 0 : Math.min(b.ex.length, cfg.tipo === 'ex' ? cfg.n : Math.round(cfg.n * 0.3));
  const nQ = cfg.tipo === 'ex' ? 0 : Math.min(b.q.length, cfg.n - nEx);
  if (cfg.tipo === 'mix') nEx = Math.min(b.ex.length, cfg.n - nQ);
  return comOrdem(cx, tira(b.q, nQ).concat(tira(b.ex, nEx)));
}
/* Guarda a ordem das alternativas, para a prova não mudar quando a pessoa volta. */
const comOrdem = (cx, l) => l.map(x => { const q = x.k === 'q' && questaoDe(cx, x); return q && q.tipo === 'mc' ? Object.assign(x, {o: embaralha(q.a.map((_, i) => i))}) : x; });
const questaoDe = (cx, x) => ((cx.top(x.top) || {}).questoes || []).find(q => q.id === x.q);
const TEMPOS = [['0', 'Sem limite'], ['1800', '30 min'], ['3600', '1 h'], ['5400', '1 h 30 min'], ['7200', '2 h']];
function blocoSimulado(id, cx, tops){
  const p = E.provas[id], s = E.sessao.simulado, meu = s && s.prova === id ? s : null, b = banco(cx, tops), est = estilosDe(cx, b), tot = b.q.length + b.ex.length, sec = el('section', {class: 'bloco'}, el('h2', {text: 'Simulado'}));
  if (meu && !meu.entregue) sec.append(el('p', {text: 'Há um simulado começado, com ' + Object.keys(meu.resp).length + ' de ' + plural(meu.itens.length, 'questão respondida', 'questões respondidas') + '.'}), el('div', {class: 'acoes'}, el('a', {class: 'bt cheio', href: '#simulado', text: 'Continuar simulado'})));
  if (!tot){
    sec.append(!tops.length ? el('p', {text: 'Marque os conteúdos da prova para gerar o simulado.'}) : cx.pdf ? el('p', {text: 'Ainda não há questões para estes conteúdos, nem achei exemplos deles no livro. Abra cada conteúdo e confira as seções em "No livro".'})
      : faltaLivro(cx.d, 'O simulado usa as questões do site e os exemplos do livro. Esta disciplina ainda não tem nenhum dos dois.'));
    return sec;
  }
  const tipos = tiposDe(b, est), cfg = cfgSimulado(est, tipos);
  const quantas = () => { const e = est.find(x => x[0] === cfg.tipo), m = e ? e[2] : cfg.tipo === 'q' ? b.q.length : cfg.tipo === 'ex' ? b.ex.length : tot, l = [5, 10, 15, 20, 30].filter(x => x < m); return m <= 30 ? l.concat(m) : l; };
  const campo = (k, nome, l) => { const c = el('select', {class: 'campo', id: 'sim-' + k, onchange: () => { cfg[k] = k === 'tipo' ? c.value : Number(c.value); guardaEscolha(k, cfg[k], est.length); if (k === 'tipo') pintaN(); }}, opcoes(l, String(cfg[k]))); return [c, el('div', {class: 'rotulado'}, el('label', {for: c.id, text: nome}), c)]; };
  const [cN, rN] = campo('n', 'Quantidade', []), [, rT] = campo('tipo', 'De onde', tipos), [, rL] = campo('lim', 'Tempo', TEMPOS);
  function pintaN(){ const l = quantas(), v = l.includes(cfg.n) ? cfg.n : l.filter(x => x <= cfg.n).pop() || l[0]; cN.replaceChildren(...opcoes(l.map(x => [String(x), plural(x, 'questão', 'questões')]), String(v))); }
  pintaN();
  const semNada = tops.filter(x => !(x.questoes || []).length && !(cxDe(cx, x).pdf && exemplosDe(cxDe(cx, x), x).some(e => e.s)));
  sec.append(el('div', {class: 'filtros tres'}, rN, rT, rL),
    el('div', {class: 'acoes'}, botao('Gerar simulado', () => gerarSimulado(id, Object.assign({}, cfg, {n: Number(cN.value)})), meu && !meu.entregue ? '' : 'cheio')),
    el('p', {class: 'nota', text: 'Banco destes conteúdos: ' + [b.q.length ? plural(b.q.length, 'questão', 'questões') + (b.est.size ? ' (' + b.est.size + ' no estilo das provas)' : '') : null, b.ex.length ? plural(b.ex.length, 'exemplo do livro', 'exemplos do livro') : null].filter(Boolean).join(' e ') + '. O resultado sai só no fim, com a resolução.'}));
  if (semNada.length) sec.append(el('p', {class: 'nota', text: 'Ainda sem questões: ' + nomesTops(semNada) + '.'}));
  const l = (p.sims || []).slice(-5).reverse();
  if (l.length || (meu && meu.entregue)) sec.append(el('h3', {text: 'Resultados'}), el('ul', {class: 'cai'}, l.map(x => el('li', null, el('span', {text: dataCurta(x.em) + ': ' + x.ok + ' de ' + x.n + ', em ' + duracao(x.seg)}), el('strong', {text: notaDe(x.ok, x.n)})))),
    meu && meu.entregue ? el('a', {class: 'bt', href: '#simulado', text: placarSim(meu).falta ? 'Terminar de corrigir o último' : 'Ver a correção do último'}) : null);
  return sec;
}
const tiposDe = (b, est) => [...est, b.q.length && b.ex.length ? ['mix', 'Questões e exemplos do livro'] : null, b.q.length ? ['q', 'Só questões'] : null, b.ex.length ? ['ex', 'Só exemplos do livro'] : null].filter(Boolean);
/* A última escolha da pessoa. Onde há questões no estilo das provas, elas vêm primeiro até a pessoa trocar. */
function cfgSimulado(est, tipos){
  const c = Object.assign({n: 10, tipo: 'mix', lim: 0}, pref().sim), r = c.ref || 'est';
  if (est.length) c.tipo = r === 'est' ? est[0][0] : r;
  if (tipos.length && !tipos.some(x => x[0] === c.tipo)) c.tipo = tipos[0][0];
  return c;
}
/* Só vira preferência o que a pessoa escolheu, não o que a tela ajustou por falta de opção. */
function guardaEscolha(k, v, temEstilo){
  salvarPref({sim: Object.assign({}, pref().sim, k === 'tipo' && temEstilo ? {ref: v.startsWith('est-') ? 'est' : v} : {[k]: v})});
}
async function gerarSimulado(id, cfg){
  const p = E.provas[id], cx = await contexto(p.d), s = E.sessao.simulado;
  if (s && !s.entregue && !await confirmar('Há um simulado aberto, com ' + Object.keys(s.resp).length + ' de ' + plural(s.itens.length, 'questão respondida', 'questões respondidas') + '. Descartar e gerar outro?', 'Gerar outro')) return;
  const tops = topsDaProva(cx, p), b = banco(cx, tops), est = estilosDe(cx, b), c = cfg || cfgSimulado(est, tiposDe(b, est)), itens = sortear(cx, tops, c);
  if (!itens.length){ avisar('Ainda não há questões para estes conteúdos.'); return; }
  E.sessao.simulado = {id: novoId('s'), prova: id, d: p.d, itens, resp: {}, duv: {}, nota: {}, seg: 0, lim: c.lim, entregue: false, em: hojeS()};
  gravar('sessao', 'simulado');
  if (location.hash === '#simulado'){ await pintar(); scrollTo(0, 0); } else location.hash = '#simulado';
}

/* ---------- simulado: a prova na tela ---------- */
const notaDe = (ok, n) => n ? (Math.round(ok / n * 100) / 10).toFixed(1).replace('.', ',') : '0,0';
const fmtRelogio = s => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, p = x => String(x).padStart(2, '0'); return (h ? h + ':' + p(m) : m) + ':' + p(s % 60); };
async function telaSimulado(){
  const s = E.sessao.simulado, t = el('div', {class: 'simulado'}); t.limpar = [];
  if (!s || !DISC[s.d]){ t.append(el('h1', {text: 'Nenhum simulado aberto'}), el('p', {text: 'Escolha uma prova e gere o simulado com os conteúdos dela.'}), el('a', {class: 'bt cheio', href: '#provas', text: 'Ver as provas'})); return t; }
  const cx = await contexto(s.d);
  if (s.entregue) simuladoCorrigido(t, s, cx); else simuladoAberto(t, s, cx);
  return t;
}
function simuladoAberto(t, s, cx){
  const p = E.provas[s.prova], n = s.itens.length, relogio = el('strong', {class: 'relogio', role: 'timer'}), conta = el('span', {class: 'nota'}), falta = el('div', {class: 'acoes'}), resumo = el('p');
  const t0 = Date.now() - s.seg * 1000; let avisou = s.lim && s.seg >= s.lim;
  const tique = () => {
    s.seg = Math.round((Date.now() - t0) / 1000);
    const resta = s.lim - s.seg; relogio.textContent = s.lim ? (resta > 0 ? fmtRelogio(resta) : 'Tempo esgotado') : fmtRelogio(s.seg); relogio.classList.toggle('acabou', !!s.lim && resta <= 0);
    if (s.lim && resta <= 0 && !avisou){ avisou = true; avisar('O tempo acabou. Entregue ou termine o que falta: o tempo a mais fica anotado.'); }
    if (s.seg && s.seg % 60 === 0) gravar('sessao', 'simulado');
  };
  const tm = setInterval(tique, 1000); tique();
  t.limpar.push(() => { clearInterval(tm); if (!s.entregue && E.sessao.simulado === s) gravar('sessao', 'simulado'); });
  const vazias = () => s.itens.map((_, i) => i).filter(i => s.resp[i] == null);
  let espera = null;
  function mudou(){
    const v = vazias(); conta.textContent = (n - v.length) + ' de ' + n;
    resumo.textContent = v.length ? (n - v.length) + ' de ' + plural(n, 'questão respondida', 'questões respondidas') + '. Em branco:' : 'Todas respondidas.';
    falta.replaceChildren(...v.map(i => el('button', {class: 'ficha', type: 'button', text: i + 1, 'aria-label': 'Ir para a questão ' + (i + 1), onclick: () => { const q = $('#sq-' + (i + 1)); q.scrollIntoView(); const c = $('input', q); if (c) c.focus({preventScroll: true}); }})));
    clearTimeout(espera); espera = setTimeout(() => { if (!s.entregue && E.sessao.simulado === s) gravar('sessao', 'simulado'); }, 700);
  }
  async function entregar(){
    const v = vazias().length;
    if (v && !await confirmar((v === 1 ? 'Falta 1 questão' : 'Faltam ' + v + ' questões') + '. Entregar assim mesmo? As em branco contam como erro.', 'Entregar')) return;
    tique(); clearTimeout(espera); corrigir(s, cx); await pintar(); scrollTo(0, 0); const h = $('.simulado h1'); if (h){ h.tabIndex = -1; h.focus({preventScroll: true}); }
  }
  t.append(el('div', {class: 'sim-topo'}, el('div', null, el('h1', {text: 'Simulado'}), el('p', {class: 'nota', text: p ? nomeProva(p) : cx.d.nome})), el('span', {class: 'vao'}), el('div', {class: 'sim-conta'}, relogio, conta), botao('Entregar', entregar, 'cheio')),
    el('ol', {class: 'sim-lista'}, s.itens.map((_, i) => questaoAberta(s, cx, i, mudou))),
    el('section', {class: 'sim-fim'}, resumo, falta, el('div', {class: 'acoes'}, botao('Entregar', entregar, 'cheio'), el('a', {class: 'bt leve', href: p ? '#prova-' + s.prova : '#provas', text: 'Sair e continuar depois'})), el('p', {class: 'nota', text: 'As respostas ficam salvas. Se você sair, o relógio para e continua quando voltar.'})));
  mudou();
}
function questaoAberta(s, cx, i, mudou){
  const x = s.itens[i], li = el('li', {class: 'sim-q', id: 'sq-' + (i + 1)}, el('h2', {text: 'Questão ' + (i + 1)}));
  const guarda = v => { if (v == null) delete s.resp[i]; else s.resp[i] = v; mudou(); };
  const marca = (txt, on, f) => { const c = el('input', {type: 'checkbox', id: 'sm-' + i + (on === 'duv' ? 'd' : 'p'), checked: on === 'duv' ? !!s.duv[i] : s.resp[i] === 'papel', onchange: () => f(c.checked)}); return el('label', {class: 'linha-sec'}, c, el('span', {text: txt})); };
  const papel = () => marca('Resolvi no papel', 'papel', v => guarda(v ? 'papel' : null));
  if (x.k === 'ex'){
    const a = acharExemplo(x.e);
    if (!a){ li.append(el('p', {class: 'nota', text: 'O PDF deste livro não está neste navegador. Esta questão não vai contar.'})); return li; }
    const alvo = el('div', {class: 'exemplo'}); li.append(alvo, papel()); aoAparecer(alvo, () => enunciadoDoLivro(alvo, a.pdf, a.e)); return li;
  }
  const q = questaoDe(cx, x); if (!q){ li.append(el('p', {class: 'nota', text: 'Esta questão não existe mais e não vai contar.'})); return li; }
  li.append(rico(q.e, el('div', {class: 'enun'}), true)); if (q.fig) li.append(figura(q.fig));
  if (q.tipo === 'aberta'){ li.append(papel()); return li; }
  if (q.tipo === 'mc') li.append(el('div', {class: 'opcoes', role: 'radiogroup', 'aria-label': 'Alternativas da questão ' + (i + 1)}, (x.o || q.a.map((_, j) => j)).map((j, pos) => el('label', {class: 'opcao'}, el('input', {type: 'radio', name: 'sim-' + i, id: 'so-' + i + '-' + pos, checked: s.resp[i] === j, onchange: () => guarda(j)}), rico(q.a[j], el('span'), true)))));
  else {
    const dica = el('p', {class: 'nota', hidden: true, text: 'Digite um número, como 2,5 ou 3/4 ou 2pi.'}), c = el('input', {class: 'campo curto', id: 'sn-' + i, inputmode: 'decimal', autocomplete: 'off', 'aria-label': 'Resposta da questão ' + (i + 1)});
    c.value = s.resp[i] == null ? '' : s.resp[i];
    c.addEventListener('input', () => { const v = c.value.trim(), bom = v && !Number.isNaN(lerNumero(v)); guarda(bom ? v.slice(0, 40) : null); if (bom || !v) dica.hidden = true; });
    c.addEventListener('blur', () => { dica.hidden = !c.value.trim() || !Number.isNaN(lerNumero(c.value)); });
    li.append(el('div', {class: 'linha'}, c, q.u ? rico(q.u, el('span', {class: 'unid'})) : null), dica);
  }
  li.append(marca('Fiquei em dúvida', 'duv', v => { if (v) s.duv[i] = true; else delete s.duv[i]; mudou(); }));
  return li;
}
/* Só desenha a página do livro quando a questão chega perto da tela. */
function aoAparecer(no, f){
  if (!window.IntersectionObserver){ f(); return; }
  const o = new IntersectionObserver(l => { if (l.some(x => x.isIntersecting)){ o.disconnect(); f(); } }, {rootMargin: '700px'}); o.observe(no);
}
/* O enunciado do exemplo, cortado na linha em que a solução começa. */
async function enunciadoDoLivro(alvo, pdf, e){
  alvo.replaceChildren(el('p', {class: 'nota', text: 'Abrindo a página…'}));
  try {
    const {partes} = await trechosDoExemplo(pdf.id, e, 0), doc = await abrirLivro(pdf.id), so = [];
    for (const q of partes){ if (q.sol == null){ so.push(q); continue; } if (q.sol - q.y0 > 0.012 && (!q.linhas.length || q.linhas[0] - 0.006 < q.sol)) so.push(Object.assign({}, q, {y1: q.sol})); break; }
    if (!so.length) throw new Error('sem enunciado');
    const rolagem = el('div', {class: 'palco-rola'}), palco = el('div', {class: 'palco so-enun'}); rolagem.append(palco); alvo.replaceChildren(rolagem);
    const m = medidaDoExemplo(so, e, rolagem.clientWidth || 640, 1), caixas = so.map(q => el('div', {class: 'trecho', style: 'width:' + (q.x1 - q.x0) / m.maxW * 100 + '%;aspect-ratio:' + (q.x1 - q.x0) + '/' + (q.y1 - q.y0) * q.razao}));
    palco.style.width = m.largura + 'px'; palco.append(...caixas); rolagem.scrollLeft = m.rola;
    for (let i = 0; i < so.length; i++) caixas[i].append(await pintarTrecho(doc, so[i], m.largura * (so[i].x1 - so[i].x0) / m.maxW));
  } catch (err) {
    console.warn('enunciado', err);
    alvo.replaceChildren(el('p', {class: 'nota', text: 'Não consegui recortar o enunciado. Abra a página e cubra a solução com a mão.'}), el('div', {class: 'acoes'}, botao('Ver na página', () => janelaLivro(pdf.id, e.p, e.y), '', 'livro')));
  }
}

/* ---------- simulado: correção ----------
   nota: a = certa, d = certa com dúvida, e = errada ou em branco, x = não conta; sem nota = a pessoa ainda vai corrigir. */
function corrigir(s, cx){
  const lista = []; s.entregue = true; s.nota = {}; s.fim = hojeS();
  s.itens.forEach((x, i) => {
    const q = x.k === 'q' ? questaoDe(cx, x) : null, r = s.resp[i];
    if (x.k === 'q' ? !q : !acharExemplo(x.e)){ s.nota[i] = 'x'; return; }
    if (r != null && (x.k === 'ex' || q.tipo === 'aberta')) return;
    const certo = r != null && (q.tipo === 'mc' ? r === q.g : confere(lerNumero(r), q.g, q.tol));
    s.nota[i] = certo ? (s.duv[i] ? 'd' : 'a') : 'e';
    lista.push([x.k, x.k === 'q' ? x.q : x.e, s.nota[i]]);
  });
  if (lista.length) registrarVarios(s.d, lista);
  fecharNota(s); gravar('sessao', 'simulado');
}
function placarSim(s){
  const v = s.itens.map((_, i) => s.nota[i]).filter(x => x !== 'x'), feitas = v.filter(Boolean);
  return {n: v.length, falta: v.length - feitas.length, ok: feitas.filter(x => x !== 'e').length};
}
function fecharNota(s){
  const p = E.provas[s.prova], k = placarSim(s); if (!p || k.falta || !k.n) return;
  p.sims = (p.sims || []).filter(x => x.id !== s.id).concat({id: s.id, em: s.fim, n: k.n, ok: k.ok, seg: s.seg}).slice(-30);
  salvarProva(s.prova);
}
function simuladoCorrigido(t, s, cx){
  const p = E.provas[s.prova], volta = p ? '#prova-' + s.prova : '#provas', topo = el('div', {class: 'sim-res'}), porTop = el('section', {class: 'bloco'}), selos = [];
  const nomeTop = k => (cx.top(k) || {t: 'Conteúdo que mudou'}).t;
  function pinta(){
    const k = placarSim(s), m = new Map(), acoes = el('div', {class: 'acoes'});
    s.itens.forEach((x, i) => { if (s.nota[i] && s.nota[i] !== 'x'){ const a = m.get(x.top) || m.set(x.top, [0, 0]).get(x.top); a[1]++; if (s.nota[i] !== 'e') a[0]++; } });
    const fracos = [...new Set(s.itens.filter((x, i) => s.nota[i] === 'e' || s.nota[i] === 'd').map(x => x.top))].filter(z => cx.top(z));
    const errou = Object.values(s.nota).includes('e');
    if (fracos.length) acoes.append(botao(errou ? 'Revisar o que errei' : 'Revisar as dúvidas', () => abrirSessao(errou ? 'O que errei no simulado' : 'Dúvidas do simulado', 'breve', fracos.flatMap(z => passosDoErro(s, cx, z)), volta), 'cheio'));
    if (p) acoes.append(botao('Novo simulado', () => gerarSimulado(s.prova), fracos.length ? '' : 'cheio'));
    acoes.append(el('a', {class: 'bt' + (p ? ' leve' : ' cheio'), href: volta, text: p ? 'Voltar para a prova' : 'Ver as provas'}));
    if (!k.n) topo.replaceChildren(el('p', {text: 'Nenhuma questão deste simulado pode ser corrigida: o livro ou as questões não estão mais aqui.'}), acoes);
    else topo.replaceChildren(k.falta === k.n ? '' : el('p', {class: 'sim-nota'}, el('strong', {text: k.falta ? k.ok : notaDe(k.ok, k.n)}), k.falta ? ' de ' + plural(k.n - k.falta, 'certa', 'certas') + ' até agora' : ' de 10'),
      el('p', {text: (k.falta ? (k.falta === 1 ? 'Falta você corrigir 1 questão feita no papel: ' : 'Falta você corrigir ' + k.falta + ' questões feitas no papel: ') + 'confira a solução e marque.' : k.ok + ' de ' + plural(k.n, 'certa', 'certas') + '.') + ' Tempo: ' + duracao(s.seg) + (s.lim ? ' (limite de ' + duracao(s.lim) + ')' : '') + '.'}), acoes);
    porTop.replaceChildren(el('h2', {text: 'Por conteúdo'}), el('ul', {class: 'por-top'}, [...m].sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1]).map(([z, [ok, n]]) => el('li', null, el('span', {text: nomeTop(z)}), el('span', {class: 'barra'}, el('span', {style: 'width:' + ok / n * 100 + '%'})), el('strong', {text: ok + ' de ' + n})))));
    porTop.hidden = !m.size;
  }
  const RES = {a: 'Certa', d: 'Certa, com dúvida', e: 'Errada', x: 'Não conta'};
  const pintaSelo = i => { const n = s.nota[i]; selos[i].className = 'selo ' + (n && n !== 'x' ? 'r-' + n : ''); selos[i].textContent = !n ? 'Corrigir' : n === 'e' && s.resp[i] == null ? 'Em branco' : RES[n]; };
  const marca = (i, r) => { s.nota[i] = r; pintaSelo(i); fecharNota(s); gravar('sessao', 'simulado'); pinta(); };
  t.append(el('h1', {text: 'Simulado corrigido'}), el('p', {class: 'sub', text: (p ? nomeProva(p) : cx.d.nome) + ', ' + dataCurta(s.fim || s.em)}), topo, porTop,
    el('section', {class: 'bloco'}, el('h2', {text: 'Questões'}), s.itens.map((x, i) => {
      selos[i] = el('span'); pintaSelo(i);
      const d = el('details', {class: 'conf'}, el('summary', null, selos[i], ' ' + (i + 1) + '. ' + nomeTop(x.top))); let feito = false;
      const abre = () => { if (d.open && !feito){ feito = true; d.append(questaoCorrigida(s, cx, i, r => marca(i, r))); ajustarFormulas(d); } };
      d.addEventListener('toggle', abre); if (!s.nota[i] || s.nota[i] === 'e') d.open = true;
      return d;
    })));
  pinta();
}
function passosDoErro(s, cx, z){
  const t = cx.top(z), erros = s.itens.filter((x, i) => x.top === z && (s.nota[i] === 'e' || s.nota[i] === 'd'));
  return [t.breve ? {k: 'resumo', d: s.d, top: z, m: 'breve'} : null, (t.cartoes || []).length ? {k: 'cartoes', d: s.d, top: z, so: t.cartoes.slice(0, 4).map((_, i) => z + '_' + i)} : null,
    ...erros.map(x => x.k === 'q' ? {k: 'q', d: s.d, top: z, q: x.q} : {k: 'ex', d: s.d, top: z, e: x.e}), {k: 'auto', d: s.d, top: z}].filter(Boolean);
}
function questaoCorrigida(s, cx, i, marca){
  const x = s.itens[i], r = s.resp[i];
  if (x.k === 'ex'){ const a = acharExemplo(x.e); return a ? verExemplo(s.d, a.pdf, a.e, {aberto: true, aoResponder: marca}) : el('p', {class: 'nota', text: 'O PDF deste livro não está neste navegador.'}); }
  const q = questaoDe(cx, x); if (!q) return el('p', {class: 'nota', text: 'Esta questão não existe mais.'});
  const c = el('div', {class: 'questao'}, rico(q.e, el('div', {class: 'enun'}), true), q.fig ? figura(q.fig) : null);
  if (q.tipo === 'mc') c.append(el('div', {class: 'opcoes'}, (x.o || q.a.map((_, j) => j)).map(j => el('div', {class: 'opcao fixa' + (j === q.g ? ' certa' : j === r ? ' errada' : '')}, rico(q.a[j], el('span'), true), j === r || j === q.g ? el('strong', {text: j === q.g ? (j === r ? 'Sua resposta, certa' : 'Certa') : 'Sua resposta'}) : null))));
  else if (q.tipo === 'num') c.append(el('p', null, r == null ? 'Você deixou em branco. ' : 'Sua resposta: ' + r + (q.u ? ' ' + q.u : '') + '. ', el('strong', {text: 'Resposta: ' + (q.gt || fmtNum(q.g)) + (q.u ? ' ' + q.u : '') + '.'})));
  else c.append(rico(q.g, el('p', {class: 'gabarito'}), true));
  if ((q.r || []).length) c.append(el('div', {class: 'q-resp'}, el('h4', {text: 'Resolução'}), passosEl(q.r)));
  if (q.tipo === 'aberta') c.append(el('p', {class: 'pergunta', text: 'Compare com o que você fez no papel:'}), notas3(n => { registrar(s.d, 'q', q.id, n); marca(n); }));
  c.append(painelClaude(async () => 'Questão: ' + q.e + (q.a ? '\nAlternativas: ' + q.a.join(' | ') : '') + '\nGabarito: ' + (q.a ? q.a[q.g] : q.g) + '\nResposta dada: ' + (r == null ? 'em branco' : q.a ? q.a[r] : r) + '\nResolução: ' + (q.r || []).join(' '), ['Onde eu posso ter errado?', 'Explique de outro jeito', 'Crie uma questão parecida, com resolução']));
  return c;
}

/* ---------- nas outras telas ---------- */
/* Linhas da página inicial: simulado aberto e as duas provas mais próximas. */
function atalhosProvas(){
  const s = E.sessao.simulado, l = [];
  if (s && !s.entregue && DISC[s.d]) l.push(el('a', {class: 'atalho', href: '#simulado'}, el('strong', {text: 'Continuar simulado'}), ' ' + (E.provas[s.prova] ? nomeProva(E.provas[s.prova]) : DISC[s.d].nome) + ', ' + Object.keys(s.resp).length + ' de ' + s.itens.length + ' respondidas'));
  for (const id of proximas().filter(k => E.provas[k].data).slice(0, 2)){ const p = E.provas[id]; l.push(el('a', {class: 'atalho', href: '#prova-' + id}, el('strong', {text: nomeProva(p)}), ' ' + quandoE(diasAte(p.data)) + ', ' + sabidosDe(p) + ' de ' + plural(p.tops.length, 'conteúdo', 'conteúdos') + ' em dia')); }
  return l;
}
/* Em "Revisar hoje": o que a prova mais próxima pede para hoje. */
async function provasDeHoje(){
  const r = [];
  for (const id of proximas().filter(k => E.provas[k].data && E.provas[k].tops.length && diasAte(E.provas[k].data) <= 30).slice(0, 3)){
    const p = E.provas[id], cx = await contexto(p.d), n = diasAte(p.data), x = planoDaProva(cx, p)[0];
    r.push(el('li', null, el('div', null, el('strong', null, el('a', {href: '#prova-' + id, text: nomeProva(p)}), ' ' + quandoE(n)), el('p', {class: 'meta', text: textoDia(x, n === 1) || (n === 0 ? 'Uma última passada nos resumos' : 'Nada marcado para hoje')})),
      x.novos.length || x.rever.length ? botao('Revisar', () => revisarDia(id, cx, x)) : el('a', {class: 'bt', href: '#prova-' + id, text: 'Abrir'})));
  }
  return r;
}
/* Na página do conteúdo: "isso vai cair na prova". */
function botoesProva(d, t, refaz){
  const l = proximas(d.id).slice(0, 3);
  if (!l.length) return botao('Vai cair na prova', () => marcarProvaCom(d.id, [t.id]), '', 'mais');
  return l.map(id => {
    const p = E.provas[id], cai = p.tops.includes(t.id), qual = p.data ? 'na prova de ' + diaMes(p.data) : 'em ' + p.nome;
    return el('button', {class: 'bt cai-bt', type: 'button', 'aria-pressed': String(cai), onclick: () => {
      p.tops = cai ? p.tops.filter(k => k !== t.id) : p.tops.concat(t.id); salvarProva(id);
      avisar(cai ? 'Tirado da prova.' : 'Incluído ' + qual + '.'); refaz();
    }}, icone(cai ? 'certo' : 'mais'), (cai ? 'Cai ' : 'Vai cair ') + qual);
  });
}
/* Na lista de conteúdos: em que prova cada um cai. */
function quemCai(disc){
  const m = new Map(); for (const id of proximas(disc).reverse()) for (const k of E.provas[id].tops) m.set(k, E.provas[id].data ? 'Cai na prova de ' + diaMes(E.provas[id].data) : 'Cai em ' + E.provas[id].nome);
  return m;
}
