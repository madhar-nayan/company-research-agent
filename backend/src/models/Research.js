import mongoose from 'mongoose';

const decisionMakerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      trim: true,
      default: 'Not found',
    },
    role: {
      type: String,
      trim: true,
      required: [true, 'Decision maker role is required'],
    },
    linkedIn: {
      type: String,
      trim: true,
      default: 'Not found',
    },
    publicContactInfo: {
      type: String,
      trim: true,
      default: 'Not found',
    },
  },
  { _id: false }
);

const evidenceSchema = new mongoose.Schema(
  {
    claim: {
      type: String,
      trim: true,
      default: '',
    },
    sourceUrl: {
      type: String,
      trim: true,
      default: 'Not found',
    },
    sourceTitle: {
      type: String,
      trim: true,
      default: '',
    },
    confidence: {
      type: String,
      enum: ['Verified', 'Inferred', 'Not found'],
      default: 'Not found',
    },
    title: {
      type: String,
      trim: true,
      default: '',
    },
    url: {
      type: String,
      trim: true,
      default: '',
    },
    snippet: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: false }
);

const researchSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
      default: null,
    },
    companyName: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true,
      minlength: [2, 'Company name must be at least 2 characters'],
      maxlength: [120, 'Company name cannot exceed 120 characters'],
    },
    website: {
      type: String,
      trim: true,
      default: '',
    },
    industry: {
      type: String,
      trim: true,
      default: '',
    },
    companyDescription: {
      type: String,
      trim: true,
      default: '',
    },
    businessType: {
      type: String,
      enum: ['B2B', 'B2C', 'Both', 'Unknown', 'Pending'],
      default: 'Pending',
    },
    employeeSize: {
      type: String,
      trim: true,
      default: '',
    },
    headquarters: {
      type: String,
      trim: true,
      default: '',
    },
    locations: {
      type: [String],
      default: [],
    },
    competitors: {
      type: [String],
      default: [],
    },
    decisionMakers: {
      type: [decisionMakerSchema],
      default: [],
    },
    discoveryQuestions: {
      type: [String],
      default: [],
    },
    objections: {
      type: [String],
      default: [],
    },
    evidence: {
      type: [evidenceSchema],
      default: [],
    },
    researchDate: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      enum: ['pending', 'completed', 'failed'],
      default: 'pending',
    },
    source: {
      type: String,
      enum: ['manual', 'csv', 'whatsapp'],
      default: 'manual',
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

researchSchema.index({ user: 1, researchDate: -1, createdAt: -1 });
researchSchema.index({ researchDate: -1, createdAt: -1 });
researchSchema.index({ businessType: 1 });
researchSchema.index({ companyName: 1 });

const Research = mongoose.model('Research', researchSchema);

export default Research;
