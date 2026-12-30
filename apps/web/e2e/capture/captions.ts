/**
 * The script of the demo video, in order of appearance. Each text is narrated (narrate.py), shown as
 * a subtitle and written to the `.srt`. `speech` replaces the text only for the voice, where the
 * written form would be read badly.
 */
type Caption = { text: string; speech?: string };

export const captions = {
  intro: {
    text: "¡Hola! Esto es TalkyTown, una aventura para aprender inglés conversando.",
    speech: "¡Hola! Esto es Toki Táun, una aventura para aprender inglés conversando.",
  },
  signIn: { text: "Primero, una persona adulta entra con la cuenta de prueba." },
  alias: { text: "Creamos un perfil con un alias inventado, sin pedir el nombre real." },
  age: { text: "Elegimos ocho años, y las misiones se adaptan a su edad." },
  home: { text: "Cada explorador tiene su propio rincón, con una misión recomendada." },
  mission: {
    text: "Empezamos Animal Adventure, con Luna como guía del zoo.",
    speech: "Empezamos Ánimal Advéncher, con Luna como guía del zoo.",
  },
  firstTurn: { text: "Se practica escribiendo en inglés. Luna nos pide un animal." },
  mistake: { text: "Ahora escribimos una frase con un error a propósito." },
  correction: { text: "La corrección es amable: propone la frase correcta y explica por qué." },
  voice: { text: "Además, Luna puede leer sus respuestas en voz alta. ¡Escucha!" },
  safetyType: { text: "¿Y si alguien escribe un dato personal, como un teléfono?" },
  safetyBlocked: { text: "El mensaje se bloquea: ni se guarda, ni da puntos." },
  safetyRedirect: { text: "Y Luna propone, con cariño, volver a un tema divertido y seguro." },
  resume: { text: "Seguimos la conversación con otro animal." },
  complete: { text: "¡Misión completada!" },
  summary: { text: "El resumen muestra los puntos de experiencia ganados." },
  objectives: { text: "Los tres objetivos de la misión están cumplidos." },
  newBadges: { text: "¡Y hay insignias nuevas!" },
  words: { text: "También quedan guardadas las palabras practicadas." },
  rewards: { text: "En sus recompensas, el niño ve su nivel y su racha." },
  collection: { text: "Y la colección de insignias que va completando." },
  adult: { text: "Las personas adultas tienen su propia zona, con el progreso de cada perfil." },
  sofia: {
    text: "Abrimos el de Sofia, que ya tiene actividad de ejemplo.",
    speech: "Abrimos el de Sofía, que ya tiene actividad de ejemplo.",
  },
  weekly: { text: "Cada semana se ven los días de práctica, los puntos y las palabras nuevas." },
  errors: { text: "Los errores más frecuentes indican qué conviene repasar." },
  fragments: { text: "Y siempre son fragmentos, nunca las frases completas." },
  providers: {
    text: "Aquí se elige el proveedor de inteligencia artificial. La demo usa uno simulado.",
  },
  keys: { text: "Las claves se configuran en el servidor y nunca llegan al navegador." },
  signOut: { text: "Y al terminar, cerramos la sesión." },
  closing: {
    text: "TalkyTown: pequeñas palabras, grandes aventuras. ¡Gracias por acompañarnos!",
    speech: "Toki Táun: pequeñas palabras, grandes aventuras. ¡Gracias por acompañarnos!",
  },
} as const satisfies Record<string, Caption>;

export type CaptionKey = keyof typeof captions;

/** Full-screen card shown under the last subtitle, with the credit that the music licence asks for. */
export const closingCard = {
  title: "TalkyTown",
  subtitle: "Proyecto de fin de máster",
  credits: [
    "Música: «Daily Beetle», de Kevin MacLeod (incompetech.com)",
    "Licencia Creative Commons Atribución 4.0 · creativecommons.org/licenses/by/4.0",
    "Narración: voz sintética de Microsoft (es-ES-XimenaNeural)",
  ],
};
