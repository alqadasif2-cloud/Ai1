import fs from 'node:fs';
import path from 'node:path';

const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');

if (!fs.existsSync(manifestPath)) {
  console.error('AndroidManifest.xml not found at', manifestPath);
  process.exit(1);
}

let xml = fs.readFileSync(manifestPath, 'utf8');

const permissions = [
  '<uses-permission android:name="android.permission.INTERNET" />',
  '<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />',
  '<uses-permission android:name="android.permission.CAMERA" />',
  '<uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />',
  '<uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />',
  '<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />',
];

const missing = permissions.filter((perm) => {
  const match = perm.match(/android:name="([^"]+)"/);
  return match && !xml.includes(match[1]);
});

if (missing.length > 0) {
  xml = xml.replace('</manifest>', `    ${missing.join('\n    ')}\n</manifest>`);
}

if (!xml.includes('android:name="android.hardware.camera"')) {
  xml = xml.replace(
    '</manifest>',
    `    <uses-feature android:name="android.hardware.camera" android:required="false" />\n</manifest>`
  );
}

// Enable adjustable keyboard resizing for chat composer UX
if (xml.includes('android:windowSoftInputMode=')) {
  xml = xml.replace(/android:windowSoftInputMode="[^"]*"/, 'android:windowSoftInputMode="adjustResize"');
} else {
  xml = xml.replace(
    /<activity\s/,
    '<activity android:windowSoftInputMode="adjustResize" '
  );
}

fs.writeFileSync(manifestPath, xml, 'utf8');
console.log('AndroidManifest.xml updated with media/camera/network permissions and adjustResize.');

// Ensure app label shows properly in Arabic/English
const stringsPath = path.resolve('android/app/src/main/res/values/strings.xml');
if (fs.existsSync(stringsPath)) {
  let stringsXml = fs.readFileSync(stringsPath, 'utf8');
  stringsXml = stringsXml.replace(
    /<string name="app_name">.*?<\/string>/,
    '<string name="app_name">أونو شات</string>'
  );
  stringsXml = stringsXml.replace(
    /<string name="title_activity_main">.*?<\/string>/,
    '<string name="title_activity_main">أونو شات</string>'
  );
  fs.writeFileSync(stringsPath, stringsXml, 'utf8');
  console.log('strings.xml updated with Arabic app name.');
}

// Write local.properties if ANDROID_HOME is present in CI
const sdkDir = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
if (sdkDir) {
  const localPropsPath = path.resolve('android/local.properties');
  const escaped = sdkDir.replace(/\\/g, '\\\\');
  fs.writeFileSync(localPropsPath, `sdk.dir=${escaped}\n`, 'utf8');
  console.log('local.properties written with sdk.dir =', sdkDir);
}
