import type { AppLocale } from "./config";
import { FALLBACK_LOCALE, LOCALE_STORAGE_KEY, normalizeLocale } from "./config";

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
    /** Aggiunto in coda se la risposta non chiude già con una domanda (lettura con carta). */
    chatContinueInvite: string;
    /** Sopra l’immagine della carta nel chat (`{name}` = nome/i localizzato/i). */
    cardDrawnCaption: string;
    cardDrawnCaptionPlural: string;
    /** Messaggio mostrato mentre l’API genera la risposta (tiro carta / testo). */
    chatAnalyzingWithCards: string;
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

Being in this space, even for a moment, is already a choice: it usually means something inside you is asking to be heard or held.

To know you better and really be with you in this conversation, I’d love to learn your name—how should I call you?`,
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
      firstNameAck: `Thanks, {name}.
Now that we're here together in this chat, we can turn toward what's really on your heart—love, work, people, life.`,
      cardIntroPrefix: `Now the cards come into play: it's no longer just a conversation—this is the moment when something shows itself.

`,
      inputPlaceholder: "What do you want clarity on?",
      send: "Send",
      readingNamePlaceholder: "Type your name…",
      readingNameConfirmPlaceholder: "Confirm or type your name…",
      loginModalLead: "Sign in to continue your reading ✨",
      chatContinueInvite:
        "What resonates with you most—or what would you like to explore a little further?",
      cardDrawnCaption: "The card drawn is: {name}",
      cardDrawnCaptionPlural: "The cards drawn are: {name}",
      chatAnalyzingWithCards:
        "We're starting to analyze your situation with the help of the cards",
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
      introWelcome: `C’è qualcosa che ti ha portato qui…

Stare in questo spazio, anche solo per un attimo, è già un gesto: spesso significa che qualcosa dentro di te cerca ascolto o una presenza accanto.

Per conoscerti meglio e stare davvero con te in questa conversazione, mi piacerebbe sapere come chiamarti.`,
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
      firstNameAck: `Grazie, {name}.
Adesso che siamo in questa chat insieme, possiamo andare verso ciò che ti sta addosso—relazioni, famiglia, soldi, lavoro o studi, situazioni che pesano.`,
      cardIntroPrefix: `Adesso le carte entrano in gioco: non è più solo una conversazione, è il momento in cui qualcosa si mostra.

`,
      inputPlaceholder: "Su cosa cerchi chiarezza?",
      send: "Invia",
      readingNamePlaceholder: "Scrivi il tuo nome…",
      readingNameConfirmPlaceholder: "Conferma o scrivi il tuo nome…",
      loginModalLead: "Accedi per continuare la lettura ✨",
      chatContinueInvite:
        "Cosa ti risuona di più, o cosa vorresti ancora chiarire o approfondire?",
      cardDrawnCaption: "La carta uscita è: {name}",
      cardDrawnCaptionPlural: "Le carte uscite sono: {name}",
      chatAnalyzingWithCards:
        "Iniziamo ad analizzare la situazione con l’aiuto delle carte",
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

Estar en este espacio, aunque sea un momento, ya es un gesto: suele decir que algo en ti busca ser escuchado o acompañado.

Para conocerte mejor y estar de verdad contigo en esta conversación, me gustaría saber cómo llamarte.`,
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
      firstNameAck: `Gracias, {name}.
Ahora que estamos aquí juntos en esta charla, podemos ir hacia lo que te pesa—personas, amor, trabajo, la vida.`,
      cardIntroPrefix: `Ahora las cartas entran en juego: ya no es solo una conversación, es el momento en que algo se muestra.

`,
      inputPlaceholder: "¿Sobre qué buscas claridad?",
      send: "Enviar",
      readingNamePlaceholder: "Escribe tu nombre…",
      readingNameConfirmPlaceholder: "Confirma o escribe tu nombre…",
      loginModalLead: "Accede para continuar tu lectura ✨",
      chatContinueInvite:
        "¿Qué es lo que más te resuena, o qué te gustaría ver un poco más claro?",
      cardDrawnCaption: "La carta que ha salido es: {name}",
      cardDrawnCaptionPlural: "Las cartas que han salido son: {name}",
      chatAnalyzingWithCards:
        "Empezamos a analizar la situación con la ayuda de las cartas",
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
  pt: {
    chat: {
      introWelcome: `Algo te trouxe aqui…

Estar neste espaço, mesmo por um momento, já é um gesto: muitas vezes significa que algo em ti pede para ser ouvido ou acolhido.

Para te conhecer melhor e estar contigo nesta conversa, gostava de saber como te chamas.`,
      namePlaceholder: "O teu nome",
      nameContinue: "Continuar",
      nameContinueLoading: "…",
      softLoginGoogle: "Continuar com Google",
      softLoginFacebook: "Continuar com Facebook",
      softLoginEmail: "Continuar com email",
      errorGeneric:
        "Neste momento não consigo concluir a leitura. Respira um pouco e tenta de novo.",
      paywallInline: `Sinto que chegámos a um ponto importante da tua leitura…

o que está a emergir ainda não está completo,
há algo a formar-se mas ainda não se mostrou por inteiro.

Se quiseres, podemos ir mais fundo juntos.`,
      avatarFallback: "Utilizador",
      firstNameAck: `Obrigado, {name}.
Agora que estamos aqui juntos neste chat, podemos virar-nos para o que te está mesmo no coração—amor, trabalho, pessoas, vida.`,
      cardIntroPrefix: `Agora as cartas entram em jogo: já não é só uma conversa—é o momento em que algo se mostra.

`,
      inputPlaceholder: "Em que queres mais clareza?",
      send: "Enviar",
      readingNamePlaceholder: "Escreve o teu nome…",
      readingNameConfirmPlaceholder: "Confirma ou escreve o teu nome…",
      loginModalLead: "Inicia sessão para continuar a leitura ✨",
      chatContinueInvite:
        "O que mais ressoa contigo, ou o que gostarias de explorar um pouco mais?",
      cardDrawnCaption: "A carta que saiu é: {name}",
      cardDrawnCaptionPlural: "As cartas que saíram são: {name}",
      chatAnalyzingWithCards:
        "Começamos a analisar a situação com a ajuda das cartas",
    },
    home: {
      acceder: "Entrar",
      heroTitle: "Começa a tua experiência",
      heroLead: "Inicia sessão e começa já a usar o Norya",
      ctaPrimary: "Começar a tua leitura",
      ctaHint: "Descobre o que está a tentar revelar-se para ti hoje.",
      modalTitle: "Entrar",
      modalClose: "Fechar",
      modalLead: "Escolhe como queres continuar",
      continueGoogle: "Continuar com Google",
      continueFacebook: "Continuar com Facebook",
      continueEmail: "Continuar com email",
      emailLabel: "Email",
      emailPlaceholder: "tu@email.com",
      magicLink: "Enviar link mágico",
    },
  },
  de: {
    chat: {
      introWelcome: `Etwas hat dich hierher geführt…

In diesem Raum zu sein, auch nur einen Moment, ist schon eine Geste: es heißt oft, dass etwas in dir gehört oder begleitet werden will.

Um dich besser kennenzulernen und wirklich bei dir zu sein, würde ich gern wissen, wie ich dich nennen darf.`,
      namePlaceholder: "Dein Name",
      nameContinue: "Weiter",
      nameContinueLoading: "…",
      softLoginGoogle: "Mit Google fortfahren",
      softLoginFacebook: "Mit Facebook fortfahren",
      softLoginEmail: "Mit E-Mail fortfahren",
      errorGeneric:
        "Gerade kann ich die Legung nicht abschließen. Atme kurz und versuch es erneut.",
      paywallInline: `Ich spüre, dass wir an einem wichtigen Punkt deiner Legung sind…

was aufkommt, ist noch nicht vollständig,
etwas formt sich, hat sich aber noch nicht ganz gezeigt.

Wenn du magst, können wir gemeinsam tiefer gehen.`,
      avatarFallback: "Nutzer",
      firstNameAck: `Danke, {name}.
Jetzt, wo wir hier zusammen im Chat sind, können wir uns dem zuwenden, was dir wirklich unter der Haut liegt—Liebe, Arbeit, Menschen, Leben.`,
      cardIntroPrefix: `Jetzt kommen die Karten ins Spiel: es ist nicht mehr nur Gespräch—es ist der Moment, in dem sich etwas zeigt.

`,
      inputPlaceholder: "Wozu suchst du Klarheit?",
      send: "Senden",
      readingNamePlaceholder: "Schreib deinen Namen…",
      readingNameConfirmPlaceholder: "Bestätige oder schreib deinen Namen…",
      loginModalLead: "Melde dich an, um deine Legung fortzusetzen ✨",
      chatContinueInvite:
        "Was spricht dich am meisten an—oder was möchtest du noch ein Stück weiter erkunden?",
      cardDrawnCaption: "Die gezogene Karte ist: {name}",
      cardDrawnCaptionPlural: "Die gezogenen Karten sind: {name}",
      chatAnalyzingWithCards:
        "Wir beginnen, die Situation mit Hilfe der Karten zu betrachten",
    },
    home: {
      acceder: "Anmelden",
      heroTitle: "Starte deine Erfahrung",
      heroLead: "Melde dich an und nutze Norya sofort",
      ctaPrimary: "Legung beginnen",
      ctaHint: "Entdecke, was sich heute für dich zeigen will.",
      modalTitle: "Anmelden",
      modalClose: "Schließen",
      modalLead: "Wähle, wie du weitermachen möchtest",
      continueGoogle: "Mit Google fortfahren",
      continueFacebook: "Mit Facebook fortfahren",
      continueEmail: "Mit E-Mail fortfahren",
      emailLabel: "E-Mail",
      emailPlaceholder: "du@email.com",
      magicLink: "Magic Link senden",
    },
  },
  fr: {
    chat: {
      introWelcome: `Quelque chose t’a amené ici…

Être dans cet espace, ne serait-ce qu’un instant, est déjà un geste : souvent, ça veut dire que quelque chose en toi demande à être entendue ou accompagnée.

Pour mieux te connaître et être vraiment avec toi dans cette conversation, j’aimerais savoir comment t’appeler.`,
      namePlaceholder: "Ton prénom ou ton nom",
      nameContinue: "Continuer",
      nameContinueLoading: "…",
      softLoginGoogle: "Continuer avec Google",
      softLoginFacebook: "Continuer avec Facebook",
      softLoginEmail: "Continuer avec l’e-mail",
      errorGeneric:
        "Pour l’instant je ne peux pas terminer la lecture. Respire un instant et réessaie.",
      paywallInline: `J’ai le sentiment qu’on arrive à un moment important de ta lecture…

ce qui émerge n’est pas encore complet,
quelque chose se forme mais ne s’est pas encore montré entièrement.

Si tu veux, on peut aller plus profondément ensemble.`,
      avatarFallback: "Utilisateur",
      firstNameAck: `Merci, {name}.
Maintenant qu’on est dans ce chat ensemble, on peut se tourner vers ce qui te habite vraiment—amour, travail, personnes, vie.`,
      cardIntroPrefix: `Maintenant les cartes entrent en jeu : ce n’est plus seulement une conversation—c’est le moment où quelque chose se montre.

`,
      inputPlaceholder: "Sur quoi cherches-tu de la clarté ?",
      send: "Envoyer",
      readingNamePlaceholder: "Écris ton nom…",
      readingNameConfirmPlaceholder: "Confirme ou écris ton nom…",
      loginModalLead: "Connecte-toi pour poursuivre ta lecture ✨",
      chatContinueInvite:
        "Qu’est-ce qui résonne le plus pour toi—ou qu’aimerais-tu explorer un peu plus ?",
      cardDrawnCaption: "La carte tirée est : {name}",
      cardDrawnCaptionPlural: "Les cartes tirées sont : {name}",
      chatAnalyzingWithCards:
        "Nous commençons à analyser la situation avec l’aide des cartes",
    },
    home: {
      acceder: "Se connecter",
      heroTitle: "Commence ton expérience",
      heroLead: "Connecte-toi et commence à utiliser Norya tout de suite",
      ctaPrimary: "Commencer ta lecture",
      ctaHint: "Découvre ce qui cherche à se révéler pour toi aujourd’hui.",
      modalTitle: "Connexion",
      modalClose: "Fermer",
      modalLead: "Choisis comment continuer",
      continueGoogle: "Continuer avec Google",
      continueFacebook: "Continuer avec Facebook",
      continueEmail: "Continuer avec l’e-mail",
      emailLabel: "E-mail",
      emailPlaceholder: "toi@email.com",
      magicLink: "Envoyer le lien magique",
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
  pt: [
    `Esta leitura já está a revelar algo importante…
Se quiseres guardar o que estás a ver
e voltar quando quiseres,
podes iniciar sessão agora ✨`,
    `O que estás a começar a ver é só uma parte…
Para ir mais fundo, precisas de desbloquear a leitura.`,
    `Ok…

isto já está a ficar a sério.

Se quiseres continuar e não perder o que estamos a ver,
podes iniciar sessão agora ✨`,
    `Ok…

há algo aqui que merece ser olhado com atenção.

Se quiseres continuar, precisas de desbloquear o acesso.`,
    `Estamos a entrar numa parte mais profunda…

Para seguir em frente, precisas de iniciar sessão.
Assim não se perde nada do que já está a emergir.`,
  ],
  de: [
    `Diese Legung zeigt schon etwas Wichtiges…
Wenn du speichern willst, was du siehst
und jederzeit zurückkommen möchtest,
kannst du dich jetzt anmelden ✨`,
    `Was du gerade siehst, ist nur ein Teil…
Um tiefer zu gehen, musst du die Legung freischalten.`,
    `Okay…

hier wird es ernster.

Wenn du weitermachen und nicht verlieren willst, was wir sehen,
kannst du dich jetzt anmelden ✨`,
    `Okay…

hier ist etwas, das sich richtig anzuschauen lohnt.

Wenn du weitermachen willst, musst du den Zugang freischalten.`,
    `Wir gehen in einen tieferen Teil…

Um weiterzugehen, musst du dich anmelden.
So geht nichts von dem verloren, was schon sichtbar wird.`,
  ],
  fr: [
    `Cette lecture révèle déjà quelque chose d’important…
Si tu veux sauvegarder ce que tu vois
et y revenir quand tu veux,
tu peux te connecter maintenant ✨`,
    `Ce que tu commences à voir n’est qu’une partie…
Pour aller plus profondément, il faut débloquer la lecture.`,
    `D’accord…

ça commence à devenir sérieux.

Si tu veux continuer sans perdre ce qu’on voit,
tu peux te connecter maintenant ✨`,
    `D’accord…

il y a ici quelque chose qui mérite d’être regardé vraiment.

Si tu veux continuer, il faut débloquer l’accès.`,
    `On entre dans une partie plus profonde…

Pour continuer, il faut te connecter.
Comme ça rien de ce qui émerge déjà ne se perd.`,
  ],
};

export function pickSoftLoginCopy(locale: AppLocale): string {
  const pool = SOFT_LOGIN_POOL[locale] ?? SOFT_LOGIN_POOL[FALLBACK_LOCALE];
  return pool[Math.floor(Math.random() * pool.length)]!;
}

/** Fallback post-name (5 varianti; `{name}` = primo nome). Nessun contrasto nome/motivo nel testo. */
const POST_NAME_FALLBACK: Record<AppLocale, string[]> = {
  en: [
    `Thanks, {name}.

Now that we're in this space together, we can go toward what's really alive for you—love, work, a person, a choice, something you can't quite name yet.

Where do you want to start, even in fragments?`,
    `Okay, {name}, let's take this step by step.

What weighs on you might be a relationship, a transition, a fear, or a hope. You don't have to explain it perfectly—just the thread matters.

What's taking up the most space in your head right now?`,
    `I'm with you, {name}.

Sometimes it's a person, sometimes it's a chapter of life or something shifting at work. All of it belongs here.

What's unsettling you or calling for your attention most right now?`,
    `{name}, something clearly brought you here.

It might be a situation, a choice, or uncertainty that's taking space.

What's the first thing that comes to mind?`,
    `Thanks, {name}.

Something is already there, even if you're not looking straight at it yet.
There's no rush.

We'll go into this little by little.`,
  ],
  it: [
    `Grazie, {name}.

Adesso che siamo in questa chat insieme, possiamo andare verso ciò che ti sta davvero addosso: relazioni, famiglia, soldi o sicurezza, lavoro o studi, una scelta, una transizione, qualcosa che ancora non trovi le parole per dire.

Da che parte vuoi iniziare, anche solo a sensazione?`,
    `Ok, {name}, andiamo con calma.

Quello che porti può essere una storia con qualcuno, un passaggio, una paura o un desiderio. Non serve che lo spieghi perfetto: basta il filo.

Cosa ti occupa di più adesso?`,
    `Ti seguo, {name}.

A volte è un rapporto o la famiglia, a volte soldi o il lavoro, a volte un passaggio che non ti molla. Tutto può stare qui.

Cosa ti mette più inquietudine o ti chiama l’attenzione ora?`,
    `{name}, c’è qualcosa che ti ha portato fin qui.

Può essere un evento, una scelta o un’incertezza che ti occupa.

Dimmi cosa ti viene in mente per primo.`,
    `Grazie, {name}.

C’è già qualcosa lì, anche se non la stai guardando dritto in faccia.
Non c’è fretta.

Entriamo in questo passo dopo passo.`,
  ],
  es: [
    `Gracias, {name}.

Ahora que estamos aquí juntos, podemos ir a lo que te mueve por dentro: el amor, el trabajo, una persona, una decisión, algo que aún no nombras del todo.

¿Por dónde quieres empezar, aunque sea a medias?`,
    `Vale, {name}, vamos con calma.

Lo que te pesa puede ser una historia con alguien, un cambio, un miedo o un deseo. No hace falta que lo expliques perfecto.

¿Qué es lo que más te está girando ahora?`,
    `Te sigo, {name}.

A veces es una relación, a veces es el trabajo o un momento de la vida que se te cruza. Todo cuenta.

Cuéntame qué es lo que más te inquieta o te llama la atención.`,
    `{name}, hay algo que te ha traído hasta aquí.

Puede ser una situación, una elección o una incertidumbre.

Dime qué es lo primero que te viene a la mente.`,
    `Gracias, {name}.

Hay algo que ya está ahí, aunque todavía no lo estés mirando del todo de frente.
No hace falta correr.

Vamos a entrar en esto poco a poco.`,
  ],
  pt: [
    `Obrigado, {name}.

Agora que estamos neste espaço juntos, podemos ir para o que está mesmo vivo em ti—amor, trabalho, uma pessoa, uma escolha, algo que ainda não consegues nomear.

Por onde queres começar, mesmo em fragmentos?`,
    `Ok, {name}, vamos com calma.

O que te pesa pode ser uma relação, uma transição, um medo ou uma esperança. Não precisas de explicar perfeitamente—basta o fio.

O que ocupa mais espaço na tua cabeça agora?`,
    `Estou contigo, {name}.

Às vezes é uma pessoa, às vezes um capítulo da vida ou algo no trabalho que se mexe. Tudo isso pode estar aqui.

O que te inquieta ou chama mais a atenção neste momento?`,
    `{name}, algo claramente te trouxe aqui.

Pode ser uma situação, uma escolha ou uma incerteza que ocupa espaço.

Qual é a primeira coisa que te vem à cabeça?`,
    `Obrigado, {name}.

Já há algo aí, mesmo que ainda não estejas a olhar direito para isso.
Não há pressa.

Vamos entrar nisto pouco a pouco.`,
  ],
  de: [
    `Danke, {name}.

Jetzt, wo wir hier zusammen sind, können wir uns dem zuwenden, was bei dir wirklich lebendig ist—Liebe, Arbeit, eine Person, eine Entscheidung, etwas, das du noch nicht benennen kannst.

Wo möchtest du anfangen, auch nur in Bruchstücken?`,
    `Okay, {name}, Schritt für Schritt.

Was dich belastet, kann eine Beziehung, ein Übergang, eine Angst oder eine Hoffnung sein. Du musst es nicht perfekt erklären—der Faden reicht.

Was nimmt dir gerade am meisten den Kopf ein?`,
    `Ich bin bei dir, {name}.

Manchmal ist es eine Person, manchmal ein Lebensabschnitt oder etwas am Arbeiten, das sich bewegt. Das gehört alles hierher.

Was beunruhigt dich gerade am meisten oder ruft deine Aufmerksamkeit?`,
    `{name}, etwas hat dich klar hierher gebracht.

Es kann eine Situation, eine Entscheidung oder eine Unsicherheit sein.

Was ist das Erste, das dir in den Sinn kommt?`,
    `Danke, {name}.

Da ist schon etwas, auch wenn du es noch nicht direkt anschaust.
Keine Eile.

Wir gehen das in Ruhe Stück für Stück an.`,
  ],
  fr: [
    `Merci, {name}.

Maintenant qu’on est dans cet espace ensemble, on peut aller vers ce qui est vraiment vivant pour toi—amour, travail, une personne, un choix, quelque chose que tu n’arrives pas encore à nommer.

Par où veux-tu commencer, même en fragments ?`,
    `D’accord, {name}, on y va doucement.

Ce qui te pèse peut être une relation, une transition, une peur ou un désir. Tu n’as pas besoin de tout expliquer parfaitement—il suffit du fil.

Qu’est-ce qui occupe le plus ta tête en ce moment ?`,
    `Je suis avec toi, {name}.

Parfois c’est une personne, parfois un chapitre de vie ou quelque chose au travail qui bouge. Tout ça a sa place ici.

Qu’est-ce qui te trouble le plus ou appelle ton attention en ce moment ?`,
    `{name}, quelque chose t’a clairement amené ici.

Ça peut être une situation, un choix ou une incertitude.

Quelle est la première chose qui te vient à l’esprit ?`,
    `Merci, {name}.

Il y a déjà quelque chose, même si tu ne le regardes pas encore bien en face.
Pas de précipitation.

On va entrer dans ça petit à petit.`,
  ],
};

/**
 * Messaggio dopo login / nome: invito alla prima domanda di chiarezza (tono caldo, CTA lettura).
 * IT: prima variante = copy di riferimento approvata.
 */
export const READING_RETURN_MESSAGES: Record<AppLocale, readonly string[]> = {
  it: [
    `Capisco che ti senti appesantito riguardo al lavoro. È normale attraversare momenti di difficoltà e incertezze. Vorrei che tu sappia che non sei solo in questo e che è importante affrontare questi sentimenti.

Se desideri, possiamo fare una lettura di tarocchi per cercare di comprendere meglio la situazione e trovare un modo per alleviare il peso che senti. Vuoi procedere con una lettura?`,
    `Capisco che qualcosa ti sta pesando in questo periodo. È normale attraversare momenti di difficoltà e incertezze. Vorrei che tu sappia che non sei solo in questo e che è importante dare spazio a questi sentimenti.

Se desideri, possiamo fare una lettura di tarocchi per cercare di comprendere meglio la situazione e trovare un modo per alleviare il peso che senti. Vuoi procedere con una lettura?`,
    `Sento che c’è qualcosa che ti sta attraversando. È normale avere momenti di difficoltà e incertezza. Vorrei che tu sappia che non sei solo in questo e che conta anche solo nominare ciò che senti.

Se desideri, possiamo fare una lettura di tarocchi per guardare la situazione con più chiarezza e alleggerire un po’ il peso. Vuoi procedere con una lettura?`,
  ],
  en: [
    `I hear that something feels heavy for you right now—maybe around work, maybe around something else. It’s normal to go through stretches of difficulty and uncertainty. I want you to know you’re not alone in this, and that it matters to make space for these feelings.

If you’d like, we can do a tarot reading to understand your situation a little better and find a way to ease the weight you’re carrying. Would you like to go ahead with a reading?`,
    `I hear that something feels heavy for you in this season of life. It’s normal to go through stretches of difficulty and uncertainty. I want you to know you’re not alone in this, and that it matters to make space for these feelings.

If you’d like, we can do a tarot reading to understand what you’re living a little better and find a way to ease the weight you’re carrying. Would you like to go ahead with a reading?`,
    `Something in you is asking to be heard. It’s normal to feel difficulty and uncertainty when life gets dense. You’re not alone in this, and naming what you feel already matters.

If you’d like, we can do a tarot reading to see your situation with more clarity and lighten the load a little. Would you like to go ahead with a reading?`,
  ],
  es: [
    `Entiendo que algo te pesa ahora—tal vez el trabajo, tal vez otra cosa. Es normal atravesar momentos de dificultad e incertumbre. Quiero que sepas que no estás solo en esto y que importa dar espacio a estos sentimientos.

Si quieres, podemos hacer una lectura de tarot para comprender mejor la situación y encontrar una forma de aliviar el peso que sientes. ¿Quieres seguir con una lectura?`,
    `Siento que algo te está atravesando ahora. Es normal vivir momentos de dificultad e incertidumbre. Quiero que sepas que no estás solo en esto y que importa dar espacio a lo que sientes.

Si quieres, podemos hacer una lectura de tarot para mirar tu situación con más claridad y aliviar un poco la carga. ¿Quieres seguir con una lectura?`,
    `Hay algo en ti que pide ser escuchado. Es normal sentir dificultad e incertidumbre cuando la vida se aprieta. No estás solo en esto, y nombrar lo que sientes ya importa.

Si quieres, podemos hacer una lectura de tarot para ver con más claridad y aligerar un poco el peso. ¿Quieres seguir con una lectura?`,
  ],
  pt: [
    `Sinto que algo te pesa agora—talvez o trabalho, talvez outra coisa. É normal atravessar períodos de dificuldade e incerteza. Quero que saibas que não estás sozinho nisto e que importa dar espaço a estes sentimentos.

Se quiseres, podemos fazer uma leitura de tarot para perceber melhor a situação e encontrar uma forma de aliviar o peso que sentes. Queres avançar com uma leitura?`,
    `Sinto que algo te pesa nesta fase da vida. É normal atravessar períodos de dificuldade e incerteza. Quero que saibas que não estás sozinho nisto e que importa dar espaço a estes sentimentos.

Se quiseres, podemos fazer uma leitura de tarot para perceber melhor o que estás a viver e aliviar um pouco o peso. Queres avançar com uma leitura?`,
    `Algo em ti pede para ser ouvido. É normal sentir dificuldade e incerteza quando a vida fica densa. Não estás sozinho nisto, e nomear o que sentes já importa.

Se quiseres, podemos fazer uma leitura de tarot para ver a situação com mais clareza e aliviar um pouco a carga. Queres avançar com uma leitura?`,
  ],
  de: [
    `Ich spüre, dass dir gerade etwas schwer auf der Seele liegt—vielleicht die Arbeit, vielleicht etwas anderes. Es ist normal, Phasen von Schwierigkeit und Unsicherheit zu durchleben. Ich will, dass du weißt: du bist damit nicht allein, und es zählt, Raum für diese Gefühle zu geben.

Wenn du magst, können wir eine Tarot-Legung machen, um dir die Situation besser zu verstehen und einen Weg zu finden, die Last zu erleichtern. Möchtest du mit einer Legung weitermachen?`,
    `Ich spüre, dass dir in dieser Lebensphase etwas schwer auf der Seele liegt. Es ist normal, Phasen von Schwierigkeit und Unsicherheit zu durchleben. Du bist damit nicht allein, und es zählt, Raum für diese Gefühle zu geben.

Wenn du magst, können wir eine Tarot-Legung machen, um das, was du erlebst, besser zu verstehen und die Last zu erleichtern. Möchtest du mit einer Legung weitermachen?`,
    `Etwas in dir will gehört werden. Es ist normal, Schwierigkeit und Unsicherheit zu spüren, wenn das Leben dich dichter macht. Du bist nicht allein, und es zählt schon, zu benennen, was du fühlst.

Wenn du magst, können wir eine Tarot-Legung machen, um mit mehr Klarheit zu sehen und die Last ein wenig zu erleichtern. Möchtest du mit einer Legung weitermachen?`,
  ],
  fr: [
    `J’entends que quelque chose te pèse en ce moment—peut-être le travail, peut-être autre chose. C’est normal de traverser des passages difficiles et incertains. Je veux que tu saches que tu n’es pas seul avec ça, et qu’il compte de faire de la place pour ces sentiments.

Si tu veux, on peut faire une lecture de tarot pour mieux comprendre la situation et trouver un moyen d’alléger le poids que tu portes. Tu veux qu’on continue avec une lecture ?`,
    `J’entends que quelque chose te pèse dans cette saison de vie. C’est normal de traverser des passages difficiles et incertains. Je veux que tu saches que tu n’es pas seul avec ça, et qu’il compte de faire de la place pour ces sentiments.

Si tu veux, on peut faire une lecture de tarot pour mieux comprendre ce que tu vis et alléger le poids que tu portes. Tu veux qu’on continue avec une lecture ?`,
    `Quelque chose en toi demande à être entendu. C’est normal de sentir la difficulté et l’incertitude quand la vie se resserre. Tu n’es pas seul avec ça, et nommer ce que tu ressens compte déjà.

Si tu veux, on peut faire une lecture de tarot pour voir la situation avec plus de clarté et alléger un peu la charge. Tu veux qu’on continue avec une lecture ?`,
  ],
};

export function readStoredLocaleSync(): AppLocale {
  if (typeof window === "undefined") return FALLBACK_LOCALE;
  try {
    const s = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (s) return normalizeLocale(s);
  } catch {
    /* private mode */
  }
  return FALLBACK_LOCALE;
}

export function pickReadingReturnWelcome(locale: AppLocale): string {
  const pool =
    READING_RETURN_MESSAGES[locale] ?? READING_RETURN_MESSAGES[FALLBACK_LOCALE];
  return pool[Math.floor(Math.random() * pool.length)]!;
}

export function pickPostNameFallback(locale: AppLocale, firstName?: string): string {
  const pool =
    POST_NAME_FALLBACK[locale] ?? POST_NAME_FALLBACK[FALLBACK_LOCALE];
  const picked = pool[Math.floor(Math.random() * pool.length)]!;
  const name = (firstName ?? "").trim() || "…";
  return picked.replace(/\{name\}/g, name);
}

/** `firstNameAck` con segnaposto `{name}` sostituito. */
export function formatChatFirstNameAck(locale: AppLocale, firstName: string): string {
  const name = firstName.trim();
  const raw = (dictionaries[locale] ?? dictionaries[FALLBACK_LOCALE]).chat
    .firstNameAck;
  return raw.replace(/\{name\}/g, name);
}

/** Didascalia sopra l’immagine della carta nel chat (`{name}` = elenco separato da virgole se più carte). */
export function formatCardDrawnCaption(
  locale: AppLocale,
  displayNames: string[],
): string {
  const names = displayNames.map((n) => n.trim()).filter(Boolean);
  if (names.length === 0) return "";
  const joined = names.join(", ");
  const d = dictionaries[locale] ?? dictionaries[FALLBACK_LOCALE];
  const raw =
    names.length === 1 ? d.chat.cardDrawnCaption : d.chat.cardDrawnCaptionPlural;
  return raw.replace(/\{name\}/g, joined);
}

export function tChat<K extends keyof Dict["chat"]>(
  locale: AppLocale,
  key: K,
): string {
  const d = dictionaries[locale] ?? dictionaries[FALLBACK_LOCALE];
  return d.chat[key];
}

/**
 * Se la risposta non chiude già con una domanda, aggiunge un invito breve a continuare
 * (solo quando `shouldOffer` è true, es. interpretazione con carta).
 */
export function appendChatContinuationIfMissing(
  reply: string,
  locale: AppLocale,
  shouldOffer: boolean,
): string {
  if (!shouldOffer) return reply;
  const t = reply.trimEnd();
  if (!t) return reply;
  const lines = t.split("\n");
  let lastNonEmpty = "";
  for (let i = lines.length - 1; i >= 0; i--) {
    const s = lines[i]!.trim();
    if (s.length > 0) {
      lastNonEmpty = s;
      break;
    }
  }
  if (/[?¿]\s*$/.test(lastNonEmpty)) return reply;
  return `${t}\n\n${tChat(locale, "chatContinueInvite")}`;
}

export function tHome(locale: AppLocale, key: keyof Dict["home"]): string {
  const d = dictionaries[locale] ?? dictionaries[FALLBACK_LOCALE];
  return d.home[key];
}
