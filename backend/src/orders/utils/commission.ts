import { calculateSellerCommission } from './profit';

/**
 * Comisión que se le debe al vendedor por una orden. Si Administración fijó un monto pactado
 * (`sellerCommission`) ese manda; si no, 4 % propio / 3 % empresa sobre el monto cotizado
 * (decidido el 2026-11-29). Las garantías (monto $0) no generan comisión.
 */
export const commissionDue = (o: {
  sellerCommission: number | null;
  quotedAmount: number | null;
  prospectOrigin: 'OWN' | 'COMPANY';
  isWarranty?: boolean;
}): number => {
  if (o.isWarranty) return 0;
  if (o.sellerCommission !== null && o.sellerCommission !== undefined) return o.sellerCommission;
  return calculateSellerCommission(o.quotedAmount, o.prospectOrigin);
};
