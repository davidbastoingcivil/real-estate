/** Plan prices are stored before taxes (plans.price_cop); the checkout charges price + VAT, same rounding as public.plan_total_cop. */
export function planTotalCop(priceCop: number, vatRate: number) {
  return Math.round(priceCop * (1 + (Number.isFinite(vatRate) ? vatRate : 0)));
}
export const vatPercent = (vatRate: number) => Math.round(vatRate * 100);
