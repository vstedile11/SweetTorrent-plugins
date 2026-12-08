# SweetTorrent Plugins

Catálogo oficial de plugins do **SweetTorrent**. O app lê o `index.json` deste
repositório e mostra cada plugin como um card na página **Plugins**, com botão
de instalar e de atualizar.

## Como o app consome

- Catálogo: `https://raw.githubusercontent.com/vstedile11/SweetTorrent-plugins/main/index.json`
- Arquivos: `https://raw.githubusercontent.com/vstedile11/SweetTorrent-plugins/main/plugins/<id>/<arquivo>`

O app baixa apenas os plugins que o usuário mandar instalar. Nada roda
automaticamente: depois de instalar, o plugin ainda precisa ser ligado na página
**Plugins**, e as permissões do manifesto aparecem no card.

## Estrutura

```
index.json                  catálogo gerado (não edite à mão)
plugins/
  <id>/
    plugin.json             manifesto: id, name, version, permissions, ui...
    ui/
      index.html
      ...
scripts/build-index.mjs     gera o index.json a partir de plugins/
```

`plugins/<id>/plugin.json`:

```json
{
  "id": "meu-plugin",
  "name": "Meu plugin",
  "version": "1.0.0",
  "description": "O que ele faz, em uma frase.",
  "author": "Seu nome",
  "ui": "ui/index.html",
  "permissions": ["torrents:read"]
}
```

Regras do catálogo:

- o `id` precisa ser igual ao nome da pasta (minúsculas, números, `-`, `_`);
- `version` é obrigatório e usa `major.minor.patch` (semver);
- o app só atualiza quando a versão do catálogo é **maior** que a instalada;
- caminhos com `..`, absolutos ou com `\` são recusados pelo app.

## Publicar ou atualizar um plugin

1. Crie/edite `plugins/<id>/`.
2. Suba a `version` no `plugin.json` (sem isso o app não vê atualização).
3. Gere o catálogo:

   ```bash
   node scripts/build-index.mjs
   ```

4. Commit e push na `main`.

O usuário que já tem o plugin instalado vê **ATUALIZAR** no card; a atualização
baixa a nova versão e recarrega o plugin sem fechar o app. O estado de
ligado/desligado e os dados do plugin são preservados.

## Traduzindo o plugin (EN / PT-BR)

O app informa a cada plugin o idioma da interface:

- `sweet.locale` — `'en'` ou `'pt-BR'` (começa em `'en'` até o app enviar o valor real);
- `sweet.onLocale(fn)` — chamado quando o usuário troca o idioma, sem recarregar o plugin.

Padrão: as strings ficam numa tabela e o desenho lê dela:

```js
var STRINGS = {
  en: { rules: 'IP Guardian rules', on: 'on', off: 'off' },
  'pt-BR': { rules: 'Regras do IP Guardian', on: 'ligada', off: 'desligada' },
};
function s(key) { return (STRINGS[sweet.locale] || STRINGS.en)[key]; }

function render() {
  document.documentElement.lang = sweet.locale === 'pt-BR' ? 'pt-BR' : 'en';
  ui.title.textContent = s('rules');
  // rótulos registrados na interface do app precisam ser re-registrados na troca:
  sweet.menu.set([{ id: 'regras', label: s('rules'), openPanel: true }]);
}
sweet.onLocale(render);
render();
```

Regras do jogo:

- `name` e `description` do `plugin.json` são únicos — o card da loja mostra o que estiver lá;
- texto estático no `index.html`: deixe um idioma padrão no HTML e troque tudo no `render()` (ou monte o DOM via JS);
- plugins que ignoram o idioma continuam funcionando: `sweet.locale` sempre chega.

## Testar sem publicar (dev)

Nada precisa ir ao GitHub para você ver o plugin rodando no SweetTorrent.

**Loop de demonstração (recomendado)** — aponte a pasta de plugins do app para
esta loja com uma junção, feita uma vez por plugin, no **Windows**:

```bat
mklink /J "C:\Users\<você>\Downloads\AI Projects\SwiftTorrent\plugins\ip-guardian" ^
         "C:\Users\<você>\Downloads\AI Projects\SweetTorrent-plugins\plugins\ip-guardian"
```

Com o `npm run tauri dev` rodando: edite aqui, clique em **↻** na página de
Plugins do app — ele relê o disco e recarrega o iframe com suas mudanças, na
hora. A loja/GitHub não participam desse loop (por isso o botão ATUALIZAR não
aparece no dev: o catálogo é remoto, e o que roda é a pasta local).

**Testar o fluxo de loja inteiro (instalar/atualizar de verdade, sem push)** —
o host tem duas variáveis de ambiente para desenvolvimento:

```bat
npx http-server . -p 3333 -s
cd ..\SwiftTorrent
set SWEETTORRENT_PLUGIN_INDEX=http://localhost:3333/index.json
set SWEETTORRENT_PLUGIN_RAW=http://localhost:3333
npm run tauri dev
```

A prateleira passa a ler o `index.json` **local**: suba a versão no seu
`plugin.json`, rode `node scripts/build-index.mjs` e o card vira ATUALIZAR —
baixa, valida e troca como se fosse o GitHub, sem publicar nada.

## Segurança

Plugin é código que ganha as permissões declaradas no manifesto. `network:guard`
controla o kill-switch do IP Guardian, então só publique/instale código em que
você confia. O app valida o manifesto, recusa permissões desconhecidas, limita o
tamanho dos downloads e escreve tudo numa pasta temporária antes de trocar a
versão antiga.
