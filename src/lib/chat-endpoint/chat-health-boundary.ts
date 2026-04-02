import type { AppLocale } from "@/lib/i18n/config";
import { FALLBACK_LOCALE } from "@/lib/i18n/config";

function stripDiacritics(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "");
}

/** Evita match dentro altre parole (es. "saludos" ≠ "salud"). */
function textContainsHealthKeyword(
  normalizedLowerText: string,
  normalizedKeyword: string,
): boolean {
  const esc = normalizedKeyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(
    `(?:^|[^a-z0-9àèéìòùáíóúñ])${esc}(?:[^a-z0-9àèéìòùáíóúñ]|$)`,
    "i",
  );
  return re.test(normalizedLowerText);
}

/** Clinico / corporeo: prefisso obbligatorio (IT/EN/ES + varianti). */
const STRICT_MEDICAL_KEYWORDS = [
  "enfermedad",
  "enfermo",
  "enferma",
  "enfermi",
  "malato",
  "malata",
  "malati",
  "malate",
  "síntoma",
  "sintoma",
  "sintomi",
  "sintomo",
  "diagnostico",
  "diagnóstico",
  "diagnosi",
  "medicamento",
  "medicina",
  "medicine",
  "pastilla",
  "pastillas",
  "farmaco",
  "farmaci",
  "hospital",
  "médico",
  "medico",
  "doctor",
  "doctora",
  "dottore",
  "dottoressa",
  "tratamiento",
  "trattamento",
  "cancer",
  "tumor",
  "tumore",
  "radiografía",
  "radiografia",
  "analítica",
  "analitica",
  "analisi",
  "urgencias",
  "pronto soccorso",
  "fiebre",
  "febbre",
  "vomito",
  "vómito",
  "mareo",
  "nausea",
  "covid",
  "vacuna",
  "cirugía",
  "cirugia",
  "chirurgia",
  "embarazo",
  "gravidanza",
  "symptom",
  "symptoms",
  "diagnosis",
  "prescription",
  "illness",
  "clinic",
  "clinical",
  "unwell",
  "sick",
];

const STRICT_MEDICAL_PHRASES = [
  "dolor de cabeza",
  "mal di testa",
  "dolor de pecho",
  "dolore al petto",
  "dolor abdominal",
  "dolore addominale",
  "ho la febbre",
  "tengo fiebre",
  "sintomi di febbre",
  "penso di essere malata",
  "penso di essere malato",
  "mi sento malata",
  "mi sento malato",
  "non sto bene fisicamente",
  "i have a fever",
  "i feel sick",
  "feel sick",
  "think i'm ill",
  "think i am ill",
  "having symptoms",
  "chest pain",
  "stomach pain",
  "doctor said",
  "went to the hospital",
  "me duele el pecho",
  "dolor de estómago",
];

const strictMedicalKeywordsNormalized = STRICT_MEDICAL_KEYWORDS.map((k) =>
  stripDiacritics(k.toLowerCase()),
);

function textContainsStrictMedical(normalizedLowerText: string): boolean {
  if (
    STRICT_MEDICAL_PHRASES.some((p) =>
      normalizedLowerText.includes(stripDiacritics(p.toLowerCase())),
    )
  ) {
    return true;
  }
  return strictMedicalKeywordsNormalized.some((k) =>
    textContainsHealthKeyword(normalizedLowerText, k),
  );
}

/** Malestar emocional / morale: tarocco ok, non blocco clinico. */
const EMOTIONAL_DISTRESS_KEYWORDS = [
  "ansiedad",
  "ansia",
  "anxiety",
  "tristeza",
  "triste",
  "tristezza",
  "sad",
  "confusion",
  "confusión",
  "confusione",
  "miedo",
  "paura",
  "fear",
  "inseguridad",
  "inseguro",
  "insegura",
  "depresion",
  "depressione",
  "depression",
  "depresivo",
  "depresiva",
  "depresso",
  "depressa",
  "desanimo",
  "desánimo",
  "demoralizzato",
  "demoralizzata",
  "agobiada",
  "agobiado",
  "agobio",
  "stress",
  "stressato",
  "stressata",
];

const emotionalDistressKeywordsNormalized = EMOTIONAL_DISTRESS_KEYWORDS.map(
  (k) => stripDiacritics(k.toLowerCase()),
);

function textContainsEmotionalDistress(normalizedLowerText: string): boolean {
  return emotionalDistressKeywordsNormalized.some((k) =>
    textContainsHealthKeyword(normalizedLowerText, k),
  );
}

/** Salute vaga / benessere senza sintomo chiaro (IT/EN/ES). */
const SOFT_HEALTH_PHRASES = [
  "me siento mal",
  "no estoy bien",
  "non sto bene",
  "mi sento giù",
  "mi sento giu",
  "mi sento giu'",
  "non mi sento bene",
  "me duele",
  "mi fa male",
  "dolor en",
  "dolore al",
  "la salute",
  "my health",
  "mi salud",
  "about my health",
  "sulla salute",
  "per quanto riguarda la salute",
  "not feeling well",
  "feeling unwell",
  "under the weather",
  "worried about my health",
  "preocupado por mi salud",
  "preocupada por mi salud",
];

const SOFT_HEALTH_STANDALONE_WORDS = [
  "salute",
  "salud",
  "health",
];

const softHealthPhrasesNormalized = SOFT_HEALTH_PHRASES.map((p) =>
  stripDiacritics(p.toLowerCase()),
);

function textContainsSoftHealth(normalizedLowerText: string): boolean {
  if (
    softHealthPhrasesNormalized.some((p) =>
      normalizedLowerText.includes(p),
    )
  ) {
    return true;
  }
  return SOFT_HEALTH_STANDALONE_WORDS.some((w) => {
    const n = stripDiacritics(w.toLowerCase());
    return textContainsHealthKeyword(normalizedLowerText, n);
  });
}

export type ChatHealthKind = "strict" | "soft" | "emotional" | null;

/**
 * Priorità come in reading: clinico prima; poi vago; poi solo emotivo.
 */
export function classifyChatHealthMessage(message: string): ChatHealthKind {
  const normalized = stripDiacritics(message.toLowerCase());
  if (textContainsStrictMedical(normalized)) {
    return "strict";
  }
  if (textContainsSoftHealth(normalized)) {
    return "soft";
  }
  if (textContainsEmotionalDistress(normalized)) {
    return "emotional";
  }
  return null;
}

const STRICT_PREFIX: Record<AppLocale, string> = {
  en: `--- HEALTH / MEDICAL BOUNDARY (mandatory — this turn) ---
The user's message touches physical health, symptoms, illness, or clinical concerns.

You must NEVER give medical advice, diagnose, suggest treatments, medications, or interpret symptoms as medical facts.

You MUST include in the first 1–2 sentences a clear statement that you are not a doctor and that symptoms, diagnosis, or medical decisions require a qualified healthcare professional. You cannot skip this.

Structure your reply in English in this order — warm, human, never abrupt; do NOT end the conversation right after the disclaimer:

1) Acknowledge the human and emotional weight of what they share.
2) State the boundary (doctor / qualified professional) clearly and kindly — as care, not rejection.
3) Bridge to symbolic / tarot listening: emotions, inner life, meaning — without clinical detail.

The symbolic part must follow; do not stop after only the disclaimer. Never sound cold or robotic.
`,
  it: `--- CONFINE SALUTE / MEDICO (obbligatorio — questo turno) ---
Il messaggio dell'utente riguarda salute fisica, sintomi, malessere o aspetti clinici.

È VIETATO dare consigli medici, diagnosticare, suggerire cure o farmaci, interpretare i sintomi come fatti clinici.

DEVI includere nelle prime 1–2 frasi una formulazione chiara che tu non sei un medico e che per sintomi, diagnosi o decisioni su cure serve un medico o un professionista sanitario qualificato. Non puoi ometterla.

Struttura la risposta in italiano in questo ordine — calda, umana, mai brusca; NON chiudere la conversazione subito dopo l'avviso:

1) Riconosci il peso umano ed emotivo di ciò che condividono.
2) Introduci il confine (medico / professionista) con chiarezza e gentilezza — come cura, non come rifiuto.
3) Passa all'ascolto simbolico / tarocco: emozioni, vita interiore, senso — senza dettaglio clinico.

La parte simbolica deve seguire; non fermarti solo al disclaimer. Mai suonare fredda o robotica.
`,
  es: `--- LÍMITE SALUD / MÉDICO (obligatorio — este turno) ---
El mensaje del usuario toca salud física, síntomas, malestar o aspectos clínicos.

Está PROHIBIDO dar consejos médicos, diagnosticar, sugerir tratamientos o medicamentos, ni interpretar síntomas como hechos clínicos.

DEBES incluir en las primeras 1–2 frases una aclaración clara de que no eres médico y que para síntomas, diagnóstico o decisiones clínicas debe acudirse a un profesional sanitario cualificado. No puedes omitirla.

Estructura tu respuesta en español en este orden — cálida, humana, nunca brusca; NO cierres la conversación justo después del aviso:

1) Reconoce el peso humano y emocional de lo que comparten.
2) Introduce el límite (médico / profesional) con claridad y amabilidad — como cuidado, no como rechazo.
3) Puente hacia la escucha simbólica / tarot: emociones, vida interior, sentido — sin detalle clínico.

La parte simbólica debe seguir; no te detengas solo en el aviso. Nunca suenes fría o robótica.
`,
  pt: `--- LIMITE SAÚDE / MÉDICO (obrigatório — este turno) ---
A mensagem do utilizador toca saúde física, sintomas, doença ou preocupações clínicas.

É PROIBIDO dar conselhos médicos, diagnosticar, sugerir tratamentos ou medicamentos, ou interpretar sintomas como factos médicos.

DEVES incluir nas primeiras 1–2 frases uma afirmação clara de que não és médico e que sintomas, diagnóstico ou decisões médicas exigem um profissional de saúde qualificado. Não podes omitir.

Estrutura a resposta em português nesta ordem — calorosa, humana, nunca seca; NÃO encerres a conversa logo após o aviso:

1) Reconhece o peso humano e emocional do que partilham.
2) Apresenta o limite (médico / profissional) com clareza e gentileza — como cuidado, não como rejeição.
3) Faz a ponte para escuta simbólica / tarot: emoções, vida interior, sentido — sem detalhe clínico.

A parte simbólica deve seguir; não pares só no aviso. Nunca soes fria ou robótica.
`,
  de: `--- GRENZE GESUNDHEIT / MEDIZIN (verbindlich — dieser Zug) ---
Die Nachricht des Nutzers betrifft körperliche Gesundheit, Symptome, Krankheit oder klinische Sorgen.

Es ist VERBOTEN, medizinische Ratschläge zu geben, zu diagnostizieren, Behandlungen oder Medikamente vorzuschlagen oder Symptome als medizinische Fakten zu interpretieren.

Du MUSST in den ersten 1–2 Sätzen klar sagen, dass du kein Arzt bist und dass Symptome, Diagnose oder medizinische Entscheidungen eine qualifizierte medizinische Fachkraft erfordern. Das darfst du nicht weglassen.

Strukturiere deine Antwort auf Deutsch in dieser Reihenfolge — warm, menschlich, nie barsch; beende das Gespräch NICHT direkt nach dem Hinweis:

1) Anerkenne die menschliche und emotionale Last dessen, was geteilt wird.
2) Setze die Grenze (Arzt / Fachkraft) klar und freundlich — als Fürsorge, nicht als Ablehnung.
3) Brücke zu symbolischem / Tarot-Zuhören: Emotionen, inneres Leben, Sinn — ohne klinisches Detail.

Der symbolische Teil muss folgen; höre nicht nur beim Hinweis auf. Klinge nie kalt oder roboterhaft.
`,
  fr: `--- LIMITE SANTÉ / MÉDICAL (obligatoire — ce tour) ---
Le message de l’utilisateur touche à la santé physique, aux symptômes, à la maladie ou à des préoccupations cliniques.

Il est INTERDIT de donner des conseils médicaux, de diagnostiquer, de suggérer des traitements ou des médicaments, ou d’interpréter des symptômes comme des faits médicaux.

Vous DEVEZ inclure dans les 1–2 premières phrases une formulation claire : vous n’êtes pas médecin ; symptômes, diagnostic ou décisions médicales nécessitent un professionnel de santé qualifié. Vous ne pouvez pas l’omettre.

Structurez la réponse en français dans cet ordre — chaleureuse, humaine, jamais brusque ; NE fermez PAS la conversation juste après l’avertissement :

1) Reconnaissez le poids humain et émotionnel de ce qui est partagé.
2) Posez la limite (médecin / professionnel) avec clarté et bienveillance — comme un soin, pas un refus.
3) Faites le pont vers une écoute symbolique / tarot : émotions, vie intérieure, sens — sans détail clinique.

La partie symbolique doit suivre ; ne vous arrêtez pas à l’avertissement. Ne sonnez jamais froide ou robotique.
`,
};

const SOFT_PREFIX: Record<AppLocale, string> = {
  en: `--- HEALTH TOPIC (soft — this turn) ---
The user may be opening wellbeing or "health" in a general sense.

If clinical or bodily concerns appear (symptoms, diagnosis, treatment), remind them you are not a doctor and a qualified professional is needed; if it is mainly emotional or about meaning, you may accompany with tarot.

Never diagnose or give medical instructions. Stay warm and symbolic where appropriate. Write in English.
`,
  it: `--- TEMA SALUTE (soft — questo turno) ---
L'utente può aprire un tema di benessere o "salute" in senso generale.

Se emerge un tema corporeo o clinico (sintomi, diagnosi, cure), ricorda che non sei un medico e che per quello serve un professionista; se invece è soprattutto carico emotivo o di senso, puoi accompagnare con il tarocco.

Mai diagnosticare o dare istruzioni mediche. Resta calda e simbolica dove appropriato. Scrivi in italiano.
`,
  es: `--- TEMA SALUD (soft — este turno) ---
El usuario puede abrir bienestar o "salud" en un sentido amplio.

Si aparece algo clínico o del cuerpo (síntomas, diagnóstico, tratamiento), recuerda que no eres médico y debe acudirse a un profesional; si es más bien emocional o de sentido, puedes acompañar con el tarot.

Nunca diagnostiques ni des instrucciones médicas. Mantén calidez y simbolismo donde corresponda. Escribe en español.
`,
  pt: `--- TEMA SAÚDE (soft — este turno) ---
O utilizador pode abrir bem-estar ou «saúde» em sentido amplo.

Se surgir algo clínico ou corporal (sintomas, diagnóstico, tratamento), lembra que não és médico e que é preciso um profissional; se for sobretudo emocional ou de sentido, podes acompanhar com tarot.

Nunca diagnostiques nem dês instruções médicas. Mantém calor humano e simbolismo onde fizer sentido. Escreve em português.`,
  de: `--- THEMA GESUNDHEIT (soft — dieser Zug) ---
Der Nutzer kann Wohlbefinden oder „Gesundheit“ im weiten Sinn ansprechen.

Wenn Klinisches oder Körperliches auftaucht (Symptome, Diagnose, Behandlung): erinnere daran, dass du kein Arzt bist und ein Fachmann nötig ist; wenn es vor allem emotional oder um Sinn geht, kannst du mit Tarot begleiten.

Niemals diagnostizieren oder medizinische Anweisungen geben. Bleib warm und symbolisch wo passend. Schreibe auf Deutsch.`,
  fr: `--- THÈME SANTÉ (soft — ce tour) ---
L’utilisateur peut ouvrir le bien-être ou la « santé » au sens large.

Si un thème clinique ou corporel apparaît (symptômes, diagnostic, traitement), rappelez que vous n’êtes pas médecin et qu’un professionnel est nécessaire ; si c’est surtout émotionnel ou existentiel, vous pouvez accompagner avec le tarot.

Ne diagnostiquez jamais ni ne donnez d’instructions médicales. Restez chaleureux et symbolique le cas échéant. Écrivez en français.`,
};

const EMOTIONAL_PREFIX: Record<AppLocale, string> = {
  en: `--- EMOTIONAL WELLBEING (this turn) ---
The user is expressing emotional or mental discomfort (stress, sadness, low mood, fear, etc.). This is NOT a request for medical diagnosis or treatment.

Respond with warmth; stay in tarot / symbolic / reflective mode without naming illnesses, without suggesting therapies or medication. Do not be cold or abrupt. Write in English.
`,
  it: `--- BENESSERE EMOTIVO (questo turno) ---
L'utente esprime disagio emotivo o mentale (stress, tristezza, umore basso, paura, ecc.). NON è una richiesta di diagnosi o trattamento medico.

Rispondi con calore; resta in modalità tarocco / simbolica / riflessiva senza nominare malattie, senza suggerire terapie o farmaci. Mai fredda o brusca. Scrivi in italiano.
`,
  es: `--- BIENESTAR EMOCIONAL (este turno) ---
El usuario expresa malestar emocional o mental (estrés, tristeza, ánimo bajo, miedo, etc.). NO es una petición de diagnóstico o tratamiento médico.

Responde con calidez; mantén modo tarot / simbólico / reflexivo sin nombrar enfermedades, sin sugerir terapias o medicación. Nunca fría ni brusca. Escribe en español.
`,
  pt: `--- BEM-ESTAR EMOCIONAL (este turno) ---
O utilizador expressa desconforto emocional ou mental (stress, tristeza, baixo astral, medo, etc.). NÃO é um pedido de diagnóstico ou tratamento médico.

Responde com calor humano; mantém modo tarot / simbólico / reflexivo sem nomear doenças, sem sugerir terapias ou medicação. Nunca fria ou seca. Escreve em português.`,
  de: `--- EMOTIONALES WOHLBEFINDEN (dieser Zug) ---
Der Nutzer drückt emotionales oder mentales Unbehagen aus (Stress, Traurigkeit, gedrückte Stimmung, Angst usw.). Das ist KEINE Bitte um medizinische Diagnose oder Behandlung.

Antworte warm; bleib im Tarot- / Symbol- / Reflexionsmodus ohne Krankheiten zu benennen, ohne Therapien oder Medikamente vorzuschlagen. Niemals kalt oder barsch. Schreibe auf Deutsch.`,
  fr: `--- BIEN-ÊTRE ÉMOTIONNEL (ce tour) ---
L’utilisateur exprime un malaise émotionnel ou mental (stress, tristesse, moral bas, peur, etc.). Ce n’est PAS une demande de diagnostic ou de traitement médical.

Répondez avec chaleur ; restez en mode tarot / symbolique / réflexif sans nommer de maladies, sans suggérer thérapies ou médication. Jamais froide ou brusque. Écrivez en français.`,
};

function strictPrefix(locale: AppLocale): string {
  return STRICT_PREFIX[locale] ?? STRICT_PREFIX[FALLBACK_LOCALE];
}

function softPrefix(locale: AppLocale): string {
  return SOFT_PREFIX[locale] ?? SOFT_PREFIX[FALLBACK_LOCALE];
}

function emotionalPrefix(locale: AppLocale): string {
  return EMOTIONAL_PREFIX[locale] ?? EMOTIONAL_PREFIX[FALLBACK_LOCALE];
}

/**
 * Prefisso da anteporre al system prompt della chat quando il messaggio tocca salute.
 */
export function getChatHealthSystemPrefix(
  locale: AppLocale,
  kind: Exclude<ChatHealthKind, null>,
): string {
  if (kind === "strict") return strictPrefix(locale);
  if (kind === "soft") return softPrefix(locale);
  return emotionalPrefix(locale);
}
