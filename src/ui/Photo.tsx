/* A photograph from public/photos, in the size the screen needs. */
export default function Photo({ name, alt = '', sizes = '100vw', eager = false, className = '' }: { name: string; alt?: string; sizes?: string; eager?: boolean; className?: string }) {
  return (
    <img
      src={`/photos/${name}-1280.webp`}
      srcSet={`/photos/${name}-640.webp 640w, /photos/${name}-1280.webp 1280w`}
      sizes={sizes}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      fetchPriority={eager ? 'high' : 'auto'}
      decoding="async"
      className={`block size-full object-cover ${className}`}
    />
  );
}
