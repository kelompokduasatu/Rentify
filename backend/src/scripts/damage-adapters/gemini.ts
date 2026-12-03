import { createGeminiPhotoComparer } from "../../lib/damageGemini";
import type { ComparePhotos } from "../evaluateDamageComparison";

const model = process.env.DAMAGE_GEMINI_MODEL?.trim();
if (!model) throw new Error("Tentukan DAMAGE_GEMINI_MODEL dengan ID model visi Gemini.");
export const comparePhotos: ComparePhotos = createGeminiPhotoComparer(process.env.GEMINI_API_KEY, model);
