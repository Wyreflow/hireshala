import  { useState, useEffect, useRef } from "react";

export default function Modal({
  isOpen,
  onClose,
  children,
  maxWidth = "max-w-md",
  className = "",
  rounded = "rounded-4xl",
  role = "dialog",
  ariaLabelledby,
}) {
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isAnimating, setIsAnimating] = useState(false);
  const modalRef = useRef(null);
  const previousFocusRef = useRef(null);

  if (isOpen && !shouldRender) {
    setShouldRender(true);
  }

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => setIsAnimating(true), 10);
      return () => clearTimeout(timer);
    }
    const animTimer = setTimeout(() => setIsAnimating(false), 0);
    const renderTimer = setTimeout(() => setShouldRender(false), 200);
    return () => {
      clearTimeout(animTimer);
      clearTimeout(renderTimer);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = "";
      };
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      previousFocusRef.current = document.activeElement;
      const timer = setTimeout(() => {
        const focusable = modalRef.current?.querySelectorAll("a, button, input, textarea, select");
        if (focusable && focusable.length > 0) {
          focusable[0].focus();
        }
      }, 50);

      return () => {
        clearTimeout(timer);
        if (previousFocusRef.current) {
          previousFocusRef.current.focus();
        }
      };
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }

      if (e.key === "Tab") {
        const focusable = modalRef.current?.querySelectorAll("a, button, input, textarea, select");
        if (!focusable || focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === first) {
            last.focus();
            e.preventDefault();
          }
        } else {
          if (document.activeElement === last) {
            first.focus();
            e.preventDefault();
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!shouldRender) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 transition-opacity duration-200 ease-in-out ${
        isAnimating ? "opacity-100" : "opacity-0"
      }`}
    >
      <button
        type="button"
        aria-label="Close modal"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-[2px] cursor-default"
      />
      <div
        ref={modalRef}
        role={role}
        aria-modal="true"
        aria-labelledby={ariaLabelledby}
        className={`relative z-10 w-full ${maxWidth} max-h-[90vh] overflow-y-auto overflow-x-hidden min-w-0 break-words [overflow-wrap:anywhere] bg-white ${rounded} shadow-2xl transform transition-all duration-200 ease-in-out ${
          isAnimating ? "opacity-100 scale-100" : "opacity-0 scale-95"
        } ${className}`}
      >
        {children}
      </div>
    </div>
  );
}
