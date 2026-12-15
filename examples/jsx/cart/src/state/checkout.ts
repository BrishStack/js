// Whether the checkout dialog is open, and what the last order said.
import { batch, signal } from '@brishstack/js';
import { cart } from './cart.js';

export const [checkingOut, setCheckingOut] = signal(false);
export const [message, setMessage] = signal('');

export function placeOrder() {
  batch(() => {
    setMessage(`Order placed: ${cart.count()} items.`);
    cart.clear();
    setCheckingOut(false);
  });
}
