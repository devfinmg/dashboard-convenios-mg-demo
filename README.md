# Dashboard Analítico de Convênios — Minas Gerais (Demo Pública)

> **Aviso importante:** Todos os registros de convênios, valores, concedentes, unidades e notas presentes neste repositório (`data/convenios-demo.js`) são **100% fictícios**, gerados sinteticamente apenas para fins de demonstração visual e portfólio. A malha geográfica municipal utiliza dados públicos do IBGE (MG).

## Recursos demonstrados

- **Mapa Interativo SVG de Minas Gerais (853 municípios e 19 regiões)** sem dependência de API externa de mapas:
  - Alternância entre visualização por **Regiões (RPM)** e **Municípios**, por valor **Estimado** ou **% Executado**.
  - **Clique inteligente (toggle):** 1º clique filtra o dashboard e abre o **Modal de Detalhes** da cidade ou região; fechar no `✕` mantém o filtro; 2º clique remove o filtro.
  - Botão discreto **`✕ Limpar filtros`** integrado ao cabeçalho do mapa.
- **Modais de Cidade e Região** com KPIs, breakdown por unidade e painel **Previsão de Vencimento** (`Vencidos`, `≤ 30 dias`, `31–60 dias`, `61–90 dias`, `> 90 dias` e prazos acima de 12 meses exibidos em **anos**).
- **Score Consolidado (`0–100`) & Gráfico de Radar Comparativo** em 3 pilares (`Financeiro`, `Prazo`, `Avaliação Técnica`), com comparação direta **`vs Geral (MG)`** ou **`vs Região (RPM)`**.
- **Gráfico Estimado x Executado por RPM** alinhado ao mapa, sem ocultar regiões e mantendo proporção ao filtrar.
- **Tema Escuro (fundo branco + módulos escuros) e Tema Claro** alternáveis.
- **Exportação Excel (`.xlsx`)** e **Relatório Imprimível / PDF em formato A4**.
- **100% estático (HTML/CSS/JS puro):** basta abrir `index.html` no navegador.
