export type CadastralProperty = {
  id: number;
  organization_id: string;
  title: string;
  slug: string;
  description: string | null;
  price: number;
  area: number;
  type: string;
  location: string;
  municipality: string | null;
  municipality_code?: string | null;
  department: string | null;
  cadastral_id: string | null;
  chip?: string | null;
  national_cadastral_number?: string | null;
  real_estate_registration?: string | null;
  stratum?: number | null;
  cadastral_appraisal?: number | null;
  official_lot_area?: number | null;
  official_built_area?: number | null;
  garage_spaces?: number | null;
  deposits?: number | null;
  dossier?: { sections?: Array<{ title: string; description?: string; items?: string[] }> } | null;
  lat: number;
  lng: number;
  bedrooms: number;
  bathrooms: number;
  images: string[];
  /** Commercial status as stored ("En Venta", "En Arriendo", "Vendido"). */
  listing_status?: string | null;
};

export type CadastralReportData = {
  metadata: {
    reportId: string;
    issueDate: string;
    requestedBy: string;
    evaluator: string;
    isMacroLotWarning: boolean;
  };
  subjectProperty: {
    id: number;
    title: string;
    address: string;
    description: string | null;
    price: number;
    municipalityCode: string | null;
    type: string;
    listedAreaM2: number;
    /** "arriendo" when the price is a monthly rent. */
    operation: "venta" | "arriendo";
    bedrooms: number;
    bathrooms: number;
    coordinates: { lat: number; lng: number } | null;
    legal: { cadastralId: string; chip: string; nationalCadastralNumber: string; realEstateId: string };
    stratum: string;
    garages: number;
    deposits: number;
    dossierSections: Array<{ title: string; description?: string; items?: string[] }>;
    mainImageBase64: Buffer | null;
    galleryImagesBase64: Buffer[];
    staticMapBase64: string | null;
    mapUnavailableReason: string | null;
    mapAttribution: string | null;
  };
  officialData: {
    recordFound: boolean | null;
    lookupMethod: "cadastral_id" | "coordinates" | "import" | "none";
    cadastralNumber: string | null;
    cadastralAppraisal: number | null;
    officialBuiltArea: number | null;
    officialLotArea: number | null;
    economicDestination: string | null;
    stratum: string;
    municipality: string | null;
    municipalityCode: string | null;
    checkedAt: string | null;
    servedFrom: string | null;
    cadastralManager: string | null;
    parcelAddress: string | null;
    cadastralUpdate: { status: string | null; updateYear: number | null; yearsSinceUpdate: number | null; zone: string | null } | null;
    buildings: Array<{ use: string; areaM2: number | null; floors: number | null; bathrooms: number | null }>;
    bogota: {
      chip: string | null; cadastralId: string | null; nationalCadastralNumber: string | null;
      officialAddress: string | null; additionalAddress: string | null; neighbourhood: string | null; neighbourhoodCode: string | null;
      lotAreaM2: number | null; builtAreaM2: number | null; parcelType: string | null; parcelClass: string | null;
      economicDestination: string | null; horizontalProperty: string | null; housingUse: string | null;
      uses: Array<{ use: string; areaM2: number | null }>;
      constructionYear: number | null; ageYears: number | null; formationYear: number | null; updateYear: number | null;
      incorporationDate: string | null; physicalHomogeneousZone: string | null; qualificationScore: number | null;
      qualification: Record<string, string>;
    } | null;
    municipalStatistics: {
      year: number | null;
      appraisalTotal: number | null;
      propertyCount: number | null;
    } | null;
  };
  geoSpatialContext: {
    poiSearchRadiusUsed: number;
    poiAvailable: boolean;
    poiStatus: string;
    potNormative: { landUse: string; maxHeight: string; treatment: string };
    poiCounts: { transport: number; commercial: number; health: number; education: number; parks: number };
    poiCells: Array<{ lat: number; lng: number; count: number }>;
    poiSource: "OpenStreetMap" | "No disponible";
    poiFetchedAt: string | null;
    dane: {
      municipality: string | null;
      municipalityCode: string | null;
      ipmUrban: number | null;
      ipmRural: number | null;
      censusAvailable: boolean;
      ipmAvailable: boolean;
      asOf: string | null;
      censusYear: number | null;
      population: number | null;
      households: number | null;
      dwellings: number | null;
      municipalStratumDistribution: Record<string, number> | null;
      ipm: number | null;
    };
  };
  predictiveAnalysis: {
    physicalRisks: { landslide: string; flooding: string };
    capitalGainCatalysts: Array<{ projectType: string; distanceMeters: number; completionYear: number | "En planeación" }>;
  };
  warnings: string[];
  advisor: { name: string; role: string; whatsapp: string };
  brand: { name: string; subtitle: string; mark: string; issuer?: string };
  neighbourhood: {
    available: boolean;
    radiusMeters: number;
    fetchedAt: string | null;
    groups: Array<{ group: string; label: string; count: number; nearest: { name: string; distanceMeters: number } | null }>;
    brands: Array<{ brand: string; group: string; count: number; nearestMeters: number }>;
  };
  client: { name: string; whatsapp: string } | null;
  financialSimulation: {
    propertyValue: number; downPaymentPercent: number; downPaymentValue: number; financedCapital: number;
    annualEffectiveRate: number; termYears: number; monthlyPayment: number; estimatedRent: number;
    grossAnnualYield: number; monthlyCashFlow: number;
  } | null;
};
