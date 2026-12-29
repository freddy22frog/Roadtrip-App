// Config plugin: signs release builds with the private key, which stays outside the repo.
// The file and password come from the environment (tools/android/env.sh), never from here.
const { withAppBuildGradle } = require('expo/config-plugins');

const RELEASE = `signingConfigs {
        release {
            def store = System.getenv('ROADTRIP_KEYSTORE')
            def pass = System.getenv('ROADTRIP_KEYSTORE_PASSWORD_FILE')
            if (store && pass) {
                storeFile file(store)
                storePassword file(pass).text.trim()
                keyPassword file(pass).text.trim()
                keyAlias 'roadtrip'
            }
        }`;

module.exports = (config) =>
  withAppBuildGradle(config, (c) => {
    let text = c.modResults.contents;
    const release = /(buildTypes\s*\{[\s\S]*?\brelease\s*\{[\s\S]*?signingConfig\s+)signingConfigs\.debug/;
    // Failing here is better than quietly shipping an APK signed with the public debug key
    if (!/signingConfigs\s*\{/.test(text) || !release.test(text)) throw new Error('signing.js: android/app/build.gradle has changed shape');
    text = text.replace(release, '$1signingConfigs.release').replace(/signingConfigs\s*\{/, RELEASE);
    c.modResults.contents = text;
    return c;
  });
