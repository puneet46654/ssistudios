import mongoose, { Schema, type Model } from 'mongoose';

/**
 * Team-wide certificate template settings (a single document, key = 'global').
 * `overrides[templateId]` holds the saved field layout for that template; a missing entry means "use built-in defaults".
 * Field shape is validated in components/Certificates/templates.ts (sanitizeFields) before saving.
 */
export interface ICertificateTemplateSettings {
  key: string;
  defaultTemplate: string;
  overrides: Record<string, { fields: unknown[]; filenamePattern?: string }>;
  updatedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const CertificateTemplateSettingsSchema = new Schema<ICertificateTemplateSettings>(
  {
    key: { type: String, required: true, unique: true, default: 'global' },
    defaultTemplate: { type: String, default: 'training' },
    overrides: { type: Schema.Types.Mixed, default: {} },
    updatedBy: { type: String },
  },
  { timestamps: true, minimize: false },
);

const CertificateTemplateSettings: Model<ICertificateTemplateSettings> =
  (mongoose.models.CertificateTemplateSettings as Model<ICertificateTemplateSettings>) ||
  mongoose.model<ICertificateTemplateSettings>('CertificateTemplateSettings', CertificateTemplateSettingsSchema, 'certificate_templates');

export default CertificateTemplateSettings;
