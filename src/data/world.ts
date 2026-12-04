/**
 * The map of places and how they connect. Used by the journal's city map and
 * by the objective compass to say which exit leads toward a goal.
 */
export interface Place {
  id: string;
  name: string;
  /** Map position, percent of the map panel. */
  x: number;
  y: number;
  colour: string;
  blurb: string;
  /** Flag set the first time the player enters. */
  visited: string;
}

export const PLACES: Record<string, Place> = {
  home: { id: "home", name: "Casa Altamar", x: 8, y: 84, colour: "#E8C9A0", blurb: "Home. The ofrenda, Abuela Inés.", visited: "talked_abuela" },
  street: { id: "street", name: "Calle de las Velas", x: 22, y: 70, colour: "#FF9A1F", blurb: "The celebration street and the Old Arch.", visited: "left_home" },
  afterlife: { id: "afterlife", name: "The Petal Landing", x: 38, y: 58, colour: "#3FB7B0", blurb: "Where the remembered arrive. The Bell Gate.", visited: "arrived_afterlife" },
  market: { id: "market", name: "Mercado de los Ecos", x: 55, y: 48, colour: "#E4572E", blurb: "Spirit-made crafts and instruments. Lucho's workshop.", visited: "visited_market" },
  plaza: { id: "plaza", name: "Plaza del Compás", x: 76, y: 62, colour: "#F06292", blurb: "The band stage and Maestro Ruperto.", visited: "visited_plaza" },
  garden: { id: "garden", name: "Jardín de las Ofrendas", x: 36, y: 26, colour: "#8BE0B0", blurb: "A quiet garden of glowing offerings. Rosalba.", visited: "visited_garden" },
  bridges: { id: "bridges", name: "Barrio de los Puentes", x: 76, y: 28, colour: "#A070FF", blurb: "Bridges, bell-lifts and rooftops. Chela, Pita.", visited: "visited_bridges" },
  archive: { id: "archive", name: "Archivo del Olvido", x: 92, y: 10, colour: "#C9B48A", blurb: "Where forgotten memories are kept. Archivist Severo.", visited: "visited_archive" },
  quiet: { id: "quiet", name: "Barrio Silencioso", x: 62, y: 8, colour: "#B8BCC8", blurb: "The Quiet Quarter, behind the Archive's last door. Celestina, Amalia.", visited: "visited_quiet" },
};

/** Two-way connections: [from, to, the exit's name as seen from `from`]. */
export const LINKS: [string, string, string, string][] = [
  ["home", "street", "the front door", "the Casa Altamar door"],
  ["street", "afterlife", "the Old Arch", "the Marigold Bridge"],
  ["afterlife", "market", "the petal stair gondola", "the gondola to the Landing"],
  ["market", "plaza", "the east arch (Plaza del Compás)", "the west arch (Mercado)"],
  ["market", "garden", "the north gate (Jardín)", "the south gate (Mercado)"],
  ["market", "bridges", "the stairway east-north (Puentes)", "the market stairway"],
  ["bridges", "archive", "the archive bridge (top level)", "the great door (Puentes)"],
  ["archive", "quiet", "the last door", "the door frame (Archive)"],
];

/** Name of the exit to take from `from` toward `to` (breadth-first over LINKS). */
export function routeVia(from: string, to: string): string | null {
  if (from === to) return null;
  const adj = new Map<string, { to: string; via: string }[]>();
  for (const [a, b, ab, ba] of LINKS) {
    adj.set(a, [...(adj.get(a) ?? []), { to: b, via: ab }]);
    adj.set(b, [...(adj.get(b) ?? []), { to: a, via: ba }]);
  }
  const prev = new Map<string, { from: string; via: string }>();
  const queue = [from];
  const seen = new Set([from]);
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur === to) break;
    for (const e of adj.get(cur) ?? []) {
      if (seen.has(e.to)) continue;
      seen.add(e.to);
      prev.set(e.to, { from: cur, via: e.via });
      queue.push(e.to);
    }
  }
  if (!prev.has(to)) return null;
  let node = to;
  let step = prev.get(node)!;
  while (step.from !== from) {
    node = step.from;
    step = prev.get(node)!;
  }
  return step.via;
}
