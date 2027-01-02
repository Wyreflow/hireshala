import mongoose from "mongoose";

export const COUPON_TYPES = Object.freeze({
  DISCOUNT_VOUCHER: "Discount Voucher",
  COUPON: "Coupon",
});

export const COUPON_DISCOUNT_TYPES = Object.freeze({
  PERCENTAGE: "Percentage",
  FIXED_AMOUNT: "Fixed Amount",
});

export const COUPON_PROGRAMS = Object.freeze({
  BOTH: "Both Programs",
  INTERNSHIP_PROGRAM: "Internship Program",
  CORPORATE_LAUNCHPAD: "Corporate Launchpad",
});

export const COUPON_USAGE_TYPES = Object.freeze({
  UNLIMITED: "Unlimited",
  LIMITED: "Limited",
});

export const COUPON_EXPIRY_TYPES = Object.freeze({
  LIFETIME: "Lifetime",
  LIMITED: "Limited",
});

export const COUPON_STATUSES = Object.freeze({
  ACTIVE: "Active",
  INACTIVE: "Inactive",
});

const couponCounterSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    sequence: { type: Number, default: 0 },
  },
  { versionKey: false }
);

export const CouponCounter =
  mongoose.models.CouponCounter ||
  mongoose.model("CouponCounter", couponCounterSchema);

const couponSchema = new mongoose.Schema(
  {
    voucherId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },
    voucherType: {
      type: String,
      enum: Object.values(COUPON_TYPES),
      default: COUPON_TYPES.DISCOUNT_VOUCHER,
      required: true,
    },
    name: {
      type: String,
      required: [true, "Coupon / voucher name is required"],
      trim: true,
      maxlength: 120,
    },
    code: {
      type: String,
      required: [true, "Coupon / voucher code is required"],
      trim: true,
      uppercase: true,
      unique: true,
      index: true,
      maxlength: 40,
    },
    discountType: {
      type: String,
      enum: Object.values(COUPON_DISCOUNT_TYPES),
      required: true,
    },
    discountValue: {
      type: Number,
      required: [true, "Discount value is required"],
      min: 1,
    },
    applicableProgram: {
      type: String,
      enum: Object.values(COUPON_PROGRAMS),
      default: COUPON_PROGRAMS.BOTH,
      required: true,
      index: true,
    },
    usageType: {
      type: String,
      enum: Object.values(COUPON_USAGE_TYPES),
      default: COUPON_USAGE_TYPES.UNLIMITED,
      required: true,
    },
    usageLimit: {
      type: Number,
      default: 0,
      min: 0,
    },
    usedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    expiryType: {
      type: String,
      enum: Object.values(COUPON_EXPIRY_TYPES),
      default: COUPON_EXPIRY_TYPES.LIFETIME,
      required: true,
    },
    expiryDate: {
      type: String,
      default: "",
      trim: true,
    },
    status: {
      type: String,
      enum: Object.values(COUPON_STATUSES),
      default: COUPON_STATUSES.ACTIVE,
      index: true,
    },
    internalNote: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

couponSchema.index({ createdAt: -1 });

export const nextCouponVoucherId = async () => {
  const counter = await CouponCounter.findOneAndUpdate(
    { key: "coupon_voucher_seq" },
    { $inc: { sequence: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  const seq = Number(counter?.sequence || 1);
  return `HS-V${String(seq).padStart(4, "0")}`;
};

const Coupon = mongoose.models.Coupon || mongoose.model("Coupon", couponSchema);

export default Coupon;
