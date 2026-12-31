// Signing switches itself on when certificates are present, so the same build works with and without them.
for (const k of ['CSC_LINK', 'CSC_KEY_PASSWORD', 'APPLE_ID', 'APPLE_APP_SPECIFIC_PASSWORD', 'APPLE_TEAM_ID']) if (process.env[k] === '') delete process.env[k]
const macSigned = Boolean(process.env.CSC_LINK && process.env.APPLE_ID)
export default {
  appId: 'com.swastik221.stokewick',
  productName: 'Stokewick',
  copyright: 'Copyright © 2026 Swastik Tiwari',
  directories: { output: 'release', buildResources: 'build' },
  files: ['out/**', 'package.json', 'build/icon.png', 'build/trayTemplate*.png', 'LICENSE', 'THIRD_PARTY.md', '!node_modules/**'],
  asar: true,
  compression: 'maximum',
  electronLanguages: ['en', 'en-US'],
  electronFuses: {
    runAsNode: false,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    enableEmbeddedAsarIntegrityValidation: true,
    onlyLoadAppFromAsar: true,
    enableCookieEncryption: true,
    grantFileProtocolExtraPrivileges: false
  },
  mac: {
    category: 'public.app-category.productivity',
    icon: 'build/icon.png',
    target: [{ target: 'dmg', arch: ['arm64', 'x64'] }],
    artifactName: 'Stokewick-mac-${arch}.${ext}',
    minimumSystemVersion: '13.0',
    ...(macSigned ? { hardenedRuntime: true, notarize: true } : { identity: '-', hardenedRuntime: false, notarize: false }),
    extendInfo: { NSScreenCaptureUsageDescription: 'Stokewick takes a screenshot only when you ask for one.' }
  },
  dmg: { title: 'Stokewick', contents: [{ x: 150, y: 200 }, { x: 390, y: 200, type: 'link', path: '/Applications' }], window: { width: 540, height: 400 } },
  win: { icon: 'build/icon.png', target: [{ target: 'nsis', arch: ['x64'] }], artifactName: 'Stokewick-windows-setup.${ext}' },
  nsis: { oneClick: true, perMachine: false, deleteAppDataOnUninstall: false, createDesktopShortcut: true, shortcutName: 'Stokewick' }
}
