import data from "./content.json";
import { ORDER } from "./engine.js";

export const INTRO = data.intro;              // the opening story, word for word from v2
export const LESSONS = data.lessons;          // the book's lessons, word for word from v2

// Chapter dressing (Dec 4): a photograph and a short name for each rule, in book order.
export const CHAPTERS = {
  11: { name: "Add the neighbor", img: "t_c11" },
  12: { name: "Double, then the neighbor", img: "t_gears" },
  6: { name: "Half the neighbor", img: "t_c6" },
  7: { name: "Double, half, odd five", img: "t_c7" },
  5: { name: "Half and five", img: "t_c5" },
  9: { name: "Ten minus, nine minus", img: "t_c9" },
  8: { name: "Nine minus, doubled", img: "t_c8" },
  4: { name: "Every move, halved", img: "t_c4" },
  3: { name: "Everything at once", img: "t_c3" },
};
export const chapterNo = (m) => ORDER.indexOf(m) + 1;
