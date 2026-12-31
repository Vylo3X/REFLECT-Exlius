import {fighterName} from './kit.ts'
import {standing,mirror} from './ladder.ts'
import type {Card} from './career.ts'

export function matchup(root:HTMLElement,map:string,mode:string,players:Card[],ratings:(number|undefined)[],cpu=''){
 const heading=document.createElement('small')
 heading.textContent=mode+'  /  '+map
 const paired=mode==='ranked'&&ratings[0]!=null&&ratings[1]!=null&&mirror(ratings[0],ratings[1])
 if(paired)heading.textContent='Mirror Match  /  Both one win away'
 const vs=document.createElement('b');vs.textContent='VS'
 const sides=players.map((player,i)=>{
  const panel=document.createElement('section')
  panel.dataset.banner=String(player.appearance?.[0]??0)
  const face=document.createElement('i'),title=document.createElement('strong'),info=document.createElement('span')
  const name=fighterName(player.kit),elo=ratings[i]
  face.className=name.toLowerCase()+'Face'
  title.dataset.ink=String(player.appearance?.[1]??0)
  if(player.appearance?.[2]){face.className="portraitArt";face.dataset.avatar=String(player.appearance[2])}
  title.textContent=player.name;title.dir='auto'
  if(player.name.length>10)title.style.fontSize="calc(39 * var(--s))"
  info.textContent=name+(elo!=null?'   ·   '+standing(elo).title+' '+elo:i&&cpu?'   ·   '+cpu:'')
  const strip=document.createElement("div"),fighter=document.createElement("i")
  fighter.className=name.toLowerCase()+"Face"
  strip.append(fighter,info)
  if(elo!=null&&mode==='ranked'){
    const icon=document.createElement('span')
    icon.className='rankIcon';icon.dataset.rank=standing(elo).rank.name
    info.prepend(icon)
    if(paired){
      const bar=document.createElement('div')
      bar.className='mirrorMeter'
      bar.style.setProperty('--filled',standing(elo).percent+'%')
      info.append(bar)
    }
  }
  if(player.badge){const badge=document.createElement("em");badge.textContent="DEV";strip.append(badge)}
  panel.append(face,title,strip)
  return panel
 })
 root.replaceChildren(heading,sides[0],vs,sides[1])
}
