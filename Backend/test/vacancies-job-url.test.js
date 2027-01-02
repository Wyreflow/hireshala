import test from "node:test";
import assert from "node:assert/strict";

import Job from "../src/modules/job/models/job.model.js";
import Internship from "../src/modules/internship/models/internship.model.js";
import Application from "../src/modules/application/models/application.model.js";
import { getVacanciesList } from "../src/modules/admin/vacancies/repositories/vacancies.repository.js";

const mockFindChain = (docs) => {
  const chain = {
    populate: () => chain,
    lean: async () => docs,
  };
  return chain;
};

test("getVacanciesList maps public jobUrl for Normal/Premium Jobs and Internships while keeping companyWebsite separate", async () => {
  const origJobFind = Job.find;
  const origInternshipFind = Internship.find;
  const origAppAggregate = Application.aggregate;

  Job.find = () =>
    mockFindChain([
      {
        _id: "507f1f77bcf86cd799439011",
        slug: "frontend-dev-slug",
        title: "Frontend Dev",
        isManaged: false,
        companyId: { organizationName: "Acme", website: "https://acme.example.com" },
        createdAt: "2026-12-10T00:00:00.000Z",
      },
      {
        _id: "507f1f77bcf86cd799439012",
        title: "Premium Backend Dev",
        isManaged: true,
        companyId: { organizationName: "Beta", website: "https://beta.example.com" },
        createdAt: "2026-12-11T00:00:00.000Z",
      },
    ]);

  Internship.find = () =>
    mockFindChain([
      {
        _id: "507f1f77bcf86cd799439013",
        slug: "ui-intern-slug",
        title: "UI Intern",
        isManaged: false,
        companyId: { organizationName: "Gamma", website: "https://gamma.example.com" },
        createdAt: "2026-12-12T00:00:00.000Z",
      },
      {
        _id: "507f1f77bcf86cd799439014",
        title: "Premium ML Intern",
        isManaged: true,
        companyId: { organizationName: "Delta", website: "https://delta.example.com" },
        createdAt: "2026-12-13T00:00:00.000Z",
      },
    ]);

  Application.aggregate = async () => [];

  try {
    const result = await getVacanciesList({ page: 1, limit: 10 });
    const byTitle = Object.fromEntries(result.vacancies.map((v) => [v.profile, v]));

    assert.equal(byTitle["Frontend Dev"].jobUrl, "/jobs/frontend-dev-slug");
    assert.equal(byTitle["Frontend Dev"].companyWebsite, "https://acme.example.com");

    assert.equal(byTitle["Premium Backend Dev"].jobUrl, "/premium-opportunities/job/507f1f77bcf86cd799439012");
    assert.equal(byTitle["Premium Backend Dev"].companyWebsite, "https://beta.example.com");

    assert.equal(byTitle["UI Intern"].jobUrl, "/internships/ui-intern-slug");
    assert.equal(byTitle["UI Intern"].companyWebsite, "https://gamma.example.com");

    assert.equal(byTitle["Premium ML Intern"].jobUrl, "/premium-opportunities/internship/507f1f77bcf86cd799439014");
    assert.equal(byTitle["Premium ML Intern"].companyWebsite, "https://delta.example.com");
  } finally {
    Job.find = origJobFind;
    Internship.find = origInternshipFind;
    Application.aggregate = origAppAggregate;
  }
});
