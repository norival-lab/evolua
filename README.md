# EVOLUA — Acompanhamento Pessoal de Emagrecimento

Aplicativo web minimalista (PWA) em tema exclusivamente escuro para acompanhamento pessoal de peso corporal, circunferência abdominal, metas, estatísticas reais, IMC e fotografias de evolução — **100% local no dispositivo**, sem cadastro, servidores externos ou rastreamento.

## Tecnologias

- React 18 + TypeScript + Vite
- Recharts (gráficos de linha, área, barras, pontos e eixo duplo independente)
- IndexedDB com Dexie.js
- JSZip + SHA-256 para backup completo com verificação de integridade
- PWA com Service Worker (`vite-plugin-pwa` / Workbox) e Web App Manifest

## Como executar localmente

> **Nota no Windows PowerShell:** caso a política de execução bloqueie scripts `.ps1`, utilize `npm.cmd` e `npx.cmd`.

```powershell
# 1. Instalar dependências
npm.cmd install

# 2. Executar em modo de desenvolvimento
npm.cmd run dev

# 3. Executar testes automatizados
npm.cmd test

# 4. Gerar build de produção (inclui Service Worker e manifest PWA)
npm.cmd run build

# 5. Pré-visualizar o build de produção localmente
npm.cmd run preview
```

## Publicação automática no GitHub Pages

O repositório inclui o workflow [deploy.yml](.github/workflows/deploy.yml) para publicar o aplicativo automaticamente em HTTPS a cada `push` na branch `main`, com suporte automático a atualizações no PWA instalado no Android (sem apagar os dados salvos no IndexedDB).

1. Crie um repositório **público** vazio no GitHub (ex.: `evolua`). Seus dados e fotos continuam 100% privados no navegador do celular.
2. Envie este projeto para a branch `main`.
3. No GitHub, acesse **Settings → Pages → Build and deployment** e selecione **Source: GitHub Actions**.
4. Após concluir o primeiro workflow em **Actions**, o EVOLUA ficará disponível em `https://<seu-usuario>.github.io/<nome-do-repositorio>/`.

## Como instalar como aplicativo (PWA) no Android

Para que o Android permita a instalação completa do PWA com funcionamento offline, o aplicativo precisa ser acessado via **HTTPS** (ou `localhost` durante testes locais).

1. Publique o conteúdo da pasta `dist/` em um host HTTPS estático (por exemplo, Cloudflare Pages, Vercel, Netlify ou GitHub Pages) ou acesse em rede local com encaminhamento HTTPS.
2. Abra o endereço no **Google Chrome** no Android.
3. Toque no menu do navegador (**⋮**, canto superior direito).
4. Selecione **"Instalar aplicativo"** (ou **"Adicionar à tela inicial"**).
5. Confirme a instalação. O **EVOLUA** aparecerá na tela inicial como um aplicativo independente, sem barra de navegador, funcionando offline após o primeiro carregamento completo.

## Como fazer backup e restauração

Como todos os dados e fotografias ficam armazenados localmente no IndexedDB do navegador, é altamente recomendável manter backups regulares fora do aparelho.

### Exportar backup completo (`.zip`)
1. Toque no ícone de **Configurações** (engrenagem no canto superior direito).
2. Toque em **"Exportar backup completo (.zip)"**.
3. Salve o arquivo `.zip` gerado em um local seguro (nuvem pessoal, computador ou cartão). Ele inclui configurações, altura, meta, todos os registros, observações, fotografias originais otimizadas e assinaturas SHA-256 de integridade.

### Exportar planilha (`.csv`)
1. Em **Configurações**, toque em **"Exportar registros em CSV (Excel)"**.
2. O arquivo é exportado em UTF-8 com BOM, compatível com Microsoft Excel e Planilhas Google.

### Restaurar um backup (`.zip`)
1. Em **Configurações** (ou na tela inicial de primeira execução, em **"Restaurar um backup existente"**), toque em **"Restaurar backup (.zip)"**.
2. Selecione o arquivo `.zip` previamente exportado.
3. O aplicativo validará automaticamente a estrutura, a compatibilidade da versão e os hashes SHA-256 de todos os dados e fotografias.
4. Confira o resumo exibido na tela e confirme explicitamente para substituir os dados locais pelos dados do backup.
