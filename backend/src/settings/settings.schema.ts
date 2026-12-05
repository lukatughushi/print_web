import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

/** Site-wide storefront settings: a single document (key = 'site').
 *  Texts default to empty: the storefront shows only what admin fills in. */
@Schema({ timestamps: true, versionKey: false, toJSON: { virtuals: true } })
export class Settings {
  @Prop({ default: 'site', unique: true })
  key: string;

  @Prop({ default: '' })
  announcementText: string;

  @Prop({ default: true })
  announcementActive: boolean;

  @Prop({ default: '' })
  heroTitle: string;

  @Prop({ default: '' })
  heroSubtitle: string;

  @Prop({ default: '' })
  heroCtaText: string;

  @Prop({ default: '' })
  heroCtaLink: string;

  /** Orders line under the home hero: "10 000+ …". */
  @Prop({ default: '10 000+' })
  proofNumber: string;

  @Prop({ default: 'შესრულებული საცალო შეკვეთა' })
  proofText: string;

  /** Order subtotal (₾) from which delivery is free. */
  @Prop({ default: 150, min: 0 })
  freeShipThreshold: number;

  /** Courier fee (₾) in Tbilisi, below the free-shipping threshold. */
  @Prop({ default: 10, min: 0 })
  shippingFee: number;

  /** Courier fee (₾) to cities outside Tbilisi, below the free-shipping threshold. */
  @Prop({ default: 15, min: 0 })
  regionShippingFee: number;

  /** Site look: 'normal', or 'newyear' (snow over the site, lights on the home rack). */
  @Prop({ default: 'normal', enum: ['normal', 'newyear'] })
  seasonMode: string;

  @Prop({ default: '₾' })
  currency: string;

  @Prop({ default: '' })
  contactPhone: string;

  @Prop({ default: '' })
  contactEmail: string;

  @Prop({ default: '' })
  contactAddress: string;

  /** Shown at checkout when the customer picks up the order (address, hours…). Empty = contactAddress. */
  @Prop({ default: '' })
  pickupText: string;

  /** Floating chat button: WhatsApp / Viber numbers and a Messenger page. Empty = hidden. */
  @Prop({ default: '' })
  chatWhatsapp: string;

  @Prop({ default: '' })
  chatViber: string;

  @Prop({ default: '' })
  chatMessenger: string;

  /**
   * English and Russian versions of the admin texts, e.g.
   * { en: { announcementText: '…' }, ru: { … } }. Empty = the Georgian text
   * (run through the site dictionary).
   */
  @Prop({ type: Object, default: {} })
  i18n: Record<string, Record<string, string>>;

  /**
   * Shop categories set in admin (Categories page): built-in codes that are
   * hidden, and categories added on top of the built-in ones.
   */
  @Prop({
    type: {
      _id: false,
      hidden: { type: [String], default: [] },
      custom: { type: [{ _id: false, code: String, label: String, en: String, ru: String }], default: [] },
    },
    default: () => ({ hidden: [], custom: [] }),
  })
  categories: { hidden: string[]; custom: { code: string; label: string; en: string; ru: string }[] };

  /** Constructor sub-model names set in admin: { [modelId]: { ka, en, ru } }. Missing = built-in name. */
  @Prop({ type: Object, default: {} })
  modelLabels: Record<string, Record<string, string>>;

  /** Garment colours added in admin, on top of the built-in palette. */
  @Prop({ type: [{ _id: false, key: String, name: String, hex: String }], default: [] })
  customColors: { key: string; name: string; hex: string }[];

  /**
   * Designs on the home hero's rack garments (admin Hero_Special page).
   * x, y: the design's centre in the print zone (0–1 from its top left);
   * scale: its width as a share of the zone's; hex: the garment's colour.
   */
  @Prop({
    type: [{ _id: false, slot: Number, image: String, x: Number, y: Number, scale: Number, hex: String }],
    default: [],
  })
  heroRack: { slot: number; image: string; x: number; y: number; scale: number; hex: string }[];

  /**
   * Category tiles on the home page ("რაზე დავბეჭდოთ?"), in display order
   * (admin Home tiles page). image: a GridFS file id, or "builtin:<name>" for
   * a picture bundled with the site. Empty = the site's built-in tiles.
   */
  @Prop({
    type: [{
      _id: false,
      label: String,
      en: String,
      ru: String,
      cats: [String],
      image: String,
      photo: Boolean,
      hidden: Boolean,
    }],
    default: [],
  })
  homeTiles: {
    label: string;
    en?: string;
    ru?: string;
    cats: string[];
    image: string;
    photo?: boolean;
    hidden?: boolean;
  }[];
}

export type SettingsDocument = HydratedDocument<Settings>;
export const SettingsSchema = SchemaFactory.createForClass(Settings);
