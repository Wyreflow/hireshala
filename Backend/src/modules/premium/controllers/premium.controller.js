// import premiumService from "../services/premium.service.js";
// import ApiResponse from "../../../utils/apiResponse.util.js";
// import asyncHandler from "../../../utils/asyncHandler.util.js";
// import premiumEnquiryService from "../services/premiumEnquiry.service.js";

// const createNeedHelpRequest = asyncHandler(async (req, res) => {
  
//   const needHelpRequest = await premiumEnquiryService.createNeedHelpRequest({...req.body,
//     program: req.query.program,
//   });
//   return res.status(201).json(
//     new ApiResponse(
//       201,
//       needHelpRequest,
//       "Need help request submitted successfully"
//     )
//   );
// });

// const getPremiumApplication = asyncHandler(async (req, res) => {
//   const premiumApplication = await premiumService.getPremiumApplication(req.user.id);
//   return res.status(200).json(
//     new ApiResponse(
//       200,
//       premiumApplication,
//       "Premium application retrieved successfully"
//     )
//   );
// });

//  const updateProgramSelection = asyncHandler(
//   async (req, res) => {
//     const premiumApplication =
//       await premiumService.updateProgramSelection(
//         req.user.id,
//         req.body.internshipProgramSelection
//       );

//     return res.status(200).json(
//       new ApiResponse(
//         200,
//         premiumApplication,
//         "Program selection updated successfully."
//       )
//     );
//   }
// );

//  const updateRoleReadiness = asyncHandler(
//   async (req, res) => {
//     const premiumApplication =
//       await premiumService.updateRoleReadiness(
//         req.user.id,
//         req.body.roleReadiness
//       );

//     return res.status(200).json(
//       new ApiResponse(
//         200,
//         premiumApplication,
//         "Role readiness updated successfully."
//       )
//     );
//   }
// );
//  const updateDeclaration = asyncHandler(
//   async (req, res) => {
//     const premiumApplication =
//       await premiumService.updateDeclaration(
//         req.user.id,
//         req.body.declaration
//       );

//     return res.status(200).json(
//       new ApiResponse(
//         200,
//         premiumApplication,
//         "Declaration updated successfully."
//       )
//     );
//   }
// );

// const submitApplication = asyncHandler(
//   async (req, res) => {
//     const application =
//       await premiumService.submitApplication(req.user.id);

//     return res.status(200).json(
//       new ApiResponse(
//         200,
//         application,
//         "Application submitted successfully."
//       )
//     );
//   }
// );

// export default {
//   createNeedHelpRequest,
//   getPremiumApplication,
//   updateProgramSelection,
//   updateRoleReadiness,
//   updateDeclaration,
//   submitApplication
// }


// 

import asyncHandler from "../../../utils/asyncHandler.util.js";
import ApiResponse from "../../../utils/apiResponse.util.js";
import ApiError from "../../../utils/apiError.util.js";
import { pickAllowedFields } from "../../../utils/validation.util.js";
import premiumService from "../services/premium.service.js";
import premiumEnquiryService from "../services/premiumEnquiry.service.js";

const ALLOWED_NEED_HELP_FIELDS = [
  "program",
  "fullName",
  "email",
  "whatsappNumber",
  "supportSubject",
  "querySummary",
  "messageDescription",
];

const createNeedHelpRequest = asyncHandler(async (req, res) => {
  const sanitizedBody = pickAllowedFields(req.body, ALLOWED_NEED_HELP_FIELDS);
  const needHelpRequest = await premiumEnquiryService.createNeedHelpRequest(
    {
      ...sanitizedBody,
      program: sanitizedBody.program ?? req.query.program,
    },
    req.user || null
  );
  return res.status(201).json(
    new ApiResponse(
      201,
      needHelpRequest,
      "Need help request submitted successfully"
    )
  );
});


/* -------------------------------------------------------------------------- */
/*                         GET PREMIUM APPLICATION                            */
/* -------------------------------------------------------------------------- */

const getPremiumApplication = asyncHandler(async (req, res) => {
  const userId = req.user.id;

  const application =
    await premiumService.getPremiumApplication(userId);

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        application,
        "Premium application fetched successfully."
      )
    );
});

/* -------------------------------------------------------------------------- */
/*                    CREATE / UPDATE PREMIUM APPLICATION                     */
/* -------------------------------------------------------------------------- */

const updatePremiumApplication = asyncHandler(async (req, res) => {
  const userId = req.user.id;

  const { action, ...data } = req.body;

  const application =
    await premiumService.updatePremiumApplication(
      userId,
      action,
      data
    );

  const message =
    action === "SUBMIT"
      ? "Premium application submitted successfully."
      : "Premium application saved as draft successfully.";

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        application,
        message
      )
    );
});

export default {
  createNeedHelpRequest,
  getPremiumApplication,
  updatePremiumApplication,
};