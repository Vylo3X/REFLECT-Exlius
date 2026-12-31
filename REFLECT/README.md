# REFLECT • Courtside

## Lobby

The fixed blue background stays in the lobby, friend rooms and Profile. Online opens Casual 1v1, Ranked 1v1 and Custom. Custom lets friends create or join a room. The leaderboard stays on the right.

Resonants previews ONYX, RIME and MULK and their moves. Choose a fighter at Ready Up before Training, Casual, Ranked or entering a custom room. The choice applies to the match and does not change the saved profile.

## ONYX

Tap 1.8× to arm Overdrive before a return. The next successful reflect triggers a palm strike and a glass crack. The outgoing ball travels at 1.8 times the normal adjusted speed for that flight. The next hitter starts from ordinary rally power. A missed swing leaves the ability armed. The cooldown lasts eight seconds of active play and resets with each point.

After the first reflect, the ball takes on a black glass finish and the trail follows the last hitter. Overdrive adds a bright rim, two glints and a shorter trail.

Skybreak, Volt City and Sunset Ridge appear in practice, voting, matches and history. Older preferences, results and pending votes keep their scores and map order.

## RIME

After a successful return, tap Freeze to stop the ball in midair. Tap Release to resume its flight, or wait for the 0.8 second limit. The players can move and swing while it is frozen. A mistimed swing expires normally. Ice Lock cools down for ten seconds after release, resetting each point. An ice trail follows RIME’s returns until the next reflect. Training pairs ONYX and MULK with RIME, and RIME with ONYX.

## MULK

Tap Shield to deploy Bulwark. It returns the next incoming ball automatically on contact. Both players’ successful returns count toward the next charge, starting after the block. Misses, serves, time held frozen and point resets leave the count unchanged. Each new match starts fully charged. Tap MULK in selection to see the shield open.

## Friend matches

Phase 2 adds online friend matches. Open Online → Custom, create a room, and send the six-digit code to one friend. The second player picks Join Room. Both players must ready up and accept each rematch. The opening target alternates on rematches. CPU Practice opens a solo map picker. Tap a poster to start immediately. Restart and Rematch also let you choose again, and Back returns to the previous screen.

Phase 3 adds animated streetwear, distinct poses for the match result, layered court scenery and ink effects. The same three posters appear in the solo picker and online vote. The last practice choice is stored locally in `reflect.arena` and only preselects the solo poster. By default the camera does not follow the ball, the trail is shorter, impact bursts are smaller and fabric motion is more subtle. Extra effects in Settings restores the full treatment when device performance allows. All effects are local and use the same match clock and hit areas on every court.

## Phase 4 • Game feel

Each return has a dry impact sound. As the rally builds, the attack gets brighter, the air tail gets louder and the tally gains ink marks. Perfect hits add a metal snap and two gold glints. Both fighters keep animating and the ball keeps turning through the seven simulation ticks of perfect contact. The renderer prepares the burst artwork on the orb texture before play and draws each burst with one scaled image. Loose shards share one fill per ink. At 4–4, the score turns gold and a double knock announces the deciding serve.

Impact shake nudges the foreground on perfect returns and points. It ends in 112 milliseconds and leaves the controls and scenery steady. The Impact shake switch is independent of Extra effects. Performance mode and system reduced motion disable both while preserving the user's choices. Hit vibration is optional and off by default. On supported phones, a local return gives one pulse and a perfect return gives two. Sound can be muted independently.

The build packs seventeen match effects and four menu cues into the client as mono PCM16LE at 24 kHz. The first touch prepares reusable Web Audio buffers. Up to three effects play alongside one music loop. The original 60-second theme Skybound preloads alongside the game and starts as soon as the browser allows audio. The mix dips during matches and pauses in hidden tabs. Settings → Audio controls the music level, music, sound effects and hit vibration. The in-match speaker mutes or restores both audio channels.

## Phase 5 • Lobby and profiles

The Play, Wardrobe, Profile and History tabs share one player record. The wardrobe offers Ivory, Mint, Flame, Volt and Iris. Retired outfits display as Ivory without changing match history. A matching opponent gets a contrasting color on your screen. Dye is applied once on selection or entry into a match. The same hit zones and timing apply to every kit.

Guests play without signing in. Their nickname, outfit, totals and recent games stay in that browser. The game has no guest sign-in prompt. Existing signed-in players retain their separate synced record and can sign out under Profile. For returning players who need to recover a previous synced profile, the existing hosted sign-in route remains available at `/signin-with-chatgpt?return_to=%2F%3Fprofile%3D1`. Guest history remains available after sign-out. Nicknames are display labels and can repeat. Graphics, sound and touch preferences stay on the device.

History shows up to 20 recent results per mode. Stats and levels use lifetime totals. A finished 1v1 gives 50 XP for a loss or 100 for a win. Practice gives 25 or 50 XP. Each 500 XP gains a level. Leaving practice or a friend room early adds no result. Both seats on the same signed-in profile or the same detected guest browser can play without altering their own record.

The Worker writes online scores from the final simulation, once per match ID and player. The client reports CPU practice scores separately. Only the authenticated owner can read synced history or change the saved nickname and kit. Pending profile edits and practice results retry under their original account slot. The public room flow still works without authentication.

## Phase 6 • Matchmaking and Ranked

Online 1v1 offers Casual, Ranked and the existing friend rooms. Every mode accepts guests. Ranked creates a browser credential on the first guest search. The server stores a digest and manages Elo. Clearing site data removes access to that guest rank. Signed-in profiles stay separate. A public search pairs two active players on the server and opens a 30-second map vote. The first target is random. Public matches always use the server connection. Next Match starts a new search. Friend rooms keep their original rematches and opt-in Direct option.

Ranked starts at 1,000 Elo. The search prioritizes the nearest opponent within 100 points, adds 100 points to the range every ten seconds and searches all divisions after 45 seconds. A game between equal players moves 16 points with a K-factor of 32. The starting thresholds for Bronze, Silver, Gold, Platinum, Diamond and Master are 0, 1000, 1150, 1300, 1450 and 1600. The global board shows the top 50 by Elo, with ties sharing a position. Only aliases used in ranked play and the competitive record appear publicly.

A ranked forfeit or one-sided disconnect longer than 18 seconds awards the rival a win. Cancelling search, missing a vote or losing both connections together costs no rating. Room completion, history and rating changes share an atomic D1 batch. A revision guard prevents duplicated final polls from awarding Elo twice. Private rooms, Casual and CPU practice do not change Elo.

## Map voting

After both players ready up or accept a rematch, each taps one of the three map posters to cast a vote. The room waits for both votes before starting the countdown. Matching choices select that map. On a split vote the server draws one of the two picks with equal probability, then saves the result with the new match. Reloading or repeating a request keeps the original choice. The shared map lasts for the match and leaves practice preferences alone.

## Running checks

Use Node 24 with the lockfile. Run `npm ci`, then `npm test` and `npm run build`. The build type-checks TypeScript and packages the client assets and game service in a single Worker. The preview uses the same Worker with the D1 calls mapped to a temporary SQLite database. The deployed site uses the DB binding and migrations in `drizzle/`.

## Match model

- `src/match.ts` owns the rules. Call `step(match, [left, right])` exactly 120 times per simulated second. Each call advances one tick and returns transient signals. A completed state stops advancing.
- `Frame` holds normalized horizontal movement, vertical aim (-1 low, 0 straight, 1 high) and three one-tick presses. Renderers should sample poses from the resulting state. Hold directional axes between samples and clear press flags after consumption.
- `src/bot.ts` reads the current state to produce the right input frame. It has its own random seed. The simulator only needs the resulting inputs for replay.
- `src/app.ts` hosts the Phaser scene, pointer capture, input sampling, clock and overlays. `src/draw.ts` draws the court and players. Neither is imported by the match core.

## Target lock

The ball turns toward the active player's torso on every tick. Aim controls the initial angle of a return. A jump or dash can force the ball to turn around, and only a successful reflect transfers the lock. Contact with the locked player scores. An edge redirects the ball without ending the rally. The red ball targets the local player and the cream ball targets the CPU.

## Timing

A press opens a 26-tick swing. A miss costs 72 ticks. A quick volley can rearm a successful player as soon as the rival returns. Dash recharges after 180 ticks. The short half-court serve uses a lower speed than a full crossing. The first return uses a baseline of 760 units per second. Subsequent shots multiply the incoming speed by 1.08 or 1.18, capped at 1840.

## Online play

- `worker/rooms.js` accepts JSON control changes at `/api/room`. The service owns the clock, simulator, seats and score. A room code allows one guest to claim the empty seat. Subsequent operations require a separate random seat key retained in the tab session. An active seat appends its validated input batch in a single atomic write. Both players share a short ordered input journal. The server folds it into a checkpoint about every twenty batches. The lobby, checkpoint folding and reconnect transitions use revision checks. Idle views can read without performing a write. Only the game nickname and outfit are shared with the other seat. Account IDs stay on the server.
- `src/timeline.ts` and `src/online.ts` share a 120 Hz simulation. The server advances a checkpoint on demand. New matches can accept delayed inputs for up to 72 ticks (600 ms) and commit earlier when both devices confirm their inputs. Both players predict movement locally and reconcile from the checkpoint. Control changes are sequenced and retried until acknowledged. Presses can overlap a pending poll. A second check near a rival return reduces polling gaps on slow links. Stale replies are discarded. Repeated delays beyond the open window can still cost taps.
- In friend rooms either player can choose Server Only. If both explicitly choose Direct, `src/direct.ts` tries a WebRTC data channel with Cloudflare STUN. This can disclose an IP address to the other player and Cloudflare, so the lobby recommends it only with trusted friends. The room forwards connection setup descriptions only to the other seat. Active rooms discard them after connection or timeout. Only sequenced control hints and round-trip probes travel over the channel. Loss of the direct connection leaves the HTTP path active. The ping label identifies the measured path.
- `src/presentation.ts` separates the display positions from the validated game state. It limits the visible movement of a corrected fighter or ball on each simulation step. A predicted rival miss keeps the ball visible until the point is confirmed or a late return arrives.
- The guest sees a horizontal reflection of the canonical simulation. Input and displayed scores are transformed accordingly. The red ball still means the local player is targeted.
- For two clients that support adaptive timing, the server uses a shared latency estimate capped at 420 ms. Each phone reports the recent median round trip or direct connection delay. The estimate can change before a serve. It stays fixed throughout each rally. An unusually short crossing can reduce a shot’s actual speed while retaining its full power for the next exchange. CPU practice and opening serves keep their original speeds. Only confirmed points count. A brief disconnect pauses the shared clock after 2.6 seconds. Both screens count back in on recovery. A loss over 18 seconds ends the room. Unpaired invites expire in ten minutes. New room creation discards expired records in small batches.
- Browser preview, replay and database tests cover room entry, simultaneous joins, mirrored play, reconnection, rematch and delayed commands. The ladder tests also check concurrent pairings, cancellation, rating changes and timeouts. Large-scale load testing is still outstanding.

## Animation and performance

The match runs at a fixed 120 Hz. The drawing loop samples the two most recent positions on each browser frame. The rig in `src/motion.ts` animates strides, airborne poses, landing and strike recovery. The joint solver limits bend and angular velocity. The match owns every collision, cooldown and target change independently of these poses.

The floating court and sky are separate layers. The ball, target and clothing details use reusable textures. When the renderer falls behind for two sampling windows, the moving canvas steps down in resolution and uses the cached fabric and scarf. The threshold is 59 FPS, or 74 FPS after detecting a high-refresh screen. A drop below 49 FPS triggers a step after one window. Controls and the scoreboard stay at the device resolution. Recovery requires fourteen stable windows and a break in play. Phaser drives the court with a 120 FPS target, no frame limiter and no delta smoothing. The browser and screen determine how many frames can be displayed. The title screen and practice pause menu include Settings for left-handed play, large controls, audio effects, vibration where available, performance mode and the FPS counter. Choosing performance mode uses the smallest moving layer and a steady camera. If animation callbacks stall in a visible match, a timer advances the game loop until the normal cadence returns. The FPS readout counts completed draws during play. The phone display and OS may present fewer frames.

The public path `/online` opens the room choices directly on a fresh visit. An existing seat reconnects after a reload. The CPU pause and results screens also link to Online 1v1. The entry document is served with no-store and uses versioned game and stylesheet URLs to avoid mixing releases.
