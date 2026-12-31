# REFLECT-Exlius

[Developer handoff](CLAUDE.md) · [Android launcher](Exlius/README.md)

## Independent test server

[Create a Cloudflare staging copy](https://deploy.workers.cloudflare.com/?url=https://github.com/Vylo3X/REFLECT-Exlius)

Choose a new repository name such as reflect-staging and a new D1 database. Use Node 24, the repository root, build command `npm run build` and deploy command `npm run deploy`. The template creates a separate repository. Subsequent builds follow that copy. The deploy script looks up or creates reflect-staging-db before applying migrations. The build token needs D1 edit access. Do not point this at an existing production database.

Check /api/health for {"ready":true}, then open /online in two separate browser profiles and play a private match. This is a public guest test environment. Do not enter real developer codes. The test worker ignores hosted identity headers and cannot activate developer accounts. The launcher download stays on its original host.

## Before any cutover

Keep the original server available. Validate a secure transfer of signed identities, device credentials, local profiles and unlocks. Test a signed Android upgrade with the original key and an existing installation. Take a fresh private backup and reconcile player records, match history and developer access before switching traffic. Keep all private exports outside Git and the static asset directory. No live data is imported by these scripts. Discarding the staging deployment does not change the original game.
