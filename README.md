# Horizonte 3D

Jogo 3D de exploração urbana para navegador, em uma cidade fictícia inspirada no litoral potiguar.

**Estado:** desenvolvimento inicial. Os recursos são separados entre implementação no código, protótipos e metas futuras. A aparência e o desempenho precisam ser validados no navegador após cada etapa.

## O que já está no código
- Cena 3D em perspectiva, relevo procedural e primeira malha de avenidas, ruas secundárias, calçadas e quadras.
- Superquadras reservadas para o Shopping Central/estacionamento e para o parque.
- Edifícios distribuídos por padrões de lotes, ainda com arquitetura provisória.
- Personagem temporário em terceira pessoa, WASD padrão, corrida, câmera por mouse e zoom.
- Mouse com sensibilidade ajustável, inversão vertical, cursor livre por ESC e câmera com tentativa de evitar atravessamento de edifícios.
- Teclas personalizáveis e salvas localmente; painel de ajuda acompanha o mapeamento.
- Minimap esquemático com marcadores, direção do personagem, zoom e centralização.
- Materiais procedurais com mapas de cor, normal e rugosidade em terreno, ruas, calçadas, fachadas, telhados e areia.
- Céu procedural como fundo e fonte de ambiente PBR.
- Árvores, janelas e luminárias repetidas por geometry instancing.
- Shadow mapping com filtro PCF suave, tone mapping ACES, iluminação direcional/hemisférica e bloom opcional no preset Qualidade.
- Água com primeira animação procedural de ondas.

## Direção do projeto
- Bairros reconhecíveis, quadras, vias locais, avenidas, cruzamentos, rotatórias, calçadas e praças.
- Shopping Central com estacionamento, três pavimentos, lojas, circulação e interiores.
- Marcos fictícios inspirados na Arena das Dunas, Bosque dos Namorados, litoral, Morro do Careca e Polo Mirassol.
- Personagem rigado, NPCs, roupas personalizáveis, veículos e atividades.
- Primeiro single-player; multiplayer e contas somente depois da experiência single-player estar completa e testada.

## Técnicas gráficas
O estado de cada técnica está em [docs/ROADMAP.md](docs/ROADMAP.md). Normal maps, roughness, PBR, instancing, sombras suaves, céu procedural, emissive lighting e bloom opcional já têm uma primeira implementação. Ambient occlusion, HDRI fotográfico, planar reflections, chuva avançada, partículas GPU, SSS, volumetria, motion blur e wet reflections ainda exigem implementação e validação.

## Desempenho e execução
O alvo inicial é navegador moderno com WebGL2 e GPU integrada. O preset Equilibrado é o padrão; Desempenho reduz resolução e desativa sombras dinâmicas; Qualidade ativa bloom e maior resolução. O jogo carrega Three.js e módulos de pós-processamento por CDN, então precisa de conexão com a internet.
