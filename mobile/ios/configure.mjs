// Applies Hearth's settings to the Xcode project Capacitor generated (mobile/ios/ios).
// Safe to run again: after "npx cap add ios", or whenever mobile/app.json changes.
//
//   node configure.mjs
//
// - app ID and version from mobile/app.json
// - iPhone only, portrait only
// - the microphone explanation iOS shows before asking
// - "uses only standard encryption" (HTTPS), so no export paperwork
// - a privacy manifest declaring no tracking and no data collected
// - the app icon and launch screen from ios/resources

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'app.json'), 'utf8'));
const PROJ = path.join(HERE, 'ios', 'App');
const PLIST = path.join(PROJ, 'App', 'Info.plist');
const PBX = path.join(PROJ, 'App.xcodeproj', 'project.pbxproj');
if (!fs.existsSync(PBX)) { console.error('No Xcode project yet: run "npx cap add ios" first.'); process.exit(1); }

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// ---- capacitor.config.json: the same app ID as the stores use ----
const capFile = path.join(HERE, 'capacitor.config.json');
const cap = JSON.parse(fs.readFileSync(capFile, 'utf8'));
cap.appId = APP.packageId; cap.appName = APP.appName || 'Hearth';
fs.writeFileSync(capFile, JSON.stringify(cap, null, 2) + '\n');

// ---- Info.plist ----
let plist = fs.readFileSync(PLIST, 'utf8');
const setKey = (key, valueXml) => {
  const re = new RegExp(`\\s*<key>${key}</key>\\s*(<string>[^<]*</string>|<true/>|<false/>|<array>[\\s\\S]*?</array>)`);
  plist = re.test(plist) ? plist.replace(re, `\n\t<key>${key}</key>\n\t${valueXml}`) : plist.replace(/\n<\/dict>\s*<\/plist>\s*$/, `\n\t<key>${key}</key>\n\t${valueXml}\n</dict>\n</plist>\n`);
};
setKey('CFBundleDisplayName', `<string>${esc(APP.appName || 'Hearth')}</string>`);
setKey('NSMicrophoneUsageDescription', `<string>${esc('Hearth listens while you read out loud, so it can help when you get stuck. Your voice is turned into words on your iPhone and is never sent anywhere. You can say no and tap words instead.')}</string>`);
setKey('ITSAppUsesNonExemptEncryption', '<false/>');
setKey('UIRequiredDeviceCapabilities', '<array>\n\t\t<string>arm64</string>\n\t</array>');
setKey('UISupportedInterfaceOrientations', '<array>\n\t\t<string>UIInterfaceOrientationPortrait</string>\n\t</array>');
setKey('UISupportedInterfaceOrientations~ipad', '<array>\n\t\t<string>UIInterfaceOrientationPortrait</string>\n\t</array>');
fs.writeFileSync(PLIST, plist);

// ---- the Xcode project ----
let pbx = fs.readFileSync(PBX, 'utf8');
pbx = pbx.replace(/TARGETED_DEVICE_FAMILY = "1,2";/g, 'TARGETED_DEVICE_FAMILY = 1;')
  .replace(/PRODUCT_BUNDLE_IDENTIFIER = [^;]+;/g, `PRODUCT_BUNDLE_IDENTIFIER = ${APP.packageId};`)
  .replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${APP.versionName || '0.1.0'};`)
  .replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${APP.versionCode || 1};`);

// The privacy manifest, added to the app's resources once.
const PRIV_REF = 'A7E1C0DE0000000000000001', PRIV_BUILD = 'A7E1C0DE0000000000000002';
if (!pbx.includes(PRIV_REF)) {
  pbx = pbx.replace('/* Begin PBXBuildFile section */', `/* Begin PBXBuildFile section */\n\t\t${PRIV_BUILD} /* PrivacyInfo.xcprivacy in Resources */ = {isa = PBXBuildFile; fileRef = ${PRIV_REF} /* PrivacyInfo.xcprivacy */; };`)
    .replace('/* Begin PBXFileReference section */', `/* Begin PBXFileReference section */\n\t\t${PRIV_REF} /* PrivacyInfo.xcprivacy */ = {isa = PBXFileReference; lastKnownFileType = text.xml; path = PrivacyInfo.xcprivacy; sourceTree = "<group>"; };`)
    .replace(/(\/\* config\.xml \*\/,\n)/, `$1\t\t\t\t${PRIV_REF} /* PrivacyInfo.xcprivacy */,\n`)
    .replace(/(\/\* config\.xml in Resources \*\/,\n)/, `$1\t\t\t\t${PRIV_BUILD} /* PrivacyInfo.xcprivacy in Resources */,\n`);
  if ((pbx.match(new RegExp(PRIV_REF, 'g')) || []).length !== 3 || (pbx.match(new RegExp(PRIV_BUILD, 'g')) || []).length !== 2) {
    throw new Error('Could not add the privacy manifest to the Xcode project (the template has changed).');
  }
}
fs.writeFileSync(PBX, pbx);
fs.writeFileSync(path.join(PROJ, 'App', 'PrivacyInfo.xcprivacy'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>NSPrivacyTracking</key>
	<false/>
	<key>NSPrivacyTrackingDomains</key>
	<array/>
	<key>NSPrivacyCollectedDataTypes</key>
	<array/>
	<key>NSPrivacyAccessedAPITypes</key>
	<array/>
</dict>
</plist>
`);

// ---- icon and launch screen ----
const RES = path.join(HERE, 'resources');
fs.copyFileSync(path.join(RES, 'AppIcon-1024.png'), path.join(PROJ, 'App', 'Assets.xcassets', 'AppIcon.appiconset', 'AppIcon-512@2x.png'));
for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
  fs.copyFileSync(path.join(RES, 'splash-2732.png'), path.join(PROJ, 'App', 'Assets.xcassets', 'Splash.imageset', f));
}
console.log(`Configured the iPhone app: ${APP.packageId} ${APP.versionName} (${APP.versionCode}), iPhone only, portrait.`);
