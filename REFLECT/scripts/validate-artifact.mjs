import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const projectRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const workerPath = resolve(projectRoot, "dist/server/index.js");
const manifestPath = resolve(projectRoot, "dist/.openai/hosting.json");

const [source, manifest] = await Promise.all([
  readFile(workerPath, "utf8"),
  readFile(manifestPath, "utf8"),
]);
JSON.parse(manifest);

// A data URL forces ESM parsing even though the generated output has no package.json.
const moduleUrl = `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const workerModule = await import(moduleUrl);
assert.equal(
  typeof workerModule.default?.fetch,
  "function",
  `${pathToFileURL(workerPath)} must export default.fetch`,
);

console.log("Artifact is valid ESM and exports default.fetch");

// Exercise the actual built paths, including a page from the previous release.
const get = path => workerModule.default.fetch(new Request("https://example.test" + path), {});
const home = await (await get("/")).text();
assert.doesNotMatch(home,/data-private-preview|liveRooms|livePrompt|rankLogin|Courtside Preview/);
for(const id of ["makeRoom","enterRoom","casual","ranked","rankSearch"])assert.ok(home.includes('id="'+id+'"'));
assert.equal(await (await get("/online/")).text(), home);
assert.equal(await (await get("/?tour=1")).text(), home);
const scriptUrl = home.match(/src="(\/[0-9a-f]{12}-game\.js)"/)?.[1];
assert.ok(scriptUrl);
assert.equal(await (await get("/online")).text(), home);
const client = await (await get(scriptUrl)).text();
assert.ok(client.length > 50000);
const theme=await get("/skybound.mp3");
assert.equal(theme.headers.get("content-type"),"audio/mpeg");
assert.deepEqual(Buffer.from(await theme.arrayBuffer()),await readFile(resolve(projectRoot,"public/skybound.mp3")));
assert.ok(client.includes("/skybound.mp3")&&home.includes('id="musicVolume"'));
assert.match(home, /<meta property="og:site_name" content="REFLECT">/);
assert.match(home, /id="saveInfo"/);
assert.match(client,/Profile synced/);
assert.match(client,/Saved in this browser/);
const css = await (await get("/design.css")).text();
// Check the stylesheet text separately from the byte-for-byte art checks below.
const styleText = css.replace(/data:image\/webp;base64,[A-Za-z0-9+/=]+/g,"");
assert.doesNotMatch(home + styleText, /egypt|cairo|giza|nile|pyramid|pharaoh|sphinx/i);
for(const id of ["online","custom","frontBoard","seatInfo","skyDeck","runway","lockIn","pickBack","fighterChoices"])assert.ok(home.includes('id="'+id+'"'));
assert.doesNotMatch(home,/tap to strike/i);
for(const retired of ["invite","joinNow","quickRank","friendPoster","lobbyPose","fighterTitle","signature","arenaPick","prevKit","nextKit","currentKit","fighterBar","arenaName"]){
  assert.ok(!home.includes('id="'+retired+'"')&&!client.includes('"'+retired+'"'),retired);
}
assert.ok(!home.includes('data-page="locker"')&&!home.includes('HOME SCREEN'));
assert.match(home, /id="play"><span>TRAINING/);
assert.doesNotMatch(home,/CPU PRACTICE/i);
assert.equal((await get('/summit.webp')).status,200);
assert.match(home, /id="myWardrobe"><span>RESONANTS<\/span>/);
assert.match(home, /data-page="wardrobe"/);
const wardrobe = home.slice(home.indexOf('id="wardrobeView"'),home.indexOf('id="profileView"'));
for(const id of ["pickOnyx","pickRime","lockIn"])assert.ok(wardrobe.includes('id="'+id+'"'));
assert.doesNotMatch(wardrobe,/data-fighter|jerseys|changeFighter/);
const profile = home.slice(home.indexOf('id="profileView"'),home.indexOf('id="recapView"'));
for(const id of ["changeFighter","fighterChoices","dyes","equip","wear","jerseys"])assert.ok(!profile.includes('id="'+id+'"'));
assert.match(styleText,/#highSky\{[^}]*radial-gradient/);
assert.doesNotMatch(styleText,/(?:^|\n)#highSky\{[^}]*var\(--view/);
assert.doesNotMatch(home, /data-fighter|\b(Rush|Axle)\b/i);
for(const id of ["drive","driveLabel","driveInfo"])assert.ok(home.includes('id="'+id+'"'));
assert.match(wardrobe,/ONYX/);
assert.match(wardrobe,/RIME/);
assert.match(wardrobe,/ICE LOCK/);
assert.equal((await get('/rime.webp')).status,200);
assert.doesNotMatch(home,/Jacket color|EQUIP|WARDROBE/);
assert.match(wardrobe,/1\.8×/);
assert.match(home, /id="drive"[^>]*1\.8×[^>]*><b>1\.8×<\/b>/);
assert.match(home, /Tap 1\.8× to arm/);
assert.doesNotMatch(home+client, /2\.5×/);
assert.match(client,/onyx\.webp/);
const mask = await get("/onyx.webp");
assert.equal(mask.status,200);
assert.match(mask.headers.get("content-type"),/image\/webp/);
for(const kit of ["blue","blue-kit","red","red-kit"])assert.equal((await get("/"+kit+".webp")).status,404);
console.log("Verified fixed lobby, Resonants, both fighters and abilities");
for(const key of ["skybreak","volt","ridge","hoverpad"]){
  const path = key + ".webp";
  assert.ok(css.includes("var(--art-"+key+")"));
  const image = await get("/" + path);
  assert.equal(image.status, 200);
  assert.match(image.headers.get("content-type"), /image\/webp/);
  const bytes = Buffer.from(await image.arrayBuffer());
  assert.ok(bytes.length > 20000);
  assert.ok(css.includes('--art-'+key+':url("data:image/webp;base64,'+bytes.toString('base64')+'")'));
}
assert.equal(css.match(/data:image\/webp;base64,/g)?.length,4);
for(const key of ["cairo","giza","nile"])assert.equal((await get("/"+key+".webp")).status,404);
console.log("Verified new arena and lobby assets, plus removal of retired courts");
for(const asset of [home,client,styleText]){
  assert.doesNotMatch(asset,/chatgpt|openai|id="signIn"|made with ai/i);
}
console.log("Verified REFLECT metadata, guest and synced labels, and game branding");
assert.equal(await (await get("/game.js")).text(), client);
const stale = await get(scriptUrl.replace(/^\/(.)/, (_, c) => c === "0" ? "/1" : "/0"));
assert.equal(stale.headers.get("cache-control"), "no-store");
assert.match(stale.headers.get("content-type"), /javascript/);
const recovery = await stale.text();
const { runInNewContext } = await import("node:vm");
let replacements = 0, reloads = 0, button;
const location = {
  href: "https://example.test/online?profile=1#lobby",
  replace(url) { this.href = url; replacements++; },
  reload() { reloads++; }
};
const document = {
  createElement(name) { assert.equal(name, "button"); return { style: {} }; },
  getElementById(id) { assert.equal(id, "load"); return { replaceChildren(el) { button = el; } }; }
};
const recover = () => runInNewContext(recovery, { location, URL, document });
recover();
assert.equal(replacements, 1);
assert.equal(location.href, "https://example.test/online?profile=1&_refresh=1#lobby");
recover();
assert.equal(replacements, 1);
assert.equal(reloads, 0);
button.onclick();
assert.equal(reloads, 1);
console.log("Verified lobby and online script paths, deployment recovery and retry limit");
