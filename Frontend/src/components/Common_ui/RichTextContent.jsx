import { sanitizeHtml } from '../../utils/helper/sanitizeHtml';
import {
  HTML_TAG_RE,
  hasDistinctResponsibilitiesContent,
  resolvePreferredOrSkills,
  splitPlainList,
} from './richTextUtils';

const RICH_HTML_CLASSES =
  'text-xs text-slate-600 leading-relaxed font-normal min-w-0 max-w-full wrap-anywhere ' +
  '[&_p]:mb-1.5 [&_p:last-child]:mb-0 ' +
  '[&_h1]:text-sm [&_h1]:font-bold [&_h1]:text-slate-900 [&_h1]:mt-2.5 [&_h1]:mb-1 ' +
  '[&_h2]:text-sm [&_h2]:font-bold [&_h2]:text-slate-900 [&_h2]:mt-2.5 [&_h2]:mb-1 ' +
  '[&_h3]:text-xs [&_h3]:font-bold [&_h3]:text-slate-900 [&_h3]:mt-2.5 [&_h3]:mb-1 ' +
  '[&_strong]:font-semibold [&_strong]:text-slate-800 ' +
  '[&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1 [&_ul]:my-1.5 ' +
  '[&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-1 [&_ol]:my-1.5 ' +
  '[&_li]:leading-relaxed [&_li>p]:mb-0';

function toStableKeyedItems(items) {
  const seen = new Map();
  return items.map((item) => {
    const label = typeof item === 'string' ? item : JSON.stringify(item);
    const count = (seen.get(label) || 0) + 1;
    seen.set(label, count);
    return { key: count === 1 ? label : `${label}__${count}`, value: item };
  });
}

/**
 * Shared detail sections rendered by Admin ViewJobModal and ViewInternshipModal.
 */
export function OpportunityDetailSections({ details, ...rest }) {
  const {
    aboutTitle = 'About the Role',
    responsibilitiesTitle = 'Roles and Responsibility',
    about,
    responsibilities,
    skills,
    preferredQualifications,
    perks,
    additionalInfo,
  } = details || rest;
  const hasDistinctResponsibilities = hasDistinctResponsibilitiesContent(
    responsibilities,
    about,
  );
  const hasPreferred =
    Boolean(preferredQualifications) &&
    (!Array.isArray(preferredQualifications) || preferredQualifications.length > 0);
  const sections = [
    { title: aboutTitle, content: about, wrapperClass: 'space-y-1 pt-1' },
    ...(hasDistinctResponsibilities
      ? [
          {
            title: responsibilitiesTitle,
            content: responsibilities,
            asList: true,
            wrapperClass: 'space-y-1.5',
          },
        ]
      : []),
    ...(hasPreferred && skills
      ? [
          {
            title: 'Required Skills',
            content: skills,
            plainOnly: true,
            wrapperClass: 'space-y-1',
          },
        ]
      : []),
    {
      title: 'Preferred Qualifications & Required Skills',
      content: resolvePreferredOrSkills(preferredQualifications, skills),
      wrapperClass: 'space-y-1',
    },
    { title: 'Perks and Benefits', content: perks, wrapperClass: 'space-y-1' },
    { title: 'Additional Information', content: additionalInfo, wrapperClass: 'space-y-1' },
  ];

  return (
    <>
      {sections.map(({ title, content, asList, plainOnly, wrapperClass }) => (
        <div key={title} className={`${wrapperClass} min-w-0`}>
          <h4 className="text-sm font-bold text-slate-900 tracking-tight">{title}</h4>
          {plainOnly ? (
            <p className="text-xs text-slate-600 leading-relaxed font-normal min-w-0 wrap-anywhere">{content}</p>
          ) : (
            <RichTextContent content={content} asList={asList} />
          )}
        </div>
      ))}
    </>
  );
}

/**
 * Renders either TipTap/rich HTML strings (with proper list, heading, and paragraph
 * formatting) or plain text / bullet-list arrays for backward compatibility.
 */
export default function RichTextContent({ content, asList = false, className = '' }) {
  if (!content || (Array.isArray(content) && content.length === 0)) {
    return null;
  }

  const rawText = Array.isArray(content) ? content.join('') : String(content);

  if (HTML_TAG_RE.test(rawText)) {
    return (
      <div
        className={`${RICH_HTML_CLASSES} ${className}`.trim()}
        dangerouslySetInnerHTML={{ __html: sanitizeHtml(rawText) }}
      />
    );
  }

  if (asList) {
    const items = Array.isArray(content) ? content : splitPlainList(rawText);
    const keyedItems = toStableKeyedItems(items);
    return (
      <div className={`space-y-1 font-normal text-xs text-slate-600 min-w-0 ${className}`.trim()}>
        {keyedItems.map(({ key, value }) => (
          <div key={key} className="flex items-start gap-2 min-w-0">
            <span className="text-slate-400 leading-tight shrink-0">•</span>
            <span className="min-w-0 flex-1 wrap-anywhere">{value}</span>
          </div>
        ))}
      </div>
    );
  }

  const plainText = Array.isArray(content) ? content.join('\n') : rawText;
  return (
    <p className={`text-xs text-slate-600 leading-relaxed font-normal whitespace-pre-line min-w-0 wrap-anywhere ${className}`.trim()}>
      {plainText}
    </p>
  );
}
