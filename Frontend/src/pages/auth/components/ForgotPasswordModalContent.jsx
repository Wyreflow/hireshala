import { X } from "lucide-react";
import { useForgotPasswordForm } from "./useForgotPasswordForm";
import {
  IllustrationPanel,
  EmailInputSection,
  OtpInputSection,
  NewPasswordInputSection,
  ConfirmPasswordInputSection,
  FormActionButtons,
} from "./ForgotPasswordSections";

export default function ForgotPasswordModalContent({
  onClose,
  onSubmitSuccess,
  illustrationSrc,
  illustrationBg = "#EEF2FF",
  useGradientLeft = false,
  showPopupOnSend = false,
  portal,
}) {
  const form = useForgotPasswordForm({
    onSubmitSuccess,
    showPopupOnSend,
    portal,
  });

  const handleOverlayKeyDown = (e) => {
    if (["Escape", "Enter", " "].includes(e.key)) {
      onClose?.();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
      onClick={onClose}
      onKeyDown={handleOverlayKeyDown}
      role="presentation"
    >
      <div
        className="relative w-full max-w-[850px] max-h-[90vh] bg-white rounded-[20px] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
        role="presentation"
      >
        <div className="flex w-full h-full max-h-[90vh]">
          <IllustrationPanel
            illustrationBg={illustrationBg}
            useGradientLeft={useGradientLeft}
            illustrationSrc={illustrationSrc}
          />

          <div className="relative flex-1 flex items-center justify-center px-3 sm:px-4 lg:px-5 overflow-y-auto">
            <button
              type="button"
              onClick={onClose}
              className="absolute top-4 right-6 text-[#98A2B3] hover:text-[#101828] cursor-pointer"
            >
              <X size={24} />
            </button>

            <form onSubmit={form.handleUpdatePassword} className="w-full max-w-[480px] space-y-7 py-11">
              <EmailInputSection form={form} />
              <OtpInputSection form={form} />
              <NewPasswordInputSection form={form} />
              <ConfirmPasswordInputSection form={form} />
              <FormActionButtons form={form} showPopupOnSend={showPopupOnSend} onClose={onClose} />
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
