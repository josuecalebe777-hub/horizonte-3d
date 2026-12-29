# Horizonte 3D — roteiro técnico

Este documento separa os recursos que existem no código dos que ainda precisam de arte/modelagem e validação no navegador. “Implementado” significa que está presente no código; não significa que a qualidade visual ou o FPS já foram aprovados no notebook-alvo.

## Estado atual do protótipo

| Área | Estado |
|---|---|
| Mundo 3D em perspectiva e terreno procedural | Implementados |
| Avenidas, ruas secundárias, calçadas e quadras | Primeira malha implementada; corredores das duas avenidas principais ficam livres de edifícios/colliders e o ponto inicial está no cruzamento |
| Superquadra do Shopping Central/estacionamento e superquadra do parque | Reservas espaciais implementadas |
| Edifícios distribuídos por padrões de lotes | Modelos arquitetônicos detalhados até 90 m do centro, com LOD simplificado além disso. Arquitetura procedural de proximidade: fachadas chanfradas, janelas profundas, esquadrias, portas, portões ripados, varandas, guarda-corpos, toldos, platibandas, telhados inclinados com linhas de telha, caixas d'água e condensadoras; silhuetas distantes continuam em LOD simplificado |
| Postes e luminárias instanciados | Modelos instanciados com base metálica, poste cônico, braço curvo, corpo da luminária e difusor emissivo |
| Árvores e janelas repetidas por instancing | Implementados; vegetação do parque e árvores de rua usam lotes instanciados com copas em camadas |
| Veículos | Modelos procedurais detalhados com carroceria loft, cabine inclinada, vidros, para-brisa, faróis, lanternas, para-choques, retrovisores, rodas e aros; carros estacionados e tráfego simples na avenida |
| Asfalto PBR | Mapas procedurais separados de albedo, normal derivada de altura e roughness; ruído multiescala, agregado, fissuras finas, trilhas de pneus e manchas úmidas com roughness reduzida |
| Céu e ambiente | HDRI real CC0 Kloppenheim 05 (1K) carregado do Poly Haven com PMREM; céu procedural permanece como fallback |
| Shadow mapping e PCF soft shadows | Configurados; qualidade visual ainda precisa de avaliação |
| Iluminação hemisférica/direcional e tone mapping ACES | Configurados |
| Ambient occlusion | GTAO screen-space no preset Equilibrado e Qualidade, com intensidade maior no preset superior; precisa de avaliação visual/FPS no equipamento-alvo |
| Emissive bloom | Bloom moderado no preset Equilibrado e mais forte no preset Qualidade; precisa de teste no equipamento-alvo |
| Água | Malha com ondas animadas, Fresnel, glints, crest highlights e espuma procedural na zona de arrebentação; ainda não é simulação física de fluidos |
| Reflexos planares | Um espelho planar pequeno em poça da avenida para refletir veículos/ambiente; limitado a uma área por custo |
| Partículas | Pool de partículas reutilizável para spray de pneus quando os carros atravessam a faixa molhada |
| God rays | Radial light shafts em screen-space a partir da posição projetada do sol, somente no preset Qualidade; aproximação sem reconstrução de profundidade/oclusão física |
| Volumetric light | Cones translúcidos e SpotLights dianteiros nos veículos em movimento, limitados ao preset Equilibrado/Qualidade |
| Motion blur | Desfoque direcional sutil de tela no preset Qualidade quando um carro está visível e próximo; efeito de câmera, não blur isolado por objeto |
| Câmera em terceira pessoa | Orientação corrigida, sensibilidade configurável, zoom e teste de colisão contra edifícios no código |
| Teclas e movimento | WASD com oito direções, diagonais normalizadas, colisão com deslizamento por eixo e testes automatizados |
| Pulo | Espaço com gravidade, arco vertical, aterrissagem e animação sincronizada com a duração física; Jump para salto parado/caminhando e RunningJump somente ao saltar correndo |
| HUD e minimapa | Painéis, zoom, centralização no jogador, marcadores e seta de direção |
| Personagem | Malha humana procedural original do projeto como base ativa; frente do rosto definida em -Z, rotação do corpo alinhada ao vetor percorrido e poses próprias de Idle/Walk/Run/Jump. O GLB externo fica fora do personagem ativo até validar seu eixo frontal visualmente |

## Fases de desenvolvimento

### 1. Controles e navegação
- Rotação do mouse separada do cálculo de movimento e recebida por Pointer Events; ainda precisa de teste real durante caminhada.
- Testar rotação nos eixos X/Y do mouse, sensibilidade, inversão vertical e colisão da câmera em uso real.
- Validar teclas customizadas, abertura/fechamento dos painéis, pointer lock e foco da janela.
- Movimento extraído para função testável: quatro direções cardinais, quatro diagonais, pares opostos que se anulam e deslizamento ao encontrar obstáculos.
- Alinhar minimapa e mundo 3D em todos os limites da cidade; adicionar destinos e zonas conforme forem construídos.

### 2. Cidade organizada
- Refinar hierarquia viária: avenidas, coletoras, ruas locais, cruzamentos, rotatórias, acessos e calçadas.
- Separar bairros residenciais, comércio, serviços, parques e equipamentos públicos.
- Ajustar lotes, recuos, gabaritos, fachadas, travessias e mobiliário urbano com regras consistentes. A primeira área próxima ao ponto inicial agora recebe edifícios detalhados em vez de um vazio central.
- Substituir volumes genéricos por modelos arquitetônicos variados, sem posicionamento aleatório.

### 3. Arquitetura e objetos reais
- Criar bibliotecas de fachadas, telhados, varandas, portas, vitrines, iluminação e mobiliário.
- Construir Shopping Central com acessos, estacionamento, circulação, lojas e interiores.
- Usar modelos 3D próprios ou fontes licenciadas e registrar a licença de cada asset.
- LOD e instancing para objetos repetidos. O LOD distante permanece simplificado; vegetação de rua e parque usam instancing. Ampliar e validar transições no navegador.

### 4. Personagem e população
- Refinar a malha humana procedural original e expandi-la para variedade de corpos, cabelos, tons de pele, roupas e sistema de personalização; só reintroduzir GLBs externos após validar frontal/eixos e rig.
- NPCs com rotas, estados, animações e interações leves.
- Materiais específicos de pele/cabelo, olhos com íris e brilho e roupa com tecido, trama e costuras.
- Sistema de guarda-roupa: trocar modelos de vestuário compatíveis com o mesmo esqueleto, reaplicar cores por seção de material, equipar acessórios em ossos e salvar os itens escolhidos no perfil.
- Sistema de roupas compráveis, inventário e personalização cosmética.

### 5. Litoral, relevo e clima
- Refinar a faixa de areia larga e a engorda, praia, Morro do Careca e transição entre cidade e costa.
- Evoluir água, ondas, espuma, reflexos e interação da chuva com o chão.
- Vegetação costeira e parque com instancing e LOD.
- Ciclo de iluminação e clima; chuva, poças, gotas e roupa molhada apenas com custo gráfico controlado.

### 6. Renderização avançada
- Substituir/acompanhar o céu procedural por HDRI apropriado, licenciado e calibrado.
- GTAO screen-space está nos presets Equilibrado e Qualidade; calibrar custo e aparência e considerar AO baked nos modelos estáticos.
- Bloom já existe somente no preset Qualidade; ajustar a intensidade após teste visual.
- Reflexos da água e planar reflections em superfícies selecionadas; a primeira poça com planar reflection já foi integrada.
- Partículas de spray de pneus já usam pool de pontos com movimento e gravidade; ampliar para chuva/poças. Motion blur direcional leve e God rays screen-space estão no preset Qualidade. Cones volumétricos e SpotLights dianteiros estão nos carros em movimento. SSS, luz volumétrica ambiental em postes/sol e wet cloth continuam pendentes.
- Subsurface scattering, translucência e clearcoat em materiais específicos, não globalmente.
- Calibrar temperatura de cor, falloff, practical lights e bounce light.

### 7. Jogabilidade e conclusão single-player
- Colisões por forma e dimensão dos objetos, incluindo árvores, mobiliário, portas e interiores.
- Veículos dirigíveis e colisões de tráfego ainda pendentes; o tráfego visual implementado nesta etapa é uma simulação simples de percurso na avenida. Interação, atividades, lojas e salvamento local continuam pendentes.
- Testes de estabilidade, FPS, memória, usabilidade e acessibilidade no navegador e no notebook-alvo.

### 8. Multiplayer
- Somente depois do single-player estar consistente e testado.
- Exige serviço de rede/backend; GitHub Pages sozinho hospeda arquivos estáticos, não mantém sessões multiplayer.

## Princípios de qualidade

1. Não marcar uma técnica como concluída só porque existe um nome ou configuração no código.
2. Validar cada grande etapa no navegador e registrar erros visuais e desempenho.
3. Preferir materiais, iluminação e geometria coerentes antes de empilhar pós-processamento.
4. Preservar um preset de desempenho para GPU integrada e 8 GB de RAM.
5. Não usar recursos externos sem verificar licença, disponibilidade e dependências.


## Entrega visual — bairro-piloto (29/12/2026)

- Reorganizada a ocupação de quadras: os quarteirões imediatamente próximos ao cruzamento inicial deixaram de ser excluídos em bloco.
- As construções a até 150 m do centro usam a biblioteca procedural arquitetônica detalhada; construções distantes permanecem em geometria simplificada para reduzir custo de renderização.
- Casas baixas recebem telhados de duas águas, garagem ripada, entrada, esquadrias, janelas com vidro, beirais, jardineiras e detalhes de fachada.
- Edifícios mais altos recebem platibandas, entrada comercial envidraçada, equipamentos no telhado, janelas laterais, condensadoras e sacadas selecionadas.
- Postes agora possuem base metálica, corpo cônico, braço curvo e luminária com difusor emissivo, mantendo instancing.
- Foram adicionados dez veículos estacionados e quatro veículos em movimento lento na avenida. Ainda não são dirigíveis e não possuem física de trânsito.
- A aparência e o desempenho precisam de validação visual no browser e no notebook-alvo. Os testes automatizados de lógica não substituem essa validação.
