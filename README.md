# REFLECT-Exlius

[Developer handoff](CLAUDE.md) · [Android launcher](Exlius/README.md)

## Independent test server

[Create a Cloudflare staging copy](https://deploy.workers.cloudflare.com/?url=https://github.com/Vylo3X/REFLECT-Exlius)

Choose a new repository name such as reflect-staging and a new D1 database. Use Node 24, the repository root, build command `npm run build` and deploy command `npm run deploy`. The template creates a separate repository. Subsequent builds follow that copy. The deploy script looks up or creates reflect-staging-db before applying migrations. The build token needs D1 edit access. Do not point this at an existing production database.

Check /api/health for {"ready":true}, then open /online in two separate browser profiles and play a private match. This is a public guest test environment. Do not enter real developer codes. The test worker ignores hosted identity headers and cannot activate developer accounts. The launcher download stays on its original host.

## Before any cutover

Keep the original server available. Validate a secure transfer of signed identities, device credentials, local profiles and unlocks. Test a signed Android upgrade with the original key and an existing installation. Take a fresh private backup and reconcile player records, match history and developer access before switching traffic. Keep all private exports outside Git and the static asset directory. No live data is imported by these scripts. Discarding the staging deployment does not change the original game.

## Developer transfer pilot

Keep the original device installed. The old game's Profile → Access panel can issue a private 10-minute code on the already verified developer device only. Enter the code once in Profile → Access at https://reflect-staging.abdelrahman72009.workers.dev in an empty browser profile. Never send a code to support, paste it into GitHub, log it, or include it in a URL. Creating another developer code cancels the previous one. The server checks the device and returns fresh credentials on import. A claim copies a snapshot, with no continuous sync or deletion from the original database.

Check name, rating, history, owned skins, badge, controls and developer menu. A guest's rank, local save and the signed-in record are distinct. Use the device that holds the desired save. A different device's local data cannot be retrieved from this one. No background import, launcher switch or general player rollout is enabled. Keep the original site in service. A successful import is bound to the new browser. Do not clear its storage. If the connection drops during import, inspect the new profile before retrying. Conflicting server records are refused. Before opening transfers to players, implement recovery, test multiple devices and handle conflicting progress.
