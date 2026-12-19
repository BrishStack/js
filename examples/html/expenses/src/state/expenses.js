import { createSelector, signal } from '@brishstack/js';
import { defineStore } from '@brishstack/store/define';
import { persisted } from '@brishstack/store/persist';
import { storage } from '../lib/storage.js';

export const CATEGORIES = ['Food', 'Transport', 'Housing', 'Utilities', 'Fun', 'Other'];

const SEED = [
  { id: 1, title: 'Groceries', amount: 64.5, category: 'Food', date: '2026-12-18' },
  { id: 2, title: 'Metro pass', amount: 32.0, category: 'Transport', date: '2026-12-15' },
  { id: 3, title: 'Internet bill', amount: 55.0, category: 'Utilities', date: '2026-12-10' },
];

const isEntry = (item) =>
  typeof item?.id === 'number' &&
  typeof item.title === 'string' &&
  typeof item.amount === 'number' &&
  Number.isFinite(item.amount) &&
  CATEGORIES.includes(item.category) &&
  typeof item.date === 'string';

const isSaved = (data) =>
  typeof data?.budget === 'number' &&
  data.budget > 0 &&
  Array.isArray(data.items) &&
  data.items.every(isEntry);

export const [activeCategory, setActiveCategory] = signal('All');
export const isCategory = createSelector(activeCategory);

export const expenses = defineStore(
  { budget: 800, items: SEED },
  (set, state) => ({
    add({ title, amount, category, date }) {
      const cleanTitle = title.trim();
      const parsedAmount = Number(amount);
      if (!cleanTitle || !Number.isFinite(parsedAmount) || parsedAmount <= 0) return false;
      const id = Math.max(0, ...state.items.map((item) => item.id)) + 1;
      const entry = {
        id,
        title: cleanTitle,
        amount: Math.round(parsedAmount * 100) / 100,
        category: CATEGORIES.includes(category) ? category : 'Other',
        date: date || new Date().toISOString().slice(0, 10),
      };
      set('items', (list) => [entry, ...list]);
      return true;
    },
    remove(id) {
      set('items', (list) => list.filter((item) => item.id !== id));
    },
    setBudget(value) {
      const parsed = Number(value);
      if (Number.isFinite(parsed) && parsed > 0) {
        set('budget', Math.round(parsed * 100) / 100);
      }
    },
  }),
  {
    derived: (state) => ({
      visible: () => {
        const cat = activeCategory();
        return cat === 'All' ? state.items : state.items.filter((item) => item.category === cat);
      },
      totalSpent: () => state.items.reduce((sum, item) => sum + item.amount, 0),
      filteredTotal: () => {
        const cat = activeCategory();
        const list = cat === 'All' ? state.items : state.items.filter((item) => item.category === cat);
        return list.reduce((sum, item) => sum + item.amount, 0);
      },
      remaining: () => state.budget - state.items.reduce((sum, item) => sum + item.amount, 0),
      usedPercent: () => {
        const total = state.items.reduce((sum, item) => sum + item.amount, 0);
        return Math.min(100, Math.round((total / state.budget) * 100));
      },
      byCategory: () => {
        const totals = new Map();
        for (const item of state.items) {
          totals.set(item.category, (totals.get(item.category) ?? 0) + item.amount);
        }
        return [...totals.entries()]
          .map(([category, amount]) => ({ category, amount }))
          .sort((a, b) => b.amount - a.amount);
      },
    }),
    middleware: [persisted({ key: 'expenses', storage, validate: isSaved })],
  },
);

export const formatMoney = (value) => `$${value.toFixed(2)}`;
