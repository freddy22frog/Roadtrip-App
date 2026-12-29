// app.json holds everything except the map key, which comes from the build machine's environment and is
// never committed. tools/android/build.sh refuses to build without it.
module.exports = ({ config }) => ({
  ...config,
  plugins: [...config.plugins, './tools/android/signing.js', './tools/android/keep.js', ['react-native-maps', { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_KEY }]],
});
