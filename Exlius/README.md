# Exlius Android preview 0.3.0

Build with Java 21, Eclipse ECJ 3.39, Android platform 35 and Android Build Tools 35.0.0. Set SDK to a folder containing ecj.jar, android-35/android.jar and the extracted android-15 build tools directory. Set SIGN_KEY to your keystore path and SIGN_PASS in the environment. Run bash build.sh. Keep the same signing key for all in-place upgrades. The private preview signing key is excluded.

Home serves local assets and exposes a limited native action interface. Game uses a separate WebView with no native interface, serving local files at the original REFLECT origin. The live server handles API requests. No account privileges are included. Completed asset files survive an interruption. Release detection currently uses the versioned game script and stylesheet names. For media-only releases, bump the game revision too. New asset paths should be added to Pack.files for local caching.

Test on Android before distributing. Check download, pause, resume, profile, training, rotations, system Back, room joins, and interrupted updates. Removing game files preserves WebView storage. Uninstalling Exlius clears app data.
Play and Profile require a successful online check on each new launch. Existing matches are uninterrupted. Android 12 and later use the black system splash. The launcher uses an adaptive icon on Android 8 and later.

## Launcher releases

Set SIGN_KEY and SIGN_PASS privately for the existing PKCS12 keystore. Never publish the keystore. Run from this folder with the current APK and actual version fields. For design changes edit assets/index.html and increment the revision. Embed new artwork within that HTML. Keep the JavaScript bridge and render interface compatible. A design-only release reuses the existing signed APK.

    bash publish.sh 3 0.3.0 2 /path/to/site/exlius Exlius-0.3.apk

For native changes also increment Android versionCode and versionName, adjust the output filename in build.sh, rebuild and sign. Publish the corresponding release files together with the REFLECT site. Verify the deployed release with tests/Live.java and the matching signed APK. Existing installs check on launcher creation and via Settings. Each signed design is scoped to its Android build. Android package installation requires user confirmation. The site repository contains the release files only.
