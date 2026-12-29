# Horizonte 3D — roteiro técnico

Este documento distingue o que está no código do que ainda depende de implementação e teste. “No código” não significa que a aparência ou o desempenho já tenham sido validados em todos os navegadores.

## Estado atual do protótipo

| Área | Estado |
|---|---|
| Mundo 3D em perspectiva | Implementado |
| Relevo procedural por ruído | Implementado |
| Avenidas, viaduto e primeiros edifícios | Protótipo |
| Malha de ruas secundárias, calçadas, superquadra do shopping e superquadra do parque | Implementada nesta etapa; validar visualmente |
| Distribuição de edifícios por padrões de lotes (1, 2 ou 3 volumes por quadra) | Implementada; validar distâncias e colisões |
| Postes e luminárias repetidos por instancing | Implementados com superfícies emissivas decorativas |
| Superblocos reservados para shopping/estacionamento e parque | Implementados como organização espacial |
| Materiais procedurais de cor, normal e rugosidade | Implementados para terreno, ruas, calçadas, fachadas e telhados |
| Instanciamento | Usado para árvores, janelas repetidas e postes/luminárias de rua |
| Shadow mapping e PCF soft shadows | Configurados |
| Iluminação hemisférica e direcional | Configurada |
| Céu procedural e textura equiretangular como fonte de ambiente PBR | Implementados como aproximação inicial; ainda não é um HDRI fotográfico |
| Color grading básico | Tone mapping ACES e exposição |
| HUD, controles e mapa esquemático com destinos nomeados | Protótipo implementado |
| Personagem | Placeholder geométrico, não é modelo final |

## Fases de desenvolvimento

### 1. Cidade organizada
- Ajustar quadras, largura de vias, calçadas, esquinas, cruzamentos e acessos.
- Criar hierarquia viária: avenidas, coletoras e ruas locais.
- Separar zonas residenciais, comerciais, serviços, parques e equipamentos públicos.
- Melhorar a precisão do minimapa para que represente exatamente o mundo 3D.
- Substituir a distribuição procedural sem contexto por regras de lote, recuo e uso do solo.

### 2. Arquitetura e objetos
- Criar bibliotecas de fachadas, telhados, varandas, portas, vitrines e mobiliário urbano.
- Construir Shopping Central com acessos, estacionamento, circulação e interiores.
- Adicionar modelos 3D próprios ou fontes licenciadas de mobiliário e marcos urbanos.
- Aplicar LOD e instancing para objetos repetidos.

### 3. Personagem e população
- Substituir cápsulas e esferas por personagem rigado e animado.
- NPCs com rotas, estados simples, animações e interações.
- Materiais de pele e cabelo, olhos com íris e brilho, roupa com tecido e costuras.
- Loja e inventário de roupas cosméticas.

### 4. Litoral, relevo e clima
- Modelar faixa de areia larga, mar, linha d'água e ondas.
- Construir um relevo inspirado no Morro do Careca sem tratar o modelo inicial como reprodução fiel.
- Vegetação costeira e parque.
- Ciclo de iluminação e clima; chuva somente com custo gráfico controlado.

### 5. Renderização avançada
- HDRI fotográfico/licenciado ou céu procedural calibrado em alta faixa dinâmica (a atual textura procedural é apenas uma base inicial).
- Ambient occlusion (preferir solução de baixo custo ou baked quando apropriado).
- Bloom e iluminação emissiva.
- Reflexos de água e superfícies molhadas; planar reflections somente em áreas selecionadas.
- Partículas de GPU, luz volumétrica e motion blur apenas em presets compatíveis.
- Subsurface scattering e clearcoat em materiais específicos, sem aplicar globalmente.

### 6. Jogabilidade e conclusão single-player
- Colisões por forma e tamanho real dos objetos.
- Veículos dirigíveis, tráfego e interação.
- Atividades, lojas, pontos de interesse e salvamento local.
- Testes de estabilidade, performance e acessibilidade dos controles.

### 7. Multiplayer
- Somente depois do single-player estar consistente e testado.
- Exige serviço de rede/backend; GitHub Pages sozinho hospeda os arquivos estáticos, não mantém sessões multiplayer.

## Princípios de qualidade

1. Não marcar uma técnica como concluída só porque existe um nome ou configuração no código.
2. Validar cada grande etapa no navegador e registrar erros visuais/performance.
3. Preferir iluminação e materiais coerentes antes de empilhar pós-processamento.
4. Preservar um preset de desempenho para GPU integrada e 8 GB de memória.
5. Não usar recursos externos sem verificar licença, disponibilidade e dependências.
