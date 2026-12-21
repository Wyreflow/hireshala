
import BaseExperienceForm from "./Components/BaseExperienceForm";

/**
 * FullTimeForm Component
 * Renders full-time work experience input fields matching exact Figma dimensions and styling.
 * Delegates form state and UI rendering to BaseExperienceForm to maintain zero code duplication.
 */
const FullTimeForm = ({
  experiences = [],
  setExperiences,
  commitPendingRef,
  startCollapsed = false,
  title = "Full-Time Work Experience",
  idPrefix = "fulltime",
  addButtonText = "+ Add Experience",
}) => {
  return (
    <BaseExperienceForm
      title={title}
      items={experiences}
      setItems={setExperiences}
      idPrefix={idPrefix}
      updateButtonText="+ Update Experience"
      addButtonText={addButtonText}
      commitPendingRef={commitPendingRef}
      startCollapsed={startCollapsed}
    />
  );
};

export default FullTimeForm;