// Doctor photos live on Cloudinary. Asking for f_auto,q_auto and a width returns a small WebP/AVIF
// instead of the original PNG (about 100 KB -> about 8 KB for a card photo).
export const optimizeImage = (url, width = 400) => {
  if (typeof url !== 'string' || !url.includes('res.cloudinary.com') || !url.includes('/upload/')) return url
  if (/\/upload\/[^/]*(f_auto|w_\d+)/.test(url)) return url // already transformed
  return url.replace('/upload/', `/upload/f_auto,q_auto,w_${width}/`)
}
