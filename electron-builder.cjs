module.exports = {
  appId: 'family.little-chinese-adventurers',
  productName: '小小中文探险家',
  artifactName: '小小中文探险家.${ext}',
  directories: { output: 'desktop-release', buildResources: 'desktop' },
  files: ['dist/**/*', 'desktop/main.cjs', 'desktop/assets.cjs', 'desktop/self-test.cjs', 'desktop/icon.png', 'package.json'],
  asar: true,
  compression: 'normal',
  npmRebuild: false,
  electronVersion: '45.6.1',
  electronDist: 'node_modules/electron/dist',
  win: { target: [{ target: 'portable', arch: ['x64'] }], executableName: 'LittleChineseAdventurers', icon: 'desktop/icon.ico', signAndEditExecutable: false },
  portable: { requestExecutionLevel: 'user' },
};
