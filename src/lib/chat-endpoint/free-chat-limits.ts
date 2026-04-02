/**
 * Limiti messaggi assistente (free, POST /api/chat) — allineati a `route.ts`.
 * Si intendono messaggi con `role === assistant` nel giorno UTC indicato
 * (con filtro `chat_free_quota_since` se valorizzato).
 *
 * Utenti free autenticati (no abbonamento):
 *
 * | Funnel (giorni solari da `funnel_anchor_date`) | Carte | Messaggi assistente (stesso giorno UTC) | Poi |
 * |------------------------------------------------|-------|-------------------------------------------|-----|
 * | Giorno 0 (anchor) — `visitDayOffset === 0`     | max 3 totali (lifetime free) | 10 (giorno UTC = anchor) | PAYWALL |
 * | Giorno 1 — `visitDayOffset === 1`              | max 2 nello stesso giorno UTC | 5 | PAYWALL |
 * | Giorno 2 — `visitDayOffset === 2`              | max 2 nello stesso giorno UTC | 5 | PAYWALL |
 * | Dalla quarta giornata — `visitDayOffset >= 3` | — | — | PAYWALL immediato |
 *
 * Limite “2 carte o 5 messaggi”: **solo giorno 1 e giorno 2** dopo l’anchor (`visitDayOffset` 1 e 2), non un “giorno 3”.
 *
 * Il tetto globale **3 carte** free si applica sempre (prima dei limiti per giorno).
 */

/** Giorno anchor (`visitDayOffset === 0`): giorno UTC = `funnel_anchor_date`. */
export const FREE_CHAT_ASSISTANT_LIMIT_ANCHOR_DAY = 10;

/** Primo e secondo giorno dopo l’anchor (`visitDayOffset` 1 o 2): giorno UTC = oggi. */
export const FREE_CHAT_ASSISTANT_LIMIT_VISIT_DAY_1_2 = 5;

/** Massimo carte tirabili nello stesso giorno UTC (free, solo `visitDayOffset` 1 o 2). */
export const FREE_CHAT_MAX_CARDS_PER_DAY_VISIT_1_2 = 2;
