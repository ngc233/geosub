"use client";

import { useRef, useState, type ReactNode } from "react";
import type { RadarLocale } from "../lib/ai-plan-radar";

const copy = {
  zh: {
    filters: "筛选规则记录",
    product: "产品",
    category: "规则分类",
    allProducts: "全部产品",
    allCategories: "全部分类",
    count: (shown: number, total: number) => `显示 ${shown} 条，共 ${total} 条`,
    empty: "没有符合这些筛选条件的记录。",
    reset: "重置筛选",
  },
  en: {
    filters: "Filter rule records",
    product: "Product",
    category: "Rule category",
    allProducts: "All products",
    allCategories: "All categories",
    count: (shown: number, total: number) => `Showing ${shown} of ${total}`,
    empty: "No records match these filters.",
    reset: "Reset filters",
  },
};

type Option = { value: string; label: string };
type RecordCard = { id: string; product: string; category: string; card: ReactNode };

export default function AiPlanRadarClient({ locale, products, categories, records }: {
  locale: RadarLocale;
  products: Option[];
  categories: Option[];
  records: RecordCard[];
}) {
  const labels = copy[locale];
  const [product, setProduct] = useState("");
  const [category, setCategory] = useState("");
  const productSelect = useRef<HTMLSelectElement>(null);
  const matching = records.filter((record) =>
    (!product || record.product === product) && (!category || record.category === category),
  );

  function resetFilters() {
    setProduct("");
    setCategory("");
    productSelect.current?.focus();
  }

  return (
    <>
      <fieldset className="gs-radar-filters">
        <legend className="gs-sr-only">{labels.filters}</legend>
        <label>
          {labels.product}
          <select ref={productSelect} data-gs-ui="select" value={product}
            onChange={(event) => setProduct(event.target.value)}>
            <option value="">{labels.allProducts}</option>
            {products.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label>
          {labels.category}
          <select data-gs-ui="select" value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">{labels.allCategories}</option>
            {categories.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <p className="gs-radar-count" role="status" aria-atomic="true">{labels.count(matching.length, records.length)}</p>
      </fieldset>
      {matching.length > 0 ? (
        <ul className="gs-radar-cards">
          {matching.map(({ id, card }) => <li key={id}>{card}</li>)}
        </ul>
      ) : (
        <div className="gs-radar-empty" data-gs-ui="card">
          <p>{labels.empty}</p>
          <button data-gs-ui="button" type="button" onClick={resetFilters}>{labels.reset}</button>
        </div>
      )}
    </>
  );
}
