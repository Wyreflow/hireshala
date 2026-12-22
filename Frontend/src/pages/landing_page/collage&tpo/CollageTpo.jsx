
import CollegePartnersHero from './CollegePartnersHero'
import PartnerWithHireshalaForm from './PartnerWithHireShala'

const CollageTpo = () => {
  return (
    <div className="min-h-screen lg:h-[calc(100vh-4.5rem)] lg:overflow-hidden bg-[#f5f7fb]">
      <div className="mx-auto max-w-[1380px] h-full px-4 py-5 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:h-full lg:items-start">
          <div className="hidden lg:block lg:col-span-5 lg:h-full lg:overflow-y-auto no-scrollbar min-w-0">
            <CollegePartnersHero />
          </div>
          <div className="lg:col-span-7 lg:h-full lg:overflow-y-auto lg:pb-6 no-scrollbar min-w-0">
            <PartnerWithHireshalaForm />
          </div>
        </div>
      </div>
    </div>
  )
}

export default CollageTpo