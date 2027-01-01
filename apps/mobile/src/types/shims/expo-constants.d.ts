export interface ExpoConstantsType {
  expoConfig?: {
    name?: string;
    slug?: string;
    version?: string;
    extra?: Record<string, unknown>;
  } | null;
}

declare const Constants: ExpoConstantsType;
export default Constants;
