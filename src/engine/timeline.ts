export const DURATION = 60;

export interface Caption {
  t0: number;
  t1: number;
  text: string;
  quote?: boolean;
}

export const CAPTIONS: Caption[] = [
  { t0: 0.6, t1: 4.5, text: "In this town, every birthday you get one wish. It always comes true." },
  { t0: 4.5, t1: 8.5, text: "But the person who loves you most pays for it, with a year of their life." },
  { t0: 8.5, t1: 12, text: "The baker wished for a golden oven. His wife woke up white-haired." },
  { t0: 12, t1: 15.5, text: "The mayor's daughter wished for a pony. Her father needed a cane." },
  { t0: 15.5, t1: 18.5, text: "So nobody wishes big. Pencils. Kites. Sandwiches." },
  { t0: 18.5, t1: 22, text: "Left in a basket on the church steps. No mother. No father." },
  { t0: 22, t1: 26, text: "If I wish, I pay. So every birthday I blow out my candle, and wish for nothing." },
  { t0: 26, t1: 29.5, text: "My only friend is Pip. She's seven, with a cough that never leaves." },
  { t0: 29.5, t1: 33, text: "Only a wish can cure her. But her mom can't spare a year." },
  { t0: 33, t1: 36, text: "Then her cough turned red. She wouldn't see March." },
  { t0: 36, t1: 39.5, text: "So I made a plan. I'd wish for Pip. And I would pay." },
  { t0: 39.5, t1: 43, text: "At midnight, I whispered: “I wish Pip's cough was gone.”", quote: true },
  { t0: 43, t1: 46, text: "The well turned gold. I waited to hurt. Nothing happened." },
  { t0: 46, t1: 49.5, text: "I ran to her window. No cough. But she was eight." },
  { t0: 49.5, t1: 52, text: "“Happy birthday,” she whispered.", quote: true },
  { t0: 52, t1: 55.5, text: "I'd told myself nobody loves me. I never checked." },
  { t0: 55.5, t1: 60, text: "That's why nobody here likes birthdays. You find out who loves you." },
];

export interface ChapterInfo {
  t0: number;
  title: string;
}
export const CHAPTERS: ChapterInfo[] = [
  { t0: 0, title: "The Town" },
  { t0: 4.5, title: "The Price" },
  { t0: 8.5, title: "Golden Oven" },
  { t0: 12, title: "The Pony" },
  { t0: 15.5, title: "Small Wishes" },
  { t0: 18.5, title: "The Basket" },
  { t0: 22, title: "Eleven Candles" },
  { t0: 26, title: "Pip" },
  { t0: 36, title: "The Plan" },
  { t0: 43, title: "The Wish" },
  { t0: 46, title: "The Window" },
  { t0: 52, title: "Who Loves You" },
];

/** Pip's cough bursts (centre of each burst) – used by story + soundtrack. */
export const COUGHS = [27.5, 29.2, 30.9, 32.6, 34.0, 35.2];

export const T = {
  wishKid: 5.5,
  mumPay: 6.9,
  oven: 8.9,
  wifeWhite: 10.4,
  pony: 12.4,
  cane: 13.8,
  pencil: 16.2,
  kite: 16.95,
  sandwich: 17.7,
  blow: 24.5,
  candle11: 25.3,
  wishWell: 43.2,
  shoe: 47.5,
  grow: 48.8,
  wake: 50.3,
  hearts: 55.2,
};
