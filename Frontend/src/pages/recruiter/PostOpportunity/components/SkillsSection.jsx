import RichTextArea from './RichTextArea';

/**
 * SkillsSection — Rich-text required skills description + recommended skill chips.
 *
 * Props:
 *  - value: string
 *  - onChange: (html: string) => void
 */
const SkillsSection = ({
  value = "",
  onChange,
  error = "",
}) => {
  return (
    <div className="w-full">
      <RichTextArea
        label="Required Skills"
        value={value}
        onChange={onChange}
        placeholder="Describe required skills, tools, experience, and proficiency levels..."
        maxLength={4000}
        required
        error={error}
      />
    </div>
  );
};

export default SkillsSection;
