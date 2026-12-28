export type CatalogOrigin = "env" | "package";

export type SetByAttribute = "html" | "app" | "user";
export type SetByCss = "app" | "theme" | "library";

export interface Synonyms {
  pt: string[];
  en: string[];
}

export interface ExampleRecord {
  id: string;
  title: string;
  part?: string;
  html: string;
  previewFragment: string;
}

export interface PartRecord {
  id: string;
  name: string;
  synonyms: Synonyms;
  shortDescription: string;
  exampleId: string;
}

export interface ClassRecord {
  name: string;
  role: string;
  description: string;
}

export interface AttributeRecord {
  name: string;
  values: string[];
  required: boolean;
  setBy: SetByAttribute;
  description: string;
}

export interface CssPropertyRecord {
  name: string;
  values: string[];
  required: boolean;
  setBy: SetByCss;
  description: string;
}

export interface ComponentRecord {
  id: string;
  cssFile: string;
  name: string;
  shortDescription: string;
  description: string;
  category: string;
  previewPages: string[];
  synonyms: Synonyms;
  whenToUse: string[];
  whenNotToUse: string[];
  parts?: PartRecord[];
  examples: ExampleRecord[];
  fragments: Record<string, string>;
  classes: ClassRecord[];
  attributes: AttributeRecord[];
  cssProperties: CssPropertyRecord[];
  variants?: Array<{ id: string; className: string | null; description: string }>;
  sizes?: Array<{ id: string; className: string; description: string }>;
  states?: Array<{ id: string; how: string }>;
  accessibility: string;
  javascript: {
    libraryProvidesJs: boolean;
    appMustHandle: string[];
  };
  related: string[];
  dependsOn: string[];
}

export interface InstallRecord {
  base: string[];
  componentOrder: string[];
  installCommandTemplate: string;
  patternClasses: string[];
}

export interface ThemeBrand {
  id: string;
  name: string;
  cssFile: string;
  approximateColors: boolean;
}

export interface ThemesRecord {
  fallback: {
    id: string;
    name: string;
    cssFile: string;
  };
  brands: ThemeBrand[];
  applyExample: string;
  notes: string[];
}

export interface FoundationTokenGroup {
  id: string;
  name: string;
  description: string;
  tokens: string[];
}

export interface FoundationClass {
  name: string;
  description: string;
}

export interface FoundationExample {
  id: string;
  title: string;
  html: string;
}

export interface FoundationRecord {
  id: string;
  name: string;
  shortDescription: string;
  synonyms: Synonyms;
  previewPage: string;
  guidelines: string[];
  tokenGroups: FoundationTokenGroup[];
  classes: FoundationClass[];
  examples: FoundationExample[];
}

export interface LoadedCatalog {
  libraryRoot: string;
  libraryVersion: string;
  catalogOrigin: CatalogOrigin;
  components: ComponentRecord[];
  install: InstallRecord;
  themes: ThemesRecord;
}
