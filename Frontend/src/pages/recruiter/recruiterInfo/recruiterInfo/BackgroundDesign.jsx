import bgImage from "../../../../assets/images/logo/cd51ff6674d44e06f3d92673edc80c050d41877c.webp";

/**
 * BackgroundDesign Component
 * Renders the full background artwork image for onboarding pages.
 */
const BackgroundDesign = () => {
  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-0 bg-[#F2F5FC]">
      <img
        src={bgImage}
        alt="Background Artwork"
        className="w-full h-full object-cover object-center opacity-90" loading="lazy" decoding="async" />
    </div>
  );
};

export default BackgroundDesign;
