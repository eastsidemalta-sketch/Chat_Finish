export type TarotCard = {
  id: string;
  displayName: string;
  imageSrc: string;
};

/** Los 22 Arcanos Mayores. `imageSrc` usa los nombres de archivo en inglés en /public/cards (La Luna → Moon.jpg, no luna.jpg). */
export const tarotCards: readonly TarotCard[] = [
  { id: "fool", displayName: "El Loco", imageSrc: "/cards/Fool.jpg" },
  { id: "magician", displayName: "El Mago", imageSrc: "/cards/Magician.jpg" },
  {
    id: "high_priestess",
    displayName: "La Sacerdotisa",
    imageSrc: "/cards/High_Priestess.jpg",
  },
  { id: "empress", displayName: "La Emperatriz", imageSrc: "/cards/Empress.jpg" },
  { id: "emperor", displayName: "El Emperador", imageSrc: "/cards/Emperor.jpg" },
  {
    id: "hierophant",
    displayName: "El Hierofante",
    imageSrc: "/cards/Hierophant.jpg",
  },
  { id: "lovers", displayName: "Los Enamorados", imageSrc: "/cards/Lovers.jpg" },
  { id: "chariot", displayName: "El Carro", imageSrc: "/cards/Chariot.jpg" },
  { id: "strength", displayName: "La Fuerza", imageSrc: "/cards/Strength.jpg" },
  { id: "hermit", displayName: "El Ermitaño", imageSrc: "/cards/Hermit.jpg" },
  {
    id: "wheel_of_fortune",
    displayName: "La Rueda de la Fortuna",
    imageSrc: "/cards/Wheel_of_Fortune.jpg",
  },
  { id: "justice", displayName: "La Justicia", imageSrc: "/cards/Justice.jpg" },
  {
    id: "hanged_man",
    displayName: "El Colgado",
    imageSrc: "/cards/Hanged_Man.jpg",
  },
  { id: "death", displayName: "La Muerte", imageSrc: "/cards/Death.jpg" },
  {
    id: "temperance",
    displayName: "La Templanza",
    imageSrc: "/cards/Temperance.jpg",
  },
  { id: "devil", displayName: "El Diablo", imageSrc: "/cards/Devil.jpg" },
  { id: "tower", displayName: "La Torre", imageSrc: "/cards/Tower.jpg" },
  { id: "star", displayName: "La Estrella", imageSrc: "/cards/Star.jpg" },
  { id: "moon", displayName: "La Luna", imageSrc: "/cards/Moon.jpg" },
  { id: "sun", displayName: "El Sol", imageSrc: "/cards/Sun.jpg" },
  { id: "judgement", displayName: "El Juicio", imageSrc: "/cards/Judgement.jpg" },
  { id: "world", displayName: "El Mundo", imageSrc: "/cards/World.jpg" },
];
