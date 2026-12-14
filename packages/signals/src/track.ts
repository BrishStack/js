/**
 * Reading this key on a list, in tracked context, subscribes to the list's in-place
 * changes when the list supports it (a store array proxy does; on a plain array the
 * read is a prototype-chain miss). `mapArray` and `indexArray` read it.
 */
export const $TRACK: unique symbol = Symbol('brishstack.track');
