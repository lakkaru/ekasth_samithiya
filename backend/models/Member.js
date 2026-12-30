const mongoose = require("mongoose");
const bcrypt = require("bcrypt");

const Schema = mongoose.Schema;

const MemberSchema = new Schema(
  {
    member_id: {
      type: Number,
      required: true,
      unique: true, // Ensure member IDs are unique
      index: true, // Add an index for faster lookup
    },
    password: {
      type: String,
      required: true, // Ensure passwords are provided
    },
    name: {
      type: String,
      required: true, // Ensure names are provided
      trim: true, // Trim whitespace
    },
    area: {
      type: String,
      trim: true,
      enum: [
        "අලුත්වතු ගංගොඩ",
        "වලව් ගංගොඩ 1",
        "වලව් ගංගොඩ 2",
        "ගොඩවිටිගෙදර",
        "කහඹිලියාව",
        "කොලොන්ගස්යාය",
        "මහවතු ගංගොඩ 1",
        "මහවතු ගංගොඩ 2",
        "මැද ගංගොඩ",
        "වැව ඉහළ",
      ],
    },
    phone: {
      type: String,
      // match: /^[0-9]{10}$/, // Ensure valid 10-digit phone numbers
    },
    mobile: {
      type: String,
      // match: /^[0-9]{10}$/, // Ensure valid 10-digit mobile numbers
    },
    whatsApp: {
      type: String,
      // match: /^[0-9]{10}$/, // Ensure valid 10-digit mobile numbers
    },
    address: {
      type: String,
      trim: true,
    },
    email: {
      type: String,
      unique: true, // Ensure unique email addresses
      sparse: true,
      lowercase: true, // Convert emails to lowercase
      trim: true,
      // match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, // Validate email format
    },
    nic: {
      type: String,
      unique: true, // Ensure unique NIC numbers
      sparse: true,
      trim: true,
      // match: /^[0-9]{9}[vVxX]$|^[0-9]{12}$/, // Validate NIC (Sri Lankan format)
    },
    birthday: {
      type: Date,
    },
    joined_date: {
      type: Date,
      default: Date.now, // Default to the current date
    },
    membershipTransferredDate: {
      type: Date,
      default: null,
    },
    transferHistory: [
      {
        transferredDate: { type: Date, required: true, default: Date.now },
        fromName: { type: String, trim: true },
        toName: { type: String, trim: true },
        toRelationship: { type: String, trim: true },
        reason: { type: String, enum: ["death-transfer", "living-transfer"] },
        previousMemberDateOfDeath: { type: Date },
        formerMemberRelationship: { type: String, trim: true },
        recordedAt: { type: Date, default: Date.now },
      },
    ],
    membershipHistory: [
      {
        eventType: {
          type: String,
          enum: [
            "member-deceased",
            "transfer-after-death",
            "transfer-living",
            "nominal-membership",
            "deactivated",
            "reactivated",
            "other",
          ],
          required: true,
        },
        date: { type: Date, required: true, default: Date.now },
        memberName: { type: String, trim: true },
        toName: { type: String, trim: true },
        toRelationship: { type: String, trim: true },
        details: { type: String, trim: true },
        recordedAt: { type: Date, default: Date.now },
      },
    ],
    dateOfDeath: {
      type: Date,
    },
    nominalMember: {
      dependentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Dependent",
        default: null,
      },
      name: { type: String, trim: true, default: "" },
      relationship: { type: String, trim: true, default: "" },
      effectiveDate: { type: Date, default: null },
      remarks: { type: String, trim: true, default: "" },
      recordedAt: { type: Date, default: null },
    },
    dependents: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Dependent" }],
    },
    siblingsCount: {
      type: Number,
      default: 0,
    },
    siblingsHistory: [
      {
        effectiveYear: { type: Number, required: true },
        effectiveMonth: { type: Number, required: true, min: 1, max: 12 }, // 1 = Jan .. 12 = Dec
        count: { type: Number, required: true, min: 0 },
        changedAt: { type: Date, default: Date.now },
      },
    ],
    dependentHistory: [
      {
        action: {
          type: String,
          enum: ["added", "removed", "updated", "deceased", "transferred"],
          required: true,
        },
        dependentName: { type: String, trim: true, required: true },
        relationship: { type: String, trim: true },
        previousRelationship: { type: String, trim: true },
        details: { type: String, trim: true },
        effectiveYear: { type: Number },
        effectiveMonth: { type: Number, min: 1, max: 12 },
        changedAt: { type: Date, default: Date.now },
      },
    ],
    deactivated_at: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      default: "regular", // regular or other statuses like 'inactive', etc.
    },
    statusHistory: [
      {
        effectiveYear: { type: Number, required: true },
        effectiveMonth: { type: Number, required: true, min: 1, max: 12 }, // 1 = Jan .. 12 = Dec
        status: { type: String, required: true },
        changedAt: { type: Date, default: Date.now },
      },
    ],
    paidFreeYears: [
      {
        year: { type: Number, required: true },
        amount: { type: Number, required: true, default: 15000 },
        recordedDate: { type: Date, default: Date.now },
      },
    ],
    membershipCategory: {
      type: String,
      enum: ["category-1", "category-2", "category-3"],
    },
    joiningFee: {
      type: Number,
      default: 0,
    },
    joiningReferenceDate: {
      type: Date,
    },
    joiningExtraMonths: {
      type: Number,
      default: 0,
    },
    benefitEligibleDate: {
      type: Date,
    },
    due2023: {
      type: Number,
      default: 0,
    },
    meetingAbsents: {
      type: Number,
      default: 0,
    },
    fines: [
      {
        eventId: { type: mongoose.Schema.Types.ObjectId },
        eventType: { type: String },
        amount: { type: Number },
        date: { type: Date, default: Date.now },
      },
    ],
    roles: {
      type: [String],
      enum: [
        "member",
        "chairman",
        "secretary",
        "treasurer",
        "loan-treasurer",
        "vice-secretary",
        "vice-chairman",
        "auditor",
        "speaker-handler",
        "cemetery-inspector",
        "store-keeper"
      ],
      default: ["member"], // Default role is "member"
    },
    isBlacklisted: { type: Boolean, default: false },
    blacklistedUntil: { type: Date, default: null },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" }, // Auto-manage created_at and updated_at fields
  }
);

// Add a pre-save hook to set the default password and hash it
MemberSchema.pre("save", async function (next) {
  try {
    if (!this.password) {
      // Log the situation if no password is set
      
      this.password = this.member_id.toString();
    }

    if (this.isModified("password")) {
      const salt = await bcrypt.genSalt(10);
      this.password = await bcrypt.hash(this.password, salt);
    }

    next();
  } catch (error) {
    console.error("Error in pre-save:", error);
    next(error);
  }
});

// Add additional indexes
// MemberSchema.index({ member_id: 1 });

const Member = mongoose.model("Member", MemberSchema);

module.exports = Member;
