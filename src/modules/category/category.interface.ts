import type { Types } from "mongoose";

export interface ICategory {
  name: string;
  slug: string;
  description?: string;
  image?: string;
  shop?: Types.ObjectId;
  parent?: Types.ObjectId;
  isActive: boolean;
}
