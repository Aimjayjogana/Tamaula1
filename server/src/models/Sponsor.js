import mongoose from 'mongoose';

/**
 * A sponsor shown on the website (banners) and on match sheets and result
 * images. Managed only by the Super Admin.
 *
 *   scope "all"         : home page, competitions list and every competition
 *   scope "competition" : only that competition (its page, matches, results)
 */
const schema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    tagline: { type: String, trim: true, maxlength: 120, default: '' },

    // Where the banner sends visitors (https only).
    websiteUrl: { type: String, trim: true, maxlength: 300, default: '' },

    // Wide banner (about 4:1, e.g. 1200 x 300) and an optional square logo.
    bannerUrl: { type: String, default: '' },
    bannerPublicId: { type: String, default: '' },
    logoUrl: { type: String, default: '' },
    logoPublicId: { type: String, default: '' },

    scope: { type: String, enum: ['all', 'competition'], default: 'all', index: true },
    competition: { type: mongoose.Schema.Types.ObjectId, ref: 'Competition', default: null, index: true },

    startsAt: { type: Date, default: null },
    endsAt: { type: Date, default: null },
    active: { type: Boolean, default: true, index: true },
    sortOrder: { type: Number, default: 0 },

    impressions: { type: Number, default: 0 },
    clicks: { type: Number, default: 0 },

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  },
  { timestamps: true }
);

schema.pre('validate', function () {
  if (this.scope === 'competition' && !this.competition) {
    this.invalidate('competition', 'Choose the competition this sponsor belongs to.');
  }

  if (this.scope === 'all') this.competition = null;

  if (this.websiteUrl && !/^https:\/\/[^\s/$.?#].[^\s]*$/i.test(this.websiteUrl)) {
    this.invalidate('websiteUrl', 'The website address must start with https://');
  }

  if (this.startsAt && this.endsAt && this.endsAt <= this.startsAt) {
    this.invalidate('endsAt', 'The end date must be after the start date.');
  }
});

export default mongoose.model('Sponsor', schema);
