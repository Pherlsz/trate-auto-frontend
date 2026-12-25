# Landing da Trate Auto

A entrada pública é [landing.html](../../landing.html). O Vite compila esse documento e a entrada da aplicação no mesmo build. O servidor mantém as rotas existentes. A página pública conserva título, descrição, Open Graph, noindex, a rota de compatibilidade dos links e os links reais para /app/.

Sem JavaScript ficam disponíveis a apresentação, uma captura do pátio, as quatro etapas com imagens, os links e as perguntas em details. A entrada React transforma o conteúdo do próprio HTML em abas e perguntas expansíveis. O CSS de toque do React Aria é servido na folha externa para respeitar a política de estilos do servidor.

## O que mudou

A abertura permite escolher o carro, conferir a pendência e experimentar uma ação. O orçamento do Argo pode ser aprovado, recusado e reiniciado. A vistoria do Onix reutiliza o mapa da aplicação. O histórico compara duas leituras. O caixa usa os valores de demonstração visíveis na captura do financeiro. As interações só alteram o estado React da aba. Recarregar restaura os exemplos.

As setas, os pontos, o teclado e o gesto horizontal controlam o mesmo carrossel, sem avanço automático. O movimento respeita a preferência de redução de animações. Abaixo de 736 px os recursos passam ao menu e até 480 px os veículos passam ao seletor. O hero contém o CarMap interativo compartilhado. A etapa Entrada usa apenas a imagem exemplar, capturada de `.cm-photo` com os danos em vermelho, sem controles simulados; as outras três etapas usam capturas enquadradas em CSS. Cabeçalho e trilha reutilizam o coupé vetor (opção E aprovada do Flow), PNG alpha sem halo e direção de marca verde-petróleo; cel shading é referência complementar de próximas artes. As capturas de orçamento, serviço, histórico e financeiro têm contêineres com respiro e sem recortes sobre conteúdo. A trilha automotiva e os novos blocos de histórico, orçamento, estoque, caixa e equipe revelam conteúdo progressivamente, com animação única e respeito a movimento reduzido.

## Origem dos componentes

[BoardUI Free](https://github.com/BoardUI/boardui/tree/8190cb4318307e7c3ed193e2a6bc6c18fcc73517/components/base) sob a [licença MIT do projeto](../components/base/BOARDUI-LICENSE.md). Sem componentes pagos ou dependências novas.

- [Carousel](https://github.com/BoardUI/boardui/blob/8190cb4318307e7c3ed193e2a6bc6c18fcc73517/components/base/carousel/carousel.tsx) com utilitários de direção do mesmo commit, rótulos em português, alvos de 44 px, slides inativos inertes, atalhos e sincronização das opções de navegação.
- [Accordion](https://github.com/BoardUI/boardui/blob/8190cb4318307e7c3ed193e2a6bc6c18fcc73517/components/base/accordion/accordion.tsx) com Disclosure do React Aria e as transições CSS de altura, opacidade e indicador da versão oficial. [Divider](https://github.com/BoardUI/boardui/blob/8190cb4318307e7c3ed193e2a6bc6c18fcc73517/components/base/divider/divider.tsx) separa os itens e os totais.
- Button, ButtonLink, LinkButton, Dropdown, Tabs, PillTabList, Chip, SegmentedControl e ProgressTrack usam a base BoardUI do projeto. Imagens PNG da oficina, ilustrações Flow locais, placas e mapa do próprio produto. A demonstração é uma apresentação simplificada. As imagens da seção seguinte são capturas reais do sistema com dados fictícios.

## Inspeção visual no Chrome headless

Capturas locais de uma compilação em memória. As imagens em output/evidence são artefatos locais, fora do Git.

- [320 px](../../output/evidence/landing-320.png), [390 px](../../output/evidence/landing-390.png), [768 px](../../output/evidence/landing-768.png), [785 px](../../output/evidence/landing-785.png), [1024 px](../../output/evidence/landing-1024.png), [1440 px](../../output/evidence/landing-1440.png), [1710 px](../../output/evidence/landing-1710.png) e [1920 px](../../output/evidence/landing-1920.png).
- [Seleção](../../output/evidence/landing-veiculos.png), [dano no capô](../../output/evidence/landing-mapa.png), [histórico após deslizar](../../output/evidence/landing-toque.png), [aprovação](../../output/evidence/landing-aprovado.png) e [recusa com movimento reduzido](../../output/evidence/landing-recusa.png).
- [Entrada em 320 px](../../output/evidence/landing-step0-320.png), [orçamento em 785 px](../../output/evidence/landing-step1-785.png), [serviço em 785 px](../../output/evidence/landing-step2-785.png) e [caixa em 1440 px](../../output/evidence/landing-step3-1440.png).
