import { User, Mail, Phone, Lock, Key } from "lucide-react";
import HireshalaLogo from "../../../../assets/webp/correct_hireshala_logo.webp";

const AdminProfileCard = ({ profile, onChangePassword }) => {
  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-4 sm:p-6 md:p-7">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 sm:mb-6 gap-2">
        <div className="flex items-center gap-2.5 sm:gap-3.5">
          <div
            className="hidden sm:flex w-[48px] h-[48px] rounded-[8px] bg-[#004395] text-white items-center justify-center shrink-0"
            style={{ borderRadius: "8px", backgroundColor: "#004395" }}
          >
            <User
              className="stroke-[2.2] text-white w-[25.13px] h-[25px]"
              style={{ color: "#FFFFFF" }}
            />
          </div>
          <div>
            <h2
              className="font-inter font-semibold text-[18px] sm:text-[20px] leading-[24px] sm:leading-[28px] tracking-normal text-[#001D54]"
              style={{ fontFamily: "'Inter', sans-serif", fontWeight: 600, color: "#001D54" }}
            >
              Admin Profile
            </h2>
            <p
              className="font-inter font-normal text-[13px] sm:text-[16px] leading-[18px] sm:leading-[20px] tracking-normal text-[#45464D] mt-0.5"
              style={{ fontFamily: "'Inter', sans-serif", fontWeight: 400 }}
            >
              Manage your account information and credentials.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {/* Top Profile Card Banner */}
        <div className="border-2 border-[#C6C6CD] rounded-xl p-2.5 sm:p-[24px] bg-white min-h-[72px] sm:min-h-[113px] flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3.5 shrink-0">
            <img
              src={HireshalaLogo}
              alt="Hireshala Logo"
              className="w-[32px] h-[32px] sm:w-[48px] sm:h-[48px] rounded-[8px] object-cover shrink-0"
              style={{ borderRadius: "8px" }} loading="lazy" decoding="async" />
            <div>
              <div className="flex items-center gap-1 sm:gap-2.5">
                <span
                  className="font-inter font-semibold text-[13px] sm:text-[20px] leading-[18px] sm:leading-[28px] tracking-normal text-[#001D54] whitespace-nowrap"
                  style={{ fontFamily: "'Inter', sans-serif", fontWeight: 600, color: "#001D54" }}
                >
                  {profile?.name || "Hireshala"}
                </span>
                <span
                  className="inline-flex items-center justify-center px-1 py-0.5 sm:px-2.5 bg-[#DCE9FF] text-[#004395] rounded-[4px] font-inter font-bold text-[8px] sm:text-[10px] leading-[11px] sm:leading-[15px] tracking-[-0.25px] uppercase whitespace-nowrap shrink-0"
                  style={{ backgroundColor: "#DCE9FF", borderRadius: "4px", color: "#004395", fontFamily: "'Inter', sans-serif", fontWeight: 700 }}
                >
                  {profile?.role || "SUPER ADMIN"}
                </span>
              </div>
              <p
                className="font-inter font-normal text-[10px] sm:text-[16px] leading-[14px] sm:leading-[20px] tracking-normal text-[#45464D] mt-0.5 whitespace-nowrap sm:truncate"
                style={{ fontFamily: "'Inter', sans-serif", fontWeight: 400, color: "#45464D" }}
              >
                {profile?.email || "Hireshala@Hireshala.com"}
              </p>
            </div>
          </div>


        </div>

        {/* Profile Details Table */}
        <div className="border-2 border-[#C6C6CD] rounded-xl overflow-hidden divide-y-2 divide-[#C6C6CD]">
          {/* Admin Name */}
          <div className="flex items-center justify-between p-3 sm:p-[24px] min-h-[54px] sm:min-h-[73px] bg-white hover:bg-gray-50/40 transition-colors gap-2">
            <div className="flex items-center gap-2 sm:gap-3.5 shrink-0">
              <User className="shrink-0 text-[#45464D] w-4 h-4 sm:w-[20px] sm:h-[18px]" style={{ color: "#45464D" }} />
              <span
                className="font-inter font-medium text-[13px] sm:text-[16px] leading-[18px] sm:leading-[20px] tracking-[0.14px] text-[#45464D]"
                style={{ fontFamily: "'Inter', sans-serif", fontWeight: 500, color: "#45464D" }}
              >
                Admin Name
              </span>
            </div>
            <div
              className="text-right font-inter font-bold text-[13px] sm:text-[16px] leading-[18px] sm:leading-[24px] tracking-normal text-[#0B1C30] truncate"
              style={{ fontFamily: "'Inter', sans-serif", fontWeight: 700, color: "#0B1C30" }}
            >
              {profile?.name || "Hireshala"}
            </div>
          </div>

          {/* Email Address */}
          <div className="flex items-center justify-between p-3 sm:p-[24px] min-h-[54px] sm:min-h-[73px] bg-white hover:bg-gray-50/40 transition-colors gap-2">
            <div className="flex items-center gap-2 sm:gap-3.5 shrink-0">
              <Mail className="shrink-0 text-[#45464D] w-4 h-4 sm:w-[20px] sm:h-[18px]" style={{ color: "#45464D" }} />
              <span
                className="font-inter font-medium text-[13px] sm:text-[16px] leading-[18px] sm:leading-[20px] tracking-[0.14px] text-[#45464D]"
                style={{ fontFamily: "'Inter', sans-serif", fontWeight: 500, color: "#45464D" }}
              >
                Email Address
              </span>
            </div>
            <div
              className="text-right font-inter font-normal text-[12px] sm:text-[16px] leading-[18px] sm:leading-[24px] tracking-normal text-[#0B1C30] truncate"
              style={{ fontFamily: "'Inter', sans-serif", fontWeight: 400, color: "#0B1C30" }}
            >
              {profile?.email || "Hireshala@Hireshala.com"}
            </div>
          </div>

          {/* Phone Number */}
          <div className="flex items-center justify-between p-3 sm:p-[24px] min-h-[54px] sm:min-h-[73px] bg-white hover:bg-gray-50/40 transition-colors gap-2">
            <div className="flex items-center gap-2 sm:gap-3.5 shrink-0">
              <Phone className="shrink-0 text-[#45464D] w-4 h-4 sm:w-[20px] sm:h-[18px]" style={{ color: "#45464D" }} />
              <span
                className="font-inter font-medium text-[13px] sm:text-[16px] leading-[18px] sm:leading-[20px] tracking-[0.14px] text-[#45464D]"
                style={{ fontFamily: "'Inter', sans-serif", fontWeight: 500, color: "#45464D" }}
              >
                Phone Number
              </span>
            </div>
            <div
              className="text-right font-inter font-normal text-[12px] sm:text-[16px] leading-[18px] sm:leading-[24px] tracking-normal text-[#0B1C30]"
              style={{ fontFamily: "'Inter', sans-serif", fontWeight: 400, color: "#0B1C30" }}
            >
              {profile?.phone || "+91 98123 45678"}
            </div>
          </div>

          {/* Password */}
          <div className="flex items-center justify-between p-3 sm:p-[24px] min-h-[54px] sm:min-h-[73px] bg-white hover:bg-gray-50/40 transition-colors gap-2">
            <div className="flex items-center gap-2 sm:gap-3.5 shrink-0">
              <Lock className="shrink-0 text-[#45464D] w-4 h-4 sm:w-[20px] sm:h-[18px]" style={{ color: "#45464D" }} />
              <span
                className="font-inter font-medium text-[13px] sm:text-[16px] leading-[18px] sm:leading-[20px] tracking-[0.14px] text-[#45464D]"
                style={{ fontFamily: "'Inter', sans-serif", fontWeight: 500, color: "#45464D" }}
              >
                Password
              </span>
            </div>
            <div className="flex items-center gap-2 sm:gap-4 shrink-0">
              <span
                className="font-inter font-normal text-[11px] sm:text-[14px] leading-[16px] sm:leading-[20px] tracking-normal text-[#64748B] hidden sm:inline"
                style={{ fontFamily: "'Inter', sans-serif", fontWeight: 400, color: "#64748B" }}
              >
                {profile?.lastPasswordUpdate || "Last updated 14 days ago"}
              </span>
              <button
                type="button"
                onClick={onChangePassword}
                className="flex items-center justify-center gap-[4px] sm:gap-[6px] px-2.5 sm:px-[16px] py-1.5 sm:py-[8px] h-[32px] sm:h-[38px] rounded-[8px] border border-[#76777D] bg-white text-[#0B1C30] cursor-pointer shrink-0 hover:bg-gray-50 transition-colors text-[11px] sm:text-[14px] whitespace-nowrap"
                style={{ backgroundColor: "#FFFFFF", borderRadius: "8px", borderColor: "#76777D" }}
              >
                <Key className="text-[#0B1C30] shrink-0 w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span
                  className="font-inter font-medium text-[11px] sm:text-[14px] leading-[14px] sm:leading-[20px] tracking-[0.14px] text-[#0B1C30] text-center whitespace-nowrap"
                  style={{ fontFamily: "'Inter', sans-serif", fontWeight: 500, color: "#0B1C30" }}
                >
                  Change Password
                </span>
              </button>
            </div>
          </div>
        </div>


      </div>
    </div>
  );
};

export default AdminProfileCard;
