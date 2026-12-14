// Package totals in Ghana cedis, shared by checkout and server validation.
export const products = {
  '9-in-1-spin-scrubber': {
    name: '9-in-1 Electric Spin Scrubber',
    unit: 'scrubber',
    prices: { 1: 520, 2: 980, 3: 1400 },
  },
  'anti-glare-car-visor': {
    name: '2-in-1 Anti-Glare Car Visor',
    unit: 'car visor',
    prices: { 1: 520, 2: 980, 3: 1400 },
  },
};
export const defaultProductId = '9-in-1-spin-scrubber';
export function orderPackage(order) {
  const product = products[order.product_id || defaultProductId];
  return `${order.quantity} ${product?.unit || 'item'}${order.quantity > 1 ? 's' : ''}`;
}
