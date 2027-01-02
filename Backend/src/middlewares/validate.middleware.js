// TODO: Implement
import { ZodError } from "zod";
export const validate = (schema) => {

    return (req, res, next) => {

        try {
            const result = schema.parse(req.body);

            req.body = result;

            next();

        }
        catch (error) {
            if (error instanceof ZodError) {
                return res.status(400).json({
                    success: false,
                    message: "Validation Error",
                    errors: error.issues.map(err => ({
                        field: err.path.join("."),
                        message: err.message,
                        code: err.code,
                    })),
                });
            }

            return next(error);
        };
    }
};