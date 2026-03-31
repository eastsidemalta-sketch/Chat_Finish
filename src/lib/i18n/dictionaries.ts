import type { AppLocale } from "./config";
import { FALLBACK_LOCALE } from "./config";

type Dict = {
  chat: {
    introWelcome: string;
    namePlaceholder: string;
    nameContinue: string;
    nameContinueLoading: string;
    softLoginGoogle: string;
    softLoginFacebook: string;
    softLoginEmail: string;
    errorGeneric: string;
    paywallInline: string;
    avatarFallback: string;
    firstNameAck: string;
    cardIntroPrefix: string;
    inputPlaceholder: string;
    send: string;
    readingNamePlaceholder: string;
    readingNameConfirmPlaceholder: string;
    /** Titolo breve modale login (es. overlay riuso). */
    loginModalLead: string;
  };
  home: {
    acceder: string;
    heroTitle: string;
    heroLead: string;
    ctaPrimary: string;
    ctaHint: string;
    modalTitle: string;
    modalClose: string;
    modalLead: string;
    continueGoogle: string;
    continueFacebook: string;
    continueEmail: string;
    emailLabel: string;
    emailPlaceholder: string;
    magicLink: string;
  };
};

export const dictionaries: Record<AppLocale, Dict> = {
  en: {
    chat: {
      introWelcome: `Something brought you here…

Before we start,
I want to know how to address you.

What should I call you?`,
      namePlaceholder: "Your name",
      nameContinue: "Continue",
      nameContinueLoading: "…",
      softLoginGoogle: "Continue with Google",
      softLoginFacebook: "Continue with Facebook",
      softLoginEmail: "Continue with Email",
      errorGeneric:
        "Right now I can't complete the reading. Take a breath and try again.",
      paywallInline: `We're at an important point in your reading…

what's emerging isn't complete yet—
something is forming but hasn't fully shown itself.

If you want, we can go deeper together.`,
      avatarFallback: "User",
      firstNameAck: `… thanks for telling me.
There's more on your mind than meets the eye.`,
      cardIntroPrefix: `Now the cards come into play: it's no longer just a conversation—this is the moment when something shows itself.

`,
      inputPlaceholder: "What do you want clarity on?",
      send: "Send",
      readingNamePlaceholder: "Type your name…",
      readingNameConfirmPlaceholder: "Confirm or type your name…",
      loginModalLead: "Sign in to continue your reading ✨",
    },
    home: {
      acceder: "Sign in",
      heroTitle: "Start your experience",
      heroLead: "Sign in and start using Norya right away",
      ctaPrimary: "Start your reading",
      ctaHint: "Discover what is trying to reveal itself for you today.",
      modalTitle: "Sign in",
      modalClose: "Close",
      modalLead: "Choose how you want to continue",
      continueGoogle: "Continue with Google",
      continueFacebook: "Continue with Facebook",
      continueEmail: "Continue with email",
      emailLabel: "Email",
      emailPlaceholder: "you@email.com",
      magicLink: "Send magic link",
    },
  },
  it: {
    chat: {
      introWelcome: `C'è qualcosa che ti ha portato qui…

Prima di iniziare,
voglio capire come rivolgermi a te.

Come posso chiamarti?`,
      namePlaceholder: "Il tuo nome",
      nameContinue: "Continua",
      nameContinueLoading: "…",
      softLoginGoogle: "Continua con Google",
      softLoginFacebook: "Continua con Facebook",
      softLoginEmail: "Continua con Email",
      errorGeneric:
        "In questo momento non posso completare la lettura. Respira un attimo e riprova.",
      paywallInline: `Sento che siamo arrivati a un punto importante della tua lettura…

quello che sta emergendo non è ancora completo,
c’è qualcosa che si sta formando ma non si è ancora mostrato del tutto.

Se vuoi, possiamo andare più in profondità insieme.`,
      avatarFallback: "Utente",
      firstNameAck: `… grazie per avermelo detto.
C'è qualcosa in cui stai pensando più di quanto sembra.`,
      cardIntroPrefix: `Adesso le carte entrano in gioco: non è più solo una conversazione, è il momento in cui qualcosa si mostra.

`,
      inputPlaceholder: "Su cosa cerchi chiarezza?",
      send: "Invia",
      readingNamePlaceholder: "Scrivi il tuo nome…",
      readingNameConfirmPlaceholder: "Conferma o scrivi il tuo nome…",
      loginModalLead: "Accedi per continuare la lettura ✨",
    },
    home: {
      acceder: "Accedi",
      heroTitle: "Inizia la tua esperienza",
      heroLead: "Accedi e inizia subito a usare Norya",
      ctaPrimary: "Inizia la tua lettura",
      ctaHint: "Scopri cosa sta cercando di rivelarsi per te oggi.",
      modalTitle: "Accedi",
      modalClose: "Chiudi",
      modalLead: "Scegli come vuoi continuare",
      continueGoogle: "Continua con Google",
      continueFacebook: "Continua con Facebook",
      continueEmail: "Continua con email",
      emailLabel: "Email",
      emailPlaceholder: "tu@email.com",
      magicLink: "Invia link magico",
    },
  },
  es: {
    chat: {
      introWelcome: `Algo te ha traído aquí…

Antes de empezar,
quiero saber cómo dirigirme a ti.

¿Cómo puedo llamarte?`,
      namePlaceholder: "Tu nombre",
      nameContinue: "Continuar",
      nameContinueLoading: "…",
      softLoginGoogle: "Continuar con Google",
      softLoginFacebook: "Continuar con Facebook",
      softLoginEmail: "Continuar con Email",
      errorGeneric:
        "Ahora mismo no puedo completar la lectura. Respira un momento e inténtalo de nuevo.",
      paywallInline: `Siento que hemos llegado a un punto importante de tu lectura…

lo que está emergiendo aún no está completo,
hay algo que se está formando pero aún no se ha mostrado del todo.

Si quieres, podemos profundizar juntos.`,
      avatarFallback: "Usuario",
      firstNameAck: `… gracias por decírmelo.
Hay algo en lo que estás pensando más de lo que parece.`,
      cardIntroPrefix: `Ahora las cartas entran en juego: ya no es solo una conversación, es el momento en que algo se muestra.

`,
      inputPlaceholder: "¿Sobre qué buscas claridad?",
      send: "Enviar",
      readingNamePlaceholder: "Escribe tu nombre…",
      readingNameConfirmPlaceholder: "Confirma o escribe tu nombre…",
      loginModalLead: "Accede para continuar tu lectura ✨",
    },
    home: {
      acceder: "Acceder",
      heroTitle: "Comienza tu experiencia",
      heroLead: "Accede y empieza a usar Norya ya",
      ctaPrimary: "Comenzar tu lectura",
      ctaHint: "Descubre qué está intentando revelarse para ti hoy.",
      modalTitle: "Acceder",
      modalClose: "Cerrar",
      modalLead: "Elige cómo quieres continuar",
      continueGoogle: "Continuar con Google",
      continueFacebook: "Continuar con Facebook",
      continueEmail: "Continuar con email",
      emailLabel: "Correo",
      emailPlaceholder: "tu@email.com",
      magicLink: "Enviar enlace mágico",
    },
  },
};

const SOFT_LOGIN_POOL: Record<AppLocale, string[]> = {
  en: [
    `This reading is already revealing something important…
If you want to save what you're seeing
and come back to it whenever you want,
you can sign in now ✨`,
    `What you're starting to see is only part of it…
To go deeper, you'll need to unlock your reading.`,
    `Okay…

this is starting to get more serious.

If you want to continue and not lose what we're seeing,
you can sign in now ✨`,
    `Okay…

there's something here worth looking at properly.

If you want to continue, you'll need to unlock your access.`,
    `We're moving into a deeper part…

To keep going, you need to sign in.
That way nothing of what's already emerging gets lost.`,
  ],
  it: [
    `Questa lettura sta già rivelando qualcosa di importante…
Se vuoi salvare cosa stai vedendo
e tornarci quando vuoi,
puoi accedere ora ✨`,
    `Quello che stai iniziando a vedere è solo una parte…
Per andare più in profondità devi sbloccare la lettura.`,
    `Ok…

qui si sta iniziando a fare sul serio.

Se vuoi continuare e non perdere quello che stiamo vedendo,
puoi accedere ora ✨`,
    `Ok…

c’è qualcosa qui che merita di essere guardato bene.

Se vuoi continuare, devi sbloccare l’accesso.`,
    `Stiamo entrando in una parte più profonda…

Per continuare devi accedere.
Così non si perde nulla di quello che sta già emergendo.`,
  ],
  es: [
    `Esta lectura ya está revelando algo importante…
Si quieres guardar lo que estás viendo
y volver a ello cuando quieras,
puedes acceder ahora ✨`,
    `Lo que estás empezando a ver es solo una parte…
Para seguir profundizando, necesitas desbloquear tu lectura.`,
    `Vale…

esto ya está empezando a ir más en serio.

Si quieres seguir con esto y no perder lo que estamos viendo,
puedes acceder ahora ✨`,
    `Ok…

hay algo aquí que merece la pena mirar bien.

Si quieres continuar, necesitas desbloquear tu acceso.`,
    `Estamos entrando en una parte más profunda…

Para seguir avanzando, necesitas acceder.
Así no se pierde nada de lo que ya está saliendo.`,
  ],
};

export function pickSoftLoginCopy(locale: AppLocale): string {
  const pool = SOFT_LOGIN_POOL[locale] ?? SOFT_LOGIN_POOL[FALLBACK_LOCALE];
  return pool[Math.floor(Math.random() * pool.length)]!;
}

/** Fallback post-name (stesso schema 5 varianti, `{name}`). */
const POST_NAME_FALLBACK: Record<AppLocale, string[]> = {
  en: [
    `{name}…

I hear you a little better now.

There's something on your mind, even if it's not fully clear yet.
It's not superficial—I can feel it.

Tell me… what's circling you the most right now?`,
    `{name}…

okay, let's take this step by step.

There's something here that weighs a little more than usual.
You don't have to explain it perfectly—just the main thread is enough.

What's on your mind right now?`,
    `{name}…

okay, I'm with you.

It feels like something you've been carrying for a while,
even if you haven't fully sorted it yet.

What's worrying you the most right now?`,
    `{name}…

okay.

Something clearly brought you here—and it's not small.

What's the first thing that comes to mind?`,
    `{name}…

okay.

Something is already there, even if you're not looking straight at it yet.
There's no rush.

We'll go into this little by little.`,
  ],
  it: [
    `{name}…

ok, ti sto iniziando a sentire un po’ meglio.

C’è qualcosa che ti gira in testa, anche se non è ancora chiarissimo.
Non è superficiale, si nota.

Dimmi… cosa ti sta più addosso in questo momento?`,
    `{name}…

ok, andiamo con calma.

C’è qualcosa qui che pesa un po’ più del solito.
Non serve che lo spieghi perfetto: basta che mi dici l’essenziale.

Cosa hai in testa adesso?`,
    `{name}…

ok, ti seguo.

Sembra che ci sia qualcosa che porti da un po’,
anche se non l’hai ancora messa del tutto in ordine.

Dimmi cosa ti preoccupa di più in questo momento.`,
    `{name}…

ok.

C’è qualcosa che non è casuale se ti ha portato qui ora.
Non è una cosa piccola.

Dimmi cosa ti viene in mente per primo.`,
    `{name}…

ok.

C’è già qualcosa lì, anche se non la stai guardando dritto in faccia.
Non c’è fretta.

Entriamo in questo passo dopo passo.`,
  ],
  es: [
    `{name}…

vale, ya te ubico un poco mejor.

Hay algo que te está dando vueltas, aunque no lo tengas del todo claro todavía.
No es algo superficial, se nota.

Dime… ¿qué es lo que más te está rondando ahora mismo?`,
    `{name}…

ok, vamos a ir poco a poco.

Hay algo ahí que ya pesa un poco más de lo normal.
No hace falta que lo expliques perfecto, con que me digas lo principal ya es suficiente.

¿Qué es lo que tienes en la cabeza ahora mismo?`,
    `{name}…

vale, te sigo.

Se siente como si hubiera algo que llevas un rato pensando,
aunque no lo hayas terminado de ordenar del todo.

Cuéntame qué es lo que más te preocupa ahora mismo.`,
    `{name}…

ok.

Hay algo que claramente no es casual que te traiga aquí ahora.
No es algo pequeño.

Dime qué es lo primero que te viene a la mente.`,
    `{name}…

vale.

Hay algo que ya está ahí, aunque todavía no lo estés mirando del todo de frente.
No hace falta correr.

Vamos a entrar en esto poco a poco.`,
  ],
};

export function pickPostNameFallback(locale: AppLocale, firstName: string): string {
  const pool =
    POST_NAME_FALLBACK[locale] ?? POST_NAME_FALLBACK[FALLBACK_LOCALE];
  const v = pool[Math.floor(Math.random() * pool.length)]!;
  return v.replace(/\{name\}/g, firstName.trim());
}

export function tChat<K extends keyof Dict["chat"]>(
  locale: AppLocale,
  key: K,
): string {
  const d = dictionaries[locale] ?? dictionaries[FALLBACK_LOCALE];
  return d.chat[key];
}

export function tHome(locale: AppLocale, key: keyof Dict["home"]): string {
  const d = dictionaries[locale] ?? dictionaries[FALLBACK_LOCALE];
  return d.home[key];
}
