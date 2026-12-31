// Signing switches itself on when certificates are present, so the same build works with and without them.
for (const k of ['CSC_LINK', 'CSC_KEY_PASSWORD', 'APPLE_ID', 'APPLE_APP_SPECIFIC_PASSWORD', 'APPLE_TEAM_ID']) if (process.env[k] === '') delete process.env[k]
const macSigned = Boolean(process.env.CSC_LINK && process.env.APPLE_ID)
export default {
  appId: 'com.swastik221.stoic',
  productName: 'Stoic',
  copyright: 'Copyright © 2026 Swastik. All rights reserved.',
  directories: { output: 'release', buildResources: 'build' },
  files: ['out/**', 'package.json', 'build/icon.png', 'build/trayTemplate*.png', 'LICENSE', '!node_modules/**'],
  extraResources: [{ from: 'build/NOTICES.txt', to: 'NOTICES.txt' }],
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
    artifactName: 'Stoic-mac-${arch}.${ext}',
    minimumSystemVersion: '13.0',
    ...(macSigned ? { hardenedRuntime: true, notarize: true } : { identity: '-', hardenedRuntime: false, notarize: false }),
    extendInfo: { NSScreenCaptureUsageDescription: 'Stoic takes a screenshot only when you ask for one.' }
  },
  dmg: { title: 'Stoic', contents: [{ x: 150, y: 200 }, { x: 390, y: 200, type: 'link', path: '/Applications' }], window: { width: 540, height: 400 } },
  win: { icon: 'build/icon.png', target: [{ target: 'nsis', arch: ['x64'] }], artifactName: 'Stoic-windows-setup.${ext}' },
  nsis: { oneClick: true, perMachine: false, deleteAppDataOnUninstall: false, createDesktopShortcut: true, shortcutName: 'Stoic' }
}
