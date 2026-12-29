# Horizonte 3D

Jogo 3D de exploração urbana para navegador, em uma cidade fictícia inspirada no litoral potiguar.

**Estado:** desenvolvimento inicial. O projeto separa recursos implementados, protótipos e metas futuras. A aparência e o desempenho precisam ser validados no navegador após cada etapa.

## Já existe no código
- Cena 3D em perspectiva com terreno procedural.
- Personagem provisório em terceira pessoa, movimento WASD, corrida e câmera com mouse.
- Primeira estrutura de avenidas, viaduto, edifícios e pontos de referência simplificados.
- Árvores e janelas repetidas com instanciamento.
- Interface inicial com mapa esquemático, ajuda e três níveis de qualidade.
- Materiais procedurais com mapas de cor, normal e rugosidade para terreno, ruas, calçadas, fachadas e telhados.
- Céu procedural com textura equiretangular também usada como fonte inicial de ambiente/reflexos PBR.
- Malha viária secundária, quadras com padrões de lotes, superquadra para o shopping e luminárias instanciadas.
- Sombras mapeadas com filtro PCF suave, iluminação hemisférica/direcional, fog e tone mapping ACES.

## Construção do mundo
A cidade está sendo reorganizada em quadras e ruas secundárias. O Shopping Central e o estacionamento ocupam uma área reservada de vários quarteirões. O mapa dentro do jogo ainda é esquemático; não representa cartografia oficial nem dimensões finais.

## Direção do projeto
- Bairros reconhecíveis, quadras, vias locais, avenidas, cruzamentos, calçadas, praças e áreas verdes.
- Shopping Central com estacionamento, três pavimentos, lojas, circulação e interiores.
- Marcos fictícios inspirados na Arena das Dunas, Bosque dos Namorados, litoral, Morro do Careca e Polo Mirassol.
- Personagem com rig e animações, NPCs, roupas personalizáveis e atividades.
- Veículos dirigíveis e colisões consistentes.
- Primeiro single-player; multiplayer e contas somente após a experiência single-player estar pronta.

## Plano gráfico
A lista detalhada por etapa e o estado de cada técnica está em [docs/ROADMAP.md](docs/ROADMAP.md). SSS, volumetria, motion blur, reflexos planares, chuva avançada e efeitos molhados só entram depois de medições de desempenho e testes visuais.

## Desempenho
O alvo inicial é navegador moderno com WebGL2 e GPU integrada. O projeto deve priorizar instancing, materiais reutilizáveis, geometria simplificada por distância e opções gráficas. Efeitos caros não serão ativados por padrão sem testes no hardware-alvo.

## Executar
Abra o site publicado pelo GitHub Pages em navegador moderno com WebGL2. A biblioteca Three.js é carregada por CDN; é necessária conexão com a internet.
