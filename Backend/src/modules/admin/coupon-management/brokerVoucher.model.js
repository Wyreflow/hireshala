import mongoose from "mongoose";
import {
  COUPON_DISCOUNT_TYPES,
  COUPON_EXPIRY_TYPES,
  COUPON_PROGRAMS,
  COUPON_STATUSES,
  COUPON_USAGE_TYPES,
} from "./coupon.model.js";

export const BROKER_TRANSFER_MODES = Object.freeze([
  "NEFT",
  "RTGS",
  "IMPS",
  "UPI",
  "Bank Transfer",
  "Other",
]);

export const BROKER_STUDENT_DISCOUNT_FLAGS = Object.freeze({
  YES: "Yes",
  NO: "No",
});

const brokerTransferSchema = new mongoose.Schema(
  {
    amount: { type: Number, required: true, min: 0.01 },
    date: { type: String, required: true, trim: true },
    bank: { type: String, required: true, trim: true, maxlength: 120 },
    holder: { type: String, required: true, trim: true, maxlength: 120 },
    account: { type: String, default: "", trim: true, maxlength: 60 },
    ifsc: { type: String, default: "", trim: true, uppercase: true, maxlength: 20 },
    mode: {
      type: String,
      enum: BROKER_TRANSFER_MODES,
      default: "NEFT",
    },
    txn: { type: String, required: true, trim: true, maxlength: 100 },
    remarks: { type: String, default: "", trim: true, maxlength: 500 },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

const brokerVoucherSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Broker name is required"],
      trim: true,
      maxlength: 120,
    },
    email: {
      type: String,
      required: [true, "Broker email is required"],
      trim: true,
      lowercase: true,
      maxlength: 160,
    },
    mobile: {
      type: String,
      required: [true, "Broker mobile number is required"],
      trim: true,
      maxlength: 25,
    },
    whatsapp: {
      type: String,
      default: "",
      trim: true,
      maxlength: 25,
    },
    instagram: {
      type: String,
      default: "",
      trim: true,
      maxlength: 300,
    },
    linkedin: {
      type: String,
      default: "",
      trim: true,
      maxlength: 300,
    },
    address: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500,
    },
    voucherType: {
      type: String,
      default: "Broker Voucher",
      trim: true,
    },
    voucherName: {
      type: String,
      required: [true, "Voucher name is required"],
      trim: true,
      maxlength: 120,
    },
    code: {
      type: String,
      required: [true, "Broker voucher code is required"],
      trim: true,
      uppercase: true,
      unique: true,
      index: true,
      maxlength: 40,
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
    commissionType: {
      type: String,
      enum: Object.values(COUPON_DISCOUNT_TYPES),
      required: true,
    },
    commissionValue: {
      type: Number,
      required: [true, "Commission value is required"],
      min: 0.01,
    },
    studentDiscount: {
      type: String,
      enum: Object.values(BROKER_STUDENT_DISCOUNT_FLAGS),
      default: BROKER_STUDENT_DISCOUNT_FLAGS.YES,
      required: true,
    },
    studentDiscountType: {
      type: String,
      enum: ["", ...Object.values(COUPON_DISCOUNT_TYPES)],
      default: "",
    },
    studentDiscountValue: {
      type: Number,
      default: 0,
      min: 0,
    },
    accountHolder: {
      type: String,
      required: [true, "Bank account holder name is required"],
      trim: true,
      maxlength: 120,
    },
    accountNumber: {
      type: String,
      required: [true, "Bank account number is required"],
      trim: true,
      maxlength: 60,
    },
    bankName: {
      type: String,
      required: [true, "Bank name is required"],
      trim: true,
      maxlength: 120,
    },
    ifsc: {
      type: String,
      required: [true, "IFSC code is required"],
      trim: true,
      uppercase: true,
      maxlength: 20,
    },
    branch: {
      type: String,
      required: [true, "Bank branch is required"],
      trim: true,
      maxlength: 120,
    },
    status: {
      type: String,
      enum: Object.values(COUPON_STATUSES),
      default: COUPON_STATUSES.ACTIVE,
      index: true,
    },
    note: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500,
    },
    totalCommission: {
      type: Number,
      default: 0,
      min: 0,
    },
    transfers: {
      type: [brokerTransferSchema],
      default: [],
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

brokerVoucherSchema.index({ createdAt: -1 });

const BrokerVoucher =
  mongoose.models.BrokerVoucher ||
  mongoose.model("BrokerVoucher", brokerVoucherSchema);

export default BrokerVoucher;
