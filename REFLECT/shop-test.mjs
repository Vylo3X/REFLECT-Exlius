// Verify the same versioned assets the launcher downloads.
import app from './dist/server/index.js'
import assert from 'node:assert/strict'
const get=async p=>{
 const response=await app.fetch(new Request('https://reflect.test/'+p),{})
 assert.equal(response.status,200)
 return response.text()
}
const html=await get('')
const js=await get(html.match(/[a-f0-9]{12}-game.js/)[0])
const css=await get(html.match(/[a-f0-9]{12}-design.css/)[0])
assert.match(js,/TRY IN WALL DRILL/)
assert.match(js,/BACK TO SHOP/)
assert.match(css,/#stage.wall #backdrop/)
assert.doesNotMatch(js+css,/skinTrial/)
assert.ok(Buffer.byteLength(js)<24000000)
