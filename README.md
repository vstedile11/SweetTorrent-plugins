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

## Segurança

Plugin é código que ganha as permissões declaradas no manifesto. `network:guard`
controla o kill-switch do IP Guardian, então só publique/instale código em que
você confia. O app valida o manifesto, recusa permissões desconhecidas, limita o
tamanho dos downloads e escreve tudo numa pasta temporária antes de trocar a
versão antiga.
