/**
 * Themes are played once and never again. Each has three to five goals, and those goals turn up nowhere else in the game.
 * To add one, list the ids of goals that are in the bank. A goal can only be in one theme.
 */
export type Theme = { id: string; name: string; about: string; goals: string[] };

export const THEMES: Theme[] = [
  { id: "european-nights", name: "European nights", about: "Goals that decided Champions League finals", goals: ["ramos-2014", "drogba-2012", "vinicius-2024", "bale-2018", "coman-2020"] },
  { id: "one-step-away", name: "One step from the final", about: "Champions League semi-finals", goals: ["bernardo-silva-2023", "joselu-2024", "frattesi-2025", "saul-2016", "acerbi-2025"] },
  { id: "upside-down", name: "Upside down", about: "Overhead kicks and scissor kicks", goals: ["garnacho-2023", "richarlison-2022", "shaqiri-2016", "can-2017", "berbatov-2010"] },
  { id: "added-time", name: "Deep into added time", about: "Winners when the match was nearly over", goals: ["owen-2009", "bergwijn-2022", "deeney-2013", "nelson-2023", "mane-2019"] },
  { id: "dead-ball", name: "Over the wall", about: "Direct free kicks", goals: ["szoboszlai-2025", "trippier-2018", "rashford-2019", "honda-2010", "ward-prowse-2020"] },
  { id: "heads-up", name: "Use your head", about: "Headers that mattered", goals: ["kane-2018", "maguire-2018", "umtiti-2018", "puyol-2010", "godin-2014"] },
  { id: "from-range", name: "From way out", about: "Premier League goals from outside the area", goals: ["rooney-2014", "townsend-2018", "de-bruyne-2017", "caicedo-2024", "matic-2018"] },
  { id: "south-africa-2010", name: "Summer in South Africa", about: "World Cup 2010, vuvuzelas and all", goals: ["tshabalala-2010", "tevez-2010", "ozil-2010", "quagliarella-2010", "villa-2010"] },
  { id: "brazil-2014", name: "Summer in Brazil", about: "The best hits of World Cup 2014", goals: ["robben-2014", "dempsey-2014", "schurrle-2014", "shaqiri-2014", "jones-2014"] },
  { id: "euros", name: "Two summers of Euros", about: "Euro 2016 and Euro 2020", goals: ["shaw-2021", "bale-2016", "chiesa-2021", "modric-2016", "locatelli-2021"] },
  { id: "russia-2018", name: "Summer in Russia", about: "The best hits of World Cup 2018", goals: ["pavard-2018", "quaresma-2018", "nacho-2018", "di-maria-2018", "cheryshev-2018"] },
  { id: "germany-2024", name: "Summer in Germany", about: "Moments from Euro 2024", goals: ["watkins-2024", "merino-2024", "guler-2024", "palmer-2024"] },
  { id: "clasico", name: "El Clásico", about: "Real Madrid against Barcelona", goals: ["messi-2011", "bellingham-2023", "bale-2014", "messi-2017"] },
  { id: "on-your-own", name: "Do it yourself", about: "One player, one run, one finish", goals: ["son-2019", "sterling-2014", "hazard-2017", "neymar-2011"] },
];
