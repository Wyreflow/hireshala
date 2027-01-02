import { memo } from 'react';
import OpportunityCard from '../../../../components/cards/OpportunityCard/OpportunityCard';
import OpportunityCarouselSection from './OpportunityCarouselSection';

const ManagedHiringSection = ({ opportunities = [], onCardClick }) => (
  <OpportunityCarouselSection
    title="Premium Opportunities"
    badge="Managed by Hireshala"
    subtitle="Exclusive job and internship opportunities managed end-to-end by Hireshala."
    ctaLabel="View All Premium Opportunities"
    ctaPath="/premium-opportunities"
    ctaWidthClass="sm:w-[310px] sm:px-6"
    items={opportunities}
    renderCard={(item) => (
      <OpportunityCard
        opportunity={item}
        type={item.opportunityType === 'INTERNSHIP' || item.stipend ? 'internship' : 'job'}
        showTypeBadge
        onClick={() => onCardClick?.(item)}
      />
    )}
    emptyMessage="No active managed opportunities available at the moment."
    sectionClassName="bg-[#F0F6FF] border-t border-b border-[#E1EDFF]"
    ariaLabelPrefix="managed opportunities"
  />
);

export default memo(ManagedHiringSection);
