#!/bin/bash
set -eu
sdk=${SDK:-../sdk}
mkdir -p out/tools
java -jar "$sdk/ecj.jar" -proc:none -nowarn -8 -d out/tools src/{Pack,Release}.java Publish.java
java -cp out/tools games.exlius.launcher.Publish "$@"
