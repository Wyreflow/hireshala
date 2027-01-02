import { useState, useRef, useEffect } from "react";
import { Upload, X } from "lucide-react";

const LABEL_CLASS =
  "text-[13px] font-semibold text-[#334155] mb-1.5 flex items-center gap-0.5";

const ERROR_CLASS = "text-xs text-red-500 mt-1 font-medium";

const LogoUploadField = ({ register, errors, setValue, watch }) => {
  const [preview, setPreview] = useState(null);
  const logoValue = watch("companyLogo");
  const fileInputRef = useRef(null);

  // Cleanup preview URL on unmount to prevent memory leaks
  useEffect(() => {
    const currentPreview = preview;
    return () => {
      if (currentPreview && typeof currentPreview === 'string') {
        try {
          URL.revokeObjectURL(currentPreview);
        } catch (error) {
          console.error('Error revoking object URL on unmount:', error instanceof Error ? error.message : String(error));
        }
      }
    };
  }, [preview]);

  const handleFileChange = (e) => {
    const file = e?.target?.files?.[0];
    if (!file) {
      return;
    }
    
    // Validate file type
    if (!file.type.startsWith('image/')) {
      alert('Please select a valid image file');
      return;
    }
    
    // Validate file size (max 5MB)
    const maxSize = 5 * 1024 * 1024; // 5MB
    if (file.size > maxSize) {
      alert('File size must be less than 5MB');
      return;
    }
    
    // Clean up previous preview before creating new one
    if (preview && typeof preview === 'string') {
      try {
        URL.revokeObjectURL(preview);
      } catch (error) {
        console.error('Error revoking previous object URL:', error instanceof Error ? error.message : String(error));
      }
    }
    
    try {
      const objectUrl = URL.createObjectURL(file);
      setPreview(objectUrl);
      setValue("companyLogo", file, {
        shouldValidate: true,
        shouldTouch: true,
        shouldDirty: true,
      });
    } catch (error) {
      console.error('Error creating preview:', error instanceof Error ? error.message : String(error));
      alert('Failed to preview the image. Please try again.');
    }
  };

  const handleRemove = (e) => {
    if (!e) return;
    
    e.stopPropagation();
    e.preventDefault();
    
    // Clean up the object URL to prevent memory leaks
    if (preview && typeof preview === 'string') {
      try {
        URL.revokeObjectURL(preview);
      } catch (error) {
        console.error('Error revoking object URL:', error instanceof Error ? error.message : String(error));
      }
    }
    
    setPreview(null);
    setValue("companyLogo", null, {
      shouldValidate: true,
      shouldTouch: true,
    });
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const hasError = Boolean(errors.companyLogo);

  let logoDisplayName = "Upload Company Logo";
  if (logoValue?.name) {
    logoDisplayName = logoValue.name;
  } else if (typeof logoValue === "string" && logoValue.trim() !== "") {
    logoDisplayName = logoValue;
  }

  return (
    <div className="flex flex-col w-full">
      <label htmlFor="companyLogoInput" className={LABEL_CLASS}>
        Company Logo <span className="text-red-500">*</span>
      </label>

      {/* Hidden file input */}
      <input
        id="companyLogoInput"
        type="file"
        ref={fileInputRef}
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Hidden field registered for validation */}
      <input
        type="hidden"
        {...register("companyLogo", {
          required: "Company Logo is required",
        })}
      />

      <label
        htmlFor="companyLogoInput"
        className={`w-full h-[46px] rounded-[10px] border bg-white px-3.5 text-[14px] text-[#0F172A] placeholder-[#98A2B3] outline-none flex items-center justify-between cursor-pointer select-none transition-colors opacity-100 rotate-0 hover:border-[#0D5BEB] ${
          hasError ? "border-red-500" : "border-[#D0D5DD]"
        }`}
      >
        <div className="flex items-center gap-2.5 overflow-hidden">
          {preview ? (
            <img
              src={preview}
              alt="Logo Preview"
              className="w-7 h-7 rounded object-cover border border-slate-200 shrink-0" loading="lazy" decoding="async" />
          ) : null}
          <span
            className={`truncate text-[14px] ${
              preview || logoValue
                ? "text-[#0F172A] font-medium"
                : "text-[#98A2B3]"
            }`}
          >
            {logoDisplayName}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 ml-2">
          {preview || logoValue ? (
            <button
              type="button"
              onClick={handleRemove}
              aria-label="Remove uploaded logo"
              className="p-1 text-slate-400 hover:text-red-500 transition-colors rounded-full hover:bg-slate-100 cursor-pointer"
            >
              <X size={16} />
            </button>
          ) : (
            <div className="w-7 h-7 rounded-[6px] border border-[#CBD5E1] flex items-center justify-center text-[#475467] bg-[#F8FAFC]">
              <Upload size={15} />
            </div>
          )}
        </div>
      </label>

      {hasError && (
        <span className={ERROR_CLASS} role="alert">
          {errors.companyLogo?.message}
        </span>
      )}
    </div>
  );
};

export default LogoUploadField;
