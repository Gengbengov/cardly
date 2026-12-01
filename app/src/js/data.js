function svgUrl(inner, w = 400, h = 260, bg = "#eef0ff") {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${bg}"/>${inner}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const houseImage = svgUrl(`
  <rect width="400" height="260" fill="#e8ecff"/>
  <circle cx="330" cy="55" r="30" fill="#ffd98a"/>
  <rect x="120" y="120" width="160" height="100" rx="6" fill="#ffffff"/>
  <path d="M100 125 200 55l100 70Z" fill="#4255ff"/>
  <rect x="185" y="160" width="30" height="60" rx="3" fill="#7a8bff"/>
  <rect x="140" y="145" width="28" height="26" rx="3" fill="#c9cfff"/>
  <rect x="232" y="145" width="28" height="26" rx="3" fill="#c9cfff"/>
  <rect x="60" y="205" width="280" height="15" rx="7" fill="#b9c4ff"/>
`);

const cellImage = svgUrl(`
  <rect width="440" height="300" fill="#f2f7f3"/>
  <ellipse cx="220" cy="150" rx="175" ry="118" fill="#d9efe1" stroke="#6bb98a" stroke-width="7"/>
  <circle cx="200" cy="130" r="42" fill="#a8d8bd" stroke="#4f9d72" stroke-width="5"/>
  <circle cx="200" cy="130" r="15" fill="#4f9d72"/>
  <ellipse cx="305" cy="95" rx="34" ry="16" fill="#f3c1c1" stroke="#c06a6a" stroke-width="4" transform="rotate(-18 305 95)"/>
  <ellipse cx="300" cy="200" rx="32" ry="15" fill="#f3c1c1" stroke="#c06a6a" stroke-width="4" transform="rotate(20 300 200)"/>
  <ellipse cx="110" cy="205" rx="30" ry="14" fill="#f3c1c1" stroke="#c06a6a" stroke-width="4" transform="rotate(-12 110 205)"/>
  <circle cx="130" cy="90" r="8" fill="#8fc6a8"/>
  <circle cx="255" cy="215" r="9" fill="#8fc6a8"/>
  <circle cx="320" cy="150" r="7" fill="#8fc6a8"/>
`, 440, 300, "#f2f7f3");

function term(id, termText, definition, extra = {}) {
  return {
    id,
    term: termText,
    definition,
    example: extra.example || "",
    image: extra.image || "",
    audio: extra.audio || "",
    note: extra.note || "",
    star: false
  };
}

export const seedSets = [
  {
    id: "set_spanish",
    title: "Spanish Essentials",
    description: "Everyday Spanish words for your first conversations.",
    lang: "Spanish",
    level: "A1",
    topic: "Language",
    author: "Cardly Team",
    createdAt: "2026-10-02T10:00:00.000Z",
    terms: [
      term("t1", "hola", "hello", { example: "¡Hola! ¿Cómo estás?" }),
      term("t2", "adiós", "goodbye", { example: "Adiós, nos vemos mañana." }),
      term("t3", "gracias", "thank you", { example: "Muchas gracias por tu ayuda." }),
      term("t4", "por favor", "please", { example: "Un café, por favor." }),
      term("t5", "agua", "water", { example: "Quiero un vaso de agua." }),
      term("t6", "libro", "book", { example: "Estoy leyendo un libro." }),
      term("t7", "casa", "house", { example: "Mi casa está cerca.", image: houseImage }),
      term("t8", "amigo", "friend", { example: "Él es mi mejor amigo." })
    ],
    diagram: {
      image: cellImage,
      labels: [
        { id: "d1", text: "nucleus", x: 45, y: 43 },
        { id: "d2", text: "cell membrane", x: 12, y: 50 },
        { id: "d3", text: "mitochondrion", x: 69, y: 32 },
        { id: "d4", text: "cytoplasm", x: 78, y: 68 }
      ]
    }
  },
  {
    id: "set_french",
    title: "French Travel Phrases",
    description: "Useful French for trains, hotels and cafés.",
    lang: "French",
    level: "A2",
    topic: "Travel",
    author: "Cardly Team",
    createdAt: "2026-10-06T09:30:00.000Z",
    terms: [
      term("f1", "bonjour", "hello", { example: "Bonjour, comment allez-vous ?" }),
      term("f2", "merci", "thank you", { example: "Merci beaucoup !" }),
      term("f3", "au revoir", "goodbye", { example: "Au revoir et bon voyage." }),
      term("f4", "s'il vous plaît", "please", { example: "Un billet, s'il vous plaît." }),
      term("f5", "où est la gare ?", "where is the station?", { example: "Excusez-moi, où est la gare ?" }),
      term("f6", "un billet", "a ticket", { example: "Je voudrais un billet pour Paris." }),
      term("f7", "l'hôtel", "the hotel", { example: "L'hôtel est près de la gare." }),
      term("f8", "à bientôt", "see you soon", { example: "À bientôt, Marie !" })
    ]
  },
  {
    id: "set_biology",
    title: "Biology 101",
    description: "Core ideas from the first weeks of biology.",
    lang: "English",
    level: "B1",
    topic: "Science",
    author: "Cardly Team",
    createdAt: "2026-09-21T14:15:00.000Z",
    terms: [
      term("b1", "cell", "the basic unit of life", { example: "Every living thing is made of at least one cell." }),
      term("b2", "DNA", "the molecule that carries genetic information", { example: "DNA is copied before a cell divides." }),
      term("b3", "photosynthesis", "the process plants use to turn light into food", { example: "Photosynthesis happens in the chloroplasts." }),
      term("b4", "mitosis", "cell division that makes two identical cells", { example: "Mitosis helps you heal a cut." }),
      term("b5", "enzyme", "a protein that speeds up a reaction", { example: "An enzyme lowers the energy a reaction needs." }),
      term("b6", "osmosis", "the movement of water across a membrane", { example: "Osmosis moves water toward more solute." }),
      term("b7", "ecosystem", "all living and nonliving things in an area", { example: "A pond is a small ecosystem." }),
      term("b8", "bacteria", "single-celled organisms", { example: "Some bacteria help digest food." })
    ],
    diagram: {
      image: cellImage,
      labels: [
        { id: "c1", text: "nucleus", x: 45, y: 43 },
        { id: "c2", text: "cell membrane", x: 12, y: 50 },
        { id: "c3", text: "mitochondrion", x: 69, y: 32 },
        { id: "c4", text: "cytoplasm", x: 78, y: 68 }
      ]
    }
  },
  {
    id: "set_sat",
    title: "SAT Vocabulary",
    description: "High-frequency words for reading and writing sections.",
    lang: "English",
    level: "B2",
    topic: "Test prep",
    author: "Cardly Team",
    createdAt: "2026-10-11T16:40:00.000Z",
    terms: [
      term("s1", "ubiquitous", "present everywhere", { example: "Smartphones are ubiquitous today." }),
      term("s2", "ephemeral", "lasting a very short time", { example: "The sunset was beautiful but ephemeral." }),
      term("s3", "candid", "honest and direct", { example: "She gave a candid answer." }),
      term("s4", "lucid", "clear and easy to understand", { example: "His explanation was lucid." }),
      term("s5", "pragmatic", "practical rather than idealistic", { example: "We need a pragmatic solution." }),
      term("s6", "resilient", "able to recover quickly", { example: "The community was resilient after the storm." }),
      term("s7", "ambiguous", "open to more than one meaning", { example: "The instructions were ambiguous." }),
      term("s8", "meticulous", "extremely careful about detail", { example: "She kept meticulous notes." })
    ]
  },
  {
    id: "set_japanese",
    title: "Japanese Starter",
    description: "First words and greetings for JLPT N5.",
    lang: "Japanese",
    level: "JLPT N5",
    topic: "Language",
    author: "Cardly Team",
    createdAt: "2026-10-14T08:20:00.000Z",
    terms: [
      term("j1", "こんにちは", "hello", { example: "こんにちは、元気ですか。" }),
      term("j2", "ありがとう", "thank you", { example: "手伝ってくれてありがとう。" }),
      term("j3", "さようなら", "goodbye", { example: "さようなら、また明日。" }),
      term("j4", "はい", "yes", { example: "はい、わかりました。" }),
      term("j5", "いいえ", "no", { example: "いいえ、結構です。" }),
      term("j6", "水", "water", { example: "水をください。" }),
      term("j7", "本", "book", { example: "この本は面白いです。" }),
      term("j8", "友達", "friend", { example: "彼は私の友達です。" })
    ]
  },
  {
    id: "set_german",
    title: "German Basics",
    description: "Greetings and everyday nouns in German.",
    lang: "German",
    level: "A1",
    topic: "Language",
    author: "Cardly Team",
    createdAt: "2026-10-18T11:05:00.000Z",
    terms: [
      term("g1", "hallo", "hello", { example: "Hallo, wie geht es dir?" }),
      term("g2", "danke", "thank you", { example: "Danke für deine Hilfe." }),
      term("g3", "tschüss", "bye", { example: "Tschüss, bis morgen!" }),
      term("g4", "bitte", "please", { example: "Ein Wasser, bitte." }),
      term("g5", "Wasser", "water", { example: "Ich trinke Wasser." }),
      term("g6", "Buch", "book", { example: "Das Buch ist neu." }),
      term("g7", "Haus", "house", { example: "Das Haus ist groß." }),
      term("g8", "Freund", "friend", { example: "Er ist mein Freund." })
    ]
  },
  {
    id: "set_capitals",
    title: "World Capitals",
    description: "Match countries with their capital cities.",
    lang: "English",
    level: "A2",
    topic: "Geography",
    author: "Cardly Team",
    createdAt: "2026-09-30T12:00:00.000Z",
    terms: [
      term("w1", "France", "Paris"),
      term("w2", "Japan", "Tokyo"),
      term("w3", "Brazil", "Brasília"),
      term("w4", "Egypt", "Cairo"),
      term("w5", "Canada", "Ottawa"),
      term("w6", "Australia", "Canberra"),
      term("w7", "Kenya", "Nairobi"),
      term("w8", "Norway", "Oslo")
    ]
  },
  {
    id: "set_chemistry",
    title: "Chemistry Basics",
    description: "Atoms, bonds and reactions in plain language.",
    lang: "English",
    level: "B1",
    topic: "Science",
    author: "Cardly Team",
    createdAt: "2026-10-08T15:25:00.000Z",
    terms: [
      term("c1", "atom", "the smallest unit of an element", { example: "A gold atom has 79 protons." }),
      term("c2", "molecule", "two or more atoms bonded together", { example: "Water is a molecule with three atoms." }),
      term("c3", "proton", "a positive particle in the nucleus", { example: "The number of protons defines the element." }),
      term("c4", "electron", "a negative particle around the nucleus", { example: "Electrons form chemical bonds." }),
      term("c5", "ion", "an atom with a charge", { example: "A sodium ion has a positive charge." }),
      term("c6", "acid", "a substance that donates protons", { example: "Lemon juice is a weak acid." }),
      term("c7", "base", "a substance that accepts protons", { example: "Soap is a base." }),
      term("c8", "catalyst", "a substance that speeds up a reaction", { example: "A catalyst is not used up." })
    ]
  }
];

export const seedFolders = [
  { id: "folder_lang", name: "Languages", setIds: ["set_spanish", "set_french", "set_japanese", "set_german"] },
  { id: "folder_science", name: "Science", setIds: ["set_biology", "set_chemistry"] },
  { id: "folder_tests", name: "Test prep", setIds: ["set_sat", "set_capitals"] }
];

export const seedClasses = [
  {
    id: "class_spanish",
    name: "Spanish 101",
    description: "Beginner Spanish, Tuesdays and Thursdays.",
    code: "SPA101",
    setIds: ["set_spanish", "set_french"],
    students: [
      { id: "st1", name: "Maya Chen", status: { set_spanish: "Mastered", set_french: "In progress" } },
      { id: "st2", name: "Diego Ruiz", status: { set_spanish: "In progress", set_french: "Not started" } },
      { id: "st3", name: "Aisha Khan", status: { set_spanish: "Mastered", set_french: "Mastered" } },
      { id: "st4", name: "Noah Weber", status: { set_spanish: "Not started", set_french: "Not started" } }
    ]
  },
  {
    id: "class_biology",
    name: "Biology Period 3",
    description: "Cells, genetics and ecosystems.",
    code: "BIO203",
    setIds: ["set_biology", "set_chemistry"],
    students: [
      { id: "sb1", name: "Priya Nair", status: { set_biology: "In progress", set_chemistry: "Not started" } },
      { id: "sb2", name: "Liam Okafor", status: { set_biology: "Mastered", set_chemistry: "In progress" } },
      { id: "sb3", name: "Sofia Rossi", status: { set_biology: "In progress", set_chemistry: "Not started" } }
    ]
  }
];

export const seedProgress = {
  set_spanish: {
    t1: { correct: 3, wrong: 0, known: true },
    t2: { correct: 2, wrong: 1, known: true },
    t3: { correct: 2, wrong: 0, known: true },
    t4: { correct: 1, wrong: 1, known: false },
    t5: { correct: 1, wrong: 0, known: false },
    t6: { correct: 0, wrong: 1, known: false }
  },
  set_biology: {
    b1: { correct: 2, wrong: 0, known: true },
    b2: { correct: 1, wrong: 0, known: false },
    b3: { correct: 1, wrong: 1, known: false }
  }
};

export const sampleSolutions = [
  {
    id: "sol1",
    subject: "Math",
    question: "Solve for x: 2x + 5 = 17",
    answer: "x = 6",
    steps: [
      "Subtract 5 from both sides: 2x = 12.",
      "Divide both sides by 2: x = 6.",
      "Check: 2(6) + 5 = 17, so the answer works."
    ]
  },
  {
    id: "sol2",
    subject: "Math",
    question: "Factor x² − 5x + 6",
    answer: "(x − 2)(x − 3)",
    steps: [
      "Find two numbers that multiply to 6 and add to −5.",
      "The numbers are −2 and −3.",
      "Write the factors: (x − 2)(x − 3).",
      "Expand to check: x² − 5x + 6."
    ]
  },
  {
    id: "sol3",
    subject: "Physics",
    question: "A 4 kg cart accelerates at 3 m/s². What is the net force?",
    answer: "12 N",
    steps: [
      "Use Newton's second law: F = m × a.",
      "Substitute the values: F = 4 kg × 3 m/s².",
      "Multiply: F = 12 N.",
      "Force is measured in newtons, so the answer is 12 N."
    ]
  },
  {
    id: "sol4",
    subject: "Chemistry",
    question: "How many moles are in 18 g of water (H₂O)?",
    answer: "1 mole",
    steps: [
      "Find the molar mass of water: 2(1) + 16 = 18 g/mol.",
      "Use moles = mass ÷ molar mass.",
      "Substitute: 18 g ÷ 18 g/mol = 1 mol.",
      "So 18 g of water is 1 mole."
    ]
  },
  {
    id: "sol5",
    subject: "Biology",
    question: "Why do enzymes stop working at very high temperatures?",
    answer: "They denature and lose their shape.",
    steps: [
      "Enzymes are proteins with a specific folded shape.",
      "The shape creates an active site that fits one substrate.",
      "High heat breaks the bonds holding that shape.",
      "The enzyme denatures, the active site changes, and the reaction slows or stops."
    ]
  },
  {
    id: "sol6",
    subject: "Spanish",
    question: "When do you use ser and when do you use estar?",
    answer: "Ser for identity and origin; estar for states and location.",
    steps: [
      "Use ser for permanent or defining traits: origin, identity, profession.",
      "Example: Soy estudiante. (I am a student.)",
      "Use estar for temporary states, feelings and location.",
      "Example: Estoy cansado. (I am tired.)"
    ]
  }
];

export const studyTips = [
  "Short daily sessions beat one long cram. Ten minutes a day adds up.",
  "Say the word out loud before you flip the card. Hearing it helps recall.",
  "Mix the direction: sometimes answer with the term, sometimes with the meaning.",
  "When you miss a card, come back to it in the same session, not next week.",
  "Use Match to build speed after Learn has built understanding."
];
