export type Collection = "all" | "blue" | "color" | "new";
export type MovementStyle = "Walker" | "Hopper" | "Cruiser" | "Flyer" | "Floater";

export type Sprite = {
  id: string;
  name: string;
  collection: Exclude<Collection, "all">;
  src: string;
  alt: string;
  accent: string;
  movement: MovementStyle;
  quote: string;
  isNew?: boolean;
};

export const sprites: Sprite[] = [
  {
    id: "robot",
    name: "Terminal Robot",
    collection: "blue",
    src: "/sprites/blue-terminal-robot.png",
    alt: "Blue robot with a cyan command prompt on its screen face",
    accent: "#55d7ff",
    movement: "Walker",
    quote: "Zero bugs detected today!",
  },
  {
    id: "dog",
    name: "Bandana Pup",
    collection: "blue",
    src: "/sprites/blue-dog.png",
    alt: "Happy floppy-eared puppy with a blue bandana",
    accent: "#75aeff",
    movement: "Walker",
    quote: "Woof! Move your mouse, I'll chase it!",
  },
  {
    id: "cat",
    name: "Headphone Cat",
    collection: "blue",
    src: "/sprites/headphone-cat.png",
    alt: "Happy white and blue cat wearing cyan headphones",
    accent: "#87e8fc",
    movement: "Walker",
    quote: "Meow! These lo-fi beats are fire!",
  },
  {
    id: "car",
    name: "Turbo Cruiser",
    collection: "blue",
    src: "/sprites/blue-sports-car.png",
    alt: "Smiling blue sports car with cyan wheels",
    accent: "#568dff",
    movement: "Cruiser",
    quote: "Vrooooom! Turbo boost engaged!",
  },
  {
    id: "coffee",
    name: "Coffee Buddy",
    collection: "blue",
    src: "/sprites/blue-coffee-cup.png",
    alt: "Smiling blue and white coffee cup with steam",
    accent: "#7bd4ff",
    movement: "Hopper",
    quote: "Fresh brew! Stay energized!",
  },
  {
    id: "panda",
    name: "Hoodie Panda",
    collection: "color",
    src: "/sprites/red-hoodie-panda.png",
    alt: "Panda wearing a red hoodie",
    accent: "#ff6278",
    movement: "Walker",
    quote: "Chill vibes only, friend!",
  },
  {
    id: "bunny",
    name: "Scarf Bunny",
    collection: "color",
    src: "/sprites/purple-scarf-bunny.png",
    alt: "Happy white bunny wearing a purple scarf",
    accent: "#c790ff",
    movement: "Hopper",
    quote: "Boing boing! Sending happy hops!",
  },
  {
    id: "astronaut",
    name: "Solar Explorer",
    collection: "color",
    src: "/sprites/yellow-astronaut.png",
    alt: "Astronaut with yellow details and a dark visor",
    accent: "#ffcc56",
    movement: "Floater",
    quote: "Houston, this desktop looks amazing!",
  },
  {
    id: "rocket",
    name: "Rocket Pal",
    collection: "color",
    src: "/sprites/orange-rocket.png",
    alt: "Orange rocket with a cyan window and yellow flame",
    accent: "#ff9d52",
    movement: "Flyer",
    quote: "Three, two, one, BLAST OFF!",
  },
  {
    id: "controller",
    name: "Game Controller",
    collection: "color",
    src: "/sprites/green-controller.png",
    alt: "Green game controller with colorful buttons and a smiling face",
    accent: "#74df9b",
    movement: "Hopper",
    quote: "GG EZ! Player two has joined!",
  },
  {
    id: "dragon",
    name: "Baby Dragon",
    collection: "new",
    src: "/sprites/pixel-dragon.png",
    alt: "Cute emerald and cyan pixel baby dragon with wings",
    accent: "#38f2a6",
    movement: "Flyer",
    quote: "Rawr! Tiny dragon, big fire!",
    isNew: true,
  },
  {
    id: "shiba",
    name: "Cozy Shiba",
    collection: "new",
    src: "/sprites/pixel-shiba.png",
    alt: "Happy golden Shiba Inu puppy with a red collar and gold bell",
    accent: "#ffb444",
    movement: "Walker",
    quote: "Much desktop! Very cozy! Wow!",
    isNew: true,
  },
  {
    id: "ghost",
    name: "Ghost Buddy",
    collection: "new",
    src: "/sprites/pixel-ghost.png",
    alt: "Adorable pastel lavender pixel ghost wearing a gold crown",
    accent: "#c49bff",
    movement: "Floater",
    quote: "Boooo! Haha, just kidding!",
    isNew: true,
  },
  {
    id: "fox",
    name: "Cyber Fox",
    collection: "new",
    src: "/sprites/pixel-fox.png",
    alt: "Cute orange pixel fox wearing glowing cyan cyber goggles",
    accent: "#ff8c42",
    movement: "Hopper",
    quote: "Cyber goggles online! Looking sharp!",
    isNew: true,
  },
];

export const collectionNames: Record<Collection, string> = {
  all: "All Companions",
  blue: "Blue Collection",
  color: "Color Collection",
  new: "New Arrivals",
};

export type Category =
  | "All"
  | "Animals"
  | "Fantasy"
  | "Robots"
  | "Vehicles"
  | "Gaming"
  | "Space"
  | "Food";

export function categoryFor(sprite: Sprite): Exclude<Category, "All"> {
  if (sprite.id === "robot") return "Robots";
  if (["dog", "cat", "panda", "bunny", "shiba", "fox"].includes(sprite.id)) return "Animals";
  if (["dragon", "ghost"].includes(sprite.id)) return "Fantasy";
  if (sprite.id === "car") return "Vehicles";
  if (sprite.id === "controller") return "Gaming";
  if (sprite.id === "astronaut" || sprite.id === "rocket") return "Space";
  return "Food";
}
