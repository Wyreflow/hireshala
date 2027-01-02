import express from "express";
import { authMiddleware } from "../../../../middlewares/auth.middleware.js";
import { adminMiddleware } from "../../../../middlewares/admin.middleware.js";
import { requireExportCsvPermission } from "../../../../middlewares/sub-admin-access.middleware.js";
import * as controller from "../controllers/access-management.controller.js";

const router = express.Router();

router.use(authMiddleware, adminMiddleware);

/**
 * @swagger
 * tags:
 *   - name: Admin - Access Management
 *     description: Manage sub-admin accounts, roles, and module-level permissions.
 */

/**
 * @swagger
 * /api/v1/admin/access-management/modules:
 *   get:
 *     summary: Get available permission modules
 *     tags: [Admin - Access Management]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Permission modules fetched successfully }
 */
router.get("/modules", controller.getModules);

/**
 * @swagger
 * /api/v1/admin/access-management/stats:
 *   get:
 *     summary: Get access-management dashboard statistics
 *     tags: [Admin - Access Management]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Statistics fetched successfully }
 */
router.get("/stats", controller.getStats);

/**
 * @swagger
 * /api/v1/admin/access-management/roles:
 *   get:
 *     summary: List roles
 *     tags: [Admin - Access Management]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Roles fetched successfully }
 *   post:
 *     summary: Create a custom role
 *     tags: [Admin - Access Management]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name]
 *             properties:
 *               name: { type: string, example: Marketing Admin }
 *               description: { type: string, example: Manages marketing operations }
 *               permissions:
 *                 type: array
 *                 description: Module permissions inherited by sub-admins assigned to this role.
 *                 items:
 *                   type: object
 *                   required: [module, actions]
 *                   properties:
 *                     module: { type: string, example: payment-management }
 *                     actions:
 *                       type: array
 *                       items: { type: string, enum: [view, create, edit, delete] }
 *     responses:
 *       201: { description: Role created successfully }
 */
router.route("/roles").get(controller.listRoles).post(controller.createRole);

/**
 * @swagger
 * /api/v1/admin/access-management/roles/{roleId}:
 *   patch:
 *     summary: Update a custom role
 *     tags: [Admin - Access Management]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: roleId
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name: { type: string, example: Finance Admin }
 *               description: { type: string, example: Manages payment operations }
 *               permissions:
 *                 type: array
 *                 description: Replaces the role's module permissions.
 *                 items:
 *                   type: object
 *                   required: [module, actions]
 *                   properties:
 *                     module: { type: string, example: payment-management }
 *                     actions:
 *                       type: array
 *                       items: { type: string, enum: [view, create, edit, delete] }
 *     responses:
 *       200: { description: Role updated successfully }
 *   delete:
 *     summary: Delete a custom role
 *     tags: [Admin - Access Management]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: roleId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Role deleted successfully }
 */
router.route("/roles/:roleId").patch(controller.updateRole).delete(controller.deleteRole);

/**
 * @swagger
 * /api/v1/admin/access-management/sub-admins:
 *   get:
 *     summary: List sub-admin accounts
 *     tags: [Admin - Access Management]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: search, schema: { type: string } }
 *       - { in: query, name: role, schema: { type: string } }
 *       - { in: query, name: status, schema: { type: boolean }, description: "Effective account status: true = enabled and not expired, false = disabled or expired" }
 *       - { in: query, name: page, schema: { type: integer, default: 1 } }
 *       - { in: query, name: limit, schema: { type: integer, default: 10 } }
 *     responses:
 *       200: { description: Sub-admins fetched successfully }
 *   post:
 *     summary: Create a sub-admin account
 *     tags: [Admin - Access Management]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [fullName, email, password, confirmPassword, roleId]
 *             properties:
 *               fullName: { type: string, example: Agam Nagpal }
 *               email: { type: string, format: email, example: agam@hireshala.com }
 *               password: { type: string, format: password }
 *               confirmPassword: { type: string, format: password }
 *               roleId: { type: string }
 *               expiryDate: { type: string, format: date-time, nullable: true }
 *               isActive: { type: boolean, default: true }
 *               canExportCsv: { type: boolean, default: false }
 *               permissions:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     module: { type: string, example: dashboard }
 *                     actions: { type: array, items: { type: string, enum: [view, create, edit, delete] } }
 *     responses:
 *       201: { description: Sub-admin created successfully }
 */
router.route("/sub-admins").get(controller.listSubAdmins).post(controller.createSubAdmin);

/**
 * @swagger
 * /api/v1/admin/access-management/sub-admins/export:
 *   get:
 *     summary: Export sub-admin accounts as CSV
 *     tags: [Admin - Access Management]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: search, schema: { type: string } }
 *       - { in: query, name: role, schema: { type: string } }
 *       - { in: query, name: status, schema: { type: boolean } }
 *     responses:
 *       200: { description: CSV file generated successfully }
 *       403: { description: Forbidden - CSV export permission required }
 */
router.get("/sub-admins/export", requireExportCsvPermission, controller.exportSubAdminsCsv);

/**
 * @swagger
 * /api/v1/admin/access-management/sub-admins/{subAdminId}:
 *   get:
 *     summary: Get a sub-admin account
 *     tags: [Admin - Access Management]
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: subAdminId, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Sub-admin fetched successfully }
 *   patch:
 *     summary: Update a sub-admin account
 *     tags: [Admin - Access Management]
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: subAdminId, required: true, schema: { type: string } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               fullName: { type: string, example: Agam Nagpal }
 *               email: { type: string, format: email, example: agamn@hireshala.com }
 *               password: { type: string, format: password }
 *               confirmPassword: { type: string, format: password }
 *               roleId: { type: string, example: 6aa8e06d873f268ddd1baf6f }
 *               expiryDate: { type: string, format: date-time, nullable: true }
 *               isActive: { type: boolean }
 *               canExportCsv: { type: boolean }
 *               permissions:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     module: { type: string, example: dashboard }
 *                     actions: { type: array, items: { type: string, enum: [view, create, edit, delete] } }
 *     responses:
 *       200: { description: Sub-admin updated successfully }
 *   delete:
 *     summary: Delete a sub-admin account
 *     tags: [Admin - Access Management]
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: subAdminId, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Sub-admin deleted successfully }
 */
router.route("/sub-admins/:subAdminId").get(controller.getSubAdmin).patch(controller.updateSubAdmin).delete(controller.deleteSubAdmin);

/**
 * @swagger
 * /api/v1/admin/access-management/sub-admins/{subAdminId}/status:
 *   patch:
 *     summary: Activate or deactivate a sub-admin account
 *     tags: [Admin - Access Management]
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: subAdminId, required: true, schema: { type: string } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [isActive]
 *             properties:
 *               isActive: { type: boolean }
 *     responses:
 *       200: { description: Sub-admin status updated successfully }
 */

router.patch("/sub-admins/:subAdminId/status", controller.updateSubAdminStatus);

export default router;
