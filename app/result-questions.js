// RESULT QUESTIONS
// What Claude must answer for every narrative it finds, in the order shown on the Results page.
//   title   = the name shown on the page
//   ask     = what Claude is told to write
//   choices = (optional) Claude must also pick exactly one of these
// You can change titles, asks and choices, or add a question with a new id.
// Then stop the app and start it again. The rating and the links are always included.

export const RESULT_QUESTIONS = [
  { id: 'explanation', title: 'Explain the Narrative Found', ask: 'Explain the narrative so someone who never heard of it gets it: what happened, who or what it is about, and why people care.', wide: true },
  { id: 'freshness', title: 'Old or Fresh?', ask: 'Say when it started, with the date you found, and whether it is still growing.', choices: ['Fresh', 'Getting old', 'Old'] },
  { id: 'one_day_coin', title: 'One Day Type of Coin (PvP til Death) or Not?', ask: 'Say if this is a one day coin that people fight over until it dies, or if it can last, and why. Use the real coin data from check_coins.', choices: ['One day coin', 'Can last longer', 'Hard to say'] },
  { id: 'why_it_passes', title: 'Why It Passes the Formula', ask: 'Go through the filled in formula boxes by name and say how it meets each one.' },
  { id: 'why_it_wont', title: "Why It Won't", ask: 'The honest case against it: the weakest points against the formula, and what could make it fail.' },
  { id: 'dylan', title: 'Why Will Dylan Like It', ask: "Use only the Dylan (KOL) Taste box. If that box is empty, say it is empty and don't guess." },
  { id: 'team', title: 'Why Will Our Team Like It', ask: "Use only the Team's Taste box. If that box is empty, say it is empty and don't guess." },
  { id: 'pairing', title: 'Pairing (If Possible)', ask: 'Suggest what to pair the coin with, and why, following the Pair and Tech box. If nothing fits, say so.', wide: true },
];
