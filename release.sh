#!/bin/zsh
# Builds dist/Black Cat.app (Apple Silicon + Intel) and dist/BlackCat-<version>.dmg
set -e
cd "${0:A:h}"
VERSION=1.0.1
MIN=13.0
NAME="Black Cat"
T=$(mktemp -d); A="$T/dmg/$NAME.app"
mkdir -p "$A/Contents/MacOS" "$A/Contents/Resources" dist
for arch in arm64 x86_64; do
  swiftc -O -swift-version 5 -target $arch-apple-macos$MIN src/main.swift -o "$T/$arch" &
done
wait
lipo -create "$T/arm64" "$T/x86_64" -output "$A/Contents/MacOS/BlackCat"
cp -R src/web "$A/Contents/Resources/web"
cp packaging/AppIcon.icns "$A/Contents/Resources/"
cat > "$A/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>com.irakuz.blackcat</string>
<key>CFBundleName</key><string>$NAME</string>
<key>CFBundleDisplayName</key><string>$NAME</string>
<key>CFBundleExecutable</key><string>BlackCat</string>
<key>CFBundleIconFile</key><string>AppIcon</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>$VERSION</string>
<key>CFBundleVersion</key><string>1</string>
<key>LSMinimumSystemVersion</key><string>$MIN</string>
<key>LSApplicationCategoryType</key><string>public.app-category.productivity</string>
<key>LSUIElement</key><true/>
</dict></plist>
P
xattr -cr "$A"
codesign --force --sign - "$A"
codesign --verify --deep --strict "$A"
ln -s /Applications "$T/dmg/Applications"
cp "packaging/How to open.txt" "$T/dmg/"
hdiutil create -quiet -ov -volname "$NAME" -srcfolder "$T/dmg" -format UDZO "dist/BlackCat-$VERSION.dmg"
ditto "$A" "dist/$NAME.app"
echo "Done: dist/BlackCat-$VERSION.dmg"
