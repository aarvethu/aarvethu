module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: [['module-resolver', {root: ['./'], alias: {'@mobile': './src'}}], 'react-native-reanimated/plugin'],
};
