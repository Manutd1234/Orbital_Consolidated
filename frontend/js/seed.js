// Demo / offline fallback content. Used when the Obital backend is unreachable
// so the gamified UI is always testable in Chrome. Shapes mirror the normalized
// objects produced by api.js so views don't care about the data source.

export const SEED_SUBJECTS = [
  { id: 'python', name: 'Python', icon: '🐍' },
  { id: 'physics', name: 'Physics', icon: '⚛️' },
  { id: 'math', name: 'Math', icon: '📐' },
];

const py = (n, type, title) => ({ id: `py-${n}`, subject_id: 'python', level_number: n, type, title });
const ph = (n, type, title) => ({ id: `ph-${n}`, subject_id: 'physics', level_number: n, type, title });
const mt = (n, type, title) => ({ id: `mt-${n}`, subject_id: 'math', level_number: n, type, title });

export const SEED_LEVELS = {
  python: [
    py(1, 'quiz', 'Variables'),
    py(2, 'quiz', 'Conditionals'),
    py(3, 'flashcard', 'Loops'),
    py(4, 'quiz', 'Functions'),
    py(5, 'quiz', 'Lists & Dicts'),
    py(6, 'flashcard', 'OOP Basics'),
  ],
  physics: [
    ph(1, 'quiz', 'Kinematics'),
    ph(2, 'quiz', 'Newton\'s Laws'),
    ph(3, 'flashcard', 'Energy'),
    ph(4, 'quiz', 'Electromagnetic Induction'),
    ph(5, 'quiz', 'Waves'),
  ],
  math: [
    mt(1, 'quiz', 'Algebra'),
    mt(2, 'flashcard', 'Differentiation'),
    mt(3, 'quiz', 'Integration'),
    mt(4, 'quiz', 'Trigonometry'),
  ],
};

export const SEED_QUESTIONS = {
  'py-1': [
    { id: 'q1', type: 'mcq', body: 'Which symbol assigns a value to a variable in Python?', options: ['==', '=', '=>', ':='], answer: '=', explanation: 'A single = is the assignment operator. == is comparison.' },
    { id: 'q2', type: 'mcq', body: 'What is the type of x = "5" ?', options: ['int', 'float', 'str', 'bool'], answer: 'str', explanation: 'Quotes make it a string, even though it looks like a number.' },
    { id: 'q3', type: 'mcq', body: 'Which is a valid variable name?', options: ['2score', 'my-score', 'my_score', 'class'], answer: 'my_score', explanation: 'Names can\'t start with a digit, contain hyphens, or be keywords.' },
  ],
  'py-2': [
    { id: 'q1', type: 'mcq', body: 'Which keyword starts a conditional block?', options: ['when', 'if', 'switch', 'case'], answer: 'if', explanation: 'Python uses if / elif / else.' },
    { id: 'q2', type: 'mcq', body: 'What does "elif" mean?', options: ['end if', 'else if', 'every if', 'enter if'], answer: 'else if', explanation: 'elif chains another condition after an if.' },
  ],
  'ph-4': [
    { id: 'q1', type: 'mcq', body: 'Faraday\'s law relates induced EMF to the rate of change of…', options: ['current', 'magnetic flux', 'resistance', 'charge'], answer: 'magnetic flux', explanation: 'EMF = -dΦ/dt. Induced EMF opposes the change (Lenz\'s law).' },
    { id: 'q2', type: 'mcq', body: 'The minus sign in Faraday\'s law represents…', options: ['Ohm\'s law', 'Lenz\'s law', 'Coulomb\'s law', 'Gauss\'s law'], answer: 'Lenz\'s law', explanation: 'Lenz\'s law: induced current opposes the change producing it.' },
  ],
  'mt-3': [
    { id: 'q1', type: 'mcq', body: 'The integral of 2x dx is…', options: ['x²', 'x² + C', '2', '2x²'], answer: 'x² + C', explanation: 'Reverse the power rule and add the constant of integration C.' },
  ],
};

// flashcard decks
export const SEED_FLASHCARDS = {
  'py-3': [
    { front: 'What does a "for" loop do?', back: 'Iterates over a sequence (list, range, string), running the body once per item.' },
    { front: 'When do you use a "while" loop?', back: 'When you repeat until a condition becomes false — count unknown in advance.' },
  ],
  'ph-3': [
    { front: 'Kinetic energy formula?', back: 'KE = ½mv²' },
    { front: 'Define potential energy', back: 'Stored energy due to position, e.g. gravitational PE = mgh.' },
  ],
  'mt-2': [
    { front: 'd/dx of xⁿ ?', back: 'n·xⁿ⁻¹ (the power rule)' },
    { front: 'd/dx of sin(x) ?', back: 'cos(x)' },
  ],
};

// Generic fallback questions for any level without specific seed content
export function genericQuestions(levelTitle) {
  return [
    { id: 'g1', type: 'mcq', body: `Core idea check: which best describes "${levelTitle}"?`, options: ['A foundational concept', 'An unrelated topic', 'A type of currency', 'A programming bug'], answer: 'A foundational concept', explanation: `${levelTitle} is a foundational concept in this learning path.` },
    { id: 'g2', type: 'mcq', body: `True or False: mastering "${levelTitle}" helps with later levels.`, options: ['True', 'False'], answer: 'True', explanation: 'Levels build on each other — earlier mastery unlocks harder content.' },
  ];
}

export const SEED_DOCS = [
  { id: 'd1', title: 'Physics 9749 — Electromagnetism Notes', chunks: 14 },
  { id: 'd2', title: 'Python Crash Course — Syntax Primer', chunks: 22 },
  { id: 'd3', title: 'A-Level Math — Calculus Summary', chunks: 9 },
];

export const SEED_SHOP = [
  { id: 'freeze', name: 'Streak Freeze', icon: '🧊', cost: 200, type: 'streak_freeze', description: 'Protects your streak for one skipped day.' },
  { id: 'skip', name: 'Skip Question', icon: '⏭️', cost: 100, type: 'powerup', description: 'Skip a question and count it correct.' },
  { id: 'hint', name: 'Hint Reveal', icon: '💡', cost: 50, type: 'powerup', description: 'Removes one wrong option.' },
  { id: 'double', name: 'Double XP (30m)', icon: '⚡', cost: 200, type: 'powerup', description: 'Earn 2× XP for 30 minutes.' },
  { id: 'theme-space', name: 'Galaxy Theme', icon: '🌌', cost: 300, type: 'theme', description: 'A cosmic look for your app.' },
  { id: 'avatar-rocket', name: 'Rocket Avatar', icon: '🚀', cost: 150, type: 'avatar', description: 'Show off your launch energy.' },
];

export const BADGES = [
  { id: 'first', icon: '🎯', name: 'First Level', test: (s) => s.completedCount >= 1 },
  { id: 'streak7', icon: '🔥', name: '7-Day Streak', test: (s) => (s.longest_streak || 0) >= 7 },
  { id: 'levels100', icon: '💯', name: '100 Levels', test: (s) => s.completedCount >= 100 },
  { id: 'rich', icon: '🪙', name: 'Coin Hoarder', test: (s) => (s.coins || 0) >= 500 },
  { id: 'scholar', icon: '🎓', name: 'Scholar Rank', test: (s) => (s.xp || 0) >= 500 },
  { id: 'perfect', icon: '⭐', name: 'Perfect Score', test: (s) => (s.threeStars || 0) >= 1 },
];

// Fake leaderboard rivals (the real user is inserted at runtime)
export const SEED_RIVALS = [
  { username: 'QuantumQueen', avatar: '👑', base: 1240 },
  { username: 'PyMaster', avatar: '🐍', base: 1080 },
  { username: 'NewtonFan', avatar: '🍎', base: 960 },
  { username: 'CalcKing', avatar: '📐', base: 820 },
  { username: 'Graviton', avatar: '🌑', base: 700 },
  { username: 'BugSquasher', avatar: '🐞', base: 560 },
  { username: 'LoopLord', avatar: '🔁', base: 430 },
  { username: 'StarLearner', avatar: '✨', base: 310 },
];
