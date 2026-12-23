/**
 * Plausibility checks for listings, so impossible data (e.g. 12 bathrooms in 52 m²) never reaches
 * the public site or a report. Errors block saving; warnings ask the agent to confirm.
 */
export type SanityInput = { type: string; area_sqm: number; bedrooms: number; bathrooms: number; garage_spaces: number; price: number; periodicity: string };

const LAND_TYPES = /lote|finca|terreno|parcela|bodega|edificio|hotel/i;
const cop = (value: number) => `$ ${Math.round(value).toLocaleString("es-CO")}`;

export function propertySanity(input: SanityInput) {
  const errors: string[] = [];
  const warnings: string[] = [];
  const area = input.area_sqm;
  const land = LAND_TYPES.test(input.type);

  if (area > 0 && !land) {
    // Minimum floor space: ~7 m² per bedroom, ~3.5 m² per bathroom and ~10 m² of kitchen/social area.
    const minimum = input.bedrooms * 7 + input.bathrooms * 3.5 + 10;
    if (minimum > area) errors.push(`${input.bedrooms} habitaciones y ${input.bathrooms} baños necesitan al menos ${Math.round(minimum)} m², pero el área es ${area} m². Revisa esas cifras.`);
  }
  if (!land && input.bedrooms > 0 && input.bathrooms > input.bedrooms + 3) warnings.push(`Tiene ${input.bathrooms} baños y solo ${input.bedrooms} habitaciones.`);
  if (!land && area === 0) warnings.push("El área es 0 m²: el precio por m² y la estimación de valor no se podrán calcular.");
  if (input.price === 0) warnings.push("El precio es $ 0: se mostrará así en el sitio.");

  if (area > 0 && input.price > 0) {
    const perM2 = input.price / area;
    if (input.periodicity === "Mensual") {
      if (perM2 < 5_000 || perM2 > 250_000) warnings.push(`El canon equivale a ${cop(perM2)} por m² al mes, un valor inusual. ¿El canon y el área son correctos?`);
    } else if ((!land && perM2 < 1_000_000) || perM2 > 30_000_000) {
      warnings.push(`El precio equivale a ${cop(perM2)} por m², un valor inusual. ¿Falta o sobra un cero?`);
    }
  }
  return { errors, warnings };
}
