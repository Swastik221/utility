/** A pixel cup, still steaming. */
const CUP = ['...a..b....', '..a..b.....', '...a..b....', '...........', '.########..', '.##########', '.########.#', '.########.#', '.##########', '..######...', '...........', '##########.']
export const Coffee = ({ size = 16 }: { size?: number }) => <svg className="coffee" width={size} height={size} viewBox="0 0 11 12" shapeRendering="crispEdges" aria-hidden>{CUP.flatMap((r, y) => [...r].map((c, x) => (c === '.' ? null : <rect key={`${x},${y}`} x={x} y={y} width="1.02" height="1.02" className={c === '#' ? undefined : `steam ${c}`} />)))}</svg>
