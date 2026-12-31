/** Where a saved picture can be read from. Computers serve them from the app itself, phones from the app's own folder. */
let base = '/media'
export const setMedia = (b: string) => { base = b }
export const media = (kind: 'images' | 'shots', file: string) => `${base}/${kind}/${file}`
