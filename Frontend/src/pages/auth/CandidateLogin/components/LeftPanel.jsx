
import leftPanelSvg from "../../../../assets/webp/left_panel.webp";
import leftPanelMobileSvg from "../../../../assets/webp/left_panel_mobile.webp";

export default function LeftPanel({
  widthClassName = "lg:w-1/2",
}) {

  return (
    <>
      <div className="flex flex-col relative w-full overflow-hidden lg:hidden bg-white">
        <img
          src={leftPanelMobileSvg}
          alt="Hireshala Mobile Panel"
          className="w-full h-auto object-cover block" loading="lazy" decoding="async" />
      </div>

      <aside
        className={`hidden lg:block relative ${widthClassName} lg:h-screen p-0 m-0 overflow-hidden`}
        style={{ background: "linear-gradient(156.28deg, #1E3A8A 0%, #004AC6 100%)" }}
      >
        <img
          src={leftPanelSvg}
          alt="Hireshala Left Panel"
          className="absolute inset-0 w-full h-full block"
          style={{ objectFit: "fill" }} loading="lazy" decoding="async" />
      </aside>
    </>
  );
}