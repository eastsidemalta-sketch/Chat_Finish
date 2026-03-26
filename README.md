# norya

Progetto Next.js separato (App Router, TypeScript, Tailwind CSS, ESLint).

## Struttura

```
src/
  app/        — routes, layouts, global styles
  components/ — UI components
  lib/        — shared utilities
  services/   — domain / external integrations (placeholders)
  types/      — shared TypeScript types
  messages/   — copy / i18n strings (placeholders)
  prompts/    — prompt templates (placeholders)
```

## Setup

Apri questa cartella come progetto separato (non è più dentro `pronostici-sito`):

```bash
cd ~/norya
npm install
```

## Scripts

```bash
npm run dev      # development
npm run build    # production build
npm run start    # run production server
npm run lint     # ESLint
```

## Requirements

- Node.js 20+
