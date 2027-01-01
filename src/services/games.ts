/** Lógica pura de los minijuegos — separada de las pantallas para poder testearla. */

export function shuffle<T>(items: T[], rand = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** "¿Cuál vale más?": dos cartas con precios distintos (si son iguales no hay respuesta correcta). */
export function pickValuePair<T extends { amount: number }>(items: T[], rand = Math.random): [T, T] | null {
  const shuffled = shuffle(items, rand);
  for (let i = 0; i < shuffled.length; i++) {
    for (let j = i + 1; j < shuffled.length; j++) {
      if (shuffled[i].amount !== shuffled[j].amount) return [shuffled[i], shuffled[j]];
    }
  }
  return null;
}

/** "¿Quién es ese Pokémon?": la respuesta + 3 opciones mezcladas. Null si no hay 3 Pokémon distintos. */
export function buildWhoRound<T extends { id: number }>(
  pokemon: T[],
  rand = Math.random,
  previousId?: number,
): { answer: T; options: T[] } | null {
  if (pokemon.length < 3) return null;
  const pool = shuffle(pokemon, rand);
  // Evita repetir el mismo Pokémon dos rondas seguidas.
  const answer = pool.find((p) => p.id !== previousId) ?? pool[0];
  const others = pool.filter((p) => p.id !== answer.id).slice(0, 2);
  return { answer, options: shuffle([answer, ...others], rand) };
}

export interface Fighter {
  damage: number;
  hp: number;
}

/** Batalla: gana el ataque más fuerte; si empatan, el que tiene más HP. */
export function battleWinner(a: Fighter, b: Fighter): 'a' | 'b' | 'tie' {
  if (a.damage !== b.damage) return a.damage > b.damage ? 'a' : 'b';
  if (a.hp !== b.hp) return a.hp > b.hp ? 'a' : 'b';
  return 'tie';
}

/** Memorama: `pairs` cartas distintas, cada una dos veces, mezcladas. Null si no alcanzan 3 parejas. */
export function buildMemoryDeck<T extends { id: string | number }>(
  items: T[],
  pairs = 6,
  rand = Math.random,
): { key: string; item: T }[] | null {
  const unique = [...new Map(items.map((item) => [item.id, item])).values()];
  if (unique.length < 3) return null;
  const chosen = shuffle(unique, rand).slice(0, pairs);
  return shuffle(
    chosen.flatMap((item) => [
      { key: `${item.id}-a`, item },
      { key: `${item.id}-b`, item },
    ]),
    rand,
  );
}


/**
 * Rompecabezas: `order[posición] = pieza`. Se mezcla sin que ninguna pieza
 * arranque en su lugar (si no, el niño encuentra piezas "ya puestas" sin hacer nada).
 */
export function scramblePuzzle(pieces: number, rand = Math.random): number[] {
  const solved = Array.from({ length: pieces }, (_, i) => i);
  if (pieces < 2) return solved; // con 1 pieza no hay forma de desacomodarla (el while no terminaría)
  let order = shuffle(solved, rand);
  while (order.some((piece, pos) => piece === pos)) order = shuffle(solved, rand);
  return order;
}

/** Intercambia dos posiciones (así se mueven las piezas: tocar una y luego otra). */
export function swapPieces(order: number[], a: number, b: number): number[] {
  const next = [...order];
  [next[a], next[b]] = [next[b], next[a]];
  return next;
}

export const isPuzzleSolved = (order: number[]) => order.every((piece, pos) => piece === pos);

/** ¡Atrápalo!: cuánto se queda asomado un Pokémon — empieza lento y acelera (1.5s → 0.8s). */
export function popDuration(elapsedMs: number, totalMs: number): number {
  const progress = Math.min(1, Math.max(0, elapsedMs / totalMs));
  return Math.round(1500 - progress * 700);
}

/** Un hoyo libre al azar (null si están todos ocupados). */
export function pickHole(holes: number, occupied: number[], rand = Math.random): number | null {
  const free = Array.from({ length: holes }, (_, i) => i).filter((h) => !occupied.includes(h));
  return free.length ? free[Math.floor(rand() * free.length)] : null;
}

/** Los dorados (raros) valen 3. */
export const catchPoints = (golden: boolean) => (golden ? 3 : 1);

/**
 * ¿`value` mejora el récord? 'high' = más es mejor (puntos, racha); 'low' = menos
 * es mejor (segundos, intentos). Un 0 en 'high' nunca es récord: no se presume.
 */
export function isNewRecord(best: number | null, value: number, better: 'high' | 'low'): boolean {
  if (better === 'high') return value > (best ?? 0);
  return best === null || value < best;
}

/**
 * Acomoda `count` casillas iguales (`ratio` = alto/ancho) en un área: prueba
 * cada número de columnas y se queda con el que da las casillas más grandes,
 * sin deformarlas ni salirse. Con `count: 1` es "lo más grande que quepa".
 */
export function fitGrid({
  count,
  width,
  height,
  ratio,
  gap = 0,
}: {
  count: number;
  width: number;
  height: number;
  ratio: number;
  gap?: number;
}): { columns: number; rows: number; cellWidth: number; cellHeight: number } {
  let best = { columns: 1, rows: count, cellWidth: 0, cellHeight: 0 };
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns);
    const cellWidth = Math.floor(
      Math.min((width - gap * (columns - 1)) / columns, (height - gap * (rows - 1)) / rows / ratio),
    );
    if (cellWidth > best.cellWidth) best = { columns, rows, cellWidth, cellHeight: cellWidth * ratio };
  }
  return best;
}

/**
 * Dos cartas con texto (Batalla, ¿Cuál vale más?): lado a lado con el texto
 * abajo, o una sobre otra con el texto al lado — lo que deje la carta más grande.
 */
export function fitPair({
  width,
  height,
  ratio,
  gap,
  frame,
  textWidth,
  textHeight,
}: {
  width: number;
  height: number;
  ratio: number;
  gap: number;
  /** Borde + relleno del marco de cada carta (los dos lados sumados). */
  frame: number;
  textWidth: number;
  textHeight: number;
}): { stacked: boolean; cardWidth: number } {
  const beside = Math.min((width - gap) / 2 - frame, (height - frame - textHeight) / ratio);
  const stacked = Math.min(width - frame - textWidth, ((height - gap) / 2 - frame) / ratio);
  return { stacked: stacked > beside, cardWidth: Math.max(0, Math.floor(Math.max(stacked, beside))) };
}

export const CATCH_HOLES = 12;

/** ¡Atrápalo!: 12 hoyos que cubren toda el área — 3×4 en vertical, 4×3 en horizontal (el hoyo se ensancha, no se encoge). */
export function catchGrid(width: number, height: number) {
  const columns = width > height ? 4 : 3;
  const cellWidth = width / columns;
  const cellHeight = height / (CATCH_HOLES / columns);
  const holeHeight = Math.min(cellWidth, cellHeight) * 0.82;
  return { columns, cellWidth, cellHeight, holeWidth: Math.min(cellWidth * 0.82, holeHeight * 1.5), holeHeight };
}

/**
 * Batalla: qué carta hay en cada lugar de la mesa. Se decide aquí, antes de que
 * nadie toque. Prueba hasta el doble de cartas para que todas tengan ataque con
 * daño; si no salen ni 2 (colección chica o TCGdex caído) juega con las que haya.
 */
export async function dealBattle<T, F extends Fighter>(
  cards: T[],
  load: (card: T) => Promise<F>,
  size = 6,
  rand = Math.random,
): Promise<F[]> {
  const pool = shuffle(cards, rand);
  const tried = await Promise.all(pool.slice(0, size).map(load));
  const strong = (list: F[]) => list.filter((f) => f.damage > 0);
  const found = strong(tried).length;
  // Si ninguna trajo ataque es que no hay conexión: no se espera otra tanda.
  if (found > 0 && found < size) tried.push(...(await Promise.all(pool.slice(size, size * 2).map(load))));
  const dealt = strong(tried).length >= 2 ? strong(tried) : tried;
  return shuffle(dealt.slice(0, size), rand);
}

export interface BattleScore {
  DAD: number;
  KID: number;
  /** Quién escoge primero en la próxima ronda. */
  starts: 'DAD' | 'KID';
}

export const NEW_BATTLE_SCORE: BattleScore = { DAD: 0, KID: 0, starts: 'DAD' };

/** Marcador leído del teléfono; si falta o está dañado, se empieza de cero. */
export function parseBattleScore(raw: string | null): BattleScore {
  try {
    const saved = JSON.parse(raw ?? '');
    const valid = (n: unknown) => Number.isInteger(n) && (n as number) >= 0;
    if (valid(saved.DAD) && valid(saved.KID)) {
      return { DAD: saved.DAD, KID: saved.KID, starts: saved.starts === 'KID' ? 'KID' : 'DAD' };
    }
  } catch {
    // dato dañado
  }
  return NEW_BATTLE_SCORE;
}

/** Suma la ronda (el empate no suma) y pasa el turno de empezar al otro. */
export function scoreRound(score: BattleScore, result: 'DAD' | 'KID' | 'tie'): BattleScore {
  return {
    DAD: score.DAD + (result === 'DAD' ? 1 : 0),
    KID: score.KID + (result === 'KID' ? 1 : 0),
    starts: score.starts === 'DAD' ? 'KID' : 'DAD',
  };
}
