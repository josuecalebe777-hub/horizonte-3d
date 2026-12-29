# Horizonte 3D

Jogo 3D de exploração urbana para navegador, inspirado no litoral potiguar.

**Estado:** fundação inicial em desenvolvimento. Um recurso só será marcado como concluído depois de implementado e testado.

## Direção do projeto
- Mundo 3D em perspectiva, com relevo, bairros, avenidas e viadutos.
- Shopping Central com estacionamento, três pavimentos, lojas e praça de alimentação.
- Marcos urbanos fictícios inspirados em Arena das Dunas, Bosque dos Namorados, litoral, Morro do Careca e Polo Mirassol.
- Personagem em terceira pessoa, colisões, veículos, NPCs, roupas e atividades.
- Primeiro single-player; multiplayer e contas ficam para uma etapa posterior.
- Otimização para navegador e GPU integrada, com opções gráficas e LOD.

## Plano gráfico (a implementar e validar por etapas)
Modelos 3D, procedural noise, materiais PBR, normal/roughness maps, ambient occlusion, HDRI/iluminação de ambiente, sombras suaves, reflexos, partículas, geometry instancing, emissive bloom/lighting, color grading, vegetação instanciada e shadow mapping. Técnicas especializadas — SSS, volumetria, motion blur, água e chuva avançadas, superfícies molhadas, clearcoat etc. — serão usadas quando fizerem sentido e couberem no orçamento de desempenho.

## Executar
Abra `index.html` em navegador moderno com WebGL2. O site público será publicado pelo GitHub Pages via GitHub Actions assim que a hospedagem estiver ativada nas configurações do repositório.
