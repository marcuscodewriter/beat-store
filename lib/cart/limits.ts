/**
 * How many beats one cart may hold.
 *
 * Kept free of dependencies so both the client store and the server-side
 * validation schema can share it without pulling zod into the browser bundle.
 * A cap stops a tampered or runaway localStorage value from turning into a
 * hundred-line checkout.
 */
export const CART_MAX_ITEMS = 20;
