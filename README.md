# CutFlow AI

Acompanhamento de recomposição corporal em português: refeições por texto ou foto, treinos, balança de bioimpedância, diário, relatórios e projeção de meta, com análise do Claude.

O Claude estima os itens. Somas, saldos, médias e projeções são feitos pelo código, e tudo pode ser corrigido antes de salvar.

## Duas versões, um código

| | Web (GitHub Pages) | Dentro do Claude (Artifact) |
|---|---|---|
| Acesso ao Claude | chave de API sua, cobrada por uso | a sua conta do Claude, sem chave |
| Dados | só no navegador do aparelho | na conta, em todos os aparelhos |
| Build | `npm run build` | `npm run build:artifact` |

## Rodar no computador

```
npm install
npm run dev
npm test
```

## Conectar o Claude na versão web

1. Crie uma chave em https://platform.claude.com/settings/keys e defina um limite de gasto mensal.
2. No app, abra **Plano > Claude**, cole a chave e salve.

A chave fica no `localStorage` do navegador e vai direto para a Anthropic. Ela nunca entra no repositório nem no backup. Não use essa versão com chave em um computador compartilhado. Para tirar a chave do navegador, informe em **Proxy** o endereço de um servidor seu que repasse as chamadas de `/v1/messages`, acrescente a chave e **exija autenticação própria**; um proxy aberto deixa qualquer pessoa gastar seus créditos.

O modelo padrão, Claude Opus 5.6, exige retenção de dados de 30 dias na API.

## Código

- `src/lib/calc.ts`: todas as contas (com testes em `calc.test.ts`)
- `src/lib/suggest.ts`: ideias de refeição sem usar o Claude
- `src/services/store.ts`: dados; para usar Supabase ou SQLite, crie outra classe com a interface `Store`
- `src/services/ai.ts` e `prompt.ts`: conversa com o Claude
- `src/screens`, `src/components`: telas

**O repositório é público.** Não coloque nele peso, medidas ou backups. A pasta `dados-pessoais/` fica fora do Git.

As estimativas não substituem nutricionista nem médico.

## Balança Withings (opcional)

`tools/withings.mjs` lê as pesagens pela API oficial e devolve registros no formato do app. Precisa de um aplicativo seu em [developer.withings.com](https://developer.withings.com/dashboard/) (Public API, OAuth 2.0). Se você fez um fork, publique a sua cópia de `public/withings.html` e troque `CALLBACK` no script; o endereço de retorno no painel precisa ser idêntico.

```
node tools/withings.mjs login            # uma vez, em um terminal
node tools/withings.mjs pull 2026-01-01  # pesagens ainda não importadas, em JSON
```

O Client secret e os tokens ficam em `~/.cutflow/withings.json`, fora do repositório. O arquivo não é criptografado: não compartilhe. O sono da Samsung não tem API para web, então entra por print.
