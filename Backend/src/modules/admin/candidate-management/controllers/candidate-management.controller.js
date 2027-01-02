import candidateManagementService from "../services/candidate-management.service.js";

/* -------------------------------------------------------------------------- */
/*                         ACCOUNT STATISTICS                                 */
/* -------------------------------------------------------------------------- */

const getAccountStats = async (req, res, next) => {
  try {
    const {
      period,
      startDate,
      endDate,
    } = req.validatedQuery || req.query;

    const stats =
      await candidateManagementService.getAccountStats({
        period,
        startDate,
        endDate,
      });

    return res.status(200).json({
      success: true,
      message: "Account statistics fetched successfully",
      data: stats,
    });
  } catch (error) {
    return next(error);
  }
};

/* -------------------------------------------------------------------------- */
/*                          STUDENT LIST                                      */
/* -------------------------------------------------------------------------- */

const getStudents = async (req, res, next) => {
  try {
    const {
      createdAtOrder,
      period,
      startDate,
      endDate,
      search,
      gender,
      passingYear,
      lookingFor,
      profileStatus,
      program,
      page,
      limit,
      currentState,
      birthplaceState,
      collegeState,
      degree,
      tenthPercentage,
      twelfthPercentage,
      totalExp,
      internshipExp,
      fullTimeExp,
      openToWork,
      lastLoginStartDate,
      lastLoginEndDate,
      recentLogin,
    } = req.validatedQuery || req.query;

    const result =
      await candidateManagementService.getStudents({
        createdAtOrder,
        period,
        startDate,
        endDate,
        search,
        gender,
        passingYear,
        lookingFor,
        profileStatus,
        program,
        page,
        limit,
        currentState,
        birthplaceState,
        collegeState,
        degree,
        tenthPercentage,
        twelfthPercentage,
        totalExp,
        internshipExp,
        fullTimeExp,
        openToWork,
        lastLoginStartDate,
        lastLoginEndDate,
        recentLogin,
      });

    return res.status(200).json({
      success: true,
      message: "Students fetched successfully",
      data: result.students,
      students: result.students,
      pagination: result.pagination,
    });
  } catch (error) {
    return next(error);
  }
};

/* -------------------------------------------------------------------------- */
/*                       STUDENT EXPORT DATA                                  */
/* -------------------------------------------------------------------------- */

const getStudentsForExport = async (
  req,
  res,
  next,
) => {
  try {
    const {
      period,
      startDate,
      endDate,
      search,
      gender,
      passingYear,
      lookingFor,
      profileStatus,
      program,
      currentState,
      birthplaceState,
      collegeState,
      degree,
      tenthPercentage,
      twelfthPercentage,
      totalExp,
      internshipExp,
      fullTimeExp,
      openToWork,
      lastLoginStartDate,
      lastLoginEndDate,
      recentLogin,
    } = req.validatedQuery || req.query;

    const students =
      await candidateManagementService.getStudentsForExport({
        period,
        startDate,
        endDate,
        search,
        gender,
        passingYear,
        lookingFor,
        profileStatus,
        program,
        currentState,
        birthplaceState,
        collegeState,
        degree,
        tenthPercentage,
        twelfthPercentage,
        totalExp,
        internshipExp,
        fullTimeExp,
        openToWork,
        lastLoginStartDate,
        lastLoginEndDate,
        recentLogin,
      });

    return res.status(200).json({
      success: true,
      message: "Students export data fetched successfully",
      data: students,
    });
  } catch (error) {
    return next(error);
  }
};

/* -------------------------------------------------------------------------- */
/*                         GET STUDENT FULL PROFILE                           */
/* -------------------------------------------------------------------------- */

const getStudentById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const student =
      await candidateManagementService.getStudentFullProfile(id);

    return res.status(200).json({
      success: true,
      message: "Student profile fetched successfully",
      data: student,
    });
  } catch (error) {
    return next(error);
  }
};

/* -------------------------------------------------------------------------- */
/*                         GET STUDENT RESUME FILE                            */
/* -------------------------------------------------------------------------- */

const getStudentResume = async (req, res, next) => {
  try {
    const { id } = req.params;
    const result =
      await candidateManagementService.getStudentResumeStream(id);

    if (result.isExternal) {
      return res.redirect(result.url);
    }

    res.setHeader("Content-Type", result.contentType);
    res.setHeader(
      "Content-Disposition",
      `${result.disposition}; filename="${result.fileName}"`,
    );
    res.setHeader("Cache-Control", "private, no-store");

    result.stream.on("error", (streamError) => {
      if (!res.headersSent) {
        return next(streamError);
      }
      res.destroy(streamError);
    });

    return result.stream.pipe(res);
  } catch (error) {
    return next(error);
  }
};

/* -------------------------------------------------------------------------- */
/*                    GET SUCCESSFUL PAYMENT HISTORY FOR STUDENT              */
/* -------------------------------------------------------------------------- */

const getStudentPaymentHistory = async (req, res, next) => {
  try {
    const { id } = req.params;

    const payments =
      await candidateManagementService.getStudentPaymentHistory(id);

    return res.status(200).json({
      success: true,
      message: "Student payment history fetched successfully",
      data: payments,
    });
  } catch (error) {
    return next(error);
  }
};

/* -------------------------------------------------------------------------- */
/*                    GET PROGRAM ENROLLMENTS FOR STUDENT                     */
/* -------------------------------------------------------------------------- */

const getStudentProgramEnrollments = async (req, res, next) => {
  try {
    const { id } = req.params;

    const enrollments =
      await candidateManagementService.getStudentProgramEnrollments(id);

    return res.status(200).json({
      success: true,
      message: "Student program enrollments fetched successfully",
      data: enrollments,
    });
  } catch (error) {
    return next(error);
  }
};

/* -------------------------------------------------------------------------- */
/*                    GET PAID SERVICES FOR STUDENT                           */
/* -------------------------------------------------------------------------- */

const getStudentPaidServices = async (req, res, next) => {
  try {
    const { id } = req.params;

    const paidServices =
      await candidateManagementService.getStudentPaidServices(id);

    return res.status(200).json({
      success: true,
      message: "Student paid services fetched successfully",
      data: paidServices,
    });
  } catch (error) {
    return next(error);
  }
};

/* -------------------------------------------------------------------------- */
/*                         UPDATE STUDENT PROFILE                             */
/* -------------------------------------------------------------------------- */

const updateStudent = async (req, res, next) => {
  try {
    const { id } = req.validatedParams || req.params;

    const updatedStudent =
      await candidateManagementService.updateStudentProfile(
        id,
        req.validatedBody || req.body,
      );

    return res.status(200).json({
      success: true,
      message: "Student profile updated successfully",
      data: updatedStudent,
    });
  } catch (error) {
    return next(error);
  }
};

/* -------------------------------------------------------------------------- */
/*                    TOGGLE STUDENT STATUS (BLOCK / UNBLOCK)                 */
/* -------------------------------------------------------------------------- */

const toggleStudentStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { isBlocked, reason } = req.body;

    const result =
      await candidateManagementService.toggleStudentStatus(id, {
        isBlocked,
        reason,
        adminId: req.user?._id || req.user?.id,
      });

    return res.status(200).json({
      success: true,
      message: `Student account ${result.isBlocked ? "blocked" : "unblocked"} successfully`,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

/* -------------------------------------------------------------------------- */
/*                          DELETE STUDENT ACCOUNT                            */
/* -------------------------------------------------------------------------- */

const deleteStudent = async (req, res, next) => {
  try {
    const { id } = req.params;

    const result =
      await candidateManagementService.deleteStudentAccount(id);

    return res.status(200).json({
      success: true,
      message: "Student account deleted successfully",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

/* -------------------------------------------------------------------------- */
/*                         MANUALLY CREATE STUDENT                            */
/* -------------------------------------------------------------------------- */

const createStudent = async (req, res, next) => {
  try {
    const newStudent =
      await candidateManagementService.createStudentManually(req.body);

    return res.status(201).json({
      success: true,
      message: "Student account created successfully",
      data: newStudent,
    });
  } catch (error) {
    return next(error);
  }
};

/* -------------------------------------------------------------------------- */
/*                         STUDENT ANALYTICS                                  */
/* -------------------------------------------------------------------------- */

const getStudentAnalytics = async (req, res, next) => {
  try {
    const { period, startDate, endDate } = req.validatedQuery || req.query;

    const analytics =
      await candidateManagementService.getStudentAnalytics({
        period,
        startDate,
        endDate,
      });

    return res.status(200).json({
      success: true,
      message: "Student analytics fetched successfully",
      data: analytics,
    });
  } catch (error) {
    return next(error);
  }
};

/* -------------------------------------------------------------------------- */
/*                                EXPORT                                      */
/* -------------------------------------------------------------------------- */

const getCandidateFeedback = async (req, res, next) => {
  try {
    const { candidateId, userId, email } = req.validatedQuery || req.query;
    const data = await candidateManagementService.getCandidateFeedback({
      candidateId,
      userId,
      email,
    });
    return res.status(200).json({
      success: true,
      message: "Candidate feedback fetched successfully",
      data,
    });
  } catch (error) {
    return next(error);
  }
};

const updateCandidateFeedback = async (req, res, next) => {
  try {
    const { candidateId, userId, email, feedbackNotes } =
      req.validatedBody || req.body;
    const data = await candidateManagementService.updateCandidateFeedback({
      candidateId,
      userId,
      email,
      feedbackNotes,
    });
    return res.status(200).json({
      success: true,
      message: "Candidate feedback saved successfully",
      data,
    });
  } catch (error) {
    return next(error);
  }
};

export default {
  getAccountStats,
  getStudentAnalytics,
  getStudents,
  getStudentsForExport,
  getStudentById,
  getStudentResume,
  getStudentPaymentHistory,
  getStudentProgramEnrollments,
  getStudentPaidServices,
  updateStudent,
  toggleStudentStatus,
  deleteStudent,
  createStudent,
  getCandidateFeedback,
  updateCandidateFeedback,
};