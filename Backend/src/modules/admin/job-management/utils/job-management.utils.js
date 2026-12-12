import { Parser } from "json2csv";
import { buildExpiredStatusCondition } from "../../../../helpers/opportunityExpiry.helper.js";


const escapeRegExp = (value) =>
 String(value).replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

export const buildJobQuery = (query) => {
    const { status , workMode , jobType , search } = query;
    // Managed (premium) jobs have their own section; only company-posted jobs show here.
    const queryObject = { postedByType: { $ne: "MANAGED_BY_HIRESHALA" } };

    if (status === "EXPIRED") {
        Object.assign(queryObject, buildExpiredStatusCondition("applicationEndDate"));
    } else if (status) {
        queryObject.status = status;
    }

    if (workMode) {
        queryObject.workMode = workMode;
    }

    if (jobType) {
        queryObject.jobType = jobType;
    }

    if (search) {
        const pattern = new RegExp(escapeRegExp(String(search).trim()), "i");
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