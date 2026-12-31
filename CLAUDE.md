# Vylo's REFLECT and Exlius

Continue development of these existing projects. Read this handoff first. Keep both projects together. Start by checking the build and stating what you can run. Wait for my requested changes. Show me the actual previews before each release. Do not publish, change the live database, or replace signing keys without my approval.

## Snapshot

REFLECT public version 66, source ca2ed61a1834294485a788e86cf006e6910f2a2b. Public origin https://reflect-hard-copy-vylo.coiledhazel17.chatgpt.site
Exlius for Android 0.3.0, version code 3, package games.exlius.launcher, signed UI revision 9. Android minimum API 26. Exlius is currently a single-game launcher. Adding a second game is a possible future project.

## Start REFLECT

Use Node.js 24. From the extracted root run the following commands in a terminal.

    cd REFLECT
    npm ci
    npm test
    npm run build
    node shop-test.mjs
    node ../check-release.mjs
    npm run dev

Open http://127.0.0.1:4173 in a browser. Rebuild and restart after edits. Local previews start with an empty SQLite database at REFLECT/.local/reflect.sqlite and retain data across restarts. Pending migrations run automatically. Keep the preview on loopback. Never import real player records into the development checkout. Use two independent browser profiles for multiplayer tests. The local server is for development on your own machine. For Windows, double-click Preview-REFLECT.cmd after installing Node 24. It installs packages once and starts the preview. Keep its window open.

The original scripts/validate-artifact.mjs is a legacy check that rejects the current wardrobe UI. Use the release check above instead. The export passed 146 tests and reproduced the published Worker file byte for byte. Generated dist and node_modules are omitted. The original Worker SHA-256 is 24621eded734358eafe938ba58e46dcd2e83a65b5b1ac2176c47ec4c24d7e13c. The build bundles artwork, audio, game code and the launcher releases. Preserve these assets and the package lock.

## Code map

- REFLECT/src/app.ts starts Phaser. public/index.html and public/design.css contain the interface. src/club.ts handles profiles and selection. src/lobby.ts handles rooms. src/duel.ts renders VS cards.
- src/match.ts is the shared match simulation. Also see timeline.ts, online.ts, bot.ts and direct.ts. The live service is in worker/index.js, rooms.js, players.js, queue.js and developer.js.
- src/ladder.ts and search.ts implement ranks and matchmaking. assets/ranks contains the shipped badge files. Exelion effects are in the stylesheet. Keep current and peak Elo. Bronze starts at 0, Silver 1000, Gold 1300, Platinum 1600, Diamond 1900, Prism 2200, Eclipse 2500 and Exelion 2800. Bronze through Diamond have III, II, I. Equal Elo wins earn 16 when the opponent has at least 16. Do not reset ratings.
- Preserve ONYX, RIME, MULK and OZEN, moving arenas, touch and desktop controls, shop and swipeable VS skin previews. Black Tie, Deep Six and Parallax remain developer-only. Guests can inspect them. Locked outfits block Ready Up. Keep Stormfang removed. Earlier milestones in README.md may describe older behavior.
- Test the actual served build at phone landscape size and on desktop. Test matchmaking, ranked progress, quick rematches, skin locks and profiles. Keep game audio and existing visuals unless requested.

## Exlius development

Exlius/current-ui.html is an editable copy of REFLECT/exlius/ui-9.txt. Start launcher design edits there. Exlius/assets/index.html is the older fallback bundled inside the original APK. Keep the original signed release files untouched. For a new release, stage the edited UI in assets/index.html in a working copy. Follow Exlius/README.md for Java 21, ECJ 3.39, Android SDK 35, build-tools and bash scripts. Its revision 2 example is historical. Use a new revision greater than 9 for a new signed UI. Preserve Launcher.send and render(state). Native changes require increasing the build code and version and producing a new signed APK.

- src/Home.java serves the launcher and bridge. Game.java is the isolated game WebView. Pack.java pins the REFLECT origin and caches a fixed asset list. Gate.java, Release.java and Updates.java control launch checks and updates. Keep the game WebView isolated from the launcher bridge.
- REFLECT/exlius/Exlius-3.apk is the existing Android binary. Its manifest signature and both signed file hashes were checked against its signing certificate. The bundled fallback matches the original source. No new Android binary was built. Test on a real Android device before shipping.
- Check new resource paths against Pack.files, download counts and the 24,000,000 byte per-file limit. Game updates use versioned script and stylesheet URLs. Preserve the existing release manifest and UI endpoints.
- The original PKCS12 signing keystore and its password are excluded. Keep them private and use SIGN_KEY and SIGN_PASS only in a trusted local build environment. Existing installations need the original signing identity for updates, including signed UI updates. Without it, a separately signed new installation requires a separate distribution plan. Do not uninstall the existing launcher to test this. Uninstalling clears app-local data.

## Hosting and data boundaries

The repository transfers source, assets and scripts. It does not transfer ownership of the live site, its URLs, cloud credentials, private keys, developer activation code, active accounts or player data. REFLECT/.openai/hosting.json identifies the original site. It grants no access. The SQL schema is in drizzle. Use a separate empty development database and apply migrations in order. Production requires a compatible Worker service with a DB binding. Static hosting alone cannot run multiplayer. Do not point a new deployment at production data without explicit authorization.

The worker expects a trusted authentication layer for oai-authenticated-user-id. Strip client-supplied identity headers at any new host and only inject validated server identities. Configure EXL_OWNER_HASH privately if developer access is needed. Preserve device and guest identity handling. A new origin will not inherit local browser data. Changing the host also requires planning for Pack.BASE and existing launcher installs. Never put credentials into the repository, prompts or Git.

## Continuity
Keep the live site, update URL, app package, signing key and existing device storage intact. The separate private SQLite snapshot covers players, results and developer_access only. Keep it offline outside the checkout. It excludes live sessions and device-local credentials and is a point-in-time snapshot. For recovery, inspect a duplicate offline and compare schemas and row counts before planning a restore. Never overwrite newer results. A hosting migration requires a fresh export, tested identity mapping, a compatible update path and rollback. Verify existing guest and developer access on an upgrade before releasing.
