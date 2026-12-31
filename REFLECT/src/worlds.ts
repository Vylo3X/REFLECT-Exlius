export const arenas=['ridge','volt','moon','orbit','frost','blackout'] as const
export type Arena=typeof arenas[number]
export const arenaNames={ridge:'Sunset Ridge',volt:'Neon Heights',moon:'Moonfall',orbit:'Zero Gravity',frost:'Frostveil',blackout:'Blackout'} as const
// Preserve saved records from both earlier generations of maps.
const legacy=new Map<string,Arena>([['skybreak','moon'],['cairo','moon'],['nile','volt'],['giza','ridge']])
export function arenaKey(value:unknown):Arena|undefined {
  if(typeof value!=='string')return
  return (arenas as readonly string[]).includes(value)?value as Arena:legacy.get(value)
}
export function readArena(value:unknown):Arena{return arenaKey(value)??arenas[0]}
