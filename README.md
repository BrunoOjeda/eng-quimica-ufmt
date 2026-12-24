# Estudos Engenharia Química

Site para estudar e revisar as disciplinas de Engenharia Química da UFMT (campus de Várzea Grande):
filtro por semestre, revisão breve ou intensiva, livro, exemplos, revisão de capítulo e simulado por prova.
A grade é a do Projeto Pedagógico do Curso 2021-2029. Site independente, sem vínculo com a UFMT.
É uma página estática: não há etapa de build.

- O progresso de cada pessoa fica salvo no navegador dela. Para levar a outro aparelho,
  use "Baixar progresso" e "Carregar progresso", em Progresso.
- Os livros não estão no site: cada pessoa abre os próprios PDFs, e eles ficam guardados só no
  navegador dela. O site acha sozinho os capítulos, os exemplos e as revisões. A lista está em `LIVROS.md`.
- As explicações do Claude e o botão "Montar com o Claude" (resumo feito do PDF da pessoa) só funcionam
  na versão do claude.ai.

## Arquivos

- `index.html`, `estilo.css` e `js/`: a página. Os scripts carregam nesta ordem: base, livros, estudo, provas, telas.
- `dados/curso.json`: disciplinas, ementas, conteúdos e bibliografia.
- `dados/conteudo/`: resumos, cartões e questões. As disciplinas prontas estão em `indice.json`.
- `dados/provas/`: questões novas no estilo das provas de cada disciplina. Hoje está vazio.

## Conteúdo de uma disciplina nova

1. Criar `dados/conteudo/<disciplina>.json` no mesmo formato de `calculo-1.json`.
2. Registrar a disciplina e os títulos dos conteúdos em `dados/conteudo/indice.json`.

`livroBase` é o livro da disciplina. Um conteúdo escrito com outro livro leva `livro` com o id dele. Em `secoes`,
"5.3" é uma seção e "20", sem ponto, é um capítulo inteiro (para livros que não numeram as seções). `ref`, quando
existe, é o texto que aparece na linha "Base:" no lugar das seções. Conteúdo sem `breve` aparece na lista, sem resumo.

O texto é sempre explicação própria, com o capítulo e a seção do livro indicados. Não copiar trechos nem enunciados.

## Questões no estilo das provas

1. Em `dados/provas/indice.json`, marcar a disciplina: `{"balancos": 1}`.
2. Criar `dados/provas/<disciplina>.json`:

```json
{
  "estilos": [{"id": "a", "nome": "Provas de 2025"}],
  "questoes": [{"id": "pv-1", "top": "<id do conteúdo>", "est": "a", "tipo": "num", "e": "Enunciado", "g": 12.5, "u": "kg/h", "tol": 0.02, "r": ["Passo 1", "Passo 2"]}]
}
```

`tipo` pode ser `num` (resposta em `g`, com unidade em `u` e tolerância em `tol`), `mc` (alternativas em `a`;
`g` é a posição da certa, contando do zero) ou `aberta` (resposta escrita em `g`). `r` é a resolução, passo a passo.
As disciplinas sem esse arquivo não mudam.

As provas de referência ficam fora desta pasta e nunca entram no repositório. As questões são novas,
nunca a cópia da prova, e o nome de quem deu a aula não aparece no site.

## Netlify

- Build command: (vazio)
- Publish directory: (vazio, ou `.`)
