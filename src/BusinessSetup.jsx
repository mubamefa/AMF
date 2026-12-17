import React, { useMemo, useState } from 'react';
import { api } from '@appdeploy/client';

const categories = [
  ['Fashion & Clothing', '✦'],
  ['Shoes & Footwear', '◈'],
  ['Bags & Accessories', '◇'],
  ['Jewelry', '♢'],
  ['Beauty & Cosmetics', '✿'],
  ['Hair & Barbing', '✳'],
  ['Skincare', '♡'],
  ['Food & Restaurant', '◐'],
  ['Fast Food', '◉'],
  ['Bakery & Cakes', '♨'],
  ['Catering', '⌁'],
  ['Drinks & Beverages', '◒'],
  ['Supermarket & Grocery', '▦'],
  ['Electronics', '▱'],
  ['Phones & Accessories', '▣'],
  ['Furniture & Home Decor', '⌂'],
  ['Baby & Kids', '✿'],
  ['Sports & Fitness', '↗'],
  ['Automobile', '▰'],
  ['Auto Parts', '⚙'],
  ['Logistics & Delivery', '➜'],
  ['Travel & Tourism', '✈'],
  ['Hotels & Shortlets', '⌂'],
  ['Real Estate', '⌑'],
  ['Construction', '▤'],
  ['Agriculture', '♧'],
  ['Poultry', '◌'],
  ['Fish Farming', '≈'],
  ['Professional Services', '◎'],
  ['Legal', '§'],
  ['Accounting', '₦'],
  ['Consulting', '◫'],
  ['Education', '✎'],
  ['Schools & Tutoring', '⌘'],
  ['Health & Wellness', '☼'],
  ['Pharmacy', '✚'],
  ['Photography', '▧'],
  ['Videography', '▶'],
  ['Events', '✧'],
  ['Entertainment', '♫'],
  ['Printing', '▤'],
  ['Digital Marketing', '⌁'],
  ['Technology', '⌘'],
  ['Software', '</>'],
  ['Creative Services', '⚑'],
  ['Manufacturing', '▥'],
  ['Wholesale', '▰'],
  ['Retail', '▣'],
  ['Ankara & Fabrics', '✂'],
  ['Tailoring & Fashion Design', '✂'],
  ['Wigs & Hair Extensions', '✳'],
  ['Perfumes & Fragrances', '✿'],
  ['Nail & Lash Studio', '❀'],
  ['Spa & Massage', '❀'],
  ['Gym & Fitness Studio', '↗'],
  ['Laptops & Computers', '▣'],
  ['Solar & Inverters', '☀'],
  ['Home Appliances', '▦'],
  ['Building Materials', '▤'],
  ['Interior Design', '⌂'],
  ['Car Sales', '▰'],
  ['Mechanics & Auto Repair', '⚙'],
  ['Cleaning & Laundry', '✨'],
  ['Event Planning', '✧'],
  ['Decorations & Rentals', '✧'],
  ['Books & Stationery', '✎'],
  ['Toys & Games', '◈'],
  ['Pet Supplies', '♥'],
  ['Frozen Foods & Meat', '◐'],
  ['Provisions & Mini Mart', '▦'],
  ['Water & Beverage Factory', '◒'],
  ['Farm Produce', '♧'],
  ['Cargo & Dispatch', '➜'],
  ['Music & Studio', '♫'],
  ['Art & Crafts', '✶'],
  ['Herbal Products', '⚘'],
  ['Eyewear & Optical', '◎'],
  ['Gift Shop & Hampers', '✦'],
  ['Other', '＋'],
];
const slugify = value =>
  value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 35);

export default function BusinessSetup({ onNext, auth, setBusiness }) {
  const [saved] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('mile_onboarding') || '{}');
    } catch {
      return {};
    }
  });
  const [name, setName] = useState(auth?.business?.name || saved.name || '');
  const [slug, setSlug] = useState(auth?.business?.slug || saved.slug || '');
  const [category, setCategory] = useState(
    auth?.business?.category || saved.category || ''
  );
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const suggested = slugify(name) || 'yourbusiness';
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? categories.filter(([label]) => label.toLowerCase().includes(q))
      : categories;
  }, [query]);
  const submit = async () => {
    const storeUrl = slug || suggested;
    if (!name.trim()) return setError('Enter your business name to continue.');
    if (!category)
      return setError('Choose the category that best fits your business.');
    if (!/^[a-z0-9-]{3,35}$/.test(storeUrl))
      return setError(
        'Your store link needs 3–35 letters, numbers, or hyphens.'
      );
    setSaving(true);
    try {
      const response = await api.post('/api/business/setup', {
        accessToken: auth?.token,
        name: name.trim(),
        slug: storeUrl,
        category,
      });
      if (!response.data?.id)
        throw new Error(
          response.data?.error || 'Could not save your business details.'
        );
      setBusiness?.(response.data);
      localStorage.setItem(
        'mile_onboarding',
        JSON.stringify({ name: name.trim(), slug: storeUrl, category })
      );
      localStorage.setItem('mile_onboarding_step', '1');
      setError('');
      onNext();
    } catch (error) {
      setError(
        error.message ||
          'Could not save your business details. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="flowContent businessSetup">
      <span className="eyebrow">Step 1 · Your business</span>
      <h1>What type of business do you have?</h1>
      <p>
        Tell us what you sell so we can show Storefront Designs that fit your
        brand.
      </p>
      <label>
        Business name
        <input
          value={name}
          onChange={event => setName(event.target.value)}
          placeholder="e.g. Amara Studio"
        />
      </label>
      <label>
        Store link
        <div className="storeSlugField">
          <input
            value={slug || suggested}
            onChange={event => setSlug(slugify(event.target.value))}
          />
          <span>.amfforbusiness.ng</span>
        </div>
      </label>
      <p className="slugAvailability">
        <b>{slug || suggested}</b> is your store link. Customers will see the
        same address when your storefront is ready.
      </p>
      <h2>Choose your business category</h2>
      <p>
        Search the list or select the category that best describes your
        business.
      </p>
      <input
        className="businessCategorySearch"
        value={query}
        onChange={event => setQuery(event.target.value)}
        placeholder="Search categories, e.g. fashion, food, pharmacy"
        aria-label="Search business categories"
      />
      <div className="businessCategoryGrid">
        {filtered.map(([label, icon]) => (
          <button
            type="button"
            key={label}
            className={category === label ? 'chosen' : ''}
            onClick={() => {
              setCategory(label);
              setError('');
            }}
          >
            <i>{icon}</i>
            <span>{label}</span>
          </button>
        ))}
      </div>
      {!filtered.length && (
        <p className="integration">
          No matching category. Choose Other and continue.
        </p>
      )}
      {error && (
        <p className="businessSetupError" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        className="primary"
        disabled={saving}
        onClick={submit}
      >
        {saving ? 'Saving your business…' : 'Continue to Storefront Designs →'}
      </button>
    </div>
  );
}
