import {readFileSync} from 'node:fs'
export function mythicFiles(){
 return ['onyx','mulk','ozen'].map(n=>'assets/fighters/'+n+'-mythic.png').map(f=>'data:image/'+f.split('.').pop()+';base64,'+readFileSync(f).toString('base64'))
}
