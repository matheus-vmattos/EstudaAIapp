# EstudaAI

App de estudo para ENEM, concursos, vestibular, OAB e faculdade: plano até a
prova, nota estimada, questões no estilo da banca, flashcards e anotações com
áudio. Android, iOS e web a partir do mesmo código (Expo).

```bash
npm install
npm run web        # abre no navegador
npm start          # Expo (celular pelo Expo Go / build de desenvolvimento)
npm test           # regras do estudo (packages/core)
npm run typecheck
```

Estrutura: `apps/mobile` (app), `packages/core` (regras em TypeScript puro),
`supabase/migrations` (banco).
