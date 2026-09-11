# Website InfoSIGAA

Website estático e multipágina do InfoSIGAA. Ele é independente da extensão e não importa nenhum arquivo de `popup.*` ou `src/`.

## Executar localmente

A partir da raiz do projeto:

```powershell
python -m http.server 8080 --directory website
```

Abra `http://localhost:8080/` no navegador. Não é necessário instalar pacotes nem executar uma compilação.

## Estrutura

- `index.html`: página inicial.
- `instalacao/`: acesso à publicação oficial na Chrome Web Store.
- `suporte/`: solução de problemas e contato.
- `privacidade/`: política de privacidade.
- `assets/css/site.css`: tokens e componentes visuais do site.
- `assets/js/site.js`: menu móvel, ano do rodapé e destino central dos CTAs.
- `assets/brand/`: cópias selecionadas dos arquivos de marca originais.

## Instalação da extensão

Os CTAs de instalação levam diretamente à publicação oficial do InfoSIGAA na Chrome Web Store. O site não oferece pacotes ZIP nem orienta instalação manual pelo modo do desenvolvedor.

URL oficial:

```text
https://chromewebstore.google.com/detail/infosigaa/iibkcihmhmpfekobobbnjjkeigojkckn
```

## Verificar

```powershell
node tests\website-smoke.js
node tests\package-smoke.js
```

## Publicação

O workflow `.github/workflows/pages.yml` envia somente esta pasta ao GitHub Pages quando alterações do site chegam à branch `main`. No repositório do GitHub, configure **Settings → Pages → Source** como **GitHub Actions**.

O workflow `.github/workflows/release-extension.yml` valida, empacota e publica a extensão quando uma tag `vX.Y.Z` é enviada. A tag deve corresponder à versão do manifesto.
