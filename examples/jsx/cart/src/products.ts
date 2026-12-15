export interface Product {
  id: string;
  name: string;
  price: number;
}

export const products: Product[] = [
  { id: 'tea', name: 'Green tea', price: 4.5 },
  { id: 'mug', name: 'Clay mug', price: 12 },
  { id: 'pot', name: 'Teapot', price: 38 },
  { id: 'honey', name: 'Wild honey', price: 9.25 },
];

export const productById = new Map(products.map((product) => [product.id, product]));
