
import Select from "../../../../components/Common_ui/Select/Select";

function CustomSelect({
  label,
  required,
  name,
  value,
  onChange,
  options = [],
  error,
  placeholder,
  innerLabel,
  disabled,
  searchable,
  creatable = false,
  creatableText = "Use",
  searchPlaceholder,
}) {
  const handleChange = (selectedVal) => {
    if (onChange) {
      onChange({ target: { name, value: selectedVal, type: "select" } });
    }
  };

  return (
    <Select
      label={label}
      required={required}
      name={name}
      value={value}
      onChange={handleChange}
      options={options}
      error={error}
      placeholder={placeholder}
      innerLabel={innerLabel}
      disabled={disabled}
      searchable={searchable ?? options.length >= 8}
      creatable={creatable}
      creatableText={creatableText}
      searchPlaceholder={searchPlaceholder}
    />
  );
}

export default CustomSelect;