import { CreditCard, AlertCircle } from "lucide-react";
import { ProfileCard, CardHeader, DetailItem } from "./ProfileSection";
import {
  isMaskedAadhaar,
  maskAadhaarNumber,
} from "../../../../utils/helper/governmentIdValidator";

const maskIdNumber = (value) => {
  if (!value) return null;
  const text = String(value);
  if (isMaskedAadhaar(text)) return maskAadhaarNumber(text);
  return text.length <= 4 ? text : `${"•".repeat(text.length - 4)}${text.slice(-4)}`;
};

const IdentityVerificationCard = ({ data }) => {
  const hasId = Boolean(data?.idNumber);

  return (
    <ProfileCard>
      <CardHeader
        icon={CreditCard}
        title="Identity Verification"
        subtitle="Government issued ID information"
        rightBadge={
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
              hasId
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-amber-50 text-amber-700 border-amber-200"
            }`}
          >
            {hasId ? "Submitted" : "Not provided"}
          </span>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5">
        <DetailItem
          label="ID Proof Type"
          value={data?.idProofType}
          fallback="Not provided"
        />
        <DetailItem
          label="ID Number"
          value={maskIdNumber(data?.idNumber)}
          fallback="Not provided"
          subtext="Sensitive information is masked in the saved profile."
        />
      </div>

      {/* Info notice */}
      <div className="mt-4 p-3 bg-amber-50/50 border border-amber-200/60 rounded-lg flex items-start gap-2.5">
        <AlertCircle size={15} className="text-amber-600 shrink-0 mt-0.5" />
        <p className="text-[11px] sm:text-xs text-amber-800/90 leading-relaxed font-normal">
          ID information is visible only to authorized verification staff.
        </p>
      </div>
    </ProfileCard>
  );
};

export default IdentityVerificationCard;
