<p align="center">
  <img src="public/brand/trate-auto-logo-640.png" alt="Trate Auto" width="240" />
</p>

# Trate Auto

Interface web de gestão para oficinas mecânicas. O projeto apresenta a jornada de um veículo, da recepção à entrega, por meio de uma experiência responsiva e interativa construída inteiramente no frontend.

![Visão do pátio da oficina com dados fictícios](public/marketing/patio-hero-768.webp)

## Funcionalidades

- **Pátio:** acompanhamento de veículos em quadro Kanban ou lista, com filtros e ações por etapa do atendimento.
- **Atendimentos e vistorias:** cadastro de clientes e veículos, histórico, mapa de avarias e checklist.
- **Orçamentos:** montagem de propostas, cadastro de serviços, peças fornecidas pelo cliente e visualização da aprovação.
- **Peças e serviços:** catálogo pesquisável, estoque, compras e fornecedores.
- **Gestão:** agenda, indicadores, recebimentos, contas a pagar e perfis de equipe.

### Explore os cenários

A aplicação disponibiliza situações fictícias para experimentar fluxos diferentes. Não é necessário criar conta ou informar credenciais.

| Cenário | O que explorar |
| --- | --- |
| Oficina em movimento | Atendimentos em diferentes etapas, filas e prioridades. |
| Primeiro dia | Oficina vazia: cadastro, entrada e primeiro orçamento. |
| Gestão e compras | Estoque, fornecedores e movimentações financeiras simuladas. |
| Atendimento completo | Histórico, vistoria, orçamento, execução e entrega. |

Alterne entre os perfis **Gestão** e **Técnico** para experimentar diferentes permissões da interface. O seletor de cenários permite reiniciar os dados fictícios quando quiser.

## Tecnologias

- React 19, TypeScript e Vite
- Tailwind CSS e componentes BoardUI/React Aria
- dnd-kit para interações de arrastar e soltar
- Motion para transições e animações
- Lucide e Remix Icon para iconografia

Os dados são simulados no navegador. Não há conta real, API remota, conexão com banco de dados, envio de mensagens ou transações financeiras. As alterações feitas na demonstração são temporárias.

## Executar localmente

**Requisitos:** Node.js 24.15+ e npm.

```bash
npm ci
npm run dev
```

Abra o endereço exibido pelo Vite. A apresentação está em `/` e o aplicativo interativo em `/app/`.

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento. |
| `npm run typecheck` | Verifica a tipagem TypeScript. |
| `npm run build` | Gera o site estático em `dist/`. |
| `npm run preview` | Visualiza o build de produção localmente. |

## Organização do projeto

```text
src/
  components/       Componentes, telas e controles reutilizáveis
  demo/             Cenários fictícios e simulação de interações
  lib/              Utilitários da interface
  marketing/        Apresentação do produto
shared/             Tipos e funções de domínio usadas pelo frontend
public/             Identidade visual, imagens e mídia
app/                Entrada do aplicativo
```

## Publicação

O build produz arquivos estáticos, prontos para hospedagem na Cloudflare. As rotas de navegação do aplicativo utilizam hash, de modo que a interface funciona sem um servidor de aplicação.

> **Ambiente demonstrativo:** todos os nomes, atendimentos, valores e demais dados exibidos são exemplos fictícios. Não insira informações pessoais ou confidenciais.
