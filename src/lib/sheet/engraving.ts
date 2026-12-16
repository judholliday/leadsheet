/**
 * Shapes for drawing a treble staff, shared by the on-screen staff and the PDF.
 * Positions are in staff spaces (the gap between two staff lines) so either
 * can scale them to its own size.
 */

/**
 * Treble clef outline (SMuFL gClef, U+E050) from the Bravura font by Steinberg
 * Media Technologies GmbH, licensed under the SIL Open Font License 1.1
 * (https://openfontlicense.org). Font units: 1000 per em, one staff space is
 * 250, y points up, and y = 0 is the G line the clef curls around.
 */
export const G_CLEF_PATH =
  'M376 415Q375 424 376 427Q378 430 382 434Q465 510 518 605Q570 700 572 815Q572 881 555 942Q538 1002 507 1048Q495 1066 480 1081Q464 1097 455 1098Q444 1097 425 1082Q406 1067 390 1050Q335 987 313 903Q291 819 292 739Q292 695 296 651Q301 607 306 575Q308 567 307 562Q306 558 297 551Q184 463 95 350Q5 237 0 87Q0 -48 90 -148Q180 -247 364 -252Q382 -252 400 -250Q418 -249 433 -246Q441 -244 444 -245Q447 -246 448 -255Q458 -307 466 -363Q474 -419 475 -456Q471 -563 418 -594Q365 -625 316 -622Q276 -621 256 -612Q236 -603 236 -593Q236 -588 243 -584Q251 -581 268 -576Q293 -570 313 -547Q334 -525 335 -482Q335 -440 310 -410Q285 -381 239 -380Q188 -381 160 -414Q132 -447 132 -495Q130 -548 170 -601Q211 -654 322 -658Q378 -661 446 -622Q513 -582 519 -458Q518 -413 509 -353Q499 -293 490 -244Q488 -236 491 -233Q493 -231 503 -227Q580 -196 625 -135Q670 -74 671 11Q670 110 606 180Q542 249 430 252Q411 251 407 254Q402 257 401 270ZM470 943Q495 943 512 923Q529 902 530 861Q527 778 473 710Q419 643 356 591Q351 586 348 588Q344 589 343 599Q340 619 339 643Q337 667 337 691Q340 809 381 876Q422 942 470 943ZM361 262Q364 249 361 245Q359 242 346 238Q279 214 241 162Q202 109 201 44Q202 -24 233 -70Q264 -115 316 -133Q322 -135 330 -137Q337 -139 343 -139Q349 -139 352 -136Q355 -133 355 -128Q355 -123 350 -120Q346 -117 340 -115Q308 -101 288 -72Q269 -43 268 -8Q269 35 295 66Q322 96 368 109Q380 112 383 111Q387 109 388 101L438 -197Q440 -205 437 -207Q435 -209 424 -211Q412 -213 398 -215Q383 -216 368 -216Q235 -214 158 -150Q82 -86 80 20Q78 64 95 123Q113 181 173 252Q218 301 254 334Q291 366 326 394Q333 400 336 399Q339 398 340 390ZM430 103Q428 112 430 115Q432 118 441 117Q503 110 545 66Q587 21 589 -46Q588 -94 563 -130Q538 -167 495 -188Q486 -193 483 -192Q480 -191 479 -182Z';

/** SVG transform that puts the clef on a staff whose top line is at staffTop. */
export function clefTransform(x: number, staffTop: number, space: number): string {
  const scale = space / 250;
  const gLineY = staffTop + 3 * space; // second line from the bottom
  return `translate(${x} ${gLineY}) scale(${scale} ${-scale})`;
}

/** Sharps (positive) or flats (negative) in each key the app offers. */
export const KEY_ACCIDENTALS: Record<string, number> = {
  C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6,
  F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6,
};

// Half-spaces below the top line for each accidental, in the order written.
const SHARP_STEPS = [0, 3, -1, 2, 5, 1, 4]; // F C G D A E B
const FLAT_STEPS = [4, 1, 5, 2, 6, 3, 7]; // B E A D G C F

/** Width of a key signature, in staff spaces. */
export const keySignatureSpaces = (key: string) => Math.abs(KEY_ACCIDENTALS[key] ?? 0) * 0.75;

/**
 * The key signature as SVG path strings (stroked, not filled), drawn as lines
 * rather than ♯/♭ characters so it doesn't depend on a font.
 */
export function keySignaturePaths(key: string, x: number, staffTop: number, space: number): string[] {
  const count = KEY_ACCIDENTALS[key] ?? 0;
  const steps = count > 0 ? SHARP_STEPS : FLAT_STEPS;
  const u = space / 8; // the shapes were drawn for an 8-unit staff space
  return steps.slice(0, Math.abs(count)).map((step, i) => {
    const cx = x + (i * 0.75 + 0.375) * space;
    const cy = staffTop + (step * space) / 2;
    const p = (dx: number, dy: number) => `${cx + dx * u} ${cy + dy * u}`;
    return count > 0
      ? `M ${p(-1, -5)} L ${p(-1, 6)} M ${p(1.5, -6)} L ${p(1.5, 5)} ` +
          `M ${p(-3, -0.5)} L ${p(3.5, -2.5)} M ${p(-3, 2.5)} L ${p(3.5, 0.5)}`
      : `M ${p(-2, -8)} L ${p(-2, 3)} C ${p(3, -1)}, ${p(3, -3.5)}, ${p(-2, -1)}`;
  });
}

/** A slash notehead for one beat, centred on the middle line, as polygon points. */
export function slashPoints(cx: number, staffTop: number, space: number): string {
  const mid = staffTop + 2 * space;
  const w = space * 0.55;
  const h = space;
  return [
    [cx - w - 0.2 * space, mid + h],
    [cx - w + 0.35 * space, mid + h],
    [cx + w + 0.2 * space, mid - h],
    [cx + w - 0.35 * space, mid - h],
  ]
    .map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`)
    .join(' ');
}

export interface RepeatSign {
  /** x of the thick and the thin line. */
  thick: number;
  thin: number;
  /** Centres of the two dots. */
  dots: { cx: number; cy: number }[];
  /** Dot radius and thick line width. */
  dotRadius: number;
  thickWidth: number;
}

/**
 * A repeat sign on a barline at `x`: thick line, thin line and two dots, facing
 * into the repeated passage (|: at a start, :| at an end).
 */
export function repeatSign(kind: 'start' | 'end', x: number, staffTop: number, space: number): RepeatSign {
  const dir = kind === 'start' ? 1 : -1;
  const thickWidth = 0.4 * space;
  const thick = x + (dir * thickWidth) / 2;
  const thin = x + dir * 0.75 * space;
  const dotX = x + dir * 1.15 * space;
  return {
    thick,
    thin,
    dots: [1.5, 2.5].map((line) => ({ cx: dotX, cy: staffTop + line * space })),
    dotRadius: 0.2 * space,
    thickWidth,
  };
}
