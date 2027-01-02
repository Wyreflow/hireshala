import ForgotPasswordIllustration from "../../../assets/icons/forgot-password-illustration.svg";
import ForgotPasswordModalContent from "../components/ForgotPasswordModalContent";

export default function ForgotPassword({ onClose, portal }) {
  const handleSubmitSuccess = () => {
    onClose?.();
  };

  return (
    <ForgotPasswordModalContent
      onClose={onClose}
      onSubmitSuccess={handleSubmitSuccess}
      illustrationSrc={ForgotPasswordIllustration}
      illustrationBg="#EEF2FF"
      useGradientLeft={false}
      showPopupOnSend={false}
      portal={portal}
    />
  );
}