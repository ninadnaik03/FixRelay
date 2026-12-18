import mongoose from 'mongoose';

const investigationSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  service: { type: String, required: true, trim: true },
  environment: { type: String, required: true, trim: true },
  status: { type: String, enum: ['open', 'monitoring', 'resolved'], default: 'open' },
  summary: { type: String, default: '' },
  evidence: { type: [mongoose.Schema.Types.Mixed], default: [] },
  hypotheses: { type: [mongoose.Schema.Types.Mixed], default: [] },
  deployments: { type: [mongoose.Schema.Types.Mixed], default: [] },
  recovery: { type: [mongoose.Schema.Types.Mixed], default: [] },
  synthetic: { type: Boolean, default: false }
}, { timestamps: true });

export const Investigation = mongoose.model('Investigation', investigationSchema);
