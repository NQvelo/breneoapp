/** Share normalization and missing-data handling with the rest of the app. */
export { parseIndustryTags as parseJobIndustryTags } from "@/services/industry/industry_taxonomy";
export {
  computeIndustryMatch as computeIndustryMatchPercent,
  type IndustryMatchResult,
} from "@/services/industry/computeIndustryMatch";
