
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Megaphone, CheckCircle2, Globe } from 'lucide-react';
import blueTick from '../../../../assets/webp/tick_logo.webp';
import new1 from '../../../../assets/webp/green.webp';
import new2 from '../../../../assets/webp/blue.webp';

const UnderReviewModal = ({
  isOpen,
  onClose,
  title,
  type = 'Internship',
  dashboardPath = '/recruiter/dashboard',
  viewPostingPath = '/recruiter/dashboard',
  isManaged = false,
}) => {
  const navigate = useNavigate();

  if (!isOpen) return null;

  const isPublishedDirectly =
    Boolean(isManaged) ||
    dashboardPath.startsWith('/premium-hr-recruiter') ||
    viewPostingPath.startsWith('/premium-hr-recruiter');

 let displayTitle = title?.trim();

if (!displayTitle) {
  if (type === 'Job') {
    displayTitle = 'Software Engineer';
  } else {
    displayTitle = 'UI/UX Designer Intern';
  }
}
  const handleGoToDashboard = () => {
    if (onClose) onClose();
    navigate(dashboardPath);
  };

  const handleViewPublishedPosting = () => {
    if (onClose) onClose();
    navigate(viewPostingPath);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs transition-opacity animate-fade-in">
      <div className="bg-white rounded-[28px] p-5 sm:p-8 max-w-[480px] w-full shadow-2xl relative flex flex-col items-center text-center">
        {/* Main Checkmark Badge */}
        <div className="mb-3">
          <img
            src={blueTick}
            alt="Under Review"
            className="w-[140px] h-[135px] sm:w-[170px] sm:h-[165px] object-contain" loading="lazy" decoding="async" />
        </div>

        {/* Heading */}
        <h2 className="text-xl sm:text-[26px] font-bold text-gray-900 tracking-tight">
          {isPublishedDirectly ? `${type} Posted Successfully` : `${type} Under Review`}
        </h2>

        {/* Accent Line under Title */}
        <div
          className={`w-[140px] sm:w-[180px] h-[3px] rounded-full mt-2 mb-4 mx-auto ${
            isPublishedDirectly ? 'bg-[#10B981]' : 'bg-[#005DF6]'
          }`}
        />

        {/* Subtext Description */}
        {isPublishedDirectly ? (
          <p className="text-black text-xs sm:text-base leading-relaxed w-full max-w-[390px] break-words mb-6">
            Your{' '}
            <span className="text-[#005DF6] font-semibold break-all">
              &lsquo;{displayTitle}&rsquo;
            </span>{' '}
            listing is now{' '}
            <span className="text-[#059669] font-semibold">live</span> and visible to students under{' '}
            <span className="text-[#005DF6] font-semibold">Premium Opportunities</span>.
          </p>
        ) : (
          <p className="text-black text-xs sm:text-base leading-relaxed w-full max-w-[390px] break-words mb-6">
            Your{' '}
            <span className="text-[#005DF6] font-semibold break-all">
              &lsquo;{displayTitle}&rsquo;
            </span>{' '}
            listing has been submitted. We will review and publish it within{' '}
            <span className="text-[#005DF6] font-semibold">48-72 hours .</span>
          </p>
        )}

        {/* Status & Visibility Badges Grid */}
        <div className="grid grid-cols-2 gap-2 sm:gap-3.5 w-full mb-6">
          {/* Status Badge */}
          <div
            className="border rounded-[18px] sm:rounded-[22px] p-3 sm:p-4.5 min-h-[68px] sm:min-h-[76px] flex items-center gap-2 sm:gap-3.5 text-left transition-all"
            style={{ backgroundColor: '#57D5B133', borderColor: '#57D5B1' }}
          >
            <div
              className="w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center shrink-0 border border-[#57D5B1]"
              style={{ backgroundColor: '#57D5B14D' }}
            >
              {isPublishedDirectly ? (
                <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-[#059669]" />
              ) : (
                <img
                  src={new1}
                  alt="Status Icon"
                  className="w-4 h-4 sm:w-6 sm:h-6 object-contain"
                  style={{ mixBlendMode: 'multiply' }} loading="lazy" decoding="async" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] sm:text-[16px] text-gray-600 font-bold block leading-tight">
                Status
              </span>
              <div className="flex items-center gap-1 sm:gap-1.5 mt-0.5 sm:mt-1">
                <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-[#10B981] shrink-0" />
                <span className="text-[11px] sm:text-[14px] font-bold text-gray-900 leading-tight truncate">
                  {isPublishedDirectly ? 'Published' : 'Under Review'}
                </span>
              </div>
            </div>
          </div>

          {/* Visibility Badge */}
          <div
            className="border rounded-[18px] sm:rounded-[22px] p-3 sm:p-4.5 min-h-[68px] sm:min-h-[76px] flex items-center gap-2 sm:gap-3.5 text-left transition-all"
            style={{ backgroundColor: '#E7F0FF', borderColor: '#85B3FF' }}
          >
            <div
              className="w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center shrink-0 border border-[#85B3FF]"
              style={{ backgroundColor: '#D0E2FF' }}
            >
              {isPublishedDirectly ? (
                <Globe className="w-4 h-4 sm:w-5 sm:h-5 text-[#005DF6]" />
              ) : (
                <img
                  src={new2}
                  alt="Visibility Icon"
                  className="w-4 h-4 sm:w-6 sm:h-6 object-contain"
                  style={{ mixBlendMode: 'multiply' }} loading="lazy" decoding="async" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] sm:text-[16px] text-gray-600 font-bold block leading-tight">
                Visibility
              </span>
              <div className="flex items-center gap-1 sm:gap-1.5 mt-0.5 sm:mt-1">
                <span
                  className={`w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full shrink-0 ${
                    isPublishedDirectly ? 'bg-[#10B981]' : 'bg-[#005DF6]'
                  }`}
                />
                <span className="text-[11px] sm:text-[14px] font-bold text-gray-900 leading-tight truncate">
                  {isPublishedDirectly ? 'Live on Portal' : 'Hidden'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* View Published Posting Button */}
        <button
          type="button"
          onClick={handleViewPublishedPosting}
          className="w-full py-3 sm:py-3.5 px-6 text-white font-bold text-sm sm:text-base rounded-xl flex items-center justify-center gap-2 shadow-md hover:opacity-95 active:scale-[0.99] transition-all mb-3 cursor-pointer"
          style={{
            background: 'linear-gradient(180deg, #003996 0%, #005DF6 100%)',
          }}
        >
          <span>View Published Posting</span>
          <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />
        </button>

        {/* Go to Dashboard Button */}
        <button
          type="button"
          onClick={handleGoToDashboard}
          className="w-full py-3 sm:py-3.5 px-6 font-bold text-sm sm:text-base rounded-xl flex items-center justify-center transition-all hover:bg-blue-50 active:scale-[0.99] cursor-pointer"
          style={{
            border: '2px solid #003EA8',
            color: '#003EA8',
            backgroundColor: 'transparent',
          }}
        >
          Go to Dashboard
        </button>

        {/* Bottom Feature Post Line (regular recruiters only) */}
        {!isPublishedDirectly && (
          <div className="w-full border-t border-gray-200 mt-2 pt-4 flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-gray-600">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#E6F9F3] flex items-center justify-center text-[#10B981] shrink-0">
                <Megaphone className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#10B981]" />
              </div>
              <span>Want to reach more candidates?</span>
            </div>
            <button
              type="button"
              onClick={handleGoToDashboard}
              className="text-[#059669] font-bold hover:underline flex items-center gap-1 cursor-pointer mt-0.5 sm:mt-0"
            >
              Feature this post <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default UnderReviewModal;