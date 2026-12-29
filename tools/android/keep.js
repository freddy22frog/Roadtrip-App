// Config plugin: react-native-maps brings in androidx.work, whose database is created by name when the app
// starts. The release build's shrinker drops its constructor unless told not to, and the app then closes on opening.
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const RULE = '-keep class * extends androidx.room.RoomDatabase { <init>(); }';

module.exports = (config) =>
  withDangerousMod(config, ['android', (c) => {
    const file = path.join(c.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
    const text = fs.readFileSync(file, 'utf8');
    if (!text.includes(RULE)) fs.writeFileSync(file, `${text}\n${RULE}\n`);
    return c;
  }]);
