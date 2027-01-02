const SHORT_MONTHS = Object.freeze([
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]);

const WEEKDAYS_MON_FIRST = Object.freeze([
  "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun",
]);

const pad2 = (value) => String(value).padStart(2, "0");

const buildCountMap = (entries = [], pattern) => {
  const map = new Map();
  if (!Array.isArray(entries)) return map;
  for (const item of entries) {
    const key = typeof item?._id === "string" ? item._id.trim() : "";
    if (pattern.test(key)) {
      map.set(key, (map.get(key) || 0) + (Number(item?.count) || 0));
    }
  }
  return map;
};

const formatDateKey = (date) =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

const formatMonthKey = (date) =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;

const buildThisYearMonths = (monthMap, year) =>
  SHORT_MONTHS.map((monthName, idx) => {
    const key = `${year}-${pad2(idx + 1)}`;
    return {
      key,
      shortLabel: monthName,
      fullLabel: `${monthName} ${year}`,
      count: monthMap.get(key) || 0,
      showTick: true,
    };
  });

const buildRollingTwelveMonths = (monthMap, now) => {
  const startMonthDate = new Date(now.getFullYear(), now.getMonth() - 11, 1);
  const endMonthDate = new Date(now.getFullYear(), now.getMonth(), 1);
  const spansMultipleYears = startMonthDate.getFullYear() !== endMonthDate.getFullYear();

  const points = Array.from({ length: 12 }, (_, idx) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (11 - idx), 1);
    const yr = d.getFullYear();
    const mIdx = d.getMonth();
    const monthName = SHORT_MONTHS[mIdx];
    const key = formatMonthKey(d);
    const shortLabel =
      spansMultipleYears && mIdx === 0
        ? `${monthName} '${String(yr).slice(-2)}`
        : monthName;

    return {
      key,
      shortLabel,
      fullLabel: `${monthName} ${yr}`,
      count: monthMap.get(key) || 0,
      showTick: true,
    };
  });

  return {
    points,
    subtitle: spansMultipleYears
      ? "Monthly breakdown (Last 12 months)"
      : `Monthly breakdown (${endMonthDate.getFullYear()})`,
  };
};

const buildThisWeekDays = (dayMap, now) => {
  const dayOfWeek = now.getDay();
  const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diffToMonday);

  return WEEKDAYS_MON_FIRST.map((weekday, idx) => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + idx);
    const key = formatDateKey(d);
    return {
      key,
      shortLabel: weekday,
      fullLabel: `${weekday}, ${pad2(d.getDate())} ${SHORT_MONTHS[d.getMonth()]} ${d.getFullYear()}`,
      count: dayMap.get(key) || 0,
      showTick: true,
    };
  });
};

const buildThisMonthDays = (dayMap, now) => {
  const year = now.getFullYear();
  const monthIdx = now.getMonth();
  const monthName = SHORT_MONTHS[monthIdx];
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();

  return Array.from({ length: daysInMonth }, (_, idx) => {
    const dayNum = idx + 1;
    const key = `${year}-${pad2(monthIdx + 1)}-${pad2(dayNum)}`;
    const showTick =
      dayNum === 1 || (dayNum % 5 === 0 && dayNum <= 25) || dayNum === daysInMonth;

    return {
      key,
      shortLabel: String(dayNum),
      fullLabel: `${pad2(dayNum)} ${monthName} ${year}`,
      count: dayMap.get(key) || 0,
      showTick,
    };
  });
};

/**
 * Builds complete, gap-free registration trend series (all 12 months or daily buckets)
 * for the Student Accounts analytics bar chart.
 */
export const buildRegistrationTrendData = (
  analyticsData,
  selectedPeriod = "all",
  now = new Date()
) => {
  const monthMap = buildCountMap(analyticsData?.registrationsByMonth, /^\d{4}-\d{2}$/);
  const hasDailySeries = Array.isArray(analyticsData?.registrationsByDay);
  const dayMap = buildCountMap(analyticsData?.registrationsByDay, /^\d{4}-\d{2}-\d{2}$/);
  const period = String(selectedPeriod || "all").toLowerCase();

  let points;
  let subtitle;
  let isDaily = false;

  if (period === "this_week" && hasDailySeries) {
    points = buildThisWeekDays(dayMap, now);
    subtitle = "Daily breakdown (This week)";
    isDaily = true;
  } else if (period === "this_month" && hasDailySeries) {
    points = buildThisMonthDays(dayMap, now);
    subtitle = `Daily breakdown (${SHORT_MONTHS[now.getMonth()]} ${now.getFullYear()})`;
    isDaily = true;
  } else if (period === "this_week" || period === "this_month") {
    const key = formatMonthKey(now);
    const label = `${SHORT_MONTHS[now.getMonth()]} ${now.getFullYear()}`;
    points = [
      {
        key,
        shortLabel: SHORT_MONTHS[now.getMonth()],
        fullLabel: label,
        count: monthMap.get(key) || 0,
        showTick: true,
      },
    ];
    subtitle = period === "this_week" ? "This week" : label;
  } else if (period === "this_year") {
    const year = now.getFullYear();
    points = buildThisYearMonths(monthMap, year);
    subtitle = `Monthly breakdown (${year})`;
  } else {
    const rolling = buildRollingTwelveMonths(monthMap, now);
    points = rolling.points;
    subtitle = rolling.subtitle;
  }

  const totalCount = points.reduce((sum, item) => sum + item.count, 0);
  return { points, subtitle, totalCount, isDaily };
};

/**
 * Computes clean even Y-axis scale and tick values [max, mid, 0] for registration bars.
 */
export const computeTrendScale = (points = []) => {
  const maxCount = Math.max(0, ...points.map((p) => Number(p?.count) || 0));
  if (maxCount === 0) {
    return { maxScale: 4, ticks: [4, 2, 0] };
  }
  if (maxCount === 1) {
    return { maxScale: 2, ticks: [2, 1, 0] };
  }
  const maxScale = maxCount % 2 === 0 ? maxCount : maxCount + 1;
  return { maxScale, ticks: [maxScale, maxScale / 2, 0] };
};

/**
 * Maps a bucket count to a visual percentage height within the plot area.
 */
export const getBarHeightPercent = (count, maxScale) => {
  if (!count || count <= 0 || !maxScale || maxScale <= 0) {
    return 0;
  }
  return Math.min(100, Math.max(8, Math.round((count / maxScale) * 100)));
};

const ACADEMIC_YEAR_ORDER = Object.freeze([
  { key: "1st Year", shortLabel: "1st Yr", fullLabel: "1st Year" },
  { key: "2nd Year", shortLabel: "2nd Yr", fullLabel: "2nd Year" },
  { key: "3rd Year", shortLabel: "3rd Yr", fullLabel: "3rd Year" },
  { key: "4th Year", shortLabel: "4th Yr", fullLabel: "4th Year" },
  { key: "Final Year", shortLabel: "Final Yr", fullLabel: "Final Year" },
  { key: "Graduate", shortLabel: "Grad", fullLabel: "Graduate" },
  { key: "Postgraduate", shortLabel: "PG", fullLabel: "Postgraduate" },
  { key: "Other", shortLabel: "Other", fullLabel: "Other" },
]);

const ACADEMIC_YEAR_LOOKUP = new Map(
  ACADEMIC_YEAR_ORDER.map((item) => [item.key.toLowerCase(), item.key])
);

const isUnspecifiedLabel = (value) => {
  const lower = String(value || "").trim().toLowerCase();
  return !lower || lower === "not specified" || lower === "n/a" || lower === "null";
};

/**
 * Normalizes backend academicYearDistribution into ordered bar chart buckets.
 */
export const buildAcademicYearSeries = (entries = []) => {
  const counts = new Map();
  const extraKeys = [];
  let notSpecifiedCount = 0;

  if (Array.isArray(entries)) {
    for (const entry of entries) {
      const count = Number(entry?.count) || 0;
      const raw = entry?._id === null || entry?._id === undefined ? "" : String(entry._id).trim();
      if (isUnspecifiedLabel(raw)) {
        notSpecifiedCount += count;
        continue;
      }
      const canonical = ACADEMIC_YEAR_LOOKUP.get(raw.toLowerCase());
      if (canonical) {
        counts.set(canonical, (counts.get(canonical) || 0) + count);
      } else {
        if (!counts.has(raw)) extraKeys.push(raw);
        counts.set(raw, (counts.get(raw) || 0) + count);
      }
    }
  }

  const points = ACADEMIC_YEAR_ORDER.map((item) => ({
    key: item.key,
    shortLabel: item.shortLabel,
    fullLabel: item.fullLabel,
    count: counts.get(item.key) || 0,
    showTick: true,
  }));

  for (const extra of extraKeys) {
    points.push({
      key: extra,
      shortLabel: extra.length > 8 ? `${extra.slice(0, 7)}…` : extra,
      fullLabel: extra,
      count: counts.get(extra) || 0,
      showTick: true,
    });
  }

  if (notSpecifiedCount > 0) {
    points.push({
      key: "Not Specified",
      shortLabel: "N/A",
      fullLabel: "Not Specified",
      count: notSpecifiedCount,
      showTick: true,
    });
  }

  const totalCount = points.reduce((sum, item) => sum + item.count, 0);
  return { points, totalCount };
};

/**
 * Formats large counts compactly (e.g. 12500 -> "12.5k") for narrow axes & bar tops.
 */
export const formatCompactCount = (value) => {
  const num = Number(value) || 0;
  if (Math.abs(num) < 1000) {
    return String(Math.round(num));
  }
  return new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: 1,
  })
    .format(num)
    .toLowerCase();
};

/**
 * Normalizes and chronologically sorts passingYearDistribution entries,
 * grouping older years into an "Earlier" bucket when exceeding maxVisibleYears.
 */
export const buildPassingYearSeries = (entries = [], maxVisibleYears = 10) => {
  const numericCounts = new Map();
  let legacyOtherCount = 0;
  let notSpecifiedCount = 0;

  if (Array.isArray(entries)) {
    for (const entry of entries) {
      const count = Number(entry?.count) || 0;
      const raw = entry?._id === null || entry?._id === undefined ? "" : String(entry._id).trim();
      if (isUnspecifiedLabel(raw)) {
        notSpecifiedCount += count;
        continue;
      }
      if (/^\d{4}$/.test(raw)) {
        numericCounts.set(raw, (numericCounts.get(raw) || 0) + count);
      } else {
        legacyOtherCount += count;
      }
    }
  }

  const sortedNumericYears = Array.from(numericCounts.keys()).sort(
    (a, b) => Number(a) - Number(b)
  );

  const visibleNumericYears =
    sortedNumericYears.length > maxVisibleYears
      ? sortedNumericYears.slice(-maxVisibleYears)
      : sortedNumericYears;

  const olderYears =
    sortedNumericYears.length > maxVisibleYears
      ? sortedNumericYears.slice(0, -maxVisibleYears)
      : [];

  let earlierCount = legacyOtherCount;
  for (const yearKey of olderYears) {
    earlierCount += numericCounts.get(yearKey) || 0;
  }

  const points = [];
  if (earlierCount > 0) {
    const cutoffYear = olderYears[olderYears.length - 1];
    points.push({
      key: "Earlier",
      shortLabel: "Earlier",
      fullLabel: cutoffYear ? `Earlier (≤ ${cutoffYear})` : "Earlier Batches",
      count: earlierCount,
      showTick: true,
    });
  }

  visibleNumericYears.forEach((yearKey, idx) => {
    points.push({
      key: yearKey,
      shortLabel: yearKey,
      fullLabel: `Batch ${yearKey}`,
      count: numericCounts.get(yearKey) || 0,
      showTick:
        visibleNumericYears.length <= 12 ||
        idx === 0 ||
        idx === visibleNumericYears.length - 1 ||
        idx % 2 === 0,
    });
  });

  if (notSpecifiedCount > 0) {
    points.push({
      key: "Not Specified",
      shortLabel: "N/A",
      fullLabel: "Not Specified",
      count: notSpecifiedCount,
      showTick: true,
    });
  }

  const totalCount = points.reduce((sum, item) => sum + item.count, 0);
  return { points, totalCount };
};

/**
 * Computes Open to Work vs Not Open to Work totals and percentages for donut chart display.
 */
export const buildOpenToWorkStats = (entries = []) => {
  let open = 0;
  let notOpen = 0;

  if (Array.isArray(entries)) {
    for (const item of entries) {
      const count = Number(item?.count) || 0;
      if (item?._id === true || String(item?._id).toLowerCase() === "true") {
        open += count;
      } else {
        notOpen += count;
      }
    }
  }

  const total = open + notOpen;
  const openPct = total > 0 ? Math.round((open / total) * 100) : 0;
  const notOpenPct = total > 0 ? 100 - openPct : 0;

  return {
    open,
    notOpen,
    total,
    openPct,
    notOpenPct,
  };
};

const classifyLookingForLabel = (raw) => {
  if (isUnspecifiedLabel(raw)) return "Not Specified";
  const lower = String(raw).trim().toLowerCase();
  const hasBoth = lower.includes("both") || lower.includes("+");
  const hasIntern = lower.includes("intern");
  const hasJob = /(job|full[-\s]?time|fresher|experienced)/.test(lower);
  if (hasBoth || (hasIntern && hasJob)) return "Both";
  if (hasIntern) return "Internship";
  if (hasJob) return "Job";
  return "Other";
};

const LOOKING_FOR_ORDER = Object.freeze(["Internship", "Job", "Both", "Not Specified"]);

/**
 * Normalizes backend lookingForDistribution into Internship / Job / Both / Not Specified buckets.
 */
export const buildLookingForDistribution = (entries = []) => {
  const counts = new Map(LOOKING_FOR_ORDER.map((label) => [label, 0]));
  let otherCount = 0;

  if (Array.isArray(entries)) {
    for (const item of entries) {
      const count = Number(item?.count) || 0;
      const bucket = classifyLookingForLabel(item?._id);
      if (counts.has(bucket)) {
        counts.set(bucket, (counts.get(bucket) || 0) + count);
      } else {
        otherCount += count;
      }
    }
  }

  const total =
    Array.from(counts.values()).reduce((sum, v) => sum + v, 0) + otherCount;

  const items = LOOKING_FOR_ORDER.map((label) => {
    const count = counts.get(label) || 0;
    return {
      key: label,
      label,
      count,
      percentage: total > 0 ? Math.round((count / total) * 100) : 0,
    };
  });

  if (otherCount > 0) {
    items.push({
      key: "Other",
      label: "Other",
      count: otherCount,
      percentage: total > 0 ? Math.round((otherCount / total) * 100) : 0,
    });
  }

  return { items, total };
};

/**
 * Builds SVG smooth cubic-bezier line and closed area paths aligned to flex-1 column centers.
 */
export const buildAreaChartPaths = (
  points = [],
  maxScale = 4,
  width = 600,
  height = 176
) => {
  if (!Array.isArray(points) || points.length === 0) {
    return { linePath: "", areaPath: "", coords: [] };
  }

  const safeMax = maxScale > 0 ? maxScale : 4;
  const topPad = 10;
  const bottomY = height - 2;
  const usableHeight = Math.max(10, bottomY - topPad);

  const coords = points.map((item, idx) => {
    const count = Number(item?.count) || 0;
    const x = ((idx + 0.5) / points.length) * width;
    const ratio = Math.min(1, Math.max(0, count / safeMax));
    const y = Number((bottomY - ratio * usableHeight).toFixed(2));
    return {
      x: Number(x.toFixed(2)),
      y,
      xPct: Number((((idx + 0.5) / points.length) * 100).toFixed(3)),
      yPct: Number(((y / height) * 100).toFixed(3)),
      count,
    };
  });

  if (coords.length === 1) {
    const pt = coords[0];
    const linePath = `M 0 ${pt.y} L ${width} ${pt.y}`;
    const areaPath = `M 0 ${bottomY} L 0 ${pt.y} L ${width} ${pt.y} L ${width} ${bottomY} Z`;
    return { linePath, areaPath, coords };
  }

  let linePath = `M ${coords[0].x} ${coords[0].y}`;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const curr = coords[i];
    const next = coords[i + 1];
    const midX = Number(((curr.x + next.x) / 2).toFixed(2));
    linePath += ` C ${midX} ${curr.y}, ${midX} ${next.y}, ${next.x} ${next.y}`;
  }

  const last = coords[coords.length - 1];
  const areaPath = `${linePath} L ${last.x} ${bottomY} L ${coords[0].x} ${bottomY} Z`;

  return { linePath, areaPath, coords };
};

/**
 * Builds SVG solid pie-chart wedge paths starting from 12 o'clock clockwise.
 */
export const buildPieSlices = (items = [], cx = 64, cy = 64, radius = 52) => {
  if (!Array.isArray(items) || items.length === 0) return [];
  const positiveItems = items.filter((item) => (Number(item?.count) || 0) > 0);
  const total = positiveItems.reduce((sum, item) => sum + (Number(item.count) || 0), 0);
  if (total <= 0) return [];

  let currentAngle = -Math.PI / 2;
  return positiveItems.map((item) => {
    const count = Number(item.count) || 0;
    const fraction = count / total;
    const sweep = fraction * Math.PI * 2;
    const startAngle = currentAngle;
    const endAngle = currentAngle + sweep;
    const midAngle = (startAngle + endAngle) / 2;
    currentAngle = endAngle;

    const isFullCircle = fraction >= 0.9999;
    const x1 = Number((cx + radius * Math.cos(startAngle)).toFixed(2));
    const y1 = Number((cy + radius * Math.sin(startAngle)).toFixed(2));
    const x2 = Number((cx + radius * Math.cos(endAngle)).toFixed(2));
    const y2 = Number((cy + radius * Math.sin(endAngle)).toFixed(2));
    const largeArcFlag = sweep > Math.PI ? 1 : 0;

    const path = isFullCircle
      ? ""
      : `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${x2} ${y2} Z`;

    const popOffsetX = Number((Math.cos(midAngle) * 4).toFixed(2));
    const popOffsetY = Number((Math.sin(midAngle) * 4).toFixed(2));

    return {
      ...item,
      fraction,
      isFullCircle,
      path,
      popOffsetX,
      popOffsetY,
    };
  });
};

/**
 * Builds SVG polar rose (Nightingale) sectors with equal angles and count-scaled radii.
 */
export const buildPolarRoseSectors = (
  items = [],
  cx = 64,
  cy = 64,
  minRadius = 16,
  maxRadius = 52
) => {
  if (!Array.isArray(items) || items.length === 0) return [];
  const positiveItems = items.filter((item) => (Number(item?.count) || 0) > 0);
  if (positiveItems.length === 0) return [];

  const maxCount = Math.max(1, ...positiveItems.map((item) => Number(item.count) || 0));
  const sweep = (Math.PI * 2) / positiveItems.length;
  let currentAngle = -Math.PI / 2;

  return positiveItems.map((item) => {
    const count = Number(item.count) || 0;
    const radius = Number(
      (minRadius + (count / maxCount) * Math.max(4, maxRadius - minRadius)).toFixed(2)
    );
    const startAngle = currentAngle;
    const endAngle = currentAngle + sweep;
    const midAngle = (startAngle + endAngle) / 2;
    currentAngle = endAngle;

    const isFullCircle = positiveItems.length === 1;
    const x1 = Number((cx + radius * Math.cos(startAngle)).toFixed(2));
    const y1 = Number((cy + radius * Math.sin(startAngle)).toFixed(2));
    const x2 = Number((cx + radius * Math.cos(endAngle)).toFixed(2));
    const y2 = Number((cy + radius * Math.sin(endAngle)).toFixed(2));
    const largeArcFlag = sweep > Math.PI ? 1 : 0;

    const path = isFullCircle
      ? ""
      : `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${x2} ${y2} Z`;

    return {
      ...item,
      radius,
      isFullCircle,
      path,
      popOffsetX: Number((Math.cos(midAngle) * 3).toFixed(2)),
      popOffsetY: Number((Math.sin(midAngle) * 3).toFixed(2)),
    };
  });
};

const buildRankedBreakdownWithTail = (
  entries = [],
  totalCandidates = 0,
  { maxTop = 5, fallbackName = "Not Specified", tailLabel = "Remaining Other" } = {}
) => {
  if (!Array.isArray(entries) || entries.length === 0) return [];

  const normalized = entries
    .map((item) => {
      const rawName =
        item?._id === null || item?._id === undefined ? "" : String(item._id).trim();
      return {
        name: rawName || fallbackName,
        count: Number(item?.count) || 0,
      };
    })
    .filter((item) => item.count > 0);

  if (normalized.length === 0) return [];

  const entrySum = normalized.reduce((sum, item) => sum + item.count, 0);
  const parsedTotal = Number(totalCandidates) || 0;
  const denominator = parsedTotal >= entrySum && parsedTotal > 0 ? parsedTotal : entrySum || 1;

  const needsTail = normalized.length > maxTop + 1 || denominator > entrySum;
  let finalItems = normalized;

  if (needsTail) {
    const head = normalized.slice(0, maxTop).map((item) => ({ ...item }));
    const headSum = head.reduce((sum, item) => sum + item.count, 0);
    const tailCount = Math.max(0, denominator - headSum);

    if (tailCount > 0) {
      const existingTail = head.find((item) => item.name === tailLabel);
      if (existingTail) {
        existingTail.count += tailCount;
      } else {
        head.push({ name: tailLabel, count: tailCount });
      }
    }
    finalItems = head;
  }

  return finalItems.map((item) => ({
    name: item.name,
    count: item.count,
    percentage: Math.round((item.count / denominator) * 100),
  }));
};

const normalizeDegreeLabel = (rawName) => {
  const cleaned = String(rawName || "").trim();
  const compact = cleaned.toLowerCase().replaceAll(".", "").replaceAll(" ", "");
  if (compact === "btech" || compact === "be") {
    return "BTech/BE";
  }
  return cleaned;
};

/**
 * Normalizes all actual degree streams individually without "Other" or tail grouping.
 */
export const buildDegreeBreakdown = (entries = []) => {
  if (!Array.isArray(entries) || entries.length === 0) return [];

  const mergedMap = new Map();
  for (const item of entries) {
    const rawName =
      item?._id === null || item?._id === undefined ? "" : String(item._id).trim();
    if (!rawName || rawName.toLowerCase() === "other") continue;
    const count = Number(item?.count) || 0;
    if (count <= 0) continue;
    const label = normalizeDegreeLabel(rawName);
    mergedMap.set(label, (mergedMap.get(label) || 0) + count);
  }

  if (mergedMap.size === 0) return [];

  const entrySum = Array.from(mergedMap.values()).reduce((sum, c) => sum + c, 0) || 1;

  return Array.from(mergedMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({
      name,
      count,
      percentage: Math.round((count / entrySum) * 100),
    }));
};

/**
 * Normalizes top state breakdown against true total candidates with a long-tail bucket.
 */
export const buildStateBreakdown = (entries = [], totalCandidates = 0) =>
  buildRankedBreakdownWithTail(entries, totalCandidates, {
    maxTop: 5,
    fallbackName: "Not Specified",
    tailLabel: "Other States",
  });
