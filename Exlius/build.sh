#!/bin/bash
set -eu
cd "$(dirname "$0")"
sdk=${SDK:-../sdk}
bt=$sdk/android-15
jar=$sdk/android-35/android.jar
mkdir -p out/classes
java -jar "$sdk/ecj.jar" -proc:none -nowarn -8 -classpath "$jar" -d out/classes src/*.java
java -cp "$bt/lib/d8.jar" com.android.tools.r8.D8 --min-api 26 --lib "$jar" --output out out/classes/games/exlius/launcher/*.class
"$bt/aapt2" compile --dir res -o out/resources.zip
"$bt/aapt2" link --manifest AndroidManifest.xml -A assets -I "$jar" -o out/base.apk out/resources.zip
(cd out && zip -q base.apk classes.dex)
"$bt/zipalign" -f 4 out/base.apk out/app.apk
"$bt/apksigner" sign --ks "$SIGN_KEY" --ks-pass env:SIGN_PASS --out Exlius-0.3.apk out/app.apk
"$bt/apksigner" verify --verbose Exlius-0.3.apk
