/**
 * Global UserAvatar component with automated graceful fallback to ui-avatars.
 */
export default function UserAvatar({
  src,
  name = "User",
  className = "w-7 h-7 md:w-[30px] md:h-[30px] rounded-full object-cover",
  fallbackBg = "0A2665",
  fallbackColor = "fff",
}) {
  return (
    <img loading="lazy" decoding="async"
      src={src}
      alt={`${name} Profile`}
      className={className}
      onError={(e) => {
        if (!e.currentTarget.dataset.fallback) {
          e.currentTarget.dataset.fallback = "true";
          e.currentTarget.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
            name || "User"
          )}&background=${fallbackBg}&color=${fallbackColor}`;
        }
      }}
    />
  );
}
