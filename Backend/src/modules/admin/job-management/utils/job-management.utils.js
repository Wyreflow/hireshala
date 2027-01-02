import { Parser } from "json2csv";
import { buildExpiredStatusCondition } from "../../../../helpers/opportunityExpiry.helper.js";
import { buildSafeRegex } from "../../../../utils/regex.util.js";
import { applyWorkModeFilter } from "../../../../helpers/workMode.helper.js";

export const buildJobQuery = (query) => {
    const { status , workMode , jobType , search } = query;
    // Managed (premium) jobs have their own section; only company-posted jobs show here.
    const queryObject = {
      postedByType: { $ne: "MANAGED_BY_HIRESHALA" },
      deletedByRole: { $ne: "RECRUITER" },
    };

    if (status === "EXPIRED") {
        Object.assign(queryObject, buildExpiredStatusCondition("applicationEndDate"));
    } else if (status) {
        queryObject.status = status;
    }

    if (workMode) {
        applyWorkModeFilter(queryObject, workMode);
    }

    if (jobType) {
        queryObject.jobType = jobType;
    }

    const pattern = buildSafeRegex(search);
    if (pattern) {
        const searchCondition = [
            { title: pattern },
            { description: pattern }
        ];

        if (queryObject.$or) {
            queryObject.$and = [
                { $or: queryObject.$or },
                { $or: searchCondition }
            ];
            delete queryObject.$or;
        } else {
            queryObject.$or = searchCondition;
        }
    }

    return queryObject;
}


export const convertToCSV = (jobs) => {
    const data = jobs.map((job) => ({
      JobTitle: job.title || job.jobTitle || "",
      Company: job.company || job.companyId?.organizationName || job.companyId?.name || "",
      Mode: job.workMode || job.mode || "",
      Experience: job.experience || "",
      Package: job.package || "",
      PostedDate: job.createdAt ? new Date(job.createdAt).toISOString().split('T')[0] : "",
      Status: job.status || "",
      Applications: job.applicationCount ?? job.application ?? 0,
    }));

    const parser = new Parser();

    const csv = parser.parse(data);

    return csv;
};