#!/usr/bin/env bash
# Installs the downloaded app and checks that it opens. A phone whose web view is too old must say so clearly instead of staying blank.
set -e
P=app.stoic.planner
adb install Stoic-android.apk
adb logcat -c; adb shell am start -W -n $P/.MainActivity
for i in $(seq 1 20); do
  sleep 3; adb exec-out screencap -p > live.png
  adb shell uiautomator dump /sdcard/u.xml > /dev/null 2>&1 || true
  if [ "$1" = explains ]; then adb shell cat /sdcard/u.xml | grep -q "One update first" && ok=1 && break; else [ "$(stat -c %s live.png)" -gt 150000 ] && ok=1 && break; fi
done
adb logcat -d -b crash | grep $P && exit 1
[ -n "$ok" ] && echo "ok: it $1"
