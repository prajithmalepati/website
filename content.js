/*
  Everything you need to change lives in this file.
  Replace the text between the quotes, save, and refresh the page.
*/
window.CONTENT = {
  name: "Prajith Malepati",

  // Browser tab and search results.
  pageTitle: "Prajith Malepati",
  pageDescription: "The personal site of Prajith Malepati.",

  intro: "I build things for the screen. Go on, poke at them.",
  email: "you@example.com",

  // Put a photo in the assets folder and write its path here, for example "assets/me.jpg".
  // The characters will redraw themselves as your portrait. Leave it as null to keep the face.
  // A photo only works through a web server or once the site is online, not by double-clicking index.html.
  portrait: null,

  about: "This is where your story goes. Write two or three sentences, in the voice you'd use with a friend.",
  facts: [
    { label: "Based in", value: "Your city" },
    { label: "Working on", value: "Your current project" },
    { label: "Open to", value: "The kind of work you want" }
  ],

  // These circle the head in the About section. Four to seven works best, one or two short words each.
  skills: ["Skill one", "Skill two", "Skill three", "Skill four", "Skill five", "Skill six"],

  // Four projects work best. Shapes to pick from: duck, mushroom, planet, icecream.
  // Fields to pick from: cobalt, mint, butter, tomato.
  projects: [
    {
      title: "Project one", kind: "Kind of work", year: "2026", role: "Your role",
      shape: "duck", field: "cobalt",
      summary: "One sentence that says what this is and why it mattered.",
      problem: "Who had the problem, and what it cost them. Two or three sentences.",
      work: "What you did yourself. Name the decision you're proudest of and the one you got wrong first.",
      result: "What changed after it shipped. Use a real number if you have one.",
      images: [], link: ""
    },
    {
      title: "Project two", kind: "Kind of work", year: "2025", role: "Your role",
      shape: "mushroom", field: "mint",
      summary: "One sentence that says what this is and why it mattered.",
      problem: "Who had the problem, and what it cost them. Two or three sentences.",
      work: "What you did yourself. Name the decision you're proudest of and the one you got wrong first.",
      result: "What changed after it shipped. Use a real number if you have one.",
      images: [], link: ""
    },
    {
      title: "Project three", kind: "Kind of work", year: "2024", role: "Your role",
      shape: "planet", field: "butter",
      summary: "One sentence that says what this is and why it mattered.",
      problem: "Who had the problem, and what it cost them. Two or three sentences.",
      work: "What you did yourself. Name the decision you're proudest of and the one you got wrong first.",
      result: "What changed after it shipped. Use a real number if you have one.",
      images: [], link: ""
    },
    {
      title: "Project four", kind: "Kind of work", year: "2023", role: "Your role",
      shape: "icecream", field: "tomato",
      summary: "One sentence that says what this is and why it mattered.",
      problem: "Who had the problem, and what it cost them. Two or three sentences.",
      work: "What you did yourself. Name the decision you're proudest of and the one you got wrong first.",
      result: "What changed after it shipped. Use a real number if you have one.",
      images: [], link: ""
    }
  ],

  // Oldest first, because you read it climbing. It doesn't have to be jobs: a class, a first project,
  // a competition or something you taught yourself all count. Three to six steps works best.
  journey: [
    { when: "Year", title: "Where it started", text: "The first thing that got you hooked. One or two sentences." },
    { when: "Year", title: "The first thing you made", text: "What it was, and what went wrong." },
    { when: "Now", title: "What you're learning", text: "The thing you're getting better at this year, and how." },
    { when: "Next", title: "Maybe your team", text: "I'm looking for the next climb. If that's with you, say hello." }
  ],

  // Links without a url show as plain text until you add one.
  links: [
    { label: "GitHub", url: "" },
    { label: "LinkedIn", url: "" },
    { label: "Instagram", url: "" }
  ]
};
